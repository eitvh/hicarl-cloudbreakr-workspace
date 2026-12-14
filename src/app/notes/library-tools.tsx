"use client";

import {useState} from "react";
import {diffWordsWithSpace} from "diff";
import {Popover} from "@base-ui/react/popover";
import {Dialog} from "@base-ui/react/dialog";
import {Archive,ArrowDownWideNarrow,Check,ChevronDown,Copy,Download,Ellipsis,History,Inbox,Pin,RotateCcw,Star,Trash2,X} from "lucide-react";
import type {Entry,Note,Revision,Sort,View} from "./collection";
import {LibrarySelect} from "./library-motion";
import {NoteText} from "./note-text";

const views={active:"All items",favorites:"Favourites",archive:"Archive",trash:"Recycle bin"};
const sorts={updated:"Last updated",created:"Date created",title:"Alphabetical"};
export function CollectionView({view,sort,changeView,changeSort}:{view:View;sort:Sort;changeView:(view:View)=>void;changeSort:(sort:Sort)=>void}){
  return <div className="nb-view">
    <Popover.Root>
      <Popover.Trigger>{views[view]} <ChevronDown/></Popover.Trigger>
      <Popover.Portal><Popover.Positioner align="start" sideOffset={6} className="nb-label-position">
        <Popover.Popup className="nb-label-popup nb-menu">
          <Popover.Title className="nb-menu-heading">View</Popover.Title>
          {(Object.keys(views) as View[]).map(key=>{
            const Icon={active:Inbox,favorites:Star,archive:Archive,trash:Trash2}[key];
            return <Popover.Close key={key} aria-pressed={view===key} onClick={()=>changeView(key)}><Icon/>{views[key]}{view===key&&<Check/>}</Popover.Close>;
          })}
        </Popover.Popup>
      </Popover.Positioner></Popover.Portal>
    </Popover.Root>
    <Popover.Root>
      <Popover.Trigger aria-label="Sort entries" title={sorts[sort]}><ArrowDownWideNarrow/>{sorts[sort]}</Popover.Trigger>
      <Popover.Portal><Popover.Positioner align="end" sideOffset={6} className="nb-label-position">
        <Popover.Popup className="nb-label-popup nb-menu">
          <Popover.Title className="nb-menu-heading">Sort by</Popover.Title>
          {(Object.keys(sorts) as Sort[]).map(key=><Popover.Close key={key} aria-pressed={sort===key} onClick={()=>changeSort(key)}>{sorts[key]}{key===sort&&<Check/>}</Popover.Close>)}
        </Popover.Popup>
      </Popover.Positioner></Popover.Portal>
    </Popover.Root>
  </div>;
}

export type Action="pin"|"favorite"|"duplicate"|"archive"|"restore"|"trash"|"delete"|"download";
export function EntryActions({entry,act,restore}:{entry:Entry;act:(action:Action)=>void;restore:(revision:Revision)=>void}){
  const [history,setHistory]=useState(false);
  const [index,setIndex]=useState(0);
  const revision=entry.kind==="note"?entry.history?.[index]:undefined;
  return <>
    <Popover.Root>
      <Popover.Trigger aria-label="More actions"><Ellipsis/></Popover.Trigger>
      <Popover.Portal><Popover.Positioner align="end" sideOffset={6} className="nb-label-position">
        <Popover.Popup className="nb-label-popup nb-menu">
          <Popover.Title className="nb-menu-heading">Actions</Popover.Title>
          {!entry.folder&&<>
            <Popover.Close onClick={()=>act("pin")}><Pin/>{entry.pinned?"Unpin":"Pin to top"}</Popover.Close>
            <Popover.Close onClick={()=>act("favorite")}><Star/>{entry.favorite?"Remove favourite":"Add to favourites"}</Popover.Close>
            <Popover.Close onClick={()=>act("duplicate")}><Copy/>Duplicate</Popover.Close>
          </>}
          {entry.kind==="note"&&<>
            <Popover.Close onClick={()=>act("download")}><Download/>Download .txt</Popover.Close>
            {!entry.folder&&<Popover.Close onClick={()=>{setIndex(0);setHistory(true)}}><History/>Version history</Popover.Close>}
          </>}
          {entry.folder?<Popover.Close onClick={()=>act("restore")}><RotateCcw/>Restore</Popover.Close>:
            <Popover.Close onClick={()=>act("archive")}><Archive/>Archive</Popover.Close>}
          <Popover.Close className="nb-danger" onClick={()=>act(entry.folder==="trash"?"delete":"trash")}><Trash2/>{entry.folder==="trash"?"Delete permanently":"Move to recycle bin"}</Popover.Close>
        </Popover.Popup>
      </Popover.Positioner></Popover.Portal>
    </Popover.Root>
    {entry.kind==="note"&&<HistoryDialog note={entry} revision={revision} index={index} select={setIndex} open={history} close={setHistory} restore={restore}/>}
  </>;
}

