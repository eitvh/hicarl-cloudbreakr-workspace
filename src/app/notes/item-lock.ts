import type {Entry,ItemLock} from "./collection";

const encoder=new TextEncoder();
export function base64(bytes:Uint8Array){
  let binary="";
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
export function decode(value:string){
  return Uint8Array.from(atob(value),c=>c.charCodeAt(0));
}

export async function derive(passphrase:string,salt:string){
  const material=await crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt:decode(salt),iterations:600000},
    material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}

function parameters(account:string,entry:Entry,iv:string){
  return {name:"AES-GCM",iv:decode(iv),additionalData:encoder.encode(JSON.stringify(["library-v1",account,entry.kind,entry.id]))};
}

export async function lockItem(account:string,entry:Entry,passphrase:string,alias:string,version:1|2=1):Promise<Entry>{
  if(entry.lock||passphrase.trim().length<16)throw Error("Invalid lock");
  const salt=base64(crypto.getRandomValues(new Uint8Array(16)));
  const iv=base64(crypto.getRandomValues(new Uint8Array(12)));
  const key=await derive(passphrase,salt);
  const encrypted=await crypto.subtle.encrypt(parameters(account,entry,iv),key,encoder.encode(JSON.stringify(entry)));
  const lock:ItemLock={version,salt,iv,ciphertext:base64(new Uint8Array(encrypted))};
  // Keep only organizational metadata outside the encrypted payload.
  const {id,created,labels,pinned,favorite,folder}=entry;
  const common={id,created,labels,pinned,favorite,folder,lock,updated:Date.now(),
    title:alias.trim()||"Locked "+(entry.kind==="url"?"URL":entry.kind)};
  if(entry.kind==="note")return {...common,kind:"note",text:""};
  if(entry.kind==="credential")return {...common,kind:"credential",fields:[]};
  return {...common,kind:"url",url:""};
}

export async function unlockItem(account:string,entry:Entry,passphrase:string):Promise<Entry>{
  const lock=entry.lock;
  if(lock?.version!==1&&lock?.version!==2)throw Error("Invalid lock");
  const key=await derive(passphrase,lock.salt);
  const plain=await crypto.subtle.decrypt(parameters(account,entry,lock.iv),key,decode(lock.ciphertext));
  const original:Entry=JSON.parse(new TextDecoder().decode(plain));
  if(original.id!==entry.id||original.kind!==entry.kind||original.lock)throw Error("Invalid item");
  const {labels,pinned,favorite,folder,updated}=entry;
  return {...original,labels,pinned,favorite,folder,updated};
}
