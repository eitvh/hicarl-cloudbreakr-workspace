"use client";

import {Dialog} from "@base-ui/react/dialog";
import {Clock3,FileText,KeyRound,Link2,RotateCcw,Search,Trash2,X} from "lucide-react";
import {useEffect,useState} from "react";
import {expiresAt} from "./retention";
import type {Entry} from "./collection";

const types={
  note:{Icon:FileText,name:"Note"},
  url:{Icon:Link2,name:"URL"},
  credential:{Icon:KeyRound,name:"Credential"}
};

function remaining(ms:number){
  if(ms<=0)return "Expired";
  if(ms<60000)return "< 1 min left";
  if(ms<3600000)return Math.ceil(ms/60000)+" min left";
  if(ms<86400000)return Math.ceil(ms/3600000)+" hr left";
  const days=Math.ceil(ms/86400000);
  return days+(days===1?" day left":" days left");
}

function BinItem({item,now}:{item:Entry;now:number}){
  const {Icon,name}=types[item.kind];
  const expires=expiresAt(item);
  const date=new Date(expires);
  return <>
    <span className="nb-bin-icon" data-kind={item.kind}><Icon size={18}/></span>
    <div className="nb-bin-info">
      <strong title={item.title}>{item.title}</strong>
      <small>{name}<time dateTime={date.toISOString()} data-urgent={expires-now<=86400000}
        title={"Expires "+date.toLocaleString("en-GB",{dateStyle:"medium",timeStyle:"short"})}>
        <Clock3 size={12}/>{remaining(expires-now)}
      </time></small>
    </div>
  </>;
}

export function RecycleBin({entries,onAction}:{
  entries:Entry[];
  onAction:(entry:Entry,restore:boolean)=>boolean;
}){
  const [query,setQuery]=useState("");
  const [selection,setPending]=useState<Pick<Entry,"kind"|"id">>();
  const pending=entries.find(item=>item.kind===selection?.kind&&item.id===selection.id);
  const [open,setOpen]=useState(false);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{
    if(!open)return;
    const timer=setInterval(()=>setNow(Date.now()),60000);
    return ()=>clearInterval(timer);
  },[open]);
  const [status,setStatus]=useState("");
  const results=entries.filter(entry=>[entry.title,types[entry.kind].name].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())))
    .sort((a,b)=>expiresAt(a)-expiresAt(b));
  function apply(entry:Entry,restore:boolean){
    const success=onAction(entry,restore);
    setStatus(!success?"Unable to update your library.":restore?"Item restored.":"Item removed.");
    setPending(undefined);
  }
  return <Dialog.Root onOpenChange={value=>{setOpen(value);setNow(Date.now())}} onOpenChangeComplete={open=>{
    if(!open){setQuery("");setPending(undefined);setStatus("")}
  }}>
    <Dialog.Trigger className="nb-bin-trigger" aria-label="Recycle bin" title={"Recycle bin ("+entries.length+")"}>
      <Trash2 size={16}/><span>Recycle bin</span>
      <b key={entries.length} data-empty={!entries.length}>{entries.length>99?"99+":entries.length}</b>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm nb-manager nb-bin" data-deleting={!!pending}>
        <Dialog.Close className="nb-dismiss" aria-label="Close recycle bin"><X size={18}/></Dialog.Close>
        {pending?<div className="nb-bin-confirm">
          <div className="nb-bin-warning" aria-hidden="true">
            <svg viewBox="0 0 36 36" width="36" height="36" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 13h20l-1.5 16a3 3 0 0 1-3 2.5h-11a3 3 0 0 1-3-2.5Z" fill="currentColor" fillOpacity=".16"/>
              <path d="M15 18v8m6-8v8"/>
              <g><path d="M6 10h24M13 10V7a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v3"/></g>
            </svg>
          </div>
          <Dialog.Title>Delete permanently?</Dialog.Title>
          <Dialog.Description>Deleting now ends the recovery period. You won’t be able to restore this {pending.kind==="url"?"URL":pending.kind}.</Dialog.Description>
          <div className="nb-bin-target"><BinItem item={pending} now={now}/></div>
          <div className="nb-confirm-actions">
            <button autoFocus onClick={()=>setPending(undefined)}>Cancel</button>
            <button onClick={()=>apply(pending,false)}><Trash2 size={16}/>Delete permanently</button>
          </div>
        </div>:<>
          <div className="nb-bin-heading">
            <span><Trash2 size={22}/></span>
            <div>
              <Dialog.Title>Recycle bin</Dialog.Title>
              <Dialog.Description>Items are permanently deleted after 7 days.</Dialog.Description>
            </div>
          </div>
          {entries.length>0&&<label className="nb-bin-search"><Search size={16}/>
            <input aria-label="Search deleted items" placeholder="Search by title or type" type="search" value={query} onChange={e=>setQuery(e.target.value)}/>
          </label>}
          <div className="nb-bin-list">
            {results.map(item=>{
              return <div key={item.kind+item.id}>
                <BinItem item={item} now={now}/>
                <button className="nb-recover" aria-label={"Restore "+item.title} title="Restore" onClick={()=>apply(item,true)}><RotateCcw size={15}/><span>Restore</span></button>
                <button className="nb-purge" aria-label={"Delete "+item.title+" permanently"} title="Delete permanently" onClick={()=>setPending({kind:item.kind,id:item.id})}><Trash2 size={16}/></button>
              </div>;
            })}
            {!results.length&&<div className="nb-bin-empty">{entries.length?<Search size={24}/>:<Trash2 size={24}/>}
              <p>{entries.length?"No matching items.":"Your recycle bin is empty."}</p>
            </div>}
          </div>
          <p role="status">{status}</p>
        </>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
