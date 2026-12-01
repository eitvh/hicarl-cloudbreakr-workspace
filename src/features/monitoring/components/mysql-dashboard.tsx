"use client";
import {RunStatus as Status} from './run-status';
import {errorText} from '../lib/error-text';
import {useCallback,useEffect,useState,useRef} from 'react';
import Image from 'next/image';
import {Sheet,SheetContent,SheetTitle,SheetDescription,SheetTrigger} from '@/components/ui/sheet';
import {displayTime,displayZones,startedDay} from '@/features/monitoring/lib/display-time';
import {WorkspaceHeader} from '@/components/layout/workspace-header';
import {DashboardSelect} from '@/components/dashboard-select';
import {processDuration,timestamp} from '../lib/display-time';
import {NotificationPanel} from './notification-panel';
import {ManualJobDemo} from './manual-job-demo';
import {JobSummary} from './job-summary';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Skeleton} from '@/components/ui/skeleton';
import {InfoTip} from '@/components/info-tip';
import {Pagination} from '@/components/table-pagination';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '@/components/ui/table';
import {animatePanelChange} from '@/lib/panel-motion';
import {Database,Layers,ScanText,Send,Clock3,RefreshCw,ShieldCheck,Lock,Activity,ArrowDownToLine,ArrowUpFromLine,Cpu,Settings2,Check} from 'lucide-react';
type Run=Record<string,string|number|null>;
const num=(r:Run,k:string)=>Number(r[k]||0),fmt=(v:number)=>v.toLocaleString(),usd=(v:number)=>'$'+v.toFixed(6);
const countries=[{value:'HK',label:'Hong Kong',icon:'/brand/hong-kong.svg'},{value:'MY',label:'Malaysia',icon:'/brand/malaysia.svg'},{value:'SG',label:'Singapore',icon:'/brand/singapore.svg'}];
function Country({value}:{value:unknown}){const c=countries.find(c=>c.value===value);return <span className="mysql-country">{c&&<Image src={c.icon} alt="" width={20} height={14}/>} {c?.label||String(value||'Unknown country')}</span>}
export function MysqlDashboard({telegramGroupUrl}:{telegramGroupUrl:string}){
 useEffect(()=>{
  const monitor=document.querySelector<HTMLElement>('.mysql-monitor');
  const header=monitor?.querySelector<HTMLElement>('.pipeline-header');
  if(!monitor||!header)return;
  const measure=()=>{const inset=parseFloat(getComputedStyle(header).top)||0;monitor.style.setProperty('--monitor-tabs-top',Math.ceil(header.getBoundingClientRect().height+inset+10)+'px');};
  const observer=new ResizeObserver(measure);observer.observe(header);window.addEventListener('resize',measure);measure();
  return()=>{observer.disconnect();window.removeEventListener('resize',measure);};
 },[]);

 const [hasSelection,setHasSelection]=useState(false);
 const [limited,setLimited]=useState(false);
 const [inspectOpen,setInspectOpen]=useState(false);
 const [applying,setApplying]=useState(false);const applyTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>()=>{if(applyTimer.current)clearTimeout(applyTimer.current)},[]);

 const [startDate,setStartDate]=useState('all'),[draftStartDate,setDraftStartDate]=useState('');
 const [zone,setZone]=useState('Asia/Kuala_Lumpur'),[settingsOpen,setSettingsOpen]=useState(false);
 useEffect(()=>{const id=requestAnimationFrame(()=>{try{const stored=localStorage.getItem('monitor-timezone');const saved=stored==='Asia/Hong_Kong'?'Asia/Kuala_Lumpur':stored;if(displayZones.some(z=>z.value===saved))setZone(saved!);if(stored==='Asia/Hong_Kong')localStorage.setItem('monitor-timezone','Asia/Kuala_Lumpur');}catch{}});return()=>cancelAnimationFrame(id)},[]);
 const date=(v:unknown)=>displayTime(v,zone);const zoneLabel=displayZones.find(z=>z.value===zone)!;
 function changeZone(value:string){setZone(value);setStartDate('all');setDraftStartDate('all');setAttempt('all');setDraftAttempt('all');try{localStorage.setItem('monitor-timezone',value)}catch{}}

 const [rows,setRows]=useState<Run[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[region,setRegion]=useState('MY'),[source,setSource]=useState('lambda'),[job,setJob]=useState(''),[attempt,setAttempt]=useState('all'),[draftJob,setDraftJob]=useState(''),[draftAttempt,setDraftAttempt]=useState(''),[tab,setTab]=useState('overview'),[page,setPage]=useState(1),[inspect,setInspect]=useState<Run|null>(null),[liveOpen,setLiveOpen]=useState(false),[updated,setUpdated]=useState('');
 const [overallJobs,setOverallJobs]=useState<Run[]>([]);
 const [actionRuns,setActionRuns]=useState<Run[]>([]);
 const endpoint=tab==='overview'?`/api/monitoring/mysql?source=${source}&region=${region}`:'/api/monitoring/mysql';
 const requestId=useRef(0);
 const refresh=useCallback(async()=>{const id=++requestId.current;setBusy(true);try{const response=await fetch(endpoint,{cache:'no-store'});const d=await response.json();if(id!==requestId.current)return;if(!response.ok)throw Error(d.error);setRows(d.rows);setOverallJobs(d.jobRows??d.rows);setActionRuns(d.actionRows??d.rows);setLimited(!!d.limited);setUpdated(d.updatedAt);setLoaded(true);setError('');}catch(e){if(id===requestId.current)setError(e instanceof Error?e.message:'Unable to load summaries');}finally{if(id===requestId.current)setBusy(false);}},[endpoint]);
 useEffect(()=>{const id=setTimeout(()=>void refresh(),0);return()=>clearTimeout(id)},[refresh]);
 const [demoRows,setDemoRows]=useState<Run[]>([]);
 const available=[...demoRows,...rows].filter(r=>r.region_key===region&&r.approach===source);const jobs=[...new Set(available.map(r=>String(r.job_id)))];const selected=jobs.includes(job)?job:'';const selectedDraft=jobs.includes(draftJob)?draftJob:'';const all=available.filter(r=>r.job_id===selected);const visible=all.filter(r=>(attempt==='all'||String(r.attempt_no)===attempt)&&(startDate==='all'||startedDay(r.started_at,zone)===startDate));const draftRuns=available.filter(r=>r.job_id===selectedDraft);const startDates=[...new Set(draftRuns.map(r=>startedDay(r.started_at,zone)).filter(Boolean))].sort().reverse();const summaryRows=tab==='overview'?all:visible;const sum=(k:string)=>summaryRows.reduce((s,r)=>s+num(r,k),0);const latest=all[0];const headerAttempt=visible.reduce<Run|undefined>((current,r)=>!current||num(r,'attempt_no')>num(current,'attempt_no')?r:current,undefined);const liveRuns=rows.filter(r=>(r.approach==='manual'||r.approach==='lambda')&&r.status==='running'&&!r.finished_at);
 const [liveKey,setLiveKey]=useState('');
 const runKey=(r:Run)=>JSON.stringify([r.approach,r.region_key,r.job_id,r.attempt_no]);
 const live=liveRuns.find(r=>runKey(r)===liveKey)??liveRuns[0];

 const liveCountry=countries.find(country=>country.value===live?.region_key);
 const interval=liveRuns.some(run=>run.approach==='lambda')?60_000:300_000;
 const [refreshSeconds,setRefreshSeconds]=useState(300);
 useEffect(()=>{


  let deadline=(Math.floor(Date.now()/interval)+1)*interval;
  const tick=()=>{
   const now=Date.now();
   if(now>=deadline){
    deadline=(Math.floor(now/interval)+1)*interval;
    void refresh();
   }
   setRefreshSeconds(Math.max(0,Math.ceil((deadline-now)/1000)));
  };
  tick();
  const ticker=setInterval(tick,1000);
  const onVisible=()=>{if(document.visibilityState==='visible')tick()};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{clearInterval(ticker);document.removeEventListener('visibilitychange',onVisible)};
 },[refresh,interval]);
 function reset(){setHasSelection(false);setStartDate('all');setDraftStartDate('');setJob('');setDraftJob('');setAttempt('all');setDraftAttempt('');setPage(1)}
 function createDemo(locations:string[],from:string,until:string){
  const started=new Date().toISOString();
  const created=locations.map(location=>({job_id:'demo-manual-'+location+'-'+crypto.randomUUID(),attempt_no:1,approach:'manual',region_key:location,source_date_from:from,source_date_until:until,started_at:started,finished_at:null,updated_at:started,status:'running'}));
  setDemoRows(current=>[...created,...current]);
  openDemo(created[0]);
 }
 function openDemo(run:Run){
  const location=String(run.region_key),id=String(run.job_id);
  if(applyTimer.current)clearTimeout(applyTimer.current);
  setApplying(false);setRegion(location);setTab('details');
  setHasSelection(true);setJob(id);setDraftJob(id);setAttempt('all');setDraftAttempt('all');setStartDate('all');setDraftStartDate('all');setPage(1);
 }
 const demoJobs=[...new Map([...demoRows].reverse().map(run=>[run.job_id,run])).values()].reverse();
 const [manageOpen,setManageOpen]=useState(false);
 function changeDemo(demo:Run){
  const now=new Date().toISOString();
  setDemoRows(current=>{
   const latest=current.find(run=>run.job_id===demo.job_id);
   if(latest!==demo)return current;
   if(demo.status==='running')return current.map(run=>run===demo?{...run,status:'interrupted',finished_at:now,updated_at:now}:run);
   return [{...demo,attempt_no:Number(demo.attempt_no)+1,status:'running',started_at:now,updated_at:now,finished_at:null},...current];
  });
  if(demo.job_id===selected){setAttempt('all');setDraftAttempt('all');setStartDate('all');setDraftStartDate('all')}
 }
 const stages=[{label:'Fetch posts',Icon:Database,key:'posts_synced',details:[['Attempts',visible.length]]},{label:'Embeddings',Icon:Layers,key:'embeddings_completed',details:[['Skipped',sum('embeddings_skipped')],['Failed',sum('embeddings_failed')],['Reused',sum('embeddings_reused')]]},{label:'Extraction',Icon:ScanText,key:'extractions_completed',details:[['Attempted',sum('extractions_attempted')],['Failed',sum('extractions_failed')]]},{label:'Published',Icon:Send,key:'posts_published',details:[]}];
 const hasExtraction=all.some(r=>num(r,'extractions_attempted')||num(r,'extraction_api_calls'));const pages=Math.max(1,Math.ceil(visible.length/4));const shownPage=Math.min(page,pages);
 const inspection=(r:Run)=><div className="mysql-inspector-body"><div className="mysql-run-id"><span>Job ID</span><code>{r.job_id}</code></div><div className="mysql-run-meta"><Status value={r.status}/><div className="run-context"><span className="run-context-attempt"><span>Attempt</span><strong>{r.attempt_no}</strong></span><span className="run-context-country"><Country value={r.region_key}/></span><span className="run-context-approach">{String(r.approach).charAt(0).toUpperCase()+String(r.approach).slice(1)}</span></div></div><Tabs key={String(r.job_id)+':'+r.attempt_no} defaultValue="summary" className="run-inspection-tabs"><TabsList aria-label="Run details"><TabsTrigger value="summary">Summary</TabsTrigger><TabsTrigger value="errors">Errors{!!errorText(r.error_type)&&<span className="run-error-dot" aria-label="Recorded error"/>}</TabsTrigger></TabsList><TabsContent value="summary"><section className="run-timeline"><h3>Execution timeline <span>{zoneLabel.offset}</span></h3>{[['Overall','started_at','finished_at'],['Fetch posts','fetch_started_at','fetch_finished_at'],['Embeddings','embedding_started_at','embedding_finished_at'],['Extraction','extraction_started_at','extraction_finished_at']].map(([label,a,b],index)=><div className="run-timeline-row" key={label}><span className="run-timeline-step">{String(index+1).padStart(2,'0')}</span><strong>{label}<small>{processDuration(r[a],r[b])}</small></strong><div><small>Started</small><time>{date(r[a])}</time></div><div><small>Finished</small><time>{r[b]?date(r[b]):r[a]?'Not recorded':'Not started'}</time></div></div>)}</section><div className="run-detail-metrics">{[['Fetched',num(r,'posts_synced')],['Published',num(r,'posts_published')],['Embedding failed',num(r,'embeddings_failed')],['AI estimate',usd(num(r,'embedding_estimated_cost_usd')+num(r,'extraction_estimated_cost_usd'))]].map(([label,value])=><div key={label}><small>{label}</small><strong>{typeof value==='number'?fmt(value):value}</strong></div>)}</div></TabsContent><TabsContent value="errors">{r.error_type?<section className="run-recorded-issue"><div><strong>Recorded pipeline issue</strong><time>{date(r.error_at)}</time></div><span>{errorText(r.error_type)}</span><p>{errorText(r.error_message)||'No error details were recorded.'}</p></section>:<div className="run-errors-empty"><ShieldCheck size={25}/><strong>No error recorded</strong></div>}</TabsContent></Tabs><footer className="run-update-footer"><span className="run-update-icon"><Clock3 size={15}/></span><div><span>Last updated</span><time>{date(r.updated_at)}</time></div><span className="run-update-zone">{zoneLabel.offset}</span></footer></div>;
 return <div className="dash-shell"><div className="dash-workspace mysql-monitor" data-applying={applying}><header className="pipeline-header"><WorkspaceHeader>{live&&<Button variant="ghost" className="activity-indicator live-indicator active" onClick={()=>setLiveOpen(true)}><i/>{liveRuns.length===1?<><span>Running</span><span aria-hidden="true">|</span><span className="capitalize">{live.approach}</span><span aria-hidden="true">|</span>{liveCountry?<Image src={liveCountry.icon} alt={liveCountry.label} title={liveCountry.label} width={20} height={14}/>:live.region_key}</>:liveRuns.length+' runs active'}</Button>}{source==='manual'&&<div className="manual-job-split" role="group" aria-label="Manual job controls"><Sheet open={manageOpen} onOpenChange={setManageOpen}>
 <SheetTrigger render={<Button variant="outline" size="sm" className="rounded-full"/>}>Manage jobs</SheetTrigger>
 <SheetContent className="notification-panel manual-job-popup demo-management">
  <header><SheetTitle>Manage demo jobs</SheetTitle><SheetDescription>{demoJobs.filter(run=>run.status==='running').length} running &middot; Local demo</SheetDescription></header>
  <div className="demo-management-list">{!demoJobs.length&&<p>No demo jobs yet. Choose Create job from the Manage jobs dropdown to start one.</p>} {demoJobs.map(run=><div key={String(run.job_id)} className="demo-job-line" data-selected={run.job_id===selected}>
  <button type="button" className="demo-job-select" aria-pressed={run.job_id===selected} onClick={()=>{openDemo(run);setManageOpen(false)}} title={String(run.job_id)}>
   <Country value={run.region_key}/><small>#{String(run.job_id).slice(-6)}</small>
  </button>
  <div className="demo-attempt-state"><span>Attempt {run.attempt_no}</span><Status value={run.status}/></div>
  <div className="demo-window-value"><small>Post window &middot; {zoneLabel.offset}</small><strong>{new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatRange(new Date(String(run.source_date_from)),new Date(String(run.source_date_until)))}</strong></div>
  <Button variant="outline" size="sm" aria-label={`${run.status==='running'?'Interrupt':'Resume'} ${run.job_id}`} onClick={()=>changeDemo(run)}>{run.status==='running'?'Interrupt':'Resume'}</Button>
 </div>)}
</div>
 </SheetContent></Sheet><ManualJobDemo region={region} onCreate={createDemo}/></div>}<NotificationPanel telegramGroupUrl={telegramGroupUrl} rows={rows} loaded={loaded} error={error} date={date} onInspect={r=>{setInspect(r);setInspectOpen(true)}}/></WorkspaceHeader><section className="dash-heading"><div><div className="title-line"><div className="pipeline-identity"><Image className="instagram-outline" src="/brand/instagram-outline.svg" alt="Instagram" width={36} height={36}/><h1>IG Post Pipeline {source==='manual'?'Manual':'Automation'}</h1></div><div className="pipeline-controls"><div className="pipeline-select"><DashboardSelect label="Pipeline source" value={source} onChange={v=>{setSource(v);reset()}} options={['lambda','manual'].map(value=>({value,label:value.charAt(0).toUpperCase()+value.slice(1)}))}/></div><div className="region-select"><DashboardSelect label="Pipeline region" value={region} onChange={v=>{setRegion(v);reset()}} options={countries.map(c=>({...c,label:c.value==='SG'&&!rows.some(r=>r.region_key==='SG')?'Singapore (soon)':c.label,disabled:c.value==='SG'&&!rows.some(r=>r.region_key==='SG')}))}/></div></div></div></div><div className="last-run"><Clock3 size={16}/>{tab==='overview'?<span>All jobs</span>:headerAttempt?<><div><span>{num(headerAttempt,'attempt_no')>1?'Attempt '+headerAttempt.attempt_no+' started':'Job started'}</span><strong>{date(headerAttempt.started_at)}</strong></div><Status value={headerAttempt.status}/></>:<span className="text-muted-foreground text-xs" role="status">{busy&&!loaded?'Loading job...':error?'Job information unavailable':!hasSelection?'Select a run':'No matching job'}</span>}</div></section></header>
 {tab!=='overview'&&<form className="dash-filters mysql-date-filters" onSubmit={e=>{e.preventDefault();if(applying||!draftStartDate||!selectedDraft||!draftAttempt)return;setApplying(true);applyTimer.current=setTimeout(()=>{setHasSelection(true);setJob(selectedDraft);setStartDate(draftStartDate);setAttempt(draftAttempt);setPage(1);setApplying(false)},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:280)}}><label>Source job<DashboardSelect label="Source job" value={selectedDraft} onChange={v=>{setDraftJob(v);setDraftStartDate('all');setDraftAttempt('all')}} options={[{value:'',label:busy?'Loading jobs...':'Select job',disabled:true},...jobs.map(value=>{const r=available.find(r=>r.job_id===value)!;return {value,label:date(r.source_date_from)+' - '+date(r.source_date_until),description:value,live:available.some(r=>r.job_id===value&&r.status==='running'&&!r.finished_at)}})]}/></label><label><span>Started on <InfoTip text="Start dates for attempts in the selected job. Totals include all work in each matching attempt, even when it continued on later days."/></span><DashboardSelect label="Attempt start date" value={draftStartDate} onChange={v=>{setDraftStartDate(v);setDraftAttempt('all')}} options={[{value:'',label:'Select a job first',disabled:true},...(selectedDraft?[{value:'all',label:'All start dates'},...startDates.map(value=>({value,label:date(value),live:draftRuns.some(r=>startedDay(r.started_at,zone)===value&&r.status==='running'&&!r.finished_at)}))]:[])]}/></label><label>Run attempt<DashboardSelect label="Run attempt" value={draftAttempt} onChange={setDraftAttempt} options={[{value:'',label:'Select a job first',disabled:true},...(selectedDraft?[{value:'all',label:'All attempts'},...draftRuns.filter(r=>draftStartDate==='all'||startedDay(r.started_at,zone)===draftStartDate).map(r=>({value:String(r.attempt_no),label:'Attempt '+r.attempt_no+' | '+String(r.status).replaceAll('_',' '),description:'Started '+date(r.started_at),live:r.status==='running'&&!r.finished_at}))]:[])]}/></label><Button type="submit" disabled={busy||applying||!draftStartDate||!selectedDraft||!draftAttempt}>{applying?<><RefreshCw size={14} className="animate-spin"/>Applying</>:<>Apply filters</>}</Button></form>}
 {error&&<div className="dash-error" role="alert">{error}<Button variant="outline" onClick={refresh}>Retry</Button></div>}
 {!hasSelection&&tab!=='overview'?<section key={source+region} className="monitor-selection-empty pipeline-content-enter"><div className="run-selection-art" aria-hidden="true"><div className="run-art-back"/><div className="run-art-card"><div className="run-art-top"><span>JOB DETAILS</span><span className="run-art-dots"><i/><i/><i/></span></div><svg viewBox="0 0 280 70" fill="none"><path className="run-art-grid" d="M0 20H280M0 45H280M0 69H280"/><path className="run-art-line" d="M0 55H30L44 40L58 48L76 16L96 57L115 32H139L155 12L174 43L195 29L211 35L234 10L255 26H280"/></svg><div className="run-art-stages"><span><Database size={18}/></span><i/><span><Layers size={18}/></span><i/><span><Send size={18}/></span></div></div><div className="run-art-tag"><Clock3 size={14}/><span>Your run details</span></div></div><h2>Choose a run to view</h2><p>Choose a source job, then select all attempts or narrow by start date and attempt. Apply filters to view the results.</p><Button variant="outline" onClick={()=>setTab('overview')}>View overview</Button></section>:<>
 <div className="dashboard-body run-reveal-body"><nav className="side-nav" aria-label="Dashboard sections">{[['overview','Overview'],['details','Job details'],['usage','Usage report'],['cost','Embedding cost'],['extraction','Extraction']].map(([key,label])=><button key={key} type="button" className={tab===key?'selected':''} aria-current={tab===key?'page':undefined} aria-disabled={key==='extraction'&&!hasExtraction} title={key==='extraction'&&!hasExtraction?'No extraction usage for this job':undefined} onClick={()=>{if(key==='extraction'&&!hasExtraction)return;animatePanelChange(()=>setTab(key))}}>{key==='extraction'&&!hasExtraction&&<Lock size={14}/>}<span>{label}</span></button>)}</nav><section key={source+region} className="dash-content pipeline-content-enter" aria-busy={busy||applying}>
 {!loaded&&busy?<div className="dash-skeleton"><Skeleton className="h-8 w-48"/><Skeleton className="h-64 w-full"/></div>:tab==='overview'?<JobSummary overallJobs={demoRows.length?[...demoRows,...overallJobs].sort((a,b)=>timestamp(b.started_at)-timestamp(a.started_at)):overallJobs} actionRuns={[...demoRows,...actionRuns]} chartZone={source==='lambda'?zone:undefined} key={source+region} runs={available} date={date} limited={limited} onInspect={r=>{setInspect(r);setInspectOpen(true)}}/>:!visible.length?<Card className="dash-panel"><h2>No {countries.find(c=>c.value===region)?.label} {source} jobs yet</h2><p>No attempts match these filters. Choose another job, start date or attempt.</p></Card>:tab==='details'?<div className="job-detail-layout">
 <section className="job-report">
  <header><h2>Processing activity <InfoTip text="Cumulative processing events across selected attempts. Retried posts may count again."/></h2><small>{attempt==='all'?'All attempts':'Attempt '+attempt}</small></header>
  <div className="job-stage-list">{stages.map(stage=><div key={stage.key} className="job-stage-row">
   <span className="job-stage-icon"><stage.Icon size={18}/></span>
   <div><h3>{stage.label}</h3><small>{stage.details.length?stage.details.map(([label,value])=><span key={label}>{label} <b>{fmt(Number(value))}</b></span>):'Saved to the live MongoDB database'}</small></div>
   <strong>{fmt(sum(stage.key))}</strong>
  </div>)}</div>
 </section>
 <section className="job-report job-execution">
  <header><h2>API &amp; execution summary <InfoTip text="MySQL records total API calls and token usage across the selected attempts."/></h2></header>
  <dl className="job-api-band">
   <div><dt><Activity size={16}/>Recorded API calls</dt><dd>{fmt(sum('embedding_api_calls')+sum('extraction_api_calls'))}</dd></div>
   <div><dt>Embeddings</dt><dd>{fmt(sum('embedding_api_calls'))}</dd></div>
   <div><dt>Extraction</dt><dd>{fmt(sum('extraction_api_calls'))}</dd></div>
  </dl>
  <dl className="job-execution-list">{[['Attempts',visible.length],['Input tokens',sum('embedding_input_tokens')+sum('extraction_input_tokens')],['Output tokens',sum('embedding_output_tokens')+sum('extraction_output_tokens')]].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{fmt(Number(value))}</dd></div>)}</dl>
  <footer><small>Last recorded activity</small><strong>{date(latest?.updated_at)}</strong><InfoTip text="The latest stored update is not a verified worker heartbeat."/></footer>
 </section></div>:tab==='usage'?<Card className="dash-panel mysql-usage-panel"><h2>Run attempts</h2><div className="dash-table report-table"><Table><TableHeader><TableRow><TableHead>Attempt</TableHead><TableHead>Status</TableHead><TableHead>Started</TableHead><TableHead>Duration</TableHead><TableHead>Published</TableHead><TableHead>AI estimate</TableHead></TableRow></TableHeader><TableBody>{visible.slice((shownPage-1)*4,shownPage*4).map(r=><TableRow key={String(r.attempt_no)} onClick={()=>{setInspect(r);setInspectOpen(true)}} className="cursor-pointer"><TableCell><button className="record-link" onClick={()=>{setInspect(r);setInspectOpen(true)}}>Attempt {r.attempt_no}</button></TableCell><TableCell><Status value={r.status}/></TableCell><TableCell>{date(r.started_at)}</TableCell><TableCell>{processDuration(r.started_at,r.finished_at)}</TableCell><TableCell>{fmt(num(r,'posts_published'))}</TableCell><TableCell>{usd(num(r,'embedding_estimated_cost_usd')+num(r,'extraction_estimated_cost_usd'))}</TableCell></TableRow>)}</TableBody></Table></div><Pagination label="Run attempts" page={shownPage} pages={pages} onPage={setPage}/></Card>:<Card className="dash-panel mysql-cost-panel"><h2>{tab==='cost'?'Embedding':'Extraction'} API cost <InfoTip text="Stored estimates in USD. Unknown charges and AWS costs are excluded."/></h2><div className="embedding-summary">{[['Known estimate',usd(sum((tab==='cost'?'embedding':'extraction')+'_estimated_cost_usd'))],['Unknown-cost calls',fmt(sum((tab==='cost'?'embedding':'extraction')+'_unknown_cost_calls'))],['API calls',fmt(sum((tab==='cost'?'embedding':'extraction')+'_api_calls'))],['Input tokens',fmt(sum((tab==='cost'?'embedding':'extraction')+'_input_tokens'))]].map(([label,value])=><span key={label}>{label}<strong>{value}</strong></span>)}</div><div className="dash-table report-table"><Table><TableHeader><TableRow><TableHead>Attempt</TableHead><TableHead>Input tokens</TableHead><TableHead>Output tokens</TableHead><TableHead>Estimated cost</TableHead></TableRow></TableHeader><TableBody>{visible.slice((shownPage-1)*4,shownPage*4).map(r=>{const k=tab==='cost'?'embedding':'extraction';return <TableRow key={String(r.attempt_no)}><TableCell>Attempt {r.attempt_no}</TableCell><TableCell>{fmt(num(r,k+'_input_tokens'))}</TableCell><TableCell>{fmt(num(r,k+'_output_tokens'))}</TableCell><TableCell>{usd(num(r,k+'_estimated_cost_usd'))}</TableCell></TableRow>})}</TableBody></Table></div><Pagination label="Cost by attempt" page={shownPage} pages={pages} onPage={setPage}/></Card>}
 </section></div></>}<footer className="mysql-original-footer"><div className="mysql-freshness"><span className="mysql-freshness-dot"/><span>Last updated</span><time dateTime={updated||undefined}>{updated?date(updated):'--'}</time><span className="mysql-zone-tag">{zoneLabel.label} | {zoneLabel.offset}</span></div><Button variant="ghost" size="sm" className="mysql-settings-trigger" onClick={()=>setSettingsOpen(true)}><Settings2 size={15}/>Settings</Button></footer>
 <Dialog open={inspectOpen} onOpenChange={setInspectOpen}><DialogContent className="mysql-inspector" onBackdropClick={()=>setInspectOpen(false)}><DialogHeader><DialogTitle>Run investigation</DialogTitle><DialogDescription>Job attempt | Recorded totals and stage timing</DialogDescription></DialogHeader>{inspect&&inspection(inspect)}</DialogContent></Dialog>
 <Dialog open={liveOpen} onOpenChange={setLiveOpen}><DialogContent className="live-dialog mysql-live-dialog live-refined" onBackdropClick={()=>setLiveOpen(false)}><DialogHeader className="live-refined-header"><div className="live-header-art" aria-hidden="true"><svg viewBox="0 0 260 70" fill="none"><path d="M0 45H50L65 45L76 22L87 56L101 35H136L150 14L165 53L180 35H213L225 23L237 43H260"/></svg><span/><span/></div><div className="live-title-row"><span className="live-kicker">PIPELINE ACTIVITY</span><DialogTitle>Live process</DialogTitle></div><div className="live-identity"><span className="live-country"><Country value={live?.region_key||region}/></span><span className="live-approach">{String(live?.approach||source).charAt(0).toUpperCase()+String(live?.approach||source).slice(1)}</span><span className="live-state-badge" data-running={!!live}><i/>{live?'Running':'No active run'}</span></div><DialogDescription className="sr-only">Current processing stages and saved run totals.</DialogDescription></DialogHeader><div className="mysql-live-body">{liveRuns.length>1&&<label>Running attempt<DashboardSelect label="Running attempt" value={runKey(live)} onChange={setLiveKey} options={liveRuns.map(r=>({value:runKey(r),label:[r.approach,countries.find(c=>c.value===r.region_key)?.label||r.region_key,'Attempt '+r.attempt_no].join(' ? '),description:String(r.job_id)}))}/></label>}{live?<><div className="live-stage-list">{[['Fetch posts','fetch','posts_synced'],['Embeddings','embedding','embeddings_completed'],['Extraction','extraction','extractions_completed']].map(([label,k,count],index)=>{const state=live[k+'_finished_at']?'finished':live[k+'_started_at']?'running':'idle';return <section key={k} data-stage-state={state}><span className="live-stage-number">{state==='finished'?<Check size={16}/>:String(index+1).padStart(2,'0')}</span><div className="live-stage-label"><h3>{label}</h3><span>{state==='finished'?'Finished':state==='running'?'In progress':'Not started'}</span></div><div className="live-stage-count"><strong>{fmt(num(live,count))}</strong><span>{k==='fetch'?'posts fetched':'completed'}</span></div></section>})}</div><div className="live-totals-strip">{[['Published',fmt(num(live,'posts_published'))],['Skipped',fmt(num(live,'embeddings_skipped'))],['Failed',fmt(num(live,'embeddings_failed')+num(live,'extractions_failed'))],['AI estimate',usd(num(live,'embedding_estimated_cost_usd')+num(live,'extraction_estimated_cost_usd'))]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><div className="live-updated-row"><span>Attempt {live.attempt_no}</span><div><small>Updated</small><time>{date(live.updated_at)}</time></div></div></>:<div className="live-idle-state"><Check size={22}/><strong>No active run</strong><span>All recorded attempts have stopped or finished.</span></div>}</div><footer className="live-refined-footer"><span className="live-refresh-line"><RefreshCw size={12} className={busy?'animate-spin':''}/>{busy?'Updating...':'Refresh in '+Math.floor(refreshSeconds/60)+':'+String(refreshSeconds%60).padStart(2,'0')}</span><span>{zoneLabel.offset}</span></footer></DialogContent></Dialog>

 <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}><SheetContent side="bottom" className="monitor-settings-sheet editorial-time-settings">
 <div className="editorial-time-header"><SheetTitle>Date &amp; time</SheetTitle><SheetDescription>Choose how times appear.</SheetDescription></div>
 <div className="editorial-time-switch" aria-label="Display timezone">{displayZones.map(z=><button key={z.value} type="button" aria-pressed={zone===z.value} onClick={()=>changeZone(z.value)}>{z.value==='UTC'?<span className="timezone-earth" aria-hidden="true">&#127759;</span>:<span className="editorial-flags"><Image src="/brand/malaysia.svg" width={20} height={14} alt="Malaysia"/><Image src="/brand/hong-kong.svg" width={20} height={14} alt="Hong Kong"/></span>}<span>{z.value==='UTC'?'UTC':'Malaysia & Hong Kong'}</span></button>)}</div>
 <div className="editorial-time-card"><div className="editorial-clock-scene" aria-hidden="true"><div className="editorial-clock-back"/><div className="editorial-clock-face"><div className="time-preview-dial"><div/><i style={{transform:'rotate('+((zone==='UTC'?0:8)*30)+'deg)'}}/><b style={{transform:'rotate(0deg)'}}/><span/></div></div><span className="editorial-clock-stamp">{zone==='UTC'?'+00:00':'+08:00'}</span></div>
 <div className="editorial-time-copy" key={zone}><span>DISPLAY TIMEZONE</span><h3>{zone==='UTC'?'UTC':'Malaysia & Hong Kong'}</h3></div>
 <div className="editorial-time-snapshot"><span>Last updated</span><strong key={zone}>{date(updated)}</strong><span className="editorial-offset">{zone==='UTC'?'UTC':'UTC+8'}</span></div></div>
 <Button className="editorial-time-done" onClick={()=>setSettingsOpen(false)}>Done <Check size={15}/></Button>
 </SheetContent></Sheet>
 </div></div>;
}
