"use client";
import './live-process.css';
import {RunStatus as Status} from './run-status';
import {errorText} from '../lib/error-text';
import {useCallback,useEffect,useState,useRef} from 'react';
import Image from 'next/image';
import {Sheet,SheetContent,SheetTitle,SheetDescription} from '@/components/ui/sheet';
import {displayTime,displayZones,startedDay} from '@/features/monitoring/lib/display-time';
import {Ribbons} from '@/components/layout/ribbons';
import {WorkspaceHeader} from '@/components/layout/workspace-header';
import {DashboardSelect} from '@/components/dashboard-select';
import {processDuration,timestamp} from '../lib/display-time';
import {NotificationPanel} from './notification-panel';
import {useFullAccess} from '@/components/layout/workspace-shell';
import {ManualJobForm} from './manual-job-form';
import {approachOptions, jobOptions, startOptions, attemptOptions} from '../lib/run-filter-options';
import {RunComparison} from './run-comparison';
import {JobSummary} from './job-summary';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Skeleton} from '@/components/ui/skeleton';
import {InfoTip} from '@/components/info-tip';
import {Pagination} from '@/components/table-pagination';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from '@/components/ui/dialog';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Table,TableHeader,TableBody,TableRow,TableHead,TableCell} from '@/components/ui/table';
import {animatePanelChange} from '@/lib/panel-motion';
import {Database,Layers,ScanText,Send,Clock3,RefreshCw,ShieldCheck,Lock,Activity,Settings2,Check,SkipForward,CircleAlert,Sparkles} from 'lucide-react';
type Run=Record<string,string|number|null>;
function liveStageState(run: Run, stage: string, counter: string) {
 const started = run[stage + '_started_at'];
 const lastFinish = run[stage + '_finished_at'];
 if (stage === 'fetch' && Number(run.source_done) === 1) return 'finished';
 if (run.status === 'running') {
  if (started || lastFinish || num(run, counter) > 0) return 'running';
  return 'idle';
 }
 if (lastFinish) return 'finished';
 return started || num(run, counter) > 0 ? 'reported' : 'idle';
}
const num=(r:Run,k:string)=>Number(r[k]||0),fmt=(v:number)=>v.toLocaleString(),usd=(v:number)=>'$'+v.toFixed(6);
const countries=[{value:'HK',label:'Hong Kong',icon:'/brand/hong-kong.svg'},{value:'MY',label:'Malaysia',icon:'/brand/malaysia.svg'},{value:'SG',label:'Singapore',icon:'/brand/singapore.svg'}];
function Country({value}:{value:unknown}){const c=countries.find(c=>c.value===value);return <span className="mysql-country">{c&&<Image src={c.icon} alt="" width={20} height={14}/>} {c?.label||String(value||'Unknown country')}</span>}
export function MysqlDashboard({telegramGroupUrl}:{telegramGroupUrl:string}){
 const fullAccess=useFullAccess();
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

 const [rows,setRows]=useState<Run[]>([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[loaded,setLoaded]=useState(false),[region,setRegion]=useState('MY'),[source,setSource]=useState('lambda'),[job,setJob]=useState(''),[attempt,setAttempt]=useState('all'),[draftJob,setDraftJob]=useState(''),[draftAttempt,setDraftAttempt]=useState(''),[tab,setTab]=useState('details'),[page,setPage]=useState(1),[inspect,setInspect]=useState<Run|null>(null),[liveOpen,setLiveOpen]=useState(false),[updated,setUpdated]=useState('');
 const [overallJobs,setOverallJobs]=useState<Run[]>([]);
 const [actionRuns,setActionRuns]=useState<Run[]>([]);
 const [loadedEndpoint,setLoadedEndpoint]=useState('');
 const endpoint=tab==='comparison'?'/api/monitoring/mysql?view=comparison':tab==='overview'?`/api/monitoring/mysql?source=${source}&region=${region}`:'/api/monitoring/mysql';
 const requestId=useRef(0);
 const refresh=useCallback(async()=>{const id=++requestId.current;setBusy(true);try{const response=await fetch(endpoint,{cache:'no-store'});const d=await response.json();if(id!==requestId.current)return;if(!response.ok)throw Error(d.error);setLoadedEndpoint(endpoint);setRows(d.rows);setOverallJobs(d.jobRows??d.rows);setActionRuns(d.actionRows??d.rows);setLimited(!!d.limited);setUpdated(d.updatedAt);setLoaded(true);setError('');}catch(e){if(id===requestId.current)setError(e instanceof Error?e.message:'Unable to load summaries');}finally{if(id===requestId.current)setBusy(false);}},[endpoint]);
 useEffect(()=>{const id=setTimeout(()=>void refresh(),0);return()=>clearTimeout(id)},[refresh]);
 const [windows,setWindows]=useState<Record<string,[number,number]>>({});
 const manualJobIds=(source==='manual'||tab==='comparison')
   ? JSON.stringify([...new Set(rows.filter(r=>r.approach==='manual').map(r=>String(r.job_id)))].sort()) : '[]';
 useEffect(()=>{
   if(manualJobIds==='[]')return;
   const controller=new AbortController();
   async function loadWindows(){
     try {
       const response=await fetch('/api/monitoring/manual-jobs?sourceWindows=1',{signal:controller.signal});
       if(response.ok){
         const result=await response.json();
         if(!controller.signal.aborted)setWindows(result);
       }
     } catch { /* MySQL still supplies the covered dates when the worker is unavailable. */ }
   }
   void loadWindows();
   return ()=>controller.abort();
 },[manualJobIds]);
 const windowRows=rows.map(run=>{
   const bounds=run.approach==='manual'?windows[String(run.job_id)]:undefined;
   return bounds?{...run,source_from_epoch:bounds[0],source_until_epoch:bounds[1]}:run;
 });
 const available=windowRows.filter(r=>r.region_key===region&&r.approach===source);const jobs=[...new Set(available.map(r=>String(r.job_id)))];const selected=jobs.includes(job)?job:'';const selectedDraft=jobs.includes(draftJob)?draftJob:'';const all=available.filter(r=>r.job_id===selected);const visible=all.filter(r=>(attempt==='all'||String(r.attempt_no)===attempt)&&(startDate==='all'||startedDay(r.started_at,zone)===startDate));const draftRuns=available.filter(r=>r.job_id===selectedDraft);const summaryRows=tab==='overview'?all:visible;const sum=(k:string)=>summaryRows.reduce((s,r)=>s+num(r,k),0);const latest=all[0];const headerAttempt=visible.reduce<Run|undefined>((current,r)=>!current||num(r,'attempt_no')>num(current,'attempt_no')?r:current,undefined);const liveRuns=rows.filter(r=>(r.approach==='manual'||r.approach==='lambda')&&r.status==='running'&&!r.finished_at);
 const [liveKey,setLiveKey]=useState('');
 const countryOptions=countries.map(c=>({...c,label:c.value==='SG'&&!rows.some(r=>r.region_key==='SG')?'Singapore (soon)':c.label,disabled:c.value==='SG'&&!rows.some(r=>r.region_key==='SG')}));
 const runKey=(r:Run)=>JSON.stringify([r.approach,r.region_key,r.job_id,r.attempt_no]);
 const live=liveRuns.find(r=>runKey(r)===liveKey)??liveRuns[0];

 const liveCountry=countries.find(country=>country.value===live?.region_key);
 const interval=liveOpen && live ? 60_000 : liveRuns.some(run=>run.approach==='lambda')?60_000:300_000;
 const savedAt=liveOpen && live ? timestamp(live.updated_at) : NaN;
 const [refreshSeconds,setRefreshSeconds]=useState(0);
 const clockJob=liveOpen && live?.approach==='manual'?String(live.job_id):'';
 const clockAttempt=clockJob?Number(live?.attempt_no):0;
 const clockKey=JSON.stringify([clockJob,clockAttempt]);
 const [workerClock,setWorkerClock]=useState<{key:string;deadline:number|null;error:boolean}|null>(null);
 const [workerNow,setWorkerNow]=useState(0);
 useEffect(()=>{
  if(!clockJob)return;
  const controller=new AbortController();
  let timer:ReturnType<typeof setTimeout>;
  async function sync(refreshSummary:boolean){
   if(refreshSummary)void refresh();
   let delay=60000;
   try{
    const params=new URLSearchParams({clockJob,attempt:String(clockAttempt)});
    const response=await fetch('/api/monitoring/manual-jobs?'+params,{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error();
    const clock=await response.json();
    if(controller.signal.aborted)return;
    const remaining=clock.summary_due===null?null:Math.max(0,Date.parse(clock.summary_due)-Date.parse(clock.observed_at));
    const now=performance.now();
    setWorkerNow(now);
    setWorkerClock({key:clockKey,deadline:remaining===null?null:now+remaining,error:false});
    if(remaining!==null)delay=Math.max(5000,remaining);
   }catch{
    if(controller.signal.aborted)return;
    setWorkerClock({key:clockKey,deadline:null,error:true});
   }
   if(!controller.signal.aborted)timer=setTimeout(()=>void sync(true),delay);
  }
  void sync(false);
  const tick=setInterval(()=>setWorkerNow(performance.now()),1000);
  return ()=>{controller.abort();clearTimeout(timer);clearInterval(tick)};
 },[clockJob,clockAttempt,clockKey,refresh]);
 const schedule=workerClock?.key===clockKey?workerClock:null;
 const workerSeconds=Math.max(0,Math.ceil(((schedule?.deadline??0)-workerNow)/1000));
 const clockLabel=!schedule?'Checking worker schedule...':schedule.error?'Worker schedule unavailable':
  schedule.deadline===null?'No worker update scheduled':workerSeconds===0?'Worker update due':
  'Next worker update in '+Math.floor(workerSeconds/60)+':'+String(workerSeconds%60).padStart(2,'0');

 useEffect(()=>{
  if(clockJob)return;
  const anchor=Number.isFinite(savedAt)?savedAt:0;
  const nextCheck=(now:number)=>anchor+(Math.max(0,Math.floor((now-anchor)/interval))+1)*interval;
  let deadline:number|undefined;
  const tick=()=>{
   const now=Date.now();
   if(deadline===undefined)deadline=nextCheck(now);
   else if(now>=deadline){
    deadline=nextCheck(now);
    void refresh();
   }
   setRefreshSeconds(Math.ceil((deadline-now)/1000));
  };
  tick();
  const ticker=setInterval(tick,1000);
  const onVisible=()=>{if(document.visibilityState==='visible')tick()};
  document.addEventListener('visibilitychange',onVisible);
  return()=>{clearInterval(ticker);document.removeEventListener('visibilitychange',onVisible)};
 },[refresh,interval,savedAt,clockJob]);
 function reset(){setHasSelection(false);setStartDate('all');setDraftStartDate('');setJob('');setDraftJob('');setAttempt('all');setDraftAttempt('');setPage(1)}
 const stages=[{label:'Fetch posts',Icon:Database,key:'posts_synced',details:[['Attempts',visible.length]]},{label:'Embeddings',Icon:Layers,key:'embeddings_completed',details:[['Skipped',sum('embeddings_skipped')],['Failed',sum('embeddings_failed')],['Reused',sum('embeddings_reused')]]},{label:'Extraction',Icon:ScanText,key:'extractions_completed',details:[['Attempted',sum('extractions_attempted')],['Failed',sum('extractions_failed')]]},{label:'Published',Icon:Send,key:'posts_published',details:[]}];
 const hasExtraction=all.some(r=>num(r,'extractions_attempted')||num(r,'extraction_api_calls'));const pages=Math.max(1,Math.ceil(visible.length/4));const shownPage=Math.min(page,pages);
 const inspection=(r:Run)=><div className="mysql-inspector-body"><div className="mysql-run-id"><span>Job ID</span><code>{r.job_id}</code></div><div className="mysql-run-meta"><Status value={r.status}/><div className="run-context"><span className="run-context-attempt"><span>Attempt</span><strong>{r.attempt_no}</strong></span><span className="run-context-country"><Country value={r.region_key}/></span><span className="run-context-approach">{String(r.approach).charAt(0).toUpperCase()+String(r.approach).slice(1)}</span></div></div><Tabs key={String(r.job_id)+':'+r.attempt_no} defaultValue="summary" className="run-inspection-tabs"><TabsList aria-label="Run details"><TabsTrigger value="summary">Summary</TabsTrigger><TabsTrigger value="errors">Errors{!!errorText(r.error_type)&&<span className="run-error-dot" aria-label="Recorded error"/>}</TabsTrigger></TabsList><TabsContent value="summary"><section className="run-timeline"><h3>Execution timeline <span>{zoneLabel.offset}</span></h3>{[['Overall','started_at','finished_at'],['Fetch posts','fetch_started_at','fetch_finished_at'],['Embeddings','embedding_started_at','embedding_finished_at'],['Extraction','extraction_started_at','extraction_finished_at']].map(([label,a,b],index)=><div className="run-timeline-row" key={label}><span className="run-timeline-step">{String(index+1).padStart(2,'0')}</span><strong>{label}<small>{processDuration(r[a],r[b])}</small></strong><div><small>Started</small><time>{date(r[a])}</time></div><div><small>Finished</small><time>{r[b]?date(r[b]):r[a]?'Not recorded':'Not started'}</time></div></div>)}</section><div className="run-detail-metrics">{[['Fetched',num(r,'posts_synced')],['Published',num(r,'posts_published')],['Embedding failed',num(r,'embeddings_failed')],['AI estimate',usd(num(r,'embedding_estimated_cost_usd')+num(r,'extraction_estimated_cost_usd'))]].map(([label,value])=><div key={label}><small>{label}</small><strong>{typeof value==='number'?fmt(value):value}</strong></div>)}</div></TabsContent><TabsContent value="errors">{r.error_type?<section className="run-recorded-issue"><div><strong>Recorded pipeline issue</strong><time>{date(r.error_at)}</time></div><span>{errorText(r.error_type)}</span><p>{errorText(r.error_message)||'No error details were recorded.'}</p></section>:<div className="run-errors-empty"><ShieldCheck size={25}/><strong>No error recorded</strong></div>}</TabsContent></Tabs><footer className="run-update-footer"><span className="run-update-icon"><Clock3 size={15}/></span><div><span>Last updated</span><time>{date(r.updated_at)}</time></div><span className="run-update-zone">{zoneLabel.offset}</span></footer></div>;
 return <div className="dash-shell"><div className="dash-workspace mysql-monitor" data-applying={applying}><header className="pipeline-header"><WorkspaceHeader section="monitoring">{live&&<Button variant="ghost" className="activity-indicator live-indicator active" onClick={()=>{setLiveOpen(true);void refresh()}}><i/>{liveRuns.length===1?<><span>Running</span><span aria-hidden="true">|</span><span className="capitalize">{live.approach}</span><span aria-hidden="true">|</span>{liveCountry?<Image src={liveCountry.icon} alt={liveCountry.label} title={liveCountry.label} width={20} height={14}/>:live.region_key}</>:liveRuns.length+' runs active'}</Button>}<NotificationPanel telegramGroupUrl={telegramGroupUrl} rows={rows} loaded={loaded} error={error} date={date} onInspect={r=>{setInspect(r);setInspectOpen(true)}}/>
  </WorkspaceHeader><section className="dash-heading"><div><div className="title-line"><div className="pipeline-identity"><Image className="instagram-outline" src="/brand/instagram-outline.svg" alt="" width={36} height={36}/><h1>Instagram Post Monitoring</h1></div><div className="pipeline-controls"><div className="pipeline-select"><DashboardSelect label="Pipeline source" value={source} onChange={v=>{setSource(v);reset()}} options={approachOptions}/></div><div className="region-select"><DashboardSelect label="Pipeline region" value={region} onChange={v=>{setRegion(v);reset()}} options={countryOptions}/></div></div></div></div>
   <div className="monitor-job-controls">
   {fullAccess && <ManualJobForm region={region} rows={rows} refresh={refresh} onInspect={run=>{setInspect(run);setInspectOpen(true)}}/>}
   {tab!=='overview' && (tab==='comparison'||hasSelection) && (
    <div className="last-run">
     <Clock3 size={16}/>
     {tab==='comparison'?<span>Job comparison</span>:headerAttempt?<>
      <div><span>{num(headerAttempt,'attempt_no')>1?'Attempt '+headerAttempt.attempt_no+' started':'Job started'}</span>
       <strong>{date(headerAttempt.started_at)}</strong></div>
      <Status value={headerAttempt.status}/>
     </>:<span className="text-muted-foreground text-xs" role="status">
      {busy&&!loaded?'Loading job...':error?'Job information unavailable':'No matching job'}
     </span>}
    </div>
   )}
   </div>
  </section></header>
 {tab!=='overview'&&tab!=='comparison'&&<form key={source+":"+region} className="dash-filters mysql-date-filters" onSubmit={e=>{e.preventDefault();if(applying||!draftStartDate||!selectedDraft||!draftAttempt)return;setApplying(true);applyTimer.current=setTimeout(()=>{setHasSelection(true);setJob(selectedDraft);setStartDate(draftStartDate);setAttempt(draftAttempt);setPage(1);setApplying(false)},window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:280)}}><label>Source job<DashboardSelect runFilter label="Source job" value={selectedDraft} onChange={v=>{setDraftJob(v);setDraftStartDate('all');setDraftAttempt('all')}} options={jobOptions(available,zone,busy)}/></label><label><span>Started on <InfoTip text="Start dates for attempts in the selected job. Totals include all work in each matching attempt, even when it continued on later days."/></span><DashboardSelect runFilter label="Attempt start date" value={draftStartDate} onChange={v=>{setDraftStartDate(v);setDraftAttempt('all')}} options={startOptions(draftRuns,zone,selectedDraft)}/></label><label>Run attempt<DashboardSelect runFilter label="Run attempt" value={draftAttempt} onChange={setDraftAttempt} options={attemptOptions(draftRuns,zone,draftStartDate,selectedDraft)}/></label><Button type="submit" disabled={busy||applying||!draftStartDate||!selectedDraft||!draftAttempt}>{applying?<><RefreshCw size={14} className="animate-spin"/>Applying</>:<>Apply filters</>}</Button></form>}
 {error&&<div className="dash-error" role="alert">{error}<Button variant="outline" onClick={refresh}>Retry</Button></div>}
 {!hasSelection&&tab!=='overview'&&tab!=='comparison'?<section key={source+region} className="monitor-selection-empty pipeline-content-enter"><Ribbons/><div className="run-selection-art" aria-hidden="true"><div className="run-art-back"/><div className="run-art-card"><div className="run-art-top"><span>JOB DETAILS</span><span className="run-art-dots"><i/><i/><i/></span></div><svg viewBox="0 0 280 70" fill="none"><path className="run-art-grid" d="M0 20H280M0 45H280M0 69H280"/><path className="run-art-line" d="M0 55H30L44 40L58 48L76 16L96 57L115 32H139L155 12L174 43L195 29L211 35L234 10L255 26H280"/></svg><div className="run-art-stages"><span><Database size={18}/></span><i/><span><Layers size={18}/></span><i/><span><Send size={18}/></span></div></div><div className="run-art-tag"><Clock3 size={14}/><span>Your run details</span></div></div><h2>Choose a run to view</h2><p>Choose a source job, then select all attempts or narrow by start date and attempt. Apply filters to view the results.</p><Button variant="outline" onClick={()=>setTab('overview')}>View overview</Button></section>:<>
 <div className="dashboard-body run-reveal-body"><nav className="side-nav" aria-label="Dashboard sections">{[['overview','Overview'],['details','Job details'],['usage','Usage report'],['cost','Embedding cost'],['extraction','Extraction'],['comparison','Comparison']].map(([key,label])=><button key={key} type="button" className={tab===key?'selected':''} aria-current={tab===key?'page':undefined} aria-disabled={key==='extraction'&&!hasExtraction} title={key==='extraction'&&!hasExtraction?'No extraction usage for this job':undefined} onClick={()=>{if(key==='extraction'&&!hasExtraction)return;animatePanelChange(()=>setTab(key))}}>{key==='extraction'&&!hasExtraction&&<Lock size={14}/>}<span>{label}</span></button>)}</nav><section key={source+region} className="dash-content pipeline-content-enter" aria-busy={busy||applying}>
 {!loaded&&busy?<div className="dash-skeleton"><Skeleton className="h-8 w-48"/><Skeleton className="h-64 w-full"/></div>:tab==='comparison'&&loadedEndpoint!==endpoint?<Card className="dash-panel"><p role="status">{error?'Comparison data unavailable':'Loading job comparisons…'}</p></Card>:tab==='comparison'?<RunComparison key={region+zone} runs={windowRows} region={region} countries={countryOptions} busy={busy} source={source} zone={zone} limited={limited}/>:tab==='overview'?<JobSummary overallJobs={overallJobs} actionRuns={actionRuns} chartZone={source==='lambda'?zone:undefined} key={source+region} runs={available} date={date} limited={limited} onInspect={r=>{setInspect(r);setInspectOpen(true)}}/>:!visible.length?<Card className="dash-panel"><h2>No {countries.find(c=>c.value===region)?.label} {source} jobs yet</h2><p>No attempts match these filters. Choose another job, start date or attempt.</p></Card>:tab==='details'?<div className="job-detail-layout">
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
 <Dialog open={liveOpen} onOpenChange={setLiveOpen}>
  <DialogContent className="run-pulse" onBackdropClick={()=>setLiveOpen(false)}>
   <DialogHeader className="pulse-heading">
    <svg className="pulse-waves" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true">
     {Array.from({length:14},(_,i)=><path key={i} d={`M0 ${68+i*2} C90 ${90-i*5} 120 ${-50+i*6} 195 ${40+i*3} S275 ${95-i*5} 320 25`}/>)}
    </svg>
    <span className="pulse-symbol"><Activity size={23}/></span>
    <div>
     <div className="pulse-title">
      <DialogTitle>Live process</DialogTitle>
      <span className="pulse-status" data-active={!!live}><i/>{live?'Running':'Idle'}</span>
     </div>
     <div className="pulse-meta">
      <Country value={live?.region_key||region}/>
      <span className="capitalize">{live?.approach||source}</span>
      {live&&<span>Attempt {live.attempt_no}</span>}
     </div>
    </div>
    <DialogDescription className="sr-only">Current processing stages and saved run totals.</DialogDescription>
   </DialogHeader>
   <div className="pulse-body">
    {liveRuns.length>1&&<label className="live-attempt-picker">Running attempt<DashboardSelect label="Running attempt" value={runKey(live)} onChange={setLiveKey} options={liveRuns.map(r=>{
 const country=countries.find(c=>c.value===r.region_key);
 const pipeline=String(r.approach).replace(/^./,c=>c.toUpperCase());
 const ambiguous=liveRuns.some(other=>other.job_id!==r.job_id&&other.approach===r.approach&&other.region_key===r.region_key&&other.attempt_no===r.attempt_no);
 return {value:runKey(r),label:`${pipeline} ${country?.label??r.region_key} Attempt ${r.attempt_no}`,description:ambiguous?'#'+String(r.job_id).slice(-8):undefined,
  content:<span className="live-attempt-option"><span>{pipeline}</span>{country?<Image src={country.icon} alt={country.label} title={country.label} width={20} height={14}/>:<span>{r.region_key}</span>}<span>Attempt {r.attempt_no}</span></span>};
 })}/></label>}
    {error&&<p role="alert" className="pulse-warning">Could not refresh job data. The last known status may be out of date.</p>}
    {live?<div className="pulse-details" key={runKey(live)}>
     <div className="pulse-section">
      <h3>Pipeline stages</h3>
      <span>Updated <time>{date(live.updated_at)}</time></span>
     </div>
     <ol className="pulse-stages">
      {[
       {label:'Fetch posts',stage:'fetch',counter:'posts_synced',Icon:Database},
       {label:'Embeddings',stage:'embedding',counter:'embeddings_completed',Icon:Layers},
       {label:'Extraction',stage:'extraction',counter:'extractions_completed',Icon:ScanText},
      ].map(({label,stage,counter,Icon},index)=>{
       const state=liveStageState(live,stage,counter);
       const status={finished:'Finished',running:'In progress',reported:'Progress recorded',idle:'No activity recorded'}[state];
       return <li key={stage} data-stage={stage} data-state={state}>
        <div className="pulse-step">
         <span><Icon size={17}/></span><h4>{label}</h4><small>0{index+1}</small>
        </div>
        <div className="pulse-count"><strong>{fmt(num(live,counter))}</strong> {stage==='fetch'?'posts fetched':'completed'}</div>
        <div className="pulse-phase">
         {state==='running'?<span className="pulse-bars" aria-hidden="true"><i/><i/><i/><i/><i/></span>:
          state==='finished'?<Check size={15}/>:<Clock3 size={13}/>}
         {status}
        </div>
       </li>
      })}
     </ol>
     {!live.fetch_started_at&&!live.fetch_finished_at&&!num(live,'posts_synced')&&<p role="status">No fetch activity recorded yet for this attempt.</p>}
     <dl className="pulse-totals">
      {[
       {label:'Published',value:fmt(num(live,'posts_published')),Icon:Send},
       {label:'Skipped',value:fmt(num(live,'embeddings_skipped')),Icon:SkipForward},
       {label:'Failed',value:fmt(num(live,'embeddings_failed')+num(live,'extractions_failed')),Icon:CircleAlert},
       {label:'AI estimate',value:usd(num(live,'embedding_estimated_cost_usd')+num(live,'extraction_estimated_cost_usd')),Icon:Sparkles},
      ].map(({label,value,Icon})=><div key={label} data-alert={label==='Failed'&&value!=='0'}>
       <dt><Icon size={14}/>{label}</dt><dd>{value}</dd>
      </div>)}
     </dl>
    </div>:<div className="pulse-idle" role="status"><Check size={24}/><strong>No active run</strong><span>All recorded attempts have stopped or finished.</span></div>}
   </div>
   <footer className="pulse-footer">
    <span>{clockJob?clockLabel:busy?'Updating...':'Next check in '+Math.floor(refreshSeconds/60)+':'+String(refreshSeconds%60).padStart(2,'0')}</span>
    <span>{zoneLabel.offset}</span>
   </footer>
  </DialogContent>
 </Dialog>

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
