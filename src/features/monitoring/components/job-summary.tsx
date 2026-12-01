"use client";
import {processDuration} from '../lib/display-time';
import {OverviewHistory} from './action-history';
import {DailyProcessing} from './daily-processing';
import {RunStatus} from './run-status';
import {errorText} from '../lib/error-text';
import {useState} from 'react';
import {InfoTip} from '@/components/info-tip';
import {Card} from '@/components/ui/card';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '@/components/ui/tabs';
import {Pagination} from '@/components/table-pagination';
import {Layers,ScanText,ChevronRight} from 'lucide-react';
type Run=Record<string,string|number|null>;
const number=(r:Run,k:string)=>Number(r[k]||0),fmt=(n:number)=>n.toLocaleString(),money=(n:number)=>'$'+n.toFixed(6);
export function JobSummary({runs,overallJobs,actionRuns,date,onInspect,limited,chartZone}:{chartZone?:string;overallJobs:Run[];actionRuns:Run[];runs:Run[];date:(value:unknown)=>string;onInspect:(r:Run)=>void;limited:boolean}){
 const [page,setPage]=useState(1);
 const sum=(key:string)=>runs.reduce((total,r)=>total+number(r,key),0);
 const ordered=[...runs].sort((a,b)=>String(b.started_at||'').localeCompare(String(a.started_at||''))||number(b,'attempt_no')-number(a,'attempt_no'));
 const first=ordered.at(-1),last=ordered[0];
 const running=runs.some(run=>run.status==='running'&&!run.finished_at);
 const issues=ordered.filter(r=>errorText(r.error_type)||errorText(r.error_message));
 const sections=['processing','costs','attempts','errors','history'];
 const [direction,setDirection]=useState(0);
 const [section,setSection]=useState('processing');
 const list=section==='errors'?issues:ordered;
 const pages=Math.max(1,Math.ceil(list.length/2)),current=Math.min(page,pages);
 return <Card className="dash-panel job-summary-panel" data-section={section}>
  <header className="job-summary-heading"><div><h2>Overview <InfoTip text="All jobs and attempts for this pipeline and region. Counts are processing events and include retries. Published posts are saved to the live production database."/></h2></div></header>
  {limited&&<p className="job-summary-warning">The server returned its latest 1,000 attempts. Older attempts may be missing from these totals.</p>}
  <div className="job-summary-context"><span>First attempt started<strong>{date(first?.started_at)}</strong></span><span>Last attempt finished<strong>{date(last?.finished_at)}</strong></span><span>Total elapsed time<strong>{running?'In progress':processDuration(first?.started_at,last?.finished_at)}</strong></span></div>
  <Tabs value={section} onValueChange={v=>{const next=String(v);setDirection(Math.sign(sections.indexOf(next)-sections.indexOf(section)));setSection(next);setPage(1)}} className="job-summary-tabs">
   <TabsList aria-label="Overview sections"><TabsTrigger value="processing">Processing</TabsTrigger><TabsTrigger value="costs">AI costs</TabsTrigger><TabsTrigger value="attempts">Attempts</TabsTrigger><TabsTrigger value="errors">Errors {issues.length>0&&<span className="run-error-dot"/>}</TabsTrigger><TabsTrigger value="history">History</TabsTrigger></TabsList>
   <TabsContent key={section} value={section} data-direction={direction}>{section==='processing'&&<>{chartZone&&<DailyProcessing runs={runs} zone={chartZone}/>}<div className="job-processing-grid">{[
    ['Fetched','posts_synced'],['Published','posts_published'],['Embeddings completed','embeddings_completed'],['Embeddings skipped','embeddings_skipped'],['Embeddings reused','embeddings_reused'],['Embeddings failed','embeddings_failed'],['Extractions completed','extractions_completed'],['Extractions failed','extractions_failed']
   ].map(([label,key])=><div key={key}><span>{label}</span><strong className={key.endsWith('failed')&&sum(key)>0?'activity-error':undefined}>{fmt(sum(key))}</strong></div>)}</div></>}
   {section==='costs'&&<div className="job-cost-grid">{[{prefix:'embedding',title:'Embeddings',Icon:Layers},{prefix:'extraction',title:'Extraction',Icon:ScanText}].map(({prefix,title,Icon})=><section key={prefix}><h3><Icon size={17}/>{title}<InfoTip text="Stored USD estimates. Unknown charges and AWS costs are excluded. API success rates are not recorded in these summaries."/></h3><strong className="job-cost-value">{money(sum(prefix+'_estimated_cost_usd'))}</strong><dl>{[['API calls','api_calls'],['Input tokens','input_tokens'],['Output tokens','output_tokens'],['Unknown-cost calls','unknown_cost_calls']].map(([label,key])=><div key={key}><dt>{label}</dt><dd>{fmt(sum(prefix+'_'+key))}</dd></div>)}</dl></section>)}</div>}
   {section==='history'&&<OverviewHistory overallJobs={overallJobs} actionRuns={actionRuns} runs={ordered} date={date} onInspect={onInspect}/>}
   {['attempts','errors'].filter(key=>key===section).map(key=><div key={key}><div className="job-attempt-list">{list.slice((current-1)*2,current*2).map(r=><button type="button" key={JSON.stringify([r.job_id,r.attempt_no])} onClick={()=>onInspect(r)}><div><strong>{r.job_id} &middot; Attempt {r.attempt_no}</strong><RunStatus value={r.status}/><ChevronRight size={16}/></div>{key==='errors'?<><span className="activity-error">{errorText(r.error_type)||'Recorded issue'}</span><p>{errorText(r.error_message)||'No message recorded'}</p><small>{date(r.error_at)}</small></>:<><span>Started {date(r.started_at)}</span><p>Duration &middot; {processDuration(r.started_at,r.finished_at)}</p></>}</button>)}{!list.length&&<div className="job-no-issues">No recorded {key==='errors'?'errors':'attempts'} for these jobs.</div>}</div><Pagination label={key==='errors'?'Attempts with errors':'Job attempts'} page={current} pages={pages} onPage={setPage}/></div>)}
   </TabsContent>
  </Tabs>
 </Card>;
}
