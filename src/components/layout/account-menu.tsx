"use client";

import {useState} from "react";
import Image from "next/image";
import {Popover} from "@base-ui/react/popover";
import {ChevronDown,Clock3,LogOut,Loader2,ShieldCheck,UserRound} from "lucide-react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";

export function AccountMenu({email,displayName,picture,signedInAt,role}:{email:string;role:string;displayName?:string;picture?:string;signedInAt?:number}){
  const [menuOpen,setMenuOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [confirm,setConfirm]=useState(false);
  const shortName=displayName?.match(/^Muhammad\s+Hafiz\s+Haiqal\b/i)
    ? "Hafiz Haiqal"
    : displayName?.split(/\s+/)[0];
  const roleLabel=role==="unavailable"?"Role unavailable":role?role[0].toUpperCase()+role.slice(1):"Checking role…";
  const initials=shortName?.split(" ").map(word=>Array.from(word)[0]).join("").toUpperCase();
  const [failedPhoto,setFailedPhoto]=useState("");
  const avatar=<span className="rail-avatar" aria-hidden="true">
    {picture && failedPhoto!==picture
      ? <Image src={picture} alt="" width={72} height={72} unoptimized referrerPolicy="no-referrer" onError={()=>setFailedPhoto(picture)}/>
      : initials||<UserRound size={18}/>}
  </span>;

  async function logout(){
    setBusy(true);
    setError("");
    try{
      const response=await fetch("/api/auth/logout",{method:"POST"});
      if(!response.ok)throw Error();
      window.location.replace("/login");
    }catch{
      setError("Sign-out failed. Check your connection and try again.");
      setBusy(false);
    }
  }

  return <>
    <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
      <Popover.Trigger className="rail-account" aria-label={`Account details for ${shortName||email}, ${roleLabel}`}>
        {avatar}
        <span className="rail-account-label">
          <strong>{shortName||"My account"}</strong>
          <small>{roleLabel}</small>
        </span>
        <ChevronDown size={15}/>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={10} align="start" className="rail-profile-position">
          <Popover.Popup className="rail-profile">
            <div className="rail-profile-heading">
              {avatar}
              <div>
                <Popover.Title>{displayName||email}</Popover.Title>
                {displayName&&<div className="rail-email">{email.slice(0,email.lastIndexOf("@")+1)}<wbr/>{email.slice(email.lastIndexOf("@")+1)}</div>}
                <Popover.Description aria-live="polite">
                  {roleLabel}
                </Popover.Description>
              </div>
            </div>
            <div className="rail-session">
              <div><ShieldCheck size={16}/>Current session <strong>{role==="unavailable"?"Unverified":role?"Active":"Checking…"}</strong></div>
              {signedInAt!==undefined&&<div><Clock3 size={16}/>Signed in
                <time dateTime={new Date(signedInAt).toISOString()}>
                  {new Date(signedInAt).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})}
                </time>
              </div>}
            </div>
            <button type="button" onClick={()=>{setMenuOpen(false);setError("");setConfirm(true)}}>
              <LogOut size={16}/>Sign out
            </button>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
    <Dialog open={confirm} onOpenChange={open=>{if(!busy)setConfirm(open)}}>
      <DialogContent className="logout-confirmation logout-refined" showCloseButton={!busy} onBackdropClick={()=>{if(!busy)setConfirm(false)}}>
        <div className="logout-identity">{avatar}<div><strong>{email}</strong><span>Cloudbreakr workspace</span></div></div>
        <div className="logout-confirm-copy">
          <DialogTitle>Sign out of this workspace?</DialogTitle>
          <DialogDescription>You’ll need to sign in again to access your dashboard.</DialogDescription>
        </div>
        {error&&<p className="text-destructive text-xs" role="alert">{error}</p>}
        <div className="logout-confirm-actions">
          <Button variant="outline" disabled={busy} onClick={()=>setConfirm(false)} autoFocus>Stay signed in</Button>
          <Button className="logout-confirm-submit" disabled={busy} onClick={()=>void logout()}>
            {busy?<Loader2 size={15} className="animate-spin"/>:<LogOut size={15}/>} {busy?"Signing out…":"Sign out"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