function HistoryDialog({note,revision,index,select,open,close,restore}:{
  note:Note;revision?:Revision;index:number;select:(n:number)=>void;open:boolean;close:(v:boolean)=>void;restore:(revision:Revision)=>void;
}){
  return <Dialog.Root open={open} onOpenChange={close}>
    <Dialog.Portal>
      <Dialog.Backdrop className="nb-backdrop"/>
      <Dialog.Popup className="nb-confirm nb-manager nb-history">
        <Dialog.Close className="nb-dismiss" aria-label="Close history"><X size={18}/></Dialog.Close>
        <Dialog.Title>Version history</Dialog.Title>
        <Dialog.Description>Current note · <strong>{note.title}</strong></Dialog.Description>
        {revision?<>
          <div className="nb-version-label">Compare with <span>UTC+8</span></div>
          <LibrarySelect label="Previous version" value={index} onSelect={select}
            options={(note.history??[]).map((v,i)=>(i?i+1+" versions ago":"Previous")+" · "+(v.updated?new Date(v.updated).toLocaleString("en-GB",{timeZone:"Asia/Kuala_Lumpur"}):"Original"))}/>
          <VersionChanges key={index} note={note} revision={revision}/>
          <Dialog.Close className="nb-done" onClick={()=>restore(revision)}><RotateCcw size={15}/>Restore selected version</Dialog.Close>
        </>:<p>No earlier versions yet.</p>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}

function VersionChanges({note,revision}:{note:Note;revision:Revision}){
  const [preview,setPreview]=useState(false);
  const renamed=revision.title!==note.title;
  const edited=revision.text!==note.text;
  const formatted=!edited&&JSON.stringify(revision.doc)!==JSON.stringify(note.doc);
  // Bound the work for large rewrites. Fall back to highlighting both full texts.
  const parts=edited&&!preview?diffWordsWithSpace(revision.text,note.text,{maxEditLength:500})??[
    {value:revision.text,removed:true,added:false},{value:note.text,added:true,removed:false}
  ]:[];
  return <div className="nb-comparison">
    <div className="nb-version-bar">
      <strong>{preview?"Selected version":"Changes since this version"}</strong>
      <button type="button" onClick={()=>setPreview(!preview)}>{preview?"Show changes":"Preview"}</button>
    </div>
    <div className="nb-version-body" key={String(preview)}>
      {preview?<><strong>{revision.title}</strong><NoteText note={revision}/></>:<>
        {renamed?<section>
          <h3>Title changed</h3>
          <div className="nb-title-change"><span>Previous</span><del>{revision.title}</del></div>
          <div className="nb-title-change"><span>Current</span><ins>{note.title}</ins></div>
        </section>:<section><h3>Title unchanged</h3></section>}
        <section>
          {edited?<>
            <h3>Text changed <span><del>Removed</del> <ins>Added</ins></span></h3>
            <div className="nb-text-diff">{parts.map((part,i)=>part.removed?<del key={i}>{part.value}</del>:
              part.added?<ins key={i}>{part.value}</ins>:part.value)}</div>
          </>:formatted?<>
            <h3>Formatting or structure changed</h3>
            <small>Previous</small><NoteText note={revision}/>
            <small>Current</small><NoteText note={note}/>
          </>:<><h3>Text unchanged</h3><div className="nb-text-diff">{note.text||"Empty note"}</div></>}
        </section>
      </>}
    </div>
  </div>;
}
