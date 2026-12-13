"use client";

import {useEffect,useEffectEvent,useRef,useState} from "react";
import {flushSync} from "react-dom";
import {AlertCircle,CalendarPlus,Check,Clock3,FileText,HardDrive,KeyRound,Link2,NotebookPen,Pencil,Plus,Save,Search,Pin,Star,Maximize2,Minimize2} from "lucide-react";
import {CategorySwitch,LibraryResults} from "./library-motion";
import {EntryActions,CollectionView,type Action} from "./library-tools";
import {labelTone,type Colors,type Tone,visibleEntries,versions,type Sort,type View,type Revision,changeLabel,newEntry,readNoteCollection,writeNotes,readUrlCollection,writeBookmarks,webAddress,type Bookmark,type Credential,type Entry,type Note} from "./collection";
import {RecycleBin} from "./recycle-bin";
import {LabelToneContext,LabelManager,LabelMenu,LabelPicker} from "./library-labels";
import {NoteText} from "./note-text";
import {Templates,type Template} from "./credential-tools";
import {EntryPreview,SiteIcon,CopyValue} from "./entry-preview";
import {useLibraryConfirmation} from "./library-confirmation";
import {CredentialFields} from "./credential-fields";
import {WorkspaceHeader} from "@/components/layout/workspace-header";
import {NotebookArt} from "./notebook-art";

const dateTime=new Intl.DateTimeFormat("en-GB",{
  day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kuala_Lumpur"
});

function EntryDates({entry}:{entry:Entry}){
  function timestamp(value?:number){
    if(!value||!Number.isFinite(value)||!Number.isFinite(new Date(value).getTime()))return <span>Not recorded</span>;
    return <time dateTime={new Date(value).toISOString()} title="Malaysia time (UTC+8)">{dateTime.format(value)}</time>;
  }
  return <dl className="nb-dates">
    <div><dt><CalendarPlus/>Created</dt><dd>{timestamp(entry.created)}</dd></div>
    <div><dt><Clock3/>Updated</dt><dd>{timestamp(entry.updated)}</dd></div>
  </dl>;
}

const labelKey=(value:string)=>value.trim().toLowerCase();

