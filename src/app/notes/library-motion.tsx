"use client";

import {useLayoutEffect,useRef,type ReactNode} from "react";
import {Select} from "@base-ui/react/select";
import {Check,ChevronDown} from "lucide-react";

// The tab widths change with the counts, fonts and mobile breakpoint.
export function CategorySwitch({active,children}:{active:string;children:ReactNode}){
  const group=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const root=group.current!;
    const selected=root.querySelector<HTMLElement>('[aria-pressed=true]')!;
    const position=()=>{
      if(!selected.offsetWidth)return;
      root.style.setProperty("--tab-offset",selected.offsetLeft+"px");
      root.style.setProperty("--tab-width",selected.offsetWidth+"px");
    };
    position();
    const observer=new ResizeObserver(position);
    for(const button of root.children)observer.observe(button);
    return ()=>observer.disconnect();
  },[active]);
  return <div className="nb-switch" ref={group} role="group" aria-label="Category">{children}</div>;
}

export function LibrarySelect({label,options,value,onSelect,unit}:{
  label:string;options:string[];unit?:string;value:number;onSelect:(index:number)=>void;
}){
  return <Select.Root items={options.map((text,index)=>({label:text,value:index}))} value={value}
    onValueChange={index=>{if(index!==null)onSelect(index)}}>
    <Select.Trigger aria-label={label} className="nb-choice" title={label}>
      <Select.Value/><Select.Icon><ChevronDown size={15}/></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Positioner className="nb-choice-position" alignItemWithTrigger={false} align="start" sideOffset={6}>
        <Select.Popup className="nb-label-popup nb-choices">
          <div className="nb-menu-heading">{label}</div>
          <Select.List className="nb-choice-list" aria-label={label}>
            {options.map((text,index)=><Select.Item className="nb-option" key={index} value={index}>
              <Select.ItemText>{text}{unit&&<small>{" "+unit}</small>}</Select.ItemText>
              <Select.ItemIndicator className="nb-choice-check"><Check size={13} strokeWidth={3}/></Select.ItemIndicator>
            </Select.Item>)}
          </Select.List>
        </Select.Popup>
      </Select.Positioner>
    </Select.Portal>
  </Select.Root>;
}

// Animate retained rows only when filtering or sorting changes their positions.
// Measure relative to the scroll container so scrolling itself never triggers motion.
export function LibraryResults({order,children}:{order:string;children:ReactNode}){
  const list=useRef<HTMLDivElement>(null);
  const positions=useRef(new Map<Element,number>());
  useLayoutEffect(()=>{
    const root=list.current!;
    const rows=Array.from(root.children) as HTMLElement[];
    const next=new Map(rows.map(row=>[row,row.offsetTop]));
    const previous=positions.current;
    positions.current=next;
    if(!previous.size||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const animations:Animation[]=[];
    const top=root.scrollTop;
    const bottom=top+root.clientHeight;
    for(const [row,y] of next){
      const before=previous.get(row);
      if(before===undefined||before===y||y>bottom||y<top-90)continue;
      const delta=Math.max(-48,Math.min(48,before-y));
      animations.push(row.animate([{transform:"translateY("+delta+"px)"},{transform:"translateY(0)"}],
        {duration:180,easing:"cubic-bezier(.2,.8,.25,1)"}));
    }
    return ()=>animations.forEach(animation=>animation.cancel());
  },[order]);
  return <div className="nb-results" ref={list}>{children}</div>;
}
