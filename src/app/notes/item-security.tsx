"use client";

import {useContext,useEffect,useRef,useState,type FormEvent} from "react";
import {ItemAccessContext,VaultContext} from "./vault-gate";
import {PinInput} from "./pin-input";
import {enrollPin,unlockWithPin,PinError} from "./library-sync";
import {sealEntry} from "./vault-crypto";
import {Dialog} from "@base-ui/react/dialog";
import {LockKeyhole,LockKeyholeOpen,X} from "lucide-react";
import type {Entry} from "./collection";
import {unlockItem} from "./item-lock";
import {sealItem} from "./pin-crypto";
import {EntryPreview,CopyValue} from "./entry-preview";

type Props={account:string;entry:Entry;replace:(next:Entry)=>void;disabled:boolean};
type Mode="lock"|"view"|"remove";

export function ItemLockDialog({account,entry,mode,done,close}:Pick<Props,"account"|"entry">&{
  mode:Mode;done:(item:Entry)=>void;close:()=>void;
}){
  const [busy,setBusy]=useState(false);
  const [open,setOpen]=useState(false);
  const result=useRef<Entry|undefined>(undefined);
  const vault=useContext(VaultContext);
  const access=useContext(ItemAccessContext);
  const [error,setError]=useState("");
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    // Mount the dialog root before opening so Base UI applies its entrance styles.
    const frame=requestAnimationFrame(()=>setOpen(true));
    return ()=>{alive.current=false;cancelAnimationFrame(frame)};
  },[]);
  const creating=mode==="lock";
  const setup=creating&&!access?.pins;
  const legacy=entry.lock?.version===1;
  const action=creating?"Lock item":mode==="view"?"Unlock":"Remove lock";
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy||!open)return;
    const form=event.currentTarget;
    const fields=new FormData(form);
    const pin=String(fields.get("pin")??"");
    if(setup&&pin!==fields.get("repeatPin"))return setError("PINs don’t match.");
    setBusy(true);
    setError("");
    try{
      if(!vault||!access)throw Error();
      let item:Entry;
      if(creating){
        const pins=access.pins??await enrollPin(account,access.token,pin);
        if(!access.pins)access.setPins(pins);
        item=await sealItem(account,entry,pins.publicKey,String(fields.get("alias")??""));
      }else if(legacy)item=await unlockItem(account,entry,String(fields.get("pass")));
      else{
        if(!access.pins)throw Error();
        item=await unlockWithPin(account,entry,pin,access.pins.pinSalt);
      }
      const protectedItem=await sealEntry(vault,item);
      if(alive.current&&!document.hidden){
        result.current=protectedItem;
        setOpen(false);
      }
    }catch(reason){
      form.reset();
      setError(reason instanceof PinError?(reason.retryAt?"Too many attempts. Try again at "+new Date(reason.retryAt).toLocaleTimeString()+".":reason.message):
        reason===409?"Your item PIN changed. Reload to continue.":legacy?"Check your original item passphrase.":"Unable to update this item. Check your connection.");
    }finally{if(alive.current)setBusy(false)}
  }
  return <Dialog.Root open={open} onOpenChange={visible=>{
    if(busy&&creating)return;
    if(!visible){alive.current=false;setOpen(false)}
  }} onOpenChangeComplete={visible=>{
    if(visible)return;
    if(result.current&&!document.hidden)done(result.current);
    else close();
  }}>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm nb-passphrase">
        <Dialog.Close disabled={busy&&creating} className="nb-dismiss" aria-label="Close"><X size={18}/></Dialog.Close>
        <Dialog.Title>{setup?"Create an item PIN":action}</Dialog.Title>
        <Dialog.Description>{setup?
          "Choose a six-digit PIN for this and future locked items. Keep it safe. A forgotten PIN cannot be recovered.":creating?
          "Only this item will require your PIN to open. Its nickname and labels stay visible.":
          mode==="view"?"View this item for up to two minutes. Switching tabs or items locks it again.":
          "After you remove the lock, this item will open without a PIN."}</Dialog.Description>
        <form onSubmit={submit}>
          {creating&&<label>Visible nickname<input name="alias" maxLength={80} placeholder="Optional" autoComplete="off"/></label>}
          {legacy?<label>Original item passphrase<input type="password" name="pass" required autoComplete="off"/></label>:
            (!creating||setup)&&<PinInput disabled={busy}/>}
          {setup&&<PinInput confirm disabled={busy}/>}
          {error&&<p role="alert">{error}</p>}
          <div className="nb-confirm-actions">
            <Dialog.Close disabled={busy&&creating}>Cancel</Dialog.Close>
            <button type="submit" disabled={busy}>{busy?"Working…":action}</button>
          </div>
        </form>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

// Temporary plaintext stays inside this preview, outside the synced editor state.
type ItemView="prompt"|"preview"|undefined;
export function LockedItem({account,entry,replace,disabled,view,setView}:Props&{
  view:ItemView;setView:(view:ItemView)=>void;
}){
  const [removing,setRemoving]=useState(false);
  const mode=view==="prompt"?"view":removing?"remove":undefined;
  const [plain,setPlain]=useState<Entry>();
  useEffect(()=>{
    function hide(){setPlain(undefined);setRemoving(false);setView(undefined)}
    function visibility(){if(document.hidden)hide()}
    function key(event:KeyboardEvent){if(plain&&event.key==="Escape")hide()}
    const timer=plain?setTimeout(hide,120000):undefined;
    document.addEventListener("visibilitychange",visibility);
    window.addEventListener("pagehide",hide);
    window.addEventListener("keydown",key);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",visibility);
      window.removeEventListener("pagehide",hide);
      window.removeEventListener("keydown",key);
    };
  },[plain,setView]);
  return <>
    {plain?<section className="nb-editor" aria-label="Unlocked preview">
      <header>
        <span className="nb-state">Temporary preview</span>
        {plain.kind==="note"&&<CopyValue name="note" value={plain.text}/>}
        <button className="nb-save" onClick={()=>setView(undefined)}><LockKeyhole/>Lock now</button>
      </header>
      <div className="nb-content"><EntryPreview entry={plain}/></div>
    </section>:<section className="nb-empty nb-locked">
      <div><LockKeyhole/><h2>{entry.title}</h2>
        <p>{entry.lock?.version===1?"Enter the original item passphrase.":"Enter your item PIN to view the contents."}</p>
        <button className="nb-gold" onClick={()=>setView("prompt")}><LockKeyholeOpen/>Unlock</button>
        <button disabled={disabled} onClick={()=>setRemoving(true)}>Remove lock</button>
      </div>
    </section>}
    {mode&&<ItemLockDialog account={account} entry={entry} mode={mode} close={()=>{setRemoving(false);setView(undefined)}}
      done={item=>{
        if(mode==="view"){setPlain(item);setView("preview")}
        else replace({...item,updated:Date.now()});
        setRemoving(false);
      }}/>}
  </>;
}
