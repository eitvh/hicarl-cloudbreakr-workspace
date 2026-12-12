'use client';
import {useState} from 'react';
import {Popover} from '@base-ui/react/popover';
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight} from 'lucide-react';

type PickerProps={label:string;value:string;onChange:(value:string)=>void};
const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthLabel=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const hours=Array.from({length:24},(_,i)=>String(i).padStart(2,'0'));

export function ManualHourPicker({label,value,onChange}:PickerProps){
 const [open,setOpen]=useState(false);
 return <Popover.Root open={open} onOpenChange={setOpen}>
  <Popover.Trigger className="manual-picker-trigger" aria-label={label+' hour: '+value}>{value} h <ChevronDown size={14}/></Popover.Trigger>
  <Popover.Portal><Popover.Positioner align="end" sideOffset={6} className="manual-picker-position">
   <Popover.Popup className="manual-picker-popup" aria-label={label+' hour'}>
    <Popover.Title>Hour (UTC+8)</Popover.Title>
    <div className="manual-hours">{hours.map(hour=><button key={hour} type="button" aria-pressed={value===hour} onClick={()=>{onChange(hour);setOpen(false)}}>{hour}</button>)}</div>
   </Popover.Popup>
  </Popover.Positioner></Popover.Portal>
 </Popover.Root>;
}

export function ManualDatePicker({label,value,min,onChange}:PickerProps & {min:string}){
 const [open,setOpen]=useState(false);
 const [month,setMonth]=useState(0);
 const today=new Date(Date.now()+8*3600000).toISOString().slice(0,10);
 const start=new Date(month);
 const year=start.getUTCFullYear(),index=start.getUTCMonth();
 const lastDay=new Date(Date.UTC(year,index+1,0)).getUTCDate();
 const previous=Date.UTC(year,index-1,1);
 return <Popover.Root open={open} onOpenChange={next=>{
  if(next){
   const anchor=value||today;
   setMonth(Date.parse((min&&anchor<min?min:anchor).slice(0,7)+'-01T00:00:00Z'));
  }
  setOpen(next);
 }}>
  <Popover.Trigger id={'demo-date-'+label} className="manual-picker-trigger" aria-label={label+' date: '+(value||'Choose date')}>
   <CalendarDays size={15}/>{value?dateLabel.format(new Date(value)):'Choose date'}
  </Popover.Trigger>
  <Popover.Portal><Popover.Positioner align="start" sideOffset={6} className="manual-picker-position">
   <Popover.Popup className="manual-picker-popup" aria-label={label+' date'}>
    <div className="manual-calendar-heading"><Popover.Title aria-live="polite">{monthLabel.format(start)}</Popover.Title>
     <button type="button" aria-label="Previous month" disabled={!!min&&start.toISOString().slice(0,7)<=min.slice(0,7)} onClick={()=>setMonth(previous)}><ChevronLeft size={16}/></button>
     <button type="button" aria-label="Next month" disabled={start.toISOString().slice(0,7)>=today.slice(0,7)} onClick={()=>setMonth(Date.UTC(year,index+1,1))}><ChevronRight size={16}/></button>
    </div>
    <div key={month} className="manual-calendar-days">
     {['Mo','Tu','We','Th','Fr','Sa','Su'].map(day=><small key={day}>{day}</small>)}
     {Array.from({length:lastDay},(_,i)=>{
      const day=new Date(Date.UTC(year,index,i+1)),iso=day.toISOString().slice(0,10);
      return <button type="button" key={iso} style={i===0?{gridColumnStart:1+(start.getUTCDay()+6)%7}:undefined} aria-label={dateLabel.format(day)} aria-pressed={iso===value} disabled={iso>today||(!!min&&iso<min)} onClick={()=>{onChange(iso);setOpen(false)}}>{i+1}</button>;
     })}
    </div>
   </Popover.Popup>
  </Popover.Positioner></Popover.Portal>
 </Popover.Root>;
}
