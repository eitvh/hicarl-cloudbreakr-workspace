"use client";
import {processDuration} from '../lib/display-time';
import {RunStatus} from './run-status';
import {errorText} from '../lib/error-text';
import {useEffect,useRef,useState} from 'react';
import {InfoTip} from '@/components/info-tip';
import {Card} from '@/components/ui/card';
import {Badge} from '@/components/ui/badge';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Pagination} from '@/components/table-pagination';
import {Layers,ScanText,ChevronRight} from 'lucide-react';
type Run=Record<string,string|number|null>;
const number=(r:Run,k:string)=>Number(r[k]||0),fmt=(n:number)=>n.toLocaleString(),money=(n:number)=>'$'+n.toFixed(6);
export function JobSummary({runs,date,onInspect,limited}:{runs:Run[];date:(value:unknown)=>string;onInspect:(r:Run)=>void;limited:boolean}){
 const panel=useRef<HTMLDivElement>(null);
 const previousSection=useRef('processing');
 const [page,setPage]=useState(1);
 const sum=(key:string)=>runs.reduce((total,r)=>total+number(r,key),0);
 const ordered=[...runs].sort((a,b)=>String(b.started_at||'').localeCompare(String(a.started_at||''))||number(b,'attempt_no')-number(a,'attempt_no'));
 const first=ordered.at(-1),last=ordered[0];
 const running=runs.some(run=>run.status==='running'&&!run.finished_at);
 const jobs=new Set(runs.map(run=>run.job_id)).size;
 const issues=ordered.filter(r=>errorText(r.error_type)||errorText(r.error_message));
 const [section,setSection]=useState('processing');
 useEffect(()=>{
  if(previousSection.current===section)return;
  previousSection.current=section;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const body=panel.current?.querySelector<HTMLElement>('[data-slot="tabs-content"]:not([hidden])');
  if(!body)return;
  const motion=body.animate([{opacity:.55,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:240,easing:'cubic-bezier(.22,1,.36,1)'});
  return()=>motion.cancel();
 },[section]);
 const list=section==='errors'?issues:ordered;
 const pages=Math.max(1,Math.ceil(list.length/2)),current=Math.min(page,pages);
 return <Card ref={panel} className="dash-panel job-summary-panel" data-section={section}>
  <header className="job-summary-heading"><div><h2>Job summary <InfoTip text="All jobs and attempts for this pipeline and region. Counts are processing events and include retries. Published posts are saved to the live production database."/></h2></div><Badge variant="outline">{jobs} {jobs===1?'job':'jobs'} ? {runs.length} {runs.length===1?'attempt':'attempts'}</Badge></header>
  {limited&&<p className="job-summary-warning">The server returned its latest 1,000 attempts. Older attempts may be missing from these totals.</p>}
  <div className="job-summary-context"><span>First attempt started<strong>{date(first?.started_at)}</strong></span><span>Last attempt finished<strong>{date(last?.finished_at)}</strong></span><span>Total elapsed time<strong>{running?'In progress':processDuration(first?.started_at,last?.finished_at)}</strong></span></div>
  <Tabs value={section} onValueChange={v=>{setSection(String(v));setPage(1)}} className="job-summary-tabs">
   <TabsList aria-label="Job summary sections"><TabsTrigger value="processing">Processing</TabsTrigger><TabsTrigger value="costs">AI costs</TabsTrigger><TabsTrigger value="attempts">Attempts</TabsTrigger><TabsTrigger value="errors">Errors {issues.length>0&&<span className="run-error-dot"/>}</TabsTrigger></TabsList>
   <TabsContent value="processing">{section==='processing'&&<div className="job-processing-grid">{[
    ['Fetched','posts_synced'],['Published','posts_published'],['Embeddings completed','embeddings_completed'],['Embeddings skipped','embeddings_skipped'],['Embeddings reused','embeddings_reused'],['Embeddings failed','embeddings_failed'],['Extractions completed','extractions_completed'],['Extractions failed','extractions_failed']
   ].map(([label,key])=><div key={key}><span>{label}</span><strong className={key.endsWith('failed')&&sum(key)>0?'activity-error':undefined}>{fmt(sum(key))}</strong></div>)}</div>}</TabsContent>
   <TabsContent value="costs">{section==='costs'&&<div className="job-cost-grid">{[{prefix:'embedding',title:'Embeddings',Icon:Layers},{prefix:'extraction',title:'Extraction',Icon:ScanText}].map(({prefix,title,Icon})=><section key={prefix}><h3><Icon size={17}/>{title}<InfoTip text="Stored USD estimates. Unknown charges and AWS costs are excluded. API success rates are not recorded in these summaries."/></h3><strong className="job-cost-value">{money(sum(prefix+'_estimated_cost_usd'))}</strong><dl>{[['API calls','api_calls'],['Input tokens','input_tokens'],['Output tokens','output_tokens'],['Unknown-cost calls','unknown_cost_calls']].map(([label,key])=><div key={key}><dt>{label}</dt><dd>{fmt(sum(prefix+'_'+key))}</dd></div>)}</dl></section>)}</div>}</TabsContent>
   {['attempts','errors'].filter(key=>key===section).map(key=><TabsContent key={key} value={key}><div className="job-attempt-list">{list.slice((current-1)*2,current*2).map(r=><button type="button" key={JSON.stringify([r.job_id,r.attempt_no])} onClick={()=>onInspect(r)}><div><strong>{r.job_id} ? Attempt {r.attempt_no}</strong><RunStatus value={r.status}/><ChevronRight size={16}/></div>{key==='errors'?<><span className="activity-error">{errorText(r.error_type)||'Recorded issue'}</span><p>{errorText(r.error_message)||'No message recorded'}</p><small>{date(r.error_at)}</small></>:<><span>Started {date(r.started_at)}</span><p>Duration ? {processDuration(r.started_at,r.finished_at)}</p></>}</button>)}{!list.length&&<div className="job-no-issues">No recorded {key==='errors'?'errors':'attempts'} for these jobs.</div>}</div><Pagination label={key==='errors'?'Attempts with errors':'Job attempts'} page={current} pages={pages} onPage={setPage}/></TabsContent>)}
  </Tabs>
 </Card>;
}
