import {base64,decode,lockItem,unlockItem} from "./item-lock.ts";
import type {Entry} from "./collection.ts";
import {decryptLibrary,encryptLibrary,migrateFields,type Envelope,type VaultKey} from "./vault-crypto.ts";
import type {Library} from "./library-data.ts";
import type {Cipher} from "./collection.ts";

const encoder=new TextEncoder();
const random=(length:number)=>crypto.getRandomValues(new Uint8Array(length));
const aes={name:"AES-GCM",length:256};
function importKey(bytes:Uint8Array<ArrayBuffer>){
  return crypto.subtle.importKey("raw",bytes,aes,false,["encrypt","decrypt"]);
}
async function stretch(secret:string,salt:string,length:number){
  const material=await crypto.subtle.importKey("raw",encoder.encode(secret),"PBKDF2",false,["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:decode(salt),iterations:600000},material,length));
}

// Independent PBKDF2 blocks for server verification and local key wrapping.
export async function pinKeys(account:string,pin:string,salt=base64(random(16))){
  if(!/^[0-9]{6}$/.test(pin))throw Error("Six digits required");
  const bits=await stretch(pin,salt,512);
  try{
    const proof=base64(bits.subarray(0,32));
    const key=await importKey(bits.subarray(32));
    const additionalData=encoder.encode(JSON.stringify(["library-pin",3,account,salt]));
    const signing=await crypto.subtle.importKey("raw",bits.subarray(32),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const itemSecret=base64(new Uint8Array(await crypto.subtle.sign("HMAC",signing,encoder.encode("library-item:"+account))));
    return {proof,key,additionalData,salt,itemSecret};
  }finally{bits.fill(0)}
}
type PinKeys=Awaited<ReturnType<typeof pinKeys>>;

export async function accountVault(account:string,accessKey:string,salt:string):Promise<VaultKey>{
  const raw=decode(accessKey);
  try{return {account,key:await importKey(raw),salt}}
  finally{raw.fill(0)}
}

export async function createAccountVault(account:string,source:Library|Envelope,previous:string){
  const migrating="version" in source;
  const salt=migrating?source.salt:base64(random(16));
  const accessKey=base64(migrating?await stretch(previous,salt,256):random(32));
  const vault=await accountVault(account,accessKey,salt);
  const data=migrating?await decryptLibrary(vault,source):await migrateFields(vault,source);
  return {vault,data,accessKey,encrypted:migrating?source:await encryptLibrary(vault,data)};
}

export async function unwrapAccessKey(keys:PinKeys,wrapped:Cipher){
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(wrapped.iv),additionalData:keys.additionalData},
    keys.key,decode(wrapped.ciphertext));
  return base64(new Uint8Array(bytes));
}

// Anyone in this account can seal an item. Only a PIN check releases the
// encrypted private key needed to open its randomly generated item secret.
const rsa={name:"RSA-OAEP",hash:"SHA-256"};
export async function createItemKeys(keys:PinKeys){
  const pair=await crypto.subtle.generateKey({...rsa,modulusLength:2048,publicExponent:new Uint8Array([1,0,1])},true,["encrypt","decrypt"]);
  const publicKey=base64(new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey)));
  const iv=random(12);
  const raw=new Uint8Array(await crypto.subtle.exportKey("pkcs8",pair.privateKey));
  try{
    const box=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:keys.additionalData},keys.key,raw);
    return {publicKey,privateKey:{iv:base64(iv),ciphertext:base64(new Uint8Array(box))}};
  }finally{raw.fill(0)}
}

export async function sealItem(account:string,item:Entry,publicKey:string,alias:string){
  const key=await crypto.subtle.importKey("spki",decode(publicKey),rsa,false,["encrypt"]);
  const secret=random(32);
  try{
    const wrappedKey=base64(new Uint8Array(await crypto.subtle.encrypt(rsa,key,secret)));
    const locked=await lockItem(account,item,base64(secret),alias,2);
    return {...locked,lock:{...locked.lock!,version:3 as const,wrappedKey}};
  }finally{secret.fill(0)}
}

export async function openItem(account:string,item:Entry,keys:PinKeys,privateKey:Cipher){
  if(item.lock?.version!==3)throw Error("Invalid lock");
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(privateKey.iv),additionalData:keys.additionalData},
    keys.key,decode(privateKey.ciphertext)));
  try{
    const key=await crypto.subtle.importKey("pkcs8",raw,rsa,false,["decrypt"]);
    const secret=new Uint8Array(await crypto.subtle.decrypt(rsa,key,decode(item.lock.wrappedKey)));
    try{return await unlockItem(account,{...item,lock:{...item.lock,version:2}},base64(secret))}
    finally{secret.fill(0)}
  }finally{raw.fill(0)}
}

export async function preparePin(account:string,keys:PinKeys,source:Library|Envelope,previous:string){
  // Rewrap the original data key. This also preserves fields inside legacy item locks.
  const migrating="version" in source;
  const salt=migrating?source.salt:base64(random(16));
  const raw=migrating?await stretch(previous,salt,256):random(32);
  const iv=random(12);
  try{
    const vault={account,key:await importKey(raw),salt};
    const data=migrating?await decryptLibrary(vault,source):await migrateFields(vault,source);
    const encrypted=migrating?source:await encryptLibrary(vault,data);
    const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:keys.additionalData},keys.key,raw);
    const wrapped={iv:base64(iv),ciphertext:base64(new Uint8Array(ciphertext))};
    return {vault,data,encrypted,wrapped};
  }finally{raw.fill(0)}
}

export async function unwrapVault(account:string,keys:PinKeys,wrapped:Cipher,salt:string):Promise<VaultKey>{
  const raw=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(wrapped.iv),additionalData:keys.additionalData},
    keys.key,decode(wrapped.ciphertext)));
  try{return {account,key:await importKey(raw),salt}}
  finally{raw.fill(0)}
}
