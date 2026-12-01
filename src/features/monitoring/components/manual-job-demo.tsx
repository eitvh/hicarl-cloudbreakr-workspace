'use client';
import {useRef,useState} from 'react';
import {ManualDatePicker,ManualHourPicker} from './manual-window-pickers';
import {Menu} from '@base-ui/react/menu';
import {ChevronDown,Plus} from 'lucide-react';
import Image from 'next/image';
import {Button} from '@/components/ui/button';
import {Sheet,SheetContent,SheetDescription,SheetTitle} from '@/components/ui/sheet';

export function ManualJobDemo({region,onCreate}:{region:string;onCreate:(regions:string[],from:string,until:string)=>void}){
 const arrow=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false);
 const [location,setLocation]=useState('HK');
 const [fromDate,setFromDate]=useState('');
 const [untilDate,setUntilDate]=useState('');
 const [fromHour,setFromHour]=useState('00');
 const [untilHour,setUntilHour]=useState('00');
 const from=fromDate && fromDate+'T'+fromHour+':00';
 const until=untilDate && untilDate+'T'+untilHour+':00';
 return <>
  <Menu.Root>
   <Menu.Trigger ref={arrow} render={<Button variant="outline" size="sm" aria-label="More manual job actions"/>}><ChevronDown size={14}/></Menu.Trigger>
   <Menu.Portal><Menu.Positioner align="end" sideOffset={6} className="z-50">
    <Menu.Popup className="manual-job-menu"><Menu.Item onClick={()=>{
     setLocation(region==='MY'?'MY':'HK');setFromDate('');setUntilDate('');setFromHour('00');setUntilHour('00');setOpen(true);
    }}><Plus size={15}/>Create job</Menu.Item></Menu.Popup>
   </Menu.Positioner></Menu.Portal>
  </Menu.Root>
  <Sheet open={open} onOpenChange={setOpen}>
  <SheetContent finalFocus={arrow} className="notification-panel manual-job-popup">
   <header><SheetTitle>Create manual job</SheetTitle>
   <SheetDescription>Local demo. Clears on refresh. No posts are processed.</SheetDescription></header>
   <form className="manual-demo-form" onSubmit={event=>{
    event.preventDefault();
    if(!from||!until||until<from)return;
    onCreate([location],new Date(from+':00+08:00').toISOString(),new Date(until.slice(0,13)+':59:59.999+08:00').toISOString());
    setOpen(false);
   }}>
    <fieldset className="manual-job-location"><legend>Location</legend>
     {[['HK','Hong Kong'],['MY','Malaysia']].map(([key,name])=><label key={key}>
      <input type="radio" name="manual-job-location" checked={location===key} onChange={()=>setLocation(key)}/>
      <Image src={key==='HK'?'/brand/hong-kong.svg':'/brand/malaysia.svg'} alt="" width={20} height={14}/>
      <span>{name}</span>
     </label>)}
    </fieldset>
    <fieldset className="manual-job-window"><legend>Post window (UTC+8, ending hour included)</legend>
     {(['From','Until'] as const).map(label=><div className="manual-job-date-row" key={label}>
      <label htmlFor={'demo-date-'+label}>{label}</label>
      <ManualDatePicker label={label} value={label==='From'?fromDate:untilDate} min={label==='Until'?fromDate:''} onChange={label==='From'?setFromDate:setUntilDate}/>
      <ManualHourPicker label={label} value={label==='From'?fromHour:untilHour} onChange={label==='From'?setFromHour:setUntilHour}/>
     </div>)}
    </fieldset>
    {from&&until&&until<from&&<p role="alert">The ending hour must match or follow the starting hour.</p>}
    <Button type="submit" disabled={!from||!until||until<from}>Start demo job</Button>
   </form>

  </SheetContent>
 </Sheet></>;
}
