"use client";
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {Copy,Check,Terminal} from 'lucide-react';
import {Button} from '@/components/ui/button';
function CodeActions({panel}:{panel:HTMLElement}){
 const [copied,setCopied]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{if(!copied)return;const timer=setTimeout(()=>setCopied(false),2000);return()=>clearTimeout(timer)},[copied]);
 return <><span className="code-language"><Terminal size={15}/>{panel.querySelector('small')?.textContent||'Code'}</span><Button size="sm" variant="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(panel.querySelector('pre')?.textContent||'');setCopied(true);setError(false)}catch{setError(true)}}}>{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'Copied':error?'Select text to copy':'Copy code'}</Button></>;
}
export function CodeTools(){
 const [targets,setTargets]=useState<{panel:HTMLElement;toolbar:HTMLElement}[]>([]);
 useEffect(() => {
   const entries = Array.from(document.querySelectorAll<HTMLElement>('.technical-guide .technical-code')).map(panel => {
     const toolbar = document.createElement('div');
     toolbar.className = 'technical-code-toolbar';
     panel.prepend(toolbar);
     return {panel, toolbar};
   });
   const frame = requestAnimationFrame(() => setTargets(entries));
   return () => {
     cancelAnimationFrame(frame);
     entries.forEach(({toolbar}) => toolbar.remove());
   };
 }, []);
 return <>{targets.map(({panel,toolbar},i)=>createPortal(<CodeActions panel={panel}/>,toolbar,String(i)))}</>;
}
