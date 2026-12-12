"use client";
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {Select,SelectContent,SelectItem,SelectTrigger,SelectValue} from '@/components/ui/select';
import {startedDay} from '../lib/display-time';

type Run=Record<string,string|number|null>;
const metrics={Published:'posts_published',Embedded:'embeddings_completed',Fetched:'posts_synced'} as const;
const dayMs=86400000;
const label=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});

export function DailyProcessing({runs,zone}:{runs:Run[];zone:string}){
 const [metric,setMetric]=useState<keyof typeof metrics>('Published');
 const [range,setRange]=useState(7);
 const [plotRange,setPlotRange]=useState(7);
 const frame=useRef(0);
 useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
 function changeRange(next:number){
  cancelAnimationFrame(frame.current);
  setRange(next);
  setFocus(null);
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){setPlotRange(next);return}
  const start=performance.now();
  function tick(now:number){
   const progress=Math.min(1,(now-start)/340);
   setPlotRange(next+(plotRange-next)*(1-progress)**3);
   if(progress<1)frame.current=requestAnimationFrame(tick);
  }
  frame.current=requestAnimationFrame(tick);
 }
 const [offset,setOffset]=useState(0);
 const [focus,setFocus]=useState<number|null>(null);
 const drag=useRef<{x:number;offset:number}|null>(null);
 const fill=useId();
 const clip=useId();
 const totals=useMemo(()=>{
  const days=new Map<number,number>();
  for(const run of runs){
   const day=Date.parse(startedDay(run.started_at,zone));
   if(Number.isFinite(day))days.set(day,(days.get(day)||0)+Number(run[metrics[metric]]||0));
  }
  return days;
 },[runs,zone,metric]);
 if(!totals.size)return <section className="daily-processing daily-processing-empty"><h3>Daily processing</h3><p>No dated Lambda attempts for this region.</p></section>;
 const dates=Array.from(totals.keys());
 const latest=Math.max(...dates),earliest=Math.min(...dates);
 const maxOffset=Math.max(0,(latest-earliest)/dayMs-range+1);
 const position=Math.min(maxOffset,Math.max(0,offset));
 const first=latest-(Math.floor(position)+range-1)*dayMs;
 const fraction=position-Math.floor(position);
 const spacing=552/(plotRange-1);
 const days=Array.from({length:range},(_,i)=>first+i*dayMs);
 const values=days.map(day=>totals.get(day)||0);
 const last=latest-position*dayMs;
 const plotEnd=latest-Math.floor(position)*dayMs;
 const plotDays=Array.from({length:Math.ceil(plotRange+fraction)},(_,i)=>plotEnd-i*dayMs).reverse();
 const peak=Math.max(1,...plotDays.map(day=>totals.get(day)||0));
 const points=plotDays.map(day=>({day,x:600+(day-last)/dayMs*spacing,y:136-(totals.get(day)||0)/peak*104}));
 const selected=focus===null?undefined:points.find(point=>point.day===focus);
 let path='M '+points[0].x+' '+points[0].y;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i],mid=(a.x+b.x)/2;
  path+=' C '+mid+' '+a.y+' '+mid+' '+b.y+' '+b.x+' '+b.y;
 }
 function pan(next:number){setOffset(Math.max(0,Math.min(maxOffset,next)));setFocus(null)}
 return <section className="daily-processing">
  <header><div><h3>Daily processing</h3><p>Attempt totals by start date</p></div>
   <div className="daily-chart-controls">
   <div className="daily-periods" role="group" aria-label="Chart duration">{[7,14,30].map(n=><button key={n} aria-pressed={range===n} onClick={()=>changeRange(n)}>{n} days</button>)}</div>
   <Select value={metric} onValueChange={value=>{if(value)setMetric(value)}}>
    <SelectTrigger className="daily-metric-trigger" aria-label={`Daily processing metric: ${metric}`}><SelectValue/></SelectTrigger>
    <SelectContent className="daily-metric-menu" align="end" sideOffset={6} alignItemWithTrigger={false}>
     {Object.keys(metrics).map(key=><SelectItem key={key} value={key}>{key}</SelectItem>)}
    </SelectContent>
   </Select></div></header>
  <div className="daily-chart-toolbar">
   <div className="daily-readout"><strong>{values.reduce((a,b)=>a+b,0).toLocaleString()}</strong> {metric.toLowerCase()}</div>

  </div>
  <svg viewBox="0 0 648 170" role="img" aria-label={days.map((d,i)=>label.format(d)+' '+values[i]+' '+metric).join(', ')}
   onPointerDown={e=>{if(e.button!==0)return;drag.current={x:e.clientX,offset:position};e.currentTarget.setPointerCapture(e.pointerId)}}
   onPointerMove={e=>{const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
    if(drag.current)pan(drag.current.offset+(e.clientX-drag.current.x)/(matrix.a*spacing))}}
   onPointerUp={()=>{if(drag.current)pan(Math.round(position));drag.current=null}}
   onLostPointerCapture={()=>{drag.current=null}} onPointerLeave={()=>setFocus(null)}>
   <defs><clipPath id={clip}><rect x="44" y="0" width="560" height="144"/></clipPath><linearGradient id={fill} x1="0" y1="0" x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".30"/><stop offset="100%" stopColor="currentColor" stopOpacity=".02"/></linearGradient></defs>
   {[32,84,136].map(y=><line key={y} x1="40" x2="608" y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 5"/>)}
   <g clipPath={`url(#${clip})`}>
    <path d={path+` L${points[points.length-1].x} 136 L${points[0].x} 136 Z`} fill={`url(#${fill})`}/><path d={path} fill="none" stroke="currentColor" strokeWidth="3"/>
    {points.map(p=><g key={p.day} onPointerEnter={()=>{if(!drag.current)setFocus(p.day)}} onPointerLeave={()=>setFocus(null)}>
     <circle cx={p.x} cy={p.y} r={focus===p.day?5:3} fill="currentColor"/><circle cx={p.x} cy={p.y} r="9" fill="transparent"/>
    </g>)}
   </g>
   {points.filter(p=>p.x>=48&&p.x<=600&&((p.day/dayMs)%Math.ceil(range/7)===0||range===7)).map(p=><text key={p.day} x={p.x} y="160" textAnchor="middle">{label.format(p.day)}</text>)}
   {selected&&<g className="daily-point-tip" transform={`translate(${Math.min(548,Math.max(100,selected.x))},${selected.y-18})`}><rect x="-100" y="-12" width="200" height="23" rx="7"/><text textAnchor="middle" y="4">{label.format(selected.day)} &middot; {metric}: {(totals.get(selected.day)||0).toLocaleString()}</text></g>}
  </svg>

  <footer><button aria-label="Earlier period" disabled={position>=maxOffset} onClick={()=>pan(Math.round(position)+range)}><ChevronLeft size={16}/></button><span>{label.format(first)} &ndash; {label.format(days[range-1])} {new Date(days[range-1]).getUTCFullYear()}</span><button aria-label="Later period" disabled={!position} onClick={()=>pan(Math.round(position)-range)}><ChevronRight size={16}/></button></footer>
 </section>;
}
