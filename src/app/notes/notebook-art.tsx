"use client";

import {useEffect,useRef} from "react";
import {KeyRound,Link2,NotebookPen} from "lucide-react";
import type {Entry} from "./collection";
import type {createPreview} from "@/components/layout/preview-scene";

export function NotebookArt({kind}:{kind:Entry["kind"]}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const scene=useRef<ReturnType<typeof createPreview>>(null);
  const index=kind==="credential"?5:kind==="url"?4:3;
  useEffect(()=>{
    const node=canvas.current!;
    let cancelled=false;
    void import("@/components/layout/preview-scene").then(({createPreview})=>{
      if(cancelled)return;
      scene.current=createPreview(node);
      scene.current?.select(Number(node.dataset.index));
    });
    return ()=>{cancelled=true;scene.current?.dispose();scene.current=null};
  },[]);
  useEffect(()=>{scene.current?.select(index)},[index]);
  const Icon=kind==="credential"?KeyRound:kind==="url"?Link2:NotebookPen;
  return <div className="nb-art" aria-hidden="true">
    <div><Icon/><canvas ref={canvas} data-index={index}/></div>
  </div>;
}
