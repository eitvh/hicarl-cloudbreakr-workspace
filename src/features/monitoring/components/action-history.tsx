import {useState} from 'react';
import {DashboardSelect} from '@/components/dashboard-select';
import {timestamp} from '../lib/display-time';
import {historyEvents} from '../lib/history-events';
import {Table,TableBody,TableCell,TableHead,TableHeader,TableRow} from '@/components/ui/table';
import {RunStatus} from './run-status';

type Run=Record<string,string|number|null>;
type Props={runs:Run[];overallJobs:Run[];actionRuns:Run[];date:(value:unknown)=>string;onInspect:(run:Run)=>void};

export function OverviewHistory({runs,overallJobs,actionRuns,date,onInspect}:Props){
 const [jobsScope,setJobsScope]=useState('filtered');
 const [actionsScope,setActionsScope]=useState('filtered');
 const scopes=[{value:'filtered',label:'Current filters'},{value:'overall',label:'Overall'}];
 const jobRows=jobsScope==='overall'?overallJobs:runs;
 const latestJobs:Run[]=[];
 const seen=new Set();
 for(const run of jobRows){
  const jobKey=JSON.stringify([run.approach,run.region_key,run.job_id]);
  if(!run.job_id||seen.has(jobKey)||!Number.isFinite(timestamp(run.started_at)))continue;
  seen.add(jobKey);
  latestJobs.push(run);
  if(latestJobs.length===5)break;
 }
 const actions=(actionsScope==='overall'?actionRuns:runs).flatMap(run=>{
  const events=historyEvents.map(([field,label])=>({
  run,field,label,time:timestamp(run[field])
  })).filter(event=>Number.isFinite(event.time));
  if(run.status==='running'&&!run.finished_at&&events.length){
   const latest=events.reduce((a,b)=>a.time>=b.time?a:b);
   return [latest];
  }
  return events;
 }).sort((a,b)=>b.time-a.time).slice(0,5);
 function jobLink(run:Run){
  return <button className="history-job-link" type="button" title={String(run.job_id)} aria-label={`Inspect ${run.job_id}, attempt ${run.attempt_no}`} onClick={()=>onInspect(run)}>{run.job_id}</button>;
 }
 return <div className="overview-history-pair">
  <section className="overview-history"><div className="history-heading"><h3 id="history-jobs">Latest jobs</h3><DashboardSelect label="Latest jobs scope" value={jobsScope} onChange={setJobsScope} options={scopes}/></div>
   <Table aria-labelledby="history-jobs">
    <TableHeader><TableRow>{['Job ID','Attempt','Started','Status'].map(label=><TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
    <TableBody key={jobsScope}>{latestJobs.map(run=><TableRow key={JSON.stringify([run.approach,run.region_key,run.job_id])}>
     <TableCell>{jobLink(run)}{jobsScope==='overall'&&<small className="block capitalize text-muted-foreground">{run.approach} &middot; {run.region_key}</small>}</TableCell><TableCell>{run.attempt_no}</TableCell>
     <TableCell>{date(run.started_at)}</TableCell><TableCell><RunStatus value={run.status}/></TableCell>
    </TableRow>)}{!latestJobs.length&&<TableRow><TableCell colSpan={4}>No jobs recorded in this view.</TableCell></TableRow>}</TableBody>
   </Table>
  </section>
  <section className="overview-history"><div className="history-heading"><h3 id="history-actions">Latest actions</h3><DashboardSelect label="Latest actions scope" value={actionsScope} onChange={setActionsScope} options={scopes}/></div>
   <Table aria-labelledby="history-actions">
    <TableHeader><TableRow>{['Activity','Time','Pipeline','Job ID','Attempt'].map(label=><TableHead key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
    <TableBody key={actionsScope}>{actions.map(({run,field,label})=><TableRow key={JSON.stringify([run.approach,run.region_key,run.job_id,run.attempt_no,field])}>
     <TableCell>{label}</TableCell><TableCell>{date(run[field])}</TableCell>
     <TableCell className="capitalize">{run.approach} &middot; {run.region_key}</TableCell><TableCell>{jobLink(run)}</TableCell>
     <TableCell>{run.attempt_no} &middot; <RunStatus value={run.status}/></TableCell>
    </TableRow>)}{!actions.length&&<TableRow><TableCell colSpan={5}>No actions recorded yet.</TableCell></TableRow>}</TableBody>
   </Table>
  </section>
 </div>;
}
