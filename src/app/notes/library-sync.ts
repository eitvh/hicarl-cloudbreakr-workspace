import {useCallback,useEffect,useRef,useState} from "react";
import {unlockItem} from "./item-lock";
import {readNoteCollection,readUrlCollection,type Entry,type Cipher} from "./collection";
import type {Library} from "./library-data";
import {decryptLibrary,decryptSnapshot,encryptSnapshot,type BinBox,type Envelope,type VaultKey} from "./vault-crypto";
import {pinKeys,accountVault,createAccountVault,createItemKeys,openItem,unwrapAccessKey} from "./pin-crypto";

export type Mode="convert"|"unlock";
type Snapshot={mode:"ready";accessKey:string;token:string;data:Envelope;bin?:BinBox[];revision:string;pinSalt?:string;publicKey?:string}|{revision:string|null;data:Library|Envelope|null;mode:Mode|"setup";pinSalt:string;retryAt?:number};
type Opened={revision:string;data:Envelope;wrapped:Cipher;token:string};
type Write={operation:string;expected:string|null;data:Envelope;bin:BinBox[]};
export class PinError extends Error{
  retryAt:number;
  constructor(remaining?:number,retryAt=0){
    super(retryAt?"Too many attempts.":remaining?"Incorrect PIN. Attempts left "+remaining+".":"Access denied. Check your session.");
    this.retryAt=retryAt;
  }
}
async function request<T>(account:string,body:object,signal?:AbortSignal):Promise<T>{
  const response=await fetch("/api/library",{
    method:"POST",cache:"no-store",signal,
    headers:{"Content-Type":"application/json","X-Library-Account":account},
    body:JSON.stringify(body)
  });
  if(response.status===403||response.status===429){
    const error=await response.json();
    throw new PinError(error.remaining,error.retryAt);
  }
  if(!response.ok)throw response.status;
  return await response.json() as T;
}
export function loadStatus(account:string,signal?:AbortSignal){
  return request<Snapshot>(account,{action:"load"},signal);
}

function browserLibrary(account:string){
  const keys=["workspace-notes:","workspace-notes:v2:","workspace-urls:"].map(prefix=>prefix+account);
  const originals=keys.map(key=>localStorage.getItem(key));
  const notes=readNoteCollection(localStorage,account);
  const urls=readUrlCollection(localStorage,account);
  const data:Library={
    notes:notes.entries,bookmarks:urls.entries,credentials:[],templates:[],
    catalog:{note:notes.labels,url:urls.labels,credential:[]},
    colors:{note:notes.colors,url:urls.colors,credential:{}}
  };
  return {data,clear:()=>keys.forEach((key,i)=>{
    if(i===0&&originals[1]!==null)return;
    if(originals[i]!==null&&localStorage.getItem(key)===originals[i])localStorage.removeItem(key);
  })};
}

export type ItemAccess={publicKey:string;pinSalt:string};
export type InitialLibrary={revision:string;data:Library;vault:VaultKey;token:string;pins?:ItemAccess};

export async function enrollPin(account:string,token:string,pin:string){
  const keys=await pinKeys(account,pin);
  const pair=await createItemKeys(keys);
  await request(account,{action:"enroll",token,proof:keys.proof,pinSalt:keys.salt,...pair});
  return {pinSalt:keys.salt,publicKey:pair.publicKey};
}

export async function unlockWithPin(account:string,item:Entry,pin:string,pinSalt:string){
  const keys=await pinKeys(account,pin,pinSalt);
  const {itemFactor,privateKey}=await request<{itemFactor:string;privateKey:Cipher}>(account,{action:"confirm",proof:keys.proof});
  return item.lock?.version===3?openItem(account,item,keys,privateKey):unlockItem(account,item,keys.itemSecret+itemFactor);
}

export async function openLibrary(account:string,remote:Snapshot,secret="",signal?:AbortSignal):Promise<InitialLibrary>{
  if(remote.mode==="ready"){
    const vault=await accountVault(account,remote.accessKey,remote.data.salt);
    const data=await decryptSnapshot(vault,remote.data,remote.bin);
    const pins=remote.publicKey&&remote.pinSalt?{publicKey:remote.publicKey,pinSalt:remote.pinSalt}:undefined;
    return {vault,data,revision:remote.revision,token:remote.token,pins};
  }
  if(remote.mode==="unlock"){
    const keys=await pinKeys(account,secret,remote.pinSalt);
    const opened=await request<Opened>(account,{action:"unlock",proof:keys.proof});
    const accessKey=await unwrapAccessKey(keys,opened.wrapped);
    const vault=await accountVault(account,accessKey,opened.data.salt);
    const data=await decryptLibrary(vault,opened.data);
    const pair=await createItemKeys(keys);
    const {token}=await request<{token:string}>(account,{action:"migrate",token:opened.token,expected:opened.revision,
      accessKey,proof:keys.proof,pinSalt:keys.salt,...pair});
    return {vault,data,revision:opened.revision,token,pins:{pinSalt:keys.salt,publicKey:pair.publicKey}};
  }
  const legacy=remote.data?undefined:browserLibrary(account);
  const {data,vault,encrypted,accessKey}=await createAccountVault(account,remote.data??legacy!.data,secret);
  const operation=crypto.randomUUID();
  const saved=await request<{token:string}>(account,{action:"initialize",operation,expected:remote.revision,
    accessKey,data:encrypted},signal);
  legacy?.clear();
  return {vault,data,revision:operation,token:saved.token};
}

export function useLibrarySync(initial:InitialLibrary,data:Library){
  const {vault,revision,token}=initial;
  const queue=useRef({revision,latest:initial.data,saved:initial.data,
    pending:null as (Write & {source:Library})|null,running:false});
  const [status,setStatus]=useState<"saved"|"saving"|"error"|"conflict">("saved");
  const sync=useCallback(async ()=>{
    const q=queue.current;
    if(q.running||q.latest===q.saved)return;
    q.running=true;
    setStatus("saving");
    try{
      while(q.latest!==q.saved){
        const next=q.latest;
        q.pending??={operation:crypto.randomUUID(),expected:q.revision,...await encryptSnapshot(vault,next),source:next};
        const {operation,expected,data:encrypted,bin}=q.pending;
        await request(vault.account,{action:"save",token,operation,expected,data:encrypted,bin});
        q.revision=q.pending.operation;
        q.saved=q.pending.source;
        q.pending=null;
      }
      setStatus("saved");
    }catch(error){
      setStatus(error===409?"conflict":"error");
    }finally{q.running=false}
  },[vault,token]);
  useEffect(()=>{
    queue.current.latest=data;
    if(!queue.current.pending)void sync();
  },[data,sync]);
  return {status,retry:sync};
}
