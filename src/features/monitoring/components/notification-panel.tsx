"use client";
import {useEffect,useMemo,useRef,useState} from 'react';
import {Send,ChevronLeft,Bell,CheckCircle2,Pause,Activity,OctagonX,ChevronRight,Maximize2,Minimize2} from 'lucide-react';
import {Sheet,SheetTrigger,SheetContent,SheetTitle,SheetDescription} from '@/components/ui/sheet';
import {flushSync} from 'react-dom';
import {errorText} from '../lib/error-text';

type Run=Record<string,string|number|null>;
const storageKey='pipeline-notifications-read-v1';

function notifications(rows:Run[]){
 const troubled=new Set<string>();
 const items=[];
 for(const run of [...rows].sort((a,b)=>Number(a.attempt_no)-Number(b.attempt_no))){
  const job=JSON.stringify([run.region_key,run.approach,run.job_id]);
  const issue=errorText(run.error_type)||errorText(run.error_message);
  const status=String(run.status);
  let title='';
  if(issue||['failed','interrupted','completed_with_errors'].includes(status)){
   title=status==='failed'?'Attempt failed':status==='interrupted'?'Attempt interrupted':'Processing issue';
   troubled.add(job);
  }else if(status==='completed'&&troubled.delete(job)){
   title='Recovered after retry';
  }else continue;
  const id=JSON.stringify([job,run.attempt_no,title,issue]);
  items.push({run,id,title,time:String(run.finished_at||run.updated_at||run.started_at||'')});
 }
 return items.sort((a,b)=>b.time.localeCompare(a.time));
}

export function NotificationPanel({rows,date,onInspect,loaded,error,telegramGroupUrl}:{telegramGroupUrl:string;rows:Run[];date:(value:unknown)=>string;onInspect:(run:Run)=>void;loaded:boolean;error:string}){
 const items=useMemo(()=>notifications(rows),[rows]);
 const [open,setOpen]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const popup=useRef<HTMLDivElement>(null);
 const pendingAttempt=useRef<Run|null>(null);
 const motion=useRef<Animation|null>(null);
 const [page,setPage]=useState(1);
 function resizePanel(update:()=>void){
  const el=popup.current;
  const before=el?.getBoundingClientRect();
  motion.current?.cancel();
  flushSync(update);
  if(!el||!before||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const after=el.getBoundingClientRect();
  motion.current=el.animate([{transformOrigin:'top left',transform:`translate(${before.x-after.x}px,${before.y-after.y}px) scale(${before.width/after.width},${before.height/after.height})`},{transformOrigin:'top left',transform:'none'}],{duration:360,easing:'cubic-bezier(.22,1,.36,1)'});
 }
 const [read,setRead]=useState<string[]>([]);
 useEffect(()=>{
  try{const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved))setRead(saved.filter(x=>typeof x==='string'));}catch{}
 },[]);
 const [unreadOnly,setUnreadOnly]=useState(false);
 const seen=new Set(read);
 const unreadItems=items.filter(item=>!seen.has(item.id));
 const unread=unreadItems.length;
 const filtered=unreadOnly?unreadItems:items;
 const pageCount=Math.max(1,Math.ceil(filtered.length/5));
 const current=Math.min(page,pageCount);
 const visible=expanded?filtered.slice((current-1)*5,current*5):filtered.slice(0,3);
 function filter(unread:boolean){
  if(unread!==unreadOnly)resizePanel(()=>{setUnreadOnly(unread);setPage(1)});
 }
 function mark(ids:string[]){
  const next=[...new Set([...read,...ids])].slice(-5000);
  setRead(next);
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
 }
 return <Sheet disablePointerDismissal={expanded} open={open} onOpenChange={setOpen} onOpenChangeComplete={value=>{
   if(value)return;
   setExpanded(false);
   const run=pendingAttempt.current;
   pendingAttempt.current=null;
   if(run)onInspect(run);
  }}>
  <SheetTrigger className="notification-bell" aria-label={`Notifications, ${unread} unread`}><Bell size={17}/>{unread>0&&<b>{unread>99?'99+':unread}</b>}</SheetTrigger>
  <SheetContent ref={popup} className="notification-panel" data-expanded={expanded}>
   <header><div className="notification-heading"><SheetTitle>Notifications</SheetTitle>
    <button className="notification-expand" onClick={()=>resizePanel(()=>{setExpanded(!expanded);setPage(1);if(!expanded)setUnreadOnly(false)})}>
     {expanded?<Minimize2 size={14}/>:<Maximize2 size={14}/>} {expanded?'Back to panel':'View all alerts'}
    </button></div><SheetDescription className="sr-only">Pipeline issues and recoveries across regions.</SheetDescription></header>
   {error&&<p role="status">Unable to refresh notifications.</p>}
   {items.length>0&&<div className="notification-tools">
    <div role="group" aria-label="Filter notifications">
     <button aria-pressed={!unreadOnly} onClick={()=>filter(false)}>All</button>
     <button aria-pressed={unreadOnly} onClick={()=>filter(true)}>Unread <b>{unread}</b></button>
    </div>
    <button className="notification-mark" disabled={!unread} onClick={()=>resizePanel(()=>{mark(items.map(i=>i.id));setPage(1)})}>Mark all as read</button>
   </div>}
   <div key={String(unreadOnly)+current} className="notification-feed">{visible.map(({id,title,run,time})=>{
    const isNew=!seen.has(id);
    const recovered=title==='Recovered after retry';
    const Icon=recovered?CheckCircle2:title==='Attempt interrupted'?Pause:title==='Attempt failed'?OctagonX:Activity;
    return <button className="notification-entry" key={id} data-unread={isNew} onClick={()=>{mark([id]);pendingAttempt.current=run;setOpen(false)}}>
     <span className="notification-symbol" data-recovered={recovered}><Icon size={16} aria-hidden="true"/></span>
     <span className="notification-copy"><strong>{title}</strong><span className="capitalize">{run.approach} &middot; {({MY:'Malaysia',HK:'Hong Kong',SG:'Singapore'} as Record<string,string>)[String(run.region_key)]||run.region_key} &middot; Attempt {run.attempt_no}</span><time>{date(time)}</time></span>
     <span className="notification-trailing"><small>{isNew?'Unread':'Read'}</small><ChevronRight size={14}/></span>
    </button>;
   })}{!visible.length&&!error&&<p role="status">{!loaded?'Loading notifications...':unreadOnly?'All caught up.':'No issues or recoveries in recent attempts.'}</p>}</div>
   {expanded&&pageCount>1&&<nav className="notification-pages" aria-label="Alert pages">
    <button aria-label="Previous alert page" disabled={current===1} onClick={()=>resizePanel(()=>setPage(current-1))}><ChevronLeft size={16}/></button>
    <span aria-live="polite">Page {current} of {pageCount}</span>
    <button aria-label="Next alert page" disabled={current===pageCount} onClick={()=>resizePanel(()=>setPage(current+1))}><ChevronRight size={16}/></button>
   </nav>}
   <footer className="shrink-0 border-t pt-3">
    <a href={telegramGroupUrl} target="_blank" rel="noopener noreferrer" className="notification-telegram">
     <Send size={16} aria-hidden="true"/>Open Monitoring Hub in Telegram
    </a>
   </footer>
  </SheetContent>
 </Sheet>;
}
