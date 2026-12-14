"use client";

import {createContext,useEffect,useState,type FormEvent,type ReactNode} from "react";
import {BookOpen,Check,LoaderCircle,X} from "lucide-react";
import {useRouter} from "next/navigation";
import {PreviousPassword} from "./vault-visual";
import {WorkspaceHeader} from "@/components/layout/workspace-header";
import {loadStatus,openLibrary,PinError,type ItemAccess,type InitialLibrary} from "./library-sync";
import {LibraryLoading} from "./library-loading";
import type {VaultKey} from "./vault-crypto";
import {PinInput} from "./pin-input";

export const VaultContext=createContext<VaultKey|null>(null);
export const ItemAccessContext=createContext<{
  token:string;pins?:ItemAccess;setPins:(pins:ItemAccess)=>void;
}|null>(null);

function LocalCheck({account}:{account:string}){
  const [status,setStatus]=useState("");
  useEffect(()=>{
    if(location.hostname!=="localhost"||location.search!=="?isolation")return;
    let stopped=false;
    let timer=0;
    async function check(){
      const r=await fetch("/api/library",{method:"POST",headers:{"Content-Type":"application/json","X-Library-Account":account},body:JSON.stringify({action:"local-check"})});
      const outcome=(await r.json()).status??"Failed";
      if(stopped)return;
      setStatus(outcome);
      if(outcome.startsWith("Waiting"))timer=window.setTimeout(check,4500);
    }
    void check();
    return ()=>{stopped=true;clearTimeout(timer)};
  },[account]);
  return status?<div className="nb-warning">Live isolation test · {status}</div>:null;
}

type Snapshot=Awaited<ReturnType<typeof loadStatus>>;

export function VaultGate({account,children}:{account:string;children:(initial:InitialLibrary)=>ReactNode}){
  const router=useRouter();
  const [initial,setInitial]=useState<InitialLibrary>();
  const [pins,setPins]=useState<ItemAccess>();
  const [remote,setRemote]=useState<Snapshot>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [retryAt,setRetryAt]=useState(0);
  useEffect(()=>{
    if(!retryAt)return;
    const timer=setTimeout(()=>setRetryAt(0),Math.max(0,retryAt-Date.now()));
    return ()=>clearTimeout(timer);
  },[retryAt]);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    async function load(){
      const status=await loadStatus(account,signal);
      if(signal.aborted)return;
      if(status.mode==="convert"||status.mode==="unlock"){
        setRemote(status);
        setRetryAt(status.retryAt??0);
        return;
      }
      const opened=await openLibrary(account,status,"",signal);
      if(!signal.aborted){setPins(opened.pins);setInitial(opened)}
    }
    load().catch(()=>{if(!signal.aborted)setError("Could not open your library. Check your connection and try again.")});
    return ()=>controller.abort();
  },[account]);

  const password=remote?.mode==="convert";
  async function migrate(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!remote||busy||retryAt)return;
    const form=event.currentTarget;
    const secret=String(new FormData(form).get(password?"previous":"pin")??"");
    setBusy(true);
    setError("");
    try{
      const opened=await openLibrary(account,remote,secret);
      setPins(opened.pins);
      setInitial(opened);
    }catch(reason){
      form.reset();
      if(reason instanceof PinError){
        if(reason.retryAt)setRetryAt(reason.retryAt);
        else setError(reason.message);
      }else setError(reason===409?"Your library changed. Reload to continue.":password?
        "Check your previous password and try again.":"Could not update the library. Reload and try again.");
    }finally{setBusy(false)}
  }
  if(initial)return <VaultContext.Provider value={initial.vault}>
    <ItemAccessContext.Provider value={{token:initial.token,pins,setPins}}>
      {process.env.NODE_ENV==="development"&&<LocalCheck account={account}/>}
      {children(initial)}
    </ItemAccessContext.Provider>
  </VaultContext.Provider>;
  if(!remote&&!error)return <LibraryLoading/>;
  return <>
    <header className="pipeline-header"><WorkspaceHeader section="notes">{null}</WorkspaceHeader></header>
    <section className="nb-master" aria-labelledby="vault-title">
      <div className="vault-layout"><div className="vault-card" data-setup="false" data-error={!!error||!!retryAt}>
        <div className="vault-bar">
          <span><BookOpen size={17}/>Personal library</span>
          <button type="button" onClick={()=>router.push("/monitoring")} disabled={busy} aria-label="Close personal library"><X size={18}/></button>
        </div>
        <div className="vault-controls">
          <h1 id="vault-title">{remote?"Switch to item locks":"Library unavailable"}</h1>
          {remote?<form onSubmit={migrate} aria-busy={busy} onInput={()=>setError("")}>
            <p>Enter your current {password?"password":"PIN"} once. From now on, anyone signed in to your account can open ordinary items. Individually locked items stay protected.</p>
            {password?<PreviousPassword/>:<PinInput disabled={busy||!!retryAt}/>}
            <button className="vault-submit" disabled={busy||!!retryAt}>
              <span>{busy?<><LoaderCircle size={18}/>Updating…</>:<><Check size={18}/>Switch to item locks</>}</span>
            </button>
          </form>:<button className="vault-submit" onClick={()=>location.reload()}>Retry</button>}
          {(error||!!retryAt)&&<p role="alert">{retryAt?"Too many attempts. Try again at "+new Date(retryAt).toLocaleTimeString()+".":error}</p>}
        </div>
      </div></div>
    </section>
  </>;
}
