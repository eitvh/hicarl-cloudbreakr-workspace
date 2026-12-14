"use client";

import {useEffect,useRef,useState} from "react";
import {BookMarked,Eye,EyeOff,LockKeyhole} from "lucide-react";

export function VaultVisual({busy}:{busy:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const node=canvas.current!;
    let dispose:(()=>void)|undefined;
    let cancelled=false;
    void import("./vault-scene").then(({createVaultScene})=>{
      if(!cancelled&&node.getContext("webgl2",{alpha:true,antialias:true,powerPreference:"low-power"}))
        dispose=createVaultScene(node);
    }).catch(()=>{/* The vector lock stays visible when 3D is unavailable. */});
    return ()=>{cancelled=true;dispose?.()};
  },[]);
  return <div className="vault-art" aria-hidden="true" data-working={busy}>
    <BookMarked className="vault-fallback" strokeWidth={1.5}/>
    <canvas ref={canvas}/>
  </div>;
}

export function PreviousPassword(){
  const [show,setShow]=useState(false);
  useEffect(()=>{
    function hide(){if(document.hidden)setShow(false)}
    document.addEventListener("visibilitychange",hide);
    return ()=>document.removeEventListener("visibilitychange",hide);
  },[]);
  return <div className="vault-field">
    <label htmlFor="vault-previous">Previous password</label>
    <div className="vault-input">
      <LockKeyhole/>
      <input id="vault-previous" name="previous" type={show?"text":"password"} required
        autoCapitalize="none" spellCheck={false} autoComplete="current-password" placeholder="One-time conversion"/>
      <button type="button" aria-label={show?"Hide password":"Show password"}
        aria-controls="vault-previous" onClick={()=>setShow(!show)}>{show?<EyeOff/>:<Eye/>}</button>
    </div>
  </div>;
}
