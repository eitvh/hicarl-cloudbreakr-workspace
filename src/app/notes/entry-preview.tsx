"use client";

import {useContext,useEffect,useRef,useState} from "react";
import {Check,Copy,Globe,ExternalLink,Eye,EyeOff} from "lucide-react";
import {NoteText} from "./note-text";
import {LabelToneContext} from "./library-labels";
import type {Bookmark,Entry,Field} from "./collection";

export function CopyValue({name,value}:{name:string;value:string}){
  const [status,setStatus]=useState("");
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  async function copy(){
    try{
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    }catch{setStatus("Copy failed")}
    window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>setStatus(""),1600);
  }
  return <button type="button" className="nb-copy" data-copied={status==="Copied"} title={status||"Copy "+name} disabled={!value} aria-label={"Copy "+name} onClick={copy}>
    {status==="Copied"?<Check/>:<Copy/>}
    <span role="status" className={status==="Copy failed"?"":"sr-only"}>{status}</span>
  </button>;
}

function PreviewField({field}:{field:Field}){
  const [visible,setVisible]=useState(false);
  return <div className="nb-read-row">
    <dt>{field.name}</dt>
    <dd>{field.secret&&!visible?"••••••••":field.value}</dd>
    {field.secret&&<button aria-label={visible?"Hide value":"Reveal value"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>}
    <CopyValue name={field.name} value={field.value}/>
  </div>;
}

export function SiteIcon({entry}:{entry:Bookmark}){
  const [failed,setFailed]=useState("");
  const url=new URL(entry.url);
  if(!entry.favicon||url.protocol!=="https:"||failed===url.origin)return <Globe/>;
  // Fetch only the selected site's icon, without sharing the saved path or document referrer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img width={18} height={18} alt="" loading="lazy" referrerPolicy="no-referrer"
    src={url.origin+"/favicon.ico"} onError={()=>setFailed(url.origin)}/>;
}

export function EntryPreview({entry}:{entry:Entry}){
  const labelTone=useContext(LabelToneContext);
  return <>
    <h2 className="nb-title">{entry.title}</h2>
    {!!entry.labels.length&&<div className="nb-labels">{entry.labels.map(label=><span key={label} data-tone={labelTone(label)}>{label}</span>)}</div>}
    {entry.kind==="note"&&<NoteText key={entry.updated} note={entry}/>}
    {entry.kind==="credential"&&<dl className="nb-read-fields">
      {entry.fields.map(field=><PreviewField key={field.id} field={field}/>)}
    </dl>}
    {entry.kind==="url"&&<div className="nb-site">
      <strong><SiteIcon entry={entry}/>{new URL(entry.url).hostname}</strong>
      {entry.description&&<p>{entry.description}</p>}
      <div className="nb-read-row">
      <a href={entry.url} target="_blank" rel="noopener noreferrer">{entry.url} <ExternalLink/></a>
      <CopyValue name="URL" value={entry.url}/>
      </div>
    </div>}
  </>;
}
