"use client";

import {useEffect,useRef,useState} from "react";
export function PinInput({confirm=false,disabled=false}:{confirm?:boolean;disabled?:boolean}){
  const [length,setLength]=useState(0);
  const [cursor,setCursor]=useState(0);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    const form=input.current?.form;
    const reset=()=>{setLength(0);setCursor(0)};
    form?.addEventListener("reset",reset);
    return ()=>form?.removeEventListener("reset",reset);
  },[]);
  return <label className="vault-pin">{confirm?"Confirm PIN":"6-digit PIN"}
    <span>
      <input disabled={disabled} ref={input} type="password" name={confirm?"repeatPin":"pin"} inputMode="numeric" autoComplete="off"
        onSelect={e=>setCursor(e.currentTarget.selectionStart??length)}
        onInput={e=>{
          const node=e.currentTarget;
          node.value=node.value.replace(/\D/g,"");
          setLength(node.value.length);
          setCursor(node.selectionStart??node.value.length);
          if(!confirm&&node.value.length===6){
            const next=node.form?.elements.namedItem("repeatPin");
            if(next instanceof HTMLInputElement){
              next.focus({preventScroll:true});
              next.select();
            }
          }
        }} minLength={6} maxLength={6} pattern="[0-9]{6}" required/>
      {[0,1,2,3,4,5].map(i=><i key={i} aria-hidden="true" data-cursor={i===Math.min(5,cursor)} data-filled={i<length}>{i<length&&<b/>}</i>)}
    </span>
  </label>;
}
