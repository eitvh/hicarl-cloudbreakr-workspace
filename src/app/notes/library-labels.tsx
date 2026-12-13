"use client";

import {Popover} from "@base-ui/react/popover";
import {Dialog} from "@base-ui/react/dialog";
import {Check,ChevronDown,Pencil,Plus,Search,Tag,Tags,Trash2,X} from "lucide-react";
import {createContext,useContext,useRef,useState} from "react";
import {labelTone,tones,type Tone,type Entry} from "./collection";

export const LabelToneContext=createContext<(name:string)=>Tone>(labelTone);
const sections={note:"Notes",credential:"Credentials",url:"URLs"};

export function LabelManager({kind,labels,disabled,update}:{
  kind:Entry["kind"];
  labels:string[];
  disabled:boolean;
  update:(previous:string,next:string,color:Tone)=>boolean;
}){
  const labelTone=useContext(LabelToneContext);
  const [color,setColor]=useState<Tone>("amber");
  const input=useRef<HTMLInputElement>(null);
  const [filter,setFilter]=useState("");
  const matches=labels.filter(label=>label.toLowerCase().includes(filter.trim().toLowerCase()));
  const [name,setName]=useState("");
  const [previous,setPrevious]=useState("");
  const [deleting,setDeleting]=useState("");
  const [error,setError]=useState("");
  function reset(){
    setFilter("");setColor("amber");setName("");setPrevious("");setDeleting("");setError("");
  }
  function apply(from:string,to:string){
    if(!update(from,to,color))return setError("Unable to save labels in this browser.");
    reset();
  }
  function submit(){
    const next=name.trim();
    if(!next||next.includes(","))return setError("Enter one label without commas.");
    if(labels.some(l=>l!==previous&&l.toLowerCase()===next.toLowerCase()))return setError("This label already exists.");
    apply(previous,next);
  }

  return <Dialog.Root onOpenChangeComplete={open=>{if(!open)reset()}}>
    <Dialog.Trigger disabled={disabled} className="nb-manage"><Tag/>Manage labels</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm nb-manager nb-label-panel" initialFocus={input}>
        <Dialog.Close className="nb-dismiss" aria-label="Close"><X size={18}/></Dialog.Close>
        <header>
          <span><Tags size={22} aria-hidden="true"/></span>
          <div>
          <Dialog.Title>Manage labels</Dialog.Title>
        <Dialog.Description>{sections[kind]} only · {kind==="credential"?"Temporary":"Saved in this browser"}</Dialog.Description>
          </div>
        </header>
        {deleting?<div className="nb-delete-label">
          <strong>Delete “{deleting}”?</strong>
          <p>This removes the label from every item in this section. Your entries will stay intact.</p>
          <div className="nb-confirm-actions">
            <button onClick={reset}>Cancel</button>
            <button onClick={()=>apply(deleting,"")}>Delete</button>
          </div>
        </div>:<>
          <div className="nb-label-compose">
          <form onSubmit={e=>{e.preventDefault();submit()}}>
            <label data-tone={color}>
              <Tag size={16} aria-hidden="true"/>
              <input ref={input} aria-label="Label name" value={name} maxLength={32} placeholder={previous?"Rename label":"New label"}
              onChange={e=>{setName(e.target.value);setError("")}}/>
            {previous&&<button type="button" aria-label="Cancel rename" onClick={reset}><X size={16}/></button>}
            </label>
            <button type="submit" disabled={!name.trim()}>{previous?<><Check/>Save</>:<><Plus/>Create</>}</button>
          </form>
          <div className="nb-colors" role="group" aria-label="Label colour">
            {tones.map(tone=><button key={tone} type="button" data-tone={tone} title={tone} aria-label={tone}
              aria-pressed={color===tone} onClick={()=>setColor(tone)}>
              {color===tone&&<Check size={15} strokeWidth={3}/>}
            </button>)}
          </div>
          {error&&<p role="alert">{error}</p>}
          </div>
          <div className="nb-label-heading">
            <strong>Your labels <span>{labels.length}</span></strong>
            {labels.length>0&&<label><Search size={14}/>
              <input type="search" aria-label="Search saved labels" placeholder="Search labels" value={filter} onChange={e=>setFilter(e.target.value)}/>
            </label>}
          </div>
          <div className="nb-label-list">
            {matches.map(l=><div key={l} data-editing={previous===l}>
              <span className="nb-label-chip" data-tone={labelTone(l)} title={l}><Tag size={14}/><strong>{l}</strong></span>
              <button title="Edit label" aria-label={"Rename "+l} onClick={()=>{
                setPrevious(l);setName(l);setColor(labelTone(l));setError("");
                input.current?.focus();input.current?.select();
              }}><Pencil size={15}/></button>
              <button title="Delete label" aria-label={"Delete "+l} onClick={()=>{reset();setDeleting(l)}}><Trash2 size={15}/></button>
            </div>)}
            {labels.length>0&&!matches.length&&<p>No matching labels.</p>}
            {!labels.length&&<p>Create your first label to use it in {sections[kind]}.</p>}
          </div>
          <Dialog.Close className="nb-done">Done</Dialog.Close>
        </>}
        {deleting&&error&&<p role="alert">{error}</p>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function LabelPicker({labels,selected,onChange}:{
  labels:string[];selected:string[];onChange:(names:string[])=>void;
}){
  const labelTone=useContext(LabelToneContext);
  if(labels.length>4)return <div className="nb-labels nb-edit-labels">
    <Tag/><LabelMenu labels={labels} selected={selected} onChange={onChange}/>
    {selected.slice(0,2).map(name=><span key={name} data-tone={labelTone(name)}>{name}</span>)}
    {selected.length>2&&<small>+{selected.length-2} more</small>}
  </div>;
  return <div className="nb-labels nb-edit-labels" role="group" aria-label="Labels">
    <Tag/><small>{labels.length?"Labels":"Create labels in Manage labels first."}</small>
    {labels.map(l=>{
      const matches=(value:string)=>value.toLowerCase()===l.toLowerCase();
      const active=selected.some(matches);
      return <button key={l} data-tone={labelTone(l)} aria-pressed={active}
        onClick={()=>onChange(active?selected.filter(value=>!matches(value)):[...selected,l])}>
        {active&&<Check/>}{l}
      </button>;
    })}
  </div>;
}

export function LabelMenu({labels,selected,onChange,filter=false}:{
  labels:string[];selected:string[];onChange:(names:string[])=>void;filter?:boolean;
}){
  const labelTone=useContext(LabelToneContext);
  const [open,setOpen]=useState(false);
  const [query,setQuery]=useState("");
  const search=useRef<HTMLInputElement>(null);
  const choices=labels.filter(l=>l.toLowerCase().includes(query.trim().toLowerCase()));
  const caption=!filter?"Select labels":selected.length>1?selected.length+" labels":selected[0]||"All labels";

  function choose(name:string){
    const others=selected.filter(l=>l.toLowerCase()!==name.toLowerCase());
    onChange(others.length===selected.length?[...selected,name]:others);
  }

  return <Popover.Root open={open} onOpenChange={next=>{if(next)setQuery("");setOpen(next)}}>
    <Popover.Trigger className="nb-label-trigger" title={selected.length?selected.join(", "):caption} data-active={selected.length>0}>
      <strong>{caption}</strong><ChevronDown/>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Positioner className="nb-label-position" align="start" sideOffset={6}>
        <Popover.Popup className="nb-label-popup" aria-label={filter?"Filter by label":"Select labels"} initialFocus={search}>
          <Popover.Title className="nb-menu-heading">{filter?"Filter by label":"Select labels"}</Popover.Title>
          <label><Search size={16}/><input ref={search} type="search" aria-label="Search labels" placeholder="Search labels" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <div className="nb-label-options">
            {filter&&<button aria-pressed={!selected.length} onClick={()=>{onChange([]);setQuery("")}}>All labels{!selected.length&&<Check size={16}/>}</button>}
            {choices.map(name=>{
              const active=selected.some(l=>l.toLowerCase()===name.toLowerCase());
              return <button key={name} data-tone={labelTone(name)} aria-pressed={active} onClick={()=>choose(name)}>{name}{active&&<Check size={16}/>}</button>;
            })}
            {!choices.length&&<p>No matching labels</p>}
          </div>
          <Popover.Close>Done</Popover.Close>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}