export function NotesEditor({username}:{username:string}){
  const {ask,dialog,confirming}=useLibraryConfirmation();
  const [notes,setNotes]=useState<Note[]>([]);
  const [bookmarks,setBookmarks]=useState<Bookmark[]>([]);
  const [urlError,setUrlError]=useState(false);
  const [view,setView]=useState<View>("active");
  const [sort,setSort]=useState<Sort>("updated");
  const [focus,setFocus]=useState(false);
  const focusTransition=useRef<ViewTransition|null>(null);
  function changeFocus(next:boolean){
    if(!document.startViewTransition||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      setFocus(next);
      return;
    }
    // Capture both layouts around the React commit, including the disappearing rails.
    const root=document.documentElement;
    focusTransition.current?.skipTransition();
    root.classList.add("nb-focusing");
    const transition=document.startViewTransition(()=>flushSync(()=>setFocus(next)));
    focusTransition.current=transition;
    void transition.finished.finally(()=>{
      if(focusTransition.current!==transition)return;
      focusTransition.current=null;
      root.classList.remove("nb-focusing");
    });
  }
  const [editing,setEditing]=useState(false);
  const [templates,setTemplates]=useState<Template[]>([]);
  const [credentials,setCredentials]=useState<Credential[]>([]);
  const [draft,setDraft]=useState<Entry>();
  const [dirty,setDirty]=useState(false);
  const [storageError,setStorageError]=useState(false);
  const [message,setMessage]=useState("");
  const [query,setQuery]=useState("");
  const [filters,setFilters]=useState<string[]>([]);
  const [colors,setColors]=useState<Record<Entry["kind"],Colors>>({note:{},url:{},credential:{}});
  const [catalog,setCatalog]=useState<Record<Entry["kind"],string[]>>({note:[],credential:[],url:[]});
  const editor=useRef<HTMLElement>(null);

  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      const palette={note:{},url:{},credential:{}};
      let loaded:Note[]=[];
      let note:string[]=[],url:string[]=[];
      try{
        const collection=readNoteCollection(localStorage,username);
        loaded=collection.entries;
        note=collection.labels;palette.note=collection.colors;
      }catch{setStorageError(true)}
      try{
        const collection=readUrlCollection(localStorage,username);
        setBookmarks(collection.entries);
        url=collection.labels;palette.url=collection.colors;
      }catch{setUrlError(true)}
      setColors(palette);
      setCatalog({note,url,credential:[]});
      setNotes(loaded);
      setDraft(visibleEntries(loaded,"active","updated")[0]??newEntry("note"));
    });
    return ()=>cancelAnimationFrame(frame);
  },[username]);

  useEffect(()=>{
    if(!dirty&&!credentials.length)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=""}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,credentials.length]);

  const autoSave=useEffectEvent(()=>save(true));
  useEffect(()=>{
    if(confirming||!dirty||draft?.kind!=="note"||storageError||(!draft.text.trim()&&!draft.title.trim()))return;
    const timer=setTimeout(autoSave,1400);
    return ()=>clearTimeout(timer);
  },[draft,dirty,storageError,confirming]);

  const shortcut=useEffectEvent((e:KeyboardEvent)=>{
    if(!draft||document.querySelector('[role="dialog"]'))return;
    if(e.defaultPrevented)return;
    if(e.key==="Escape"&&focus){changeFocus(false);return}
    if(!(e.ctrlKey||e.metaKey))return;
    if(e.key.toLowerCase()==="s"&&editing){e.preventDefault();save()}
    if(e.shiftKey&&e.key.toLowerCase()==="f"&&(saved||editing)){e.preventDefault();changeFocus(!focus)}
  });
  useEffect(()=>{
    window.addEventListener("keydown",shortcut);
    return ()=>window.removeEventListener("keydown",shortcut);
  },[]);

  if(!draft)return <p role="status">Opening personal library…</p>;
  const current=draft;
  const isCred=current.kind==="credential";
  const isUrl=current.kind==="url";
  const blocked=isUrl?urlError:!isCred&&storageError;
  const items:Entry[]=isCred?credentials:isUrl?bookmarks:notes;
  const labels=catalog[current.kind];
  const selectedKeys=new Set(filters.map(labelKey));
  const visible=visibleEntries(items,view,sort);
  const results=visible.filter(item=>(!filters.length||item.labels.some(l=>selectedKeys.has(labelKey(l))))&&
    [item.title,...item.labels,item.kind==="note"?item.text:item.kind==="url"?item.url+" "+(item.description??""):""].some(s=>s.toLowerCase().includes(labelKey(query))));
  const Icon=isCred?KeyRound:isUrl?Link2:FileText;
  const saved=items.find(item=>item.id===current.id);
  const preview=!!saved&&!editing;
  const noun=isUrl?"URL":current.kind;
  function resetEditor(editMode=false){
    setEditing(editMode);setDirty(false);setMessage("");
  }
  function persistUrls(next:Bookmark[],names=catalog.url,palette=colors.url){
    try{
      writeBookmarks(localStorage,username,next,names,palette);
      setBookmarks(next);return true;
    }catch{setMessage("Could not save URLs in this browser.");return false}
  }

  function edit(item:Entry){
    setDraft(item);setDirty(true);setMessage("");
  }
  function discardChanges(proceed:()=>void){
    if(!dirty)return proceed();
    ask({title:"Discard changes?",description:"You will lose your unsaved changes to this "+noun+".",action:"Discard",proceed});
  }
  function select(item:Entry){
    if(item.id!==current.id)discardChanges(()=>openEntry(item));
  }
  function startEntry(){
    discardChanges(()=>openEntry(newEntry(current.kind),true));
  }
  function openEntry(item:Entry,creating=false){
    if(item.kind!==current.kind||creating)setView("active");
    if(item.kind!==current.kind||!item.updated){setQuery("");setFilters([])}
    setDraft(item);resetEditor(creating);
    if(creating)requestAnimationFrame(()=>{
      editor.current?.querySelector<HTMLInputElement>(".nb-title")?.focus({preventScroll:true});
    });
  }
  function persist(next:Note[],names=catalog.note,palette=colors.note){
    try{
      writeNotes(localStorage,username,next,names,palette);
      setNotes(next);return true;
    }catch{setMessage("Save failed. Download a copy before leaving.");return false}
  }
  function updateLabels(previous:string,next:string,tone:Tone){
    const palette={...colors[current.kind]};
    if(previous)delete palette[labelKey(previous)];
    if(next)Object.defineProperty(palette,labelKey(next),{value:tone,enumerable:true,configurable:true});
    const names=previous?labels.map(l=>l===previous?next:l).filter(Boolean):[...labels,next];
    const updated=Date.now();
    const update=<T extends Entry,>(item:T)=>{
      if(previous===next)return item;
      const changed=changeLabel(item,previous,next);
      return changed===item?item:{...changed,updated};
    };
    if(isCred)setCredentials(credentials.map(update));
    else if(isUrl){if(!persistUrls(bookmarks.map(update),names,palette))return false}
    else if(!persist(notes.map(update),names,palette))return false;
    setColors({...colors,[current.kind]:palette});
    setCatalog({...catalog,[current.kind]:names});
    setDraft(saved?update(current):changeLabel(current,previous,next));
    if(previous)setFilters(filters.map(l=>l===previous?next:l).filter(Boolean));
    return true;
  }
  function save(auto=false){
    if(auto&&!dirty)return;
    if(!dirty){if(saved){setDraft(saved);setEditing(false)}return}
    const updated=Date.now();
    const common={created:saved?saved.created:updated,updated};
    let item:Entry;
    if(current.kind==="credential"){
      const fields=current.fields.filter(f=>f.value.length);
      if(!fields.length||fields.some(field=>!field.name.trim()))return setMessage("Enter a value and name each field.");
      item={...current,...common,title:current.title.trim()||"Credential "+(credentials.length+1),fields};
      setCredentials([item,...credentials.filter(c=>c.id!==item.id)]);
    }else if(current.kind==="url"){
      if(urlError)return;
      const address=webAddress(current.url);
      if(!address)return setMessage("Enter an HTTP or HTTPS address without embedded credentials.");
      item={...current,...common,url:address.href,title:current.title.trim()||address.hostname};
      if(!persistUrls([item,...bookmarks.filter(b=>b.id!==item.id)]))return;
    }else{
      if(storageError)return;
      if(!current.text.trim()&&!current.title.trim())return setMessage("Add a title or some text first.");
      item={...current,...common,title:current.title.trim()||current.text.trim().split("\n")[0].slice(0,80)};
      item.history=versions(saved?.kind==="note"?saved:undefined,item);
      if(!persist([item,...notes.filter(n=>n.id!==item.id)]))return;
    }
    if(auto){setDraft({...item,title:current.title});setDirty(false);setMessage("");return}
    setDraft(item);resetEditor();setQuery("");setFilters([]);setMessage("");
  }
  function remove(){
    const remaining=visible.filter(i=>i.id!==current.id);
    if(isCred)setCredentials(credentials.filter(c=>c.id!==current.id));
    else if(isUrl){if(!persistUrls(bookmarks.filter(b=>b.id!==current.id)))return}
    else if(!persist(notes.filter(n=>n.id!==current.id)))return;
    setFocus(false);
    setDraft(remaining[0]??newEntry(current.kind));
    resetEditor();setFilters([]);setQuery("");
  }
  function changeView(next:View){
    discardChanges(()=>{
      openEntry(visibleEntries(items,next,sort)[0]??newEntry(current.kind));
      setView(next);setFilters([]);setQuery("");
    });
  }

  function put(item:Entry){
    if(item.kind==="note")return persist([item,...notes.filter(n=>n.id!==item.id)]);
    if(item.kind==="url")return persistUrls([item,...bookmarks.filter(b=>b.id!==item.id)]);
    setCredentials([item,...credentials.filter(c=>c.id!==item.id)]);
    return true;
  }
  function restore(revision:Revision){
    if(current.kind!=="note")return;
    const next={...current,title:revision.title,text:revision.text,doc:revision.doc,updated:Date.now()};
    next.history=versions(current,next);
    if(put(next))setDraft(next);
  }
  function act(action:Action){
    if(action==="download")return download();
    if(action==="delete")return ask({title:"Delete "+noun+"?",description:"This permanently deletes "+current.title+" and its history.",action:"Delete",proceed:remove});
    let next={...current};
    if(action==="pin")next.pinned=!current.pinned;
    if(action==="favorite")next.favorite=!current.favorite;
    if(action==="archive")next.folder="archive";
    if(action==="trash")next.folder="trash";
    if(action==="restore")next.folder=undefined;
    if(action==="duplicate"){
      next={...current,id:crypto.randomUUID(),created:Date.now(),updated:Date.now(),title:(current.title.slice(0,113)+" (copy)"),pinned:false,favorite:false};
      if(next.kind==="note")next.history=[];
    }
    if(!put(next))return;
    if(action==="duplicate"||action==="restore"){
      setView("active");setFilters([]);setQuery("");openEntry(next);return;
    }
    if(!visibleEntries([next],view,sort).length){
      setFocus(false);
      openEntry(visible.find(item=>item.id!==current.id)??newEntry(current.kind));
    }else setDraft(next);
  }

  function download(){
    if(current.kind!=="note")return;
    const href=URL.createObjectURL(new Blob([current.text],{type:"text/plain;charset=utf-8"}));
    const link=document.createElement("a");
    link.href=href;link.download="cloudbreakr-notes.txt";link.click();
    setTimeout(()=>URL.revokeObjectURL(href),1000);
  }
  function binAction(item:Entry,restore:boolean){
    if(restore){
      if(!put({...item,folder:undefined}))return false;
    }else if(item.kind==="note"){
      if(!persist(notes.filter(n=>n.id!==item.id)))return false;
    }else if(item.kind==="url"){
      if(!persistUrls(bookmarks.filter(b=>b.id!==item.id)))return false;
    }else setCredentials(credentials.filter(c=>c.id!==item.id));
    if(current.kind===item.kind&&(current.id===item.id||(!editing&&!saved&&view==="active"&&restore))){
      if(view==="trash")openEntry(visible.find(i=>i.id!==item.id)??newEntry(item.kind));
      else openEntry({...item,folder:undefined});
    }
    return true;
  }
  const toneFor=(name:string)=>labelTone(name,colors[current.kind]);
  return <LabelToneContext.Provider value={toneFor}>
    {dialog}
    <header className="pipeline-header">
      <WorkspaceHeader section="notes">{null}</WorkspaceHeader>
      <section className="dash-heading nb-tools">
        <div className="title-line">
          <div className="pipeline-identity"><NotebookPen aria-hidden="true"/><h1>Personal library</h1></div>
          <CategorySwitch active={current.kind}>
        <button aria-pressed={current.kind==="note"} onClick={()=>current.kind!=="note"&&select(visibleEntries(notes,"active",sort)[0]??newEntry("note"))}><NotebookPen/>Notes <b>{notes.filter(n=>!n.folder).length}</b></button>
        <button aria-pressed={isUrl} onClick={()=>!isUrl&&select(visibleEntries(bookmarks,"active",sort)[0]??newEntry("url"))}><Link2/>URLs <b>{bookmarks.filter(n=>!n.folder).length}</b></button>
        <button aria-pressed={isCred} onClick={()=>!isCred&&select(visibleEntries(credentials,"active",sort)[0]??newEntry("credential"))}><KeyRound/>Credentials <b>{credentials.filter(n=>!n.folder).length}</b></button>
          </CategorySwitch>
        </div>
        <button className="nb-gold" onClick={startEntry}><Plus/><span key={noun}>New {noun}</span></button>
      </section>
    </header>
    <div className="nb-body" data-kind={current.kind} data-focus={focus}>
      <aside className="nb-list">
        <label className="nb-search" data-searching={!!query}><Search/><input type="search" aria-label="Search collection" placeholder={"Search "+noun+"s"} value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<small aria-live="polite">{results.length}</small>}</label>
        <div className="nb-labels nb-filters">
          <LabelManager key={current.kind} kind={current.kind} labels={labels} disabled={blocked} update={updateLabels}/>
          {labels.length>0&&<LabelMenu key={"filter-"+current.kind} labels={labels}
            filter selected={filters} onChange={setFilters}/>}
        </div>
        <CollectionView view={view} sort={sort} changeView={changeView} changeSort={setSort}/>
        <LibraryResults key={current.kind+"-"+view} order={JSON.stringify(results.map(item=>item.id))}>
          {editing&&!saved&&!query&&!filters.length&&<button aria-current="true" onClick={()=>editor.current?.querySelector<HTMLInputElement>(".nb-title")?.focus()}>
            <Icon/><span><strong>{current.title||"Untitled "+noun}</strong><small>New draft</small></span>
          </button>}
          {results.map(item=><button key={item.id} aria-current={item.id===current.id} onClick={()=>select(item)}>
            {item.kind==="url"?<SiteIcon entry={item}/>:<Icon/>}<span><strong>{item.title}</strong>
            {item.labels.length>0&&<small className="nb-row-labels" title={item.labels.join(", ")} aria-label={item.labels.join(", ")}>
              {item.labels.slice(0,2).map(name=><span key={name} data-tone={toneFor(name)}>{name}</span>)}
              {item.labels.length>2&&<span className="nb-more">+{item.labels.length-2}</span>}
            </small>}</span>{item.pinned&&<Pin/>}{item.favorite&&<Star/>}
          </button>)}
          {!results.length&&(query||filters.length>0)&&<p>No matching {noun}s.</p>}
        </LibraryResults>
        <NotebookArt kind={current.kind}/>
        <footer className="nb-storage">
          <span title={isCred?"In memory until you leave":"Saved only in this browser"}>
            <HardDrive/>{isCred?"Temporary":"Browser only"}
          </span>
          <RecycleBin entries={[...notes,...bookmarks,...credentials].filter(item=>item.folder==="trash")} onAction={binAction}/>
        </footer>
      </aside>
      {!editing&&!saved?<section className="nb-empty" key={current.kind} aria-label={noun+" collection"}>
        <div role="status">
          {view!=="active"?<><Icon/><h2>{view==="archive"?"Archive":view==="trash"?"Recycle bin":"Favourites"} is empty</h2><p>Use the item menu to organise your library.</p></>:blocked?<><AlertCircle/><h2>Unable to load {noun}s</h2>
            <p>Browser storage is unavailable or unreadable. Saving is disabled to protect your entries.</p></>:<>
            <Icon aria-hidden="true"/>
            <h2>No {noun}s yet</h2>
            <p>Click <strong>New {noun}</strong> above to {isUrl?"save your first link":isCred?"create a temporary draft with sample values":"write your first note"}.</p>
          </>}
        </div>
      </section>:<section ref={editor} key={current.id} className="nb-editor" aria-label={noun+(preview?" preview":" editor")}>
        <header>
          <span className="nb-state" key={dirty?"pending":"ready"} role="status" data-dirty={dirty}>{dirty?(current.kind==="note"&&!message&&!blocked&&(current.text.trim()||current.title.trim())?"Saving\u2026":"Unsaved changes"):!saved?"New "+noun:isCred?"Temporary":"Saved locally"}</span>
          <button title="Focus mode (Ctrl Shift F)" aria-label={focus?"Exit focus mode":"Focus mode"} onClick={()=>changeFocus(!focus)}>{focus?<Minimize2/>:<Maximize2/>}</button>
          {preview&&current.kind==="note"&&<CopyValue name="note" value={current.text}/>}
          {preview?<><EntryActions entry={current} act={act} restore={restore}/>
          {!current.folder&&<button className="nb-save" onClick={()=>setEditing(true)}><Pencil/>Edit</button>}</>:<>
          {(dirty||!saved)&&<button onClick={()=>discardChanges(()=>{setFocus(false);openEntry(saved??visible[0]??newEntry(current.kind))})}>Cancel</button>}
          <button className="nb-save" onClick={()=>save()} disabled={(!dirty&&!saved)||blocked}>{dirty?<Save/>:<Check/>}{!dirty&&saved?"Done":isCred?"Keep draft":"Save"}</button></>}
        </header>
        {isCred&&<p className="nb-warning"><AlertCircle/><span><strong>Temporary preview.</strong> Use sample values only. Entries disappear when you leave or refresh this page.</span></p>}
        {blocked&&<p className="nb-warning" role="alert">Could not read browser storage. Saving is disabled to protect existing entries.</p>}
        {message&&<p className="nb-warning" role="alert">{message}</p>}
        <div className="nb-content" key={preview?"preview":"edit"}>
        {preview?<EntryPreview entry={current}/>:<>
        <input className="nb-title" aria-label="Title" placeholder={isCred?"Credential title (optional)":isUrl?"URL title (optional)":"Untitled note"} maxLength={120}
          value={current.title} onChange={e=>edit({...current,title:e.target.value})}/>
        <LabelPicker labels={labels} selected={current.labels} onChange={labels=>edit({...current,labels})}/>
        {current.kind==="note"?<NoteText note={current} onChange={(text,doc)=>edit({...current,text,doc})}/>:current.kind==="url"?<><label className="nb-url">URL
          <input type="url" placeholder="https://example.com" autoComplete="off" spellCheck={false} value={current.url} onChange={e=>edit({...current,url:e.target.value})}/>
        </label>
        <label className="nb-url">Description
          <textarea value={current.description??""} maxLength={1000} placeholder="What is this link for?" onChange={e=>edit({...current,description:e.target.value})}/>
        </label>
        <label className="nb-favicon"><input type="checkbox" checked={!!current.favicon} onChange={e=>edit({...current,favicon:e.target.checked})}/>Load the favicon from this site automatically (HTTPS only)</label>
        </>:<>
        <Templates fields={current.fields} templates={templates} setTemplates={setTemplates} change={fields=>edit({...current,fields})}/>
        <CredentialFields fields={current.fields}
          confirmRemove={proceed=>ask({title:"Remove field?",description:"This will remove the field and its value from this draft.",action:"Remove",proceed})} onChange={fields=>edit({...current,fields})}/></>}
        </>}
        {saved&&<EntryDates entry={saved}/>}
        </div>
      </section>}
    </div>
  </LabelToneContext.Provider>;
}
