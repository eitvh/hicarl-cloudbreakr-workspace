'use client';
import {useEffect,useRef,useState} from 'react';
import {ManualDatePicker,ManualHourPicker} from './manual-window-pickers';
import {Menu} from '@base-ui/react/menu';
import {CheckCircle2, ChevronDown, CircleAlert, ListChecks,Pause,Plus} from 'lucide-react';
import Image from 'next/image';
import {Dialog,DialogClose,DialogContent,DialogDescription,DialogTitle,DialogTrigger} from '@/components/ui/dialog';
import {Button} from '@/components/ui/button';
import {Sheet,SheetContent,SheetDescription,SheetTitle} from '@/components/ui/sheet';

type Run = Record<string,string|number|null>;
export function ManualJobForm({region,rows,refresh,onInspect}:{region:string;rows:Run[];refresh:()=>Promise<void>;onInspect:(run:Run)=>void}){
 const [managing,setManaging]=useState(false);
 const [active,setActive]=useState('');
 const [stopping,setStopping]=useState<Record<string,boolean>>({});
 useEffect(()=>{
  try{setStopping(JSON.parse(sessionStorage.getItem('manual-stop-requests')||'{}')||{})}catch{}
 },[]);
 const [created,setCreated]=useState<Run|null>(null);
 const [createError,setCreateError]=useState('');
 const [unconfirmed,setUnconfirmed]=useState(false);
 const [ownershipError,setOwnershipError]=useState(false);
 const [feedback,setFeedback]=useState('');
 const [transferred,setTransferred]=useState<Record<string,number>|null>(null);
 useEffect(()=>{
  if(!managing)return;
  const controller=new AbortController();
  fetch('/api/monitoring/manual-jobs',{cache:'no-store',signal:controller.signal})
   .then(async response=>{if(!response.ok)throw Error();return response.json()})
   .then(value=>{if(!controller.signal.aborted){setTransferred(value);setOwnershipError(false)}})
   .catch(()=>{if(!controller.signal.aborted){setTransferred(null);setOwnershipError(true)}});
  return ()=>controller.abort();
 },[managing,rows]);
 const latest=new Map<string,Run>();
 for(const row of rows){
  if(row.approach!=='manual')continue;
  const key=String(row.job_id);
  if(Number(row.attempt_no)>Number(latest.get(key)?.attempt_no??0))latest.set(key,row);
 }
 // Keep active jobs visible. Once a region is idle, show only its latest
 // attempt if that attempt can still need operator attention.
 const byRegion=new Map<string,Run[]>();
 for(const row of latest.values()){
  const regionKey=String(row.region_key);
  const group=byRegion.get(regionKey)??[];
  group.push(row);
  byRegion.set(regionKey,group);
 }
 const jobs=[...byRegion.values()].flatMap(group=>{
  const running=group.filter(row=>row.status==='running' && !row.finished_at);
  if(running.length)return running;
  const newest=group.reduce((a,b)=>String(a.started_at)>=String(b.started_at)?a:b);
  return ['cancelled','interrupted','failed'].includes(String(newest.status))?[newest]:[];
 });
 const recorded=created ? latest.get(String(created.job_id)) : undefined;
 const [watched,setWatched]=useState<string[]>([]);
 const activeIds=jobs.filter(row=>row.status==='running').map(row=>String(row.job_id));
 if(created&&!recorded)activeIds.push(String(created.job_id));
 const activeKey=JSON.stringify(activeIds);
 useEffect(()=>{
  if(!managing){setWatched([]);return}
  const ids:string[]=JSON.parse(activeKey);
  if(ids.length)setWatched(previous=>[...new Set([...previous,...ids])]);
 },[managing,activeKey]);
 const completed=Array.from(latest.values()).filter(row=>row.status==='completed' &&
  (watched.includes(String(row.job_id)) || created?.job_id===row.job_id));
 const completedKey=JSON.stringify(completed.map(row=>[String(row.job_id),row.attempt_no]));
 const deadlines=useRef(new Map<string,number>());
 const [clock,setClock]=useState(0);
 useEffect(()=>{
  const dates=deadlines.current;
  const attempts=managing ? JSON.parse(completedKey) as [string,number][] : [];
  const now=Date.now();
  const keys=new Set(attempts.map(attempt=>JSON.stringify(attempt)));
  for(const key of dates.keys())if(!keys.has(key))dates.delete(key);
  let next=Infinity;
  const expired:string[]=[];
  for(const attempt of attempts){
   const key=JSON.stringify(attempt);
   const end=dates.get(key)??now+10000;
   dates.set(key,end);
   if(now>=end+350)expired.push(attempt[0]);
   else next=Math.min(next,now<end?end:end+350);
  }
  if(expired.length){
   setWatched(previous=>previous.filter(id=>!expired.includes(id)));
   setCreated(previous=>previous&&expired.includes(String(previous.job_id))?null:previous);
  }
  if(Number.isFinite(next)){
   const timer=setTimeout(()=>setClock(Date.now()),Math.max(1,next-now));
   return ()=>clearTimeout(timer);
  }
 },[managing,completedKey,clock]);
 const displayed=[...completed,...jobs];
 if(created&&!completed.some(row=>row.job_id===created.job_id)){
  const index=displayed.findIndex(row=>row.job_id===created.job_id);
  if(index>=0)displayed.splice(index,1);
  displayed.unshift(recorded??created);
 }
 const needsRefresh=activeIds.length>0;
 useEffect(()=>{
  if(!managing||!needsRefresh)return;
  let cancelled=false;
  let timer:ReturnType<typeof setTimeout>;
  async function poll(){
   try{await refresh()}finally{if(!cancelled)timer=setTimeout(poll,5000)}
  }
  timer=setTimeout(poll,5000);
  return ()=>{cancelled=true;clearTimeout(timer)};
 },[managing,needsRefresh,refresh]);
 async function updateJob(row:Run,aws:boolean){
  const running=row.status==='running';
  if(active)return;
  setActive(String(row.job_id));setFeedback('');
  try{
   const response=await fetch('/api/monitoring/manual-jobs',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:running?'stop':aws?'retry':'resume_from_pc',job_id:row.job_id,attempt_no:Number(row.attempt_no)})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||'Request failed.');
   if(running){
    const key=JSON.stringify([String(row.job_id),Number(row.attempt_no)]);
    const next={...stopping,[key]:true};
    setStopping(next);
    try{sessionStorage.setItem('manual-stop-requests',JSON.stringify(next))}catch{}
   }
   await refresh();
  }catch(error){setFeedback(error instanceof Error?error.message:'Request failed.')}
  finally{setActive('')}
 }
 const manageButton=useRef<HTMLButtonElement>(null);
 const menuButton=useRef<HTMLButtonElement>(null);
 function manageJobs(){
  setFeedback('');setCreateError('');setCreated(null);
  setManaging(true);
  void refresh();
 }
 const [open,setOpen]=useState(false);
 const [location,setLocation]=useState('HK');
 const [fromDate,setFromDate]=useState('');
 const [untilDate,setUntilDate]=useState('');
 const [fromHour,setFromHour]=useState('00');
 const [untilHour,setUntilHour]=useState('00');
 const [limit,setLimit]=useState('2');
 const [busy,setBusy]=useState(false);
 const request=useRef({key:'',id:''});
 function openForm(){
  setLimit('2');
  setLocation(region==='MY'?'MY':'HK');setFromDate('');setUntilDate('');setFromHour('00');setUntilHour('00');setOpen(true);
 }
 const from=fromDate && fromDate+'T'+fromHour+':00';
 const until=untilDate && untilDate+'T'+untilHour+':00';
 return <>
  <div className="manual-job-actions" role="group" aria-label="Manual job controls">
   <button ref={manageButton} type="button" onClick={manageJobs} aria-label="Manage jobs" title="Manage jobs">
    <ListChecks size={17}/><span><span className="job-verb">Manage </span>jobs</span>
   </button>
   <Menu.Root>
    <Menu.Trigger ref={menuButton} aria-label="Manual job options" title="Create manual job">
     <ChevronDown size={15}/>
    </Menu.Trigger>
    <Menu.Portal>
     <Menu.Positioner align="end" sideOffset={7} className="z-50">
      <Menu.Popup className="manual-job-menu">
       <Menu.Item onClick={openForm}><Plus size={17}/>Create manual job</Menu.Item>
      </Menu.Popup>
     </Menu.Positioner>
    </Menu.Portal>
   </Menu.Root>
  </div>
  <Sheet open={managing} onOpenChange={setManaging}><SheetContent finalFocus={manageButton} className="notification-panel manual-job-popup demo-management">
   <header><SheetTitle>Manage manual jobs</SheetTitle><SheetDescription>Current manual jobs by region</SheetDescription></header>
   {created&&<div className="manual-create-result" data-outcome="success" role="status">
    <CheckCircle2 aria-hidden="true" size={21}/><div><strong>Manual job created</strong><p>The worker accepted your request. The new job is highlighted below.</p></div>
   </div>}
   {createError&&<div className="manual-create-result" data-outcome={unconfirmed?'unknown':'failed'} role="alert">
    <CircleAlert aria-hidden="true" size={21}/><div><strong>{unconfirmed?'Job creation unconfirmed':'Manual job was not created'}</strong>
     <p>{createError}</p><Button variant="outline" size="sm" onClick={()=>{setManaging(false);setOpen(true)}}>Review request</Button></div>
   </div>}
   <div className="managed-job-list">
    {displayed.length===0&&<p className="text-sm text-muted-foreground">No running or stopped manual jobs.</p>}
    {displayed.map(row=>{
     const id=String(row.job_id);
     const isStopping=row.status==='running' && stopping[JSON.stringify([id,Number(row.attempt_no)])];
     const aws=/^manual-(HK|MY)-aws-/.test(id) || (transferred?.[id]!==undefined && Number(row.attempt_no)>transferred[id]);
     return <article key={String(row.job_id)} className="managed-job-card" data-created={created?.job_id===id||undefined}
      data-completed={row.status==='completed'||undefined}
      data-leaving={row.status==='completed'&&clock>=(deadlines.current.get(JSON.stringify([id,row.attempt_no]))??Infinity)||undefined}>
      <div className="flex min-w-0 items-center gap-3">
       {(row.region_key==='HK'||row.region_key==='MY')&&<Image src={row.region_key==='HK'?'/brand/hong-kong.svg':'/brand/malaysia.svg'} alt="" width={24} height={17}/>}
       <div className="min-w-0">
        <h3 className="text-sm font-semibold">{row.region_key==='HK'?'Hong Kong':row.region_key==='MY'?'Malaysia':row.region_key}</h3>
        <p className="text-sm text-muted-foreground">{row.attempt_no ? 'Attempt '+row.attempt_no+' · ' : ''} <span className="capitalize">{isStopping?'Stopping':row.status}</span> &middot; {aws?'Dashboard worker':transferred?'Local PC':ownershipError?'Worker ownership unavailable':'Checking worker...'}</p>
        <code className="managed-job-id" title={id}>{id}</code>
       </div>
      </div>
      {(row!==created)&&<div className="managed-job-actions">
       <Button variant="ghost" size="sm" onClick={()=>{setManaging(false);onInspect(row)}}>View details</Button>
       {isStopping?<Button variant="outline" size="sm" disabled>Stopping...</Button>:row.status==='running'?aws&&<Dialog key={id+'-'+row.attempt_no}>
        <DialogTrigger render={<Button variant="outline" size="sm" disabled={!!active}/>}>{active===id?'Sending...':'Interrupt'}</DialogTrigger>
        <DialogContent className="manual-interrupt-dialog" showCloseButton={false}>
         <span className="manual-interrupt-icon" aria-hidden="true"><Pause size={19}/></span>
         <DialogTitle>Interrupt this job?</DialogTitle>
         <DialogDescription>This will request a stop for attempt {row.attempt_no} in {row.region_key==='HK'?'Hong Kong':row.region_key==='MY'?'Malaysia':row.region_key}.</DialogDescription>
         <div className="manual-interrupt-actions">
          <DialogClose render={<Button variant="outline"/>}>Keep running</DialogClose>
          <DialogClose render={<Button variant="destructive" disabled={!!active}/>} onClick={()=>void updateJob(row,true)}>Interrupt job</DialogClose>
         </div>
        </DialogContent>
       </Dialog>:row.status!=='completed'&&(aws||transferred)&&<Button size="sm" disabled={!!active} onClick={()=>void updateJob(row,aws)}>{active===id?'Sending...':aws?'Resume':'Resume on dashboard'}</Button>}
      </div>}
     </article>
    })}
   </div>{feedback&&<p role="status" className="break-words">{feedback}</p>}
  </SheetContent></Sheet>
  <Sheet open={open} onOpenChange={value=>{if(!busy)setOpen(value)}}>
  <SheetContent finalFocus={menuButton} className="notification-panel manual-job-popup">
   <header><SheetTitle>Create manual job</SheetTitle>
   <SheetDescription>Run the selected window on the manual AWS worker.</SheetDescription></header>
   <form className="manual-demo-form" onSubmit={async event=>{
    event.preventDefault();
    if(!from||!until||busy||until<=from)return;
     const payload={location_id:location==='HK'?1:3,from_time:from+':00+08:00',until_time:until+':00+08:00',limit:Number(limit)};
     const key=JSON.stringify(payload);
     if(request.current.key!==key)request.current={key,id:crypto.randomUUID()};
     let confirmedFailure=false;
     setBusy(true);
     try{
      const response=await fetch('/api/monitoring/manual-jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,request_id:request.current.id})});
      const result=await response.json();
      if(!response.ok){
       confirmedFailure=response.status<500||result.outcome==='rejected';
       throw new Error(result.error||'The worker did not confirm the request.');
      }
      if(typeof result.job_id!=='string'||!result.job_id)throw new Error('The worker did not return a job ID. Review and retry with the same settings.');

      setCreated({job_id:result.job_id,region_key:location,approach:'manual',status:result.status||'queued'});
      setCreateError('');setFeedback('');setOpen(false);setManaging(true);void refresh();
      request.current={key:'',id:''};
     }catch(error){
      setUnconfirmed(!confirmedFailure);
      const reason=error instanceof TypeError||error instanceof SyntaxError?'The dashboard did not receive a confirmation. Review and retry with the same settings.':error instanceof Error?error.message:'Could not confirm the start request.';
      setCreated(null);setFeedback('');setCreateError(reason);setOpen(false);setManaging(true);
     }
     finally{setBusy(false)}
   }}>
    <fieldset disabled={busy} className="manual-job-location"><legend>Location</legend>
     {[['HK','Hong Kong'],['MY','Malaysia']].map(([key,name])=><label key={key}>
      <input type="radio" name="manual-job-location" checked={location===key} onChange={()=>setLocation(key)}/>
      <Image src={key==='HK'?'/brand/hong-kong.svg':'/brand/malaysia.svg'} alt="" width={20} height={14}/>
      <span>{name}</span>
     </label>)}
    </fieldset>
    <fieldset disabled={busy} className="manual-job-window"><legend>Post window (UTC+8, end excluded)</legend>
     {(['From','Until'] as const).map(label=><div className="manual-job-date-row" key={label}>
      <label htmlFor={'demo-date-'+label}>{label}</label>
      <ManualDatePicker label={label} value={label==='From'?fromDate:untilDate} min={label==='Until'?fromDate:''} onChange={label==='From'?setFromDate:setUntilDate}/>
      <ManualHourPicker label={label} value={label==='From'?fromHour:untilHour} onChange={label==='From'?setFromHour:setUntilHour}/>
     </div>)}
    </fieldset>
    {from&&until&&until<=from&&<p role="alert">The ending hour must follow the starting hour.</p>}
    <label>Post limit (0 for all)<input type="number" min="0" step="1" required disabled={busy} value={limit} onChange={e=>setLimit(e.target.value)}/></label>
    <Button type="submit" disabled={busy||!from||!until||until<=from}>{busy?'Starting…':'Create manual job'}</Button>
   </form>

  </SheetContent>
 </Sheet></>;
}

