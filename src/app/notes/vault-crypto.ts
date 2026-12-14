import {base64,decode,derive} from "./item-lock.ts";
import {validLibrary,type Library} from "./library-data.ts";
import type {Cipher,Entry,Field} from "./collection.ts";
import {binItems,cleanLibrary,retentionMs} from "./retention.ts";

export type Envelope=Cipher & {version:2;salt:string};
export type VaultKey={account:string;key:CryptoKey;salt:string};
const encoder=new TextEncoder();
const random=(size:number)=>base64(crypto.getRandomValues(new Uint8Array(size)));

export function isEnvelope(input:unknown):input is Envelope{
  const value=input as Envelope;
  return value?.version===2&&Object.keys(value).length===4&&
    typeof value.salt==="string"&&/^[A-Za-z0-9+/]{22}==$/.test(value.salt)&&
    typeof value.iv==="string"&&/^[A-Za-z0-9+/]{16}$/.test(value.iv)&&
    typeof value.ciphertext==="string"&&value.ciphertext.length>=24&&value.ciphertext.length%4===0&&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value.ciphertext);
}

export async function masterKey(account:string,password:string,salt=random(16)):Promise<VaultKey>{
  if(password.trim().length<16)throw Error("Master password too short");
  return {account,key:await derive(password,salt),salt};
}

function params(account:string,scope:string,iv:string){
  return {name:"AES-GCM",iv:decode(iv),additionalData:encoder.encode(JSON.stringify(["personal-library",2,account,scope]))};
}
async function encrypt(vault:VaultKey,scope:string,data:unknown):Promise<Cipher>{
  const iv=random(12);
  const bytes=await crypto.subtle.encrypt(params(vault.account,scope,iv),vault.key,encoder.encode(JSON.stringify(data)));
  return {iv,ciphertext:base64(new Uint8Array(bytes))};
}
async function decrypt(vault:VaultKey,scope:string,box:Cipher){
  const bytes=await crypto.subtle.decrypt(params(vault.account,scope,box.iv),vault.key,decode(box.ciphertext));
  return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
}

// Field IDs stay stable for duplicates. Vault contents authenticate the enclosing entry.
export async function sealEntry(vault:VaultKey,item:Entry):Promise<Entry>{
  if(item.kind!=="credential"||item.lock)return item;
  const fields=await Promise.all(item.fields.map(async field=>{
    if(field.sealed&&!field.value)return field;
    return {...field,value:"",sealed:await encrypt(vault,"field:"+field.id,field.value)};
  }));
  return {...item,fields};
}
export async function readField(vault:VaultKey,field:Field){
  if(!field.sealed)throw Error("Unprotected field");
  const value=await decrypt(vault,"field:"+field.id,field.sealed);
  if(typeof value!=="string")throw Error("Invalid field");
  return value;
}
export async function migrateFields(vault:VaultKey,data:Library):Promise<Library>{
  const credentials=await Promise.all(data.credentials.map(async c=>{
    const entry=await sealEntry(vault,c);
    if(entry.kind!=="credential")throw Error("Invalid credential");
    return entry;
  }));
  return {...data,credentials};
}
function check(data:unknown):asserts data is Library{
  if(!validLibrary(data)||data.credentials.some(c=>c.fields.some(f=>f.value!==""||!f.sealed||
    typeof f.sealed.ciphertext!=="string"||typeof f.sealed.iv!=="string")))throw Error("Invalid library");
}
export async function encryptLibrary(vault:VaultKey,data:Library):Promise<Envelope>{
  check(data);
  return {version:2,salt:vault.salt,...await encrypt(vault,"library",data)};
}
export async function decryptLibrary(vault:VaultKey,box:Envelope){
  const data=await decrypt(vault,"library",box);
  check(data);
  return data;
}

// Keep the expiry readable for server cleanup and authenticate it with the payload.
export type BinBox=Cipher & {expires:number};
export async function encryptSnapshot(vault:VaultKey,source:Library,now=Date.now()){
  const library=cleanLibrary(source,now);
  check(library);
  const active=(item:Entry)=>item.folder!=="trash";
  const data=await encryptLibrary(vault,{...library,notes:library.notes.filter(active),
    bookmarks:library.bookmarks.filter(active),credentials:library.credentials.filter(active)});
  const bin=await Promise.all(binItems(library).map(async item=>{
    const expires=item.deletedAt!+retentionMs;
    return {expires,...await encrypt(vault,"trash:"+expires,item)};
  }));
  return {data,bin};
}

export async function decryptSnapshot(vault:VaultKey,box:Envelope,bin:BinBox[]=[],now=Date.now()){
  const library=await decryptLibrary(vault,box);
  for(const entry of bin){
    if(entry.expires<=now)continue;
    const item=await decrypt(vault,"trash:"+entry.expires,entry) as Entry;
    if(item.folder!=="trash"||item.deletedAt!==entry.expires-retentionMs)throw Error("Invalid bin item");
    if(item.kind==="note")library.notes.push(item);
    else if(item.kind==="url")library.bookmarks.push(item);
    else library.credentials.push(item);
  }
  check(library);
  return library;
}

// An encrypted, tab-only checkpoint protects unsaved work across an idle lock.
export type Recovery={draft?:Entry;protect:boolean;pending?:Library;revision:string;operation?:string};
export const suspend=(vault:VaultKey,state:Recovery)=>encrypt(vault,"suspended",state);
export const resume=async(vault:VaultKey,box:Cipher)=>await decrypt(vault,"suspended",box) as Recovery;
