"use client";

import {Dialog} from "@base-ui/react/dialog";
import {FileText,KeyRound,Link2,RotateCcw,Search,Trash2,X} from "lucide-react";
import {useState} from "react";
import type {Entry} from "./collection";

const types={
  note:{Icon:FileText,name:"Note"},
  url:{Icon:Link2,name:"URL"},
  credential:{Icon:KeyRound,name:"Credential · Temporary"}
};

export function RecycleBin({entries,onAction}:{
  entries:Entry[];
  onAction:(entry:Entry,restore:boolean)=>boolean;
}){
  const [query,setQuery]=useState("");
  const [pending,setPending]=useState<Entry>();
  const [status,setStatus]=useState("");
  const results=entries.filter(entry=>[entry.title,types[entry.kind].name].some(value=>value.toLowerCase().includes(query.trim().toLowerCase())));
  function apply(entry:Entry,restore:boolean){
    const success=onAction(entry,restore);
    setStatus(!success?"Unable to update browser storage.":restore?"Item restored.":"Item permanently deleted.");
    setPending(undefined);
  }
  return <Dialog.Root onOpenChangeComplete={open=>{
    if(!open){setQuery("");setPending(undefined);setStatus("")}
  }}>
    <Dialog.Trigger className="nb-bin-trigger" aria-label="Recycle bin" title={"Recycle bin ("+entries.length+")"}>
      <Trash2 size={16}/><span>Recycle bin</span>
      <b key={entries.length} data-empty={!entries.length}>{entries.length>99?"99+":entries.length}</b>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm nb-manager nb-bin">
        <Dialog.Close className="nb-dismiss" aria-label="Close recycle bin"><X size={18}/></Dialog.Close>
        <Dialog.Title>{pending?"Delete permanently?":"Recycle bin"}</Dialog.Title>
        <Dialog.Description>{pending?"This cannot be undone.":"Deleted notes, URLs and temporary credential drafts."}</Dialog.Description>
        {pending?<div className="nb-delete-label">
          <strong>{pending.title}</strong>
          <div className="nb-confirm-actions">
            <button onClick={()=>setPending(undefined)}>Cancel</button>
            <button onClick={()=>apply(pending,false)}>Delete permanently</button>
          </div>
        </div>:<>
          {entries.length>0&&<label className="nb-bin-search"><Search size={16}/>
            <input aria-label="Search deleted items" placeholder="Search by title or type" type="search" value={query} onChange={e=>setQuery(e.target.value)}/>
          </label>}
          <div className="nb-label-list">
            {results.map(item=>{
              const {Icon,name}=types[item.kind];
              return <div key={item.kind+item.id}>
                <Icon size={17}/>
                <strong>{item.title}<small>{name}</small></strong>
                <button aria-label={"Restore "+item.title} title="Restore" onClick={()=>apply(item,true)}><RotateCcw size={16}/></button>
                <button aria-label={"Delete "+item.title+" permanently"} title="Delete permanently" onClick={()=>setPending(item)}><Trash2 size={16}/></button>
              </div>;
            })}
            {!results.length&&<p>{entries.length?"No matching items.":"Your recycle bin is empty."}</p>}
          </div>
          <p role="status">{status}</p>
        </>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
