"use client";
import type {ReactNode} from "react";
import Image from "next/image";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
function LivePill(){return <span className="select-live-pill"><i/>Live</span>}
export function DashboardSelect({value,onChange,options,label}:{value:string;onChange:(value:string)=>void;options:{value:string;label:string;content?:ReactNode;description?:string;icon?:string;disabled?:boolean;live?:boolean}[];label:string}){
 const selected=options.find(option=>option.value===value);
 const items=options.map(o=>({...o,value:o.value||"__all__"}));
 return <Select value={value||"__all__"} items={items} onValueChange={v=>onChange(v==="__all__"?"":String(v))}><SelectTrigger className="w-full" aria-label={label}><SelectValue><span key={value} className="select-selection-motion country-label">{selected?.content??<>{selected?.icon&&<Image src={selected.icon} alt="" width={20} height={14}/>}<span>{selected?.label||value}</span></>}{selected?.live&&<LivePill/>}</span></SelectValue></SelectTrigger><SelectContent alignItemWithTrigger={false}>{items.map(o=><SelectItem key={o.value} value={o.value} disabled={o.disabled}><span className="select-option"><span className="country-label">{o.content??<>{o.icon&&<Image src={o.icon} alt="" width={20} height={14}/>} {o.label}</>}{o.live&&<LivePill/>}</span>{o.description&&<small>{o.description}</small>}</span></SelectItem>)}</SelectContent></Select>;
}
