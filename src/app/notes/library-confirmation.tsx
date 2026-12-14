"use client";

import {Dialog} from "@base-ui/react/dialog";
import {Trash2,Undo2,X} from "lucide-react";
import {useRef,useState} from "react";

type Confirmation = {
  title:string;
  description:string;
  action:"Delete"|"Remove"|"Discard"|"Move to bin";
  proceed:()=>void;
};

export function useLibraryConfirmation(){
  const [prompt,setPrompt]=useState<Confirmation>();
  const [open,setOpen]=useState(false);
  const cancel=useRef<HTMLButtonElement>(null);

  function ask(request:Confirmation){
    setPrompt(request);
    setOpen(true);
  }

  const dialog=<Dialog.Root open={open} onOpenChange={setOpen}
    onOpenChangeComplete={visible=>{if(!visible)setPrompt(undefined)}}>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm" initialFocus={cancel}>
        <Dialog.Close className="nb-dismiss" aria-label="Close"><X size={18}/></Dialog.Close>
        <div className="nb-confirm-icon" aria-hidden="true">
          {prompt?.action==="Discard"?<Undo2 size={24}/>:<Trash2 size={23}/>}
        </div>
        <Dialog.Title>{prompt?.title}</Dialog.Title>
        <Dialog.Description>{prompt?.description}</Dialog.Description>
        <div className="nb-confirm-actions">
          <Dialog.Close ref={cancel}>Cancel</Dialog.Close>
          <button type="button" disabled={!open} onClick={()=>{
            setOpen(false);
            prompt?.proceed();
          }}>{prompt?.action}</button>
        </div>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
  return {ask,dialog,confirming:open};
}
