"use client";

import {useContext,useEffect,useRef,useState} from "react";
import {Check,Copy,Globe,ExternalLink,Eye,EyeOff} from "lucide-react";
import {NoteText} from "./note-text";
import {LabelToneContext} from "./library-labels";
import type {Bookmark,Entry,Field} from "./collection";
import {VaultContext} from "./vault-gate";
import {readField} from "./vault-crypto";

export function CopyValue({name,value,resolve}:{name:string;value:string;resolve?:()=>Promise<string>}){
  const [status,setStatus]=useState("");
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  async function copy(){
    try{
      const text=resolve?await resolve():value;
      if(document.hidden)throw Error();
      await navigator.clipboard.writeText(text);
      setStatus("Copied");
    }catch{setStatus("Copy failed")}
    window.clearTimeout(timer.current);
    timer.current=window.setTimeout(()=>setStatus(""),1600);
  }
  return <button type="button" className="nb-copy" data-copied={status==="Copied"} title={status||"Copy "+name} disabled={!value&&!resolve} aria-label={"Copy "+name} onClick={copy}>
    {status==="Copied"?<Check/>:<Copy/>}
    <span role="status" className={status==="Copy failed"?"":"sr-only"}>{status}</span>
  </button>;
}

export function ProtectedValue({field,edit}:{field:Field;edit?:(value:string)=>void}){
  const vault=useContext(VaultContext);
  const [plain,setPlain]=useState<string>();
  const [error,setError]=useState(false);
  const request=useRef({generation:0});
  useEffect(()=>{
    const token=request.current;
    function hide(){token.generation++;setPlain(undefined)}
    function visibility(){if(document.hidden)hide()}
    const timer=plain!==undefined?setTimeout(hide,30000):undefined;
    document.addEventListener("visibilitychange",visibility);
    return ()=>{token.generation++;clearTimeout(timer);document.removeEventListener("visibilitychange",visibility)};
  },[plain]);
  async function resolve(){
    if(!vault)throw Error();
    const current=request.current.generation;
    const value=await readField(vault,field);
    if(document.hidden||current!==request.current.generation)throw Error();
    return value;
  }
  async function reveal(){
    if(plain!==undefined){setPlain(undefined);return}
    setError(false);
    try{setPlain(await resolve())}catch{setError(true)}
  }
  return <>
    {edit?<input aria-label={field.name} autoComplete="off" spellCheck={false} autoCapitalize="none"
      placeholder="Saved · type to replace" value={plain??""} onChange={e=>edit(e.target.value)}/>:
      <dd>{plain??"••••••••"}</dd>}
    <button type="button" aria-label={plain!==undefined?"Hide value":"Reveal value"} onClick={reveal}>{plain!==undefined?<EyeOff/>:<Eye/>}</button>
    <CopyValue name={field.name} value="" resolve={resolve}/>
    {error&&<small role="alert">Unable to decrypt value.</small>}
  </>;
}

function PreviewField({field}:{field:Field}){
  return <div className="nb-read-row"><dt>{field.name}</dt><ProtectedValue field={field}/></div>;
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
