"use client";

import {useEffect,useEffectEvent,useRef,useState} from "react";
import {flushSync} from "react-dom";
import {CalendarPlus,Check,Clock3,FileText,LockKeyhole,KeyRound,Link2,NotebookPen,PencilLine,Plus,Save,Search,Expand,Shrink} from "lucide-react";
import {ItemActions,LockIcon} from "./item-actions";
import {CategorySwitch,LibraryResults} from "./library-motion";
import {EntryActions,CollectionView,type Action} from "./library-tools";
import {labelTone,type Tone,visibleEntries,versions,type Sort,type View,type Revision,changeLabel,newEntry,webAddress,type Bookmark,type Credential,type Entry,type Note} from "./collection";
import {RecycleBin} from "./recycle-bin";
import {binItems,cleanLibrary,expired,expiresAt,moveToBin} from "./retention";
import {LabelToneContext,LabelManager,LabelMenu,LabelPicker} from "./library-labels";
import {NoteText} from "./note-text";
import {useLibrarySync,type InitialLibrary} from "./library-sync";
import {VaultGate} from "./vault-gate";
import {sealEntry} from "./vault-crypto";
import {Templates} from "./credential-tools";
import {EntryPreview,SiteIcon,CopyValue} from "./entry-preview";
import {useLibraryConfirmation} from "./library-confirmation";
import {CredentialFields} from "./credential-fields";
import {WorkspaceHeader} from "@/components/layout/workspace-header";
import {NotebookArt} from "./notebook-art";
import {ItemLockDialog,LockedItem} from "./item-security";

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

function duplicateEntry(entry:Entry):Entry{
  const created=Date.now();
  const copy={...entry,id:crypto.randomUUID(),created,updated:created,title:entry.title.slice(0,113)+" (copy)",pinned:false,favorite:false};
  if(copy.kind==="note")copy.history=[];
  return copy;
}

export function NotesEditor({username}:{username:string}){
  return <VaultGate key={username} account={username}>{initial=>
    <PrivateEditor username={username} initial={initial}/>}</VaultGate>;
}

function PrivateEditor({username,initial}:{username:string;initial:InitialLibrary}){
  const [data,setData]=useState(()=>cleanLibrary(initial.data,Date.now()));
  const trash=binItems(data);
  const deadline=trash.reduce((first,item)=>Math.min(first,expiresAt(item)),Infinity);
  const {notes,bookmarks,credentials,templates,colors,catalog}=data;
  const {status,retry}=useLibrarySync(initial,data);
  function setCredentials(credentials:Credential[]){setData(prev=>({...prev,credentials}))}
  const {ask,dialog,confirming}=useLibraryConfirmation();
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
  const [draft,setDraft]=useState<Entry>(()=>visibleEntries(notes,"active","updated")[0]??newEntry("note"));
  const [dirty,setDirty]=useState(false);
  const [protect,setProtect]=useState(false);
  const [sealing,setSealing]=useState(false);
  const [locking,setLocking]=useState<Entry>();
  const [itemView,setItemView]=useState<"prompt"|"preview">();
  const [message,setMessage]=useState("");
  const [query,setQuery]=useState("");
  const [filters,setFilters]=useState<string[]>([]);
  const editor=useRef<HTMLElement>(null);

  useEffect(()=>{
    if(!dirty&&status==="saved")return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=""}
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,status]);

  const current=draft;
  const isCred=current.kind==="credential";
  const isUrl=current.kind==="url";
  const blocked=status==="conflict";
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
    setProtect(false);
    setEditing(editMode);setDirty(false);setMessage("");
  }
  function persistUrls(bookmarks:Bookmark[]){
    setData(prev=>({...prev,bookmarks}));
    return true;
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
    setItemView(undefined);
    if(item.kind!==current.kind||creating)setView("active");
    if(item.kind!==current.kind||!item.updated){setQuery("");setFilters([])}
    setDraft(item);resetEditor(creating);
    if(creating)requestAnimationFrame(()=>{
      editor.current?.querySelector<HTMLInputElement>(".nb-title")?.focus({preventScroll:true});
    });
  }
  function persist(notes:Note[]){
    setData(prev=>({...prev,notes}));
    return true;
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
    else if(isUrl){if(!persistUrls(bookmarks.map(update)))return false}
    else if(!persist(notes.map(update)))return false;
    setData(prev=>({...prev,colors:{...prev.colors,[current.kind]:palette},catalog:{...prev.catalog,[current.kind]:names}}));
    setDraft(saved?update(current):changeLabel(current,previous,next));
    if(previous)setFilters(filters.map(l=>l===previous?next:l).filter(Boolean));
    return true;
  }
  function put(item:Entry){
    if(item.kind==="note")return persist([item,...notes.filter(n=>n.id!==item.id)]);
    if(item.kind==="url")return persistUrls([item,...bookmarks.filter(b=>b.id!==item.id)]);
    setCredentials([item,...credentials.filter(c=>c.id!==item.id)]);
    return true;
  }
  async function save(auto=false){
    if(sealing||blocked||auto&&(!dirty||protect)||protect&&status!=="saved")return;
    if(!dirty&&!protect){if(saved){setDraft(saved);resetEditor()}return}
    const updated=Date.now();
    const common={created:saved?saved.created:updated,updated};
    let item:Entry;
    if(current.kind==="credential"){
      const fields=current.fields.filter(f=>f.value.length||f.sealed);
      if(!fields.length||fields.some(field=>!field.name.trim()))return setMessage("Enter a value and name each field.");
      item={...current,...common,title:current.title.trim()||"Credential "+(credentials.length+1),fields};
      setSealing(true);
      try{item=await sealEntry(initial.vault,item)}
      catch{return setMessage("Encryption failed. Your changes have not been saved.")}
      finally{setSealing(false)}
    }else if(current.kind==="url"){
      const address=webAddress(current.url);
      if(!address)return setMessage("Enter an HTTP or HTTPS address without embedded credentials.");
      item={...current,...common,url:address.href,title:current.title.trim()||address.hostname};
    }else{
      if(!current.text.trim()&&!current.title.trim())return setMessage("Add a title or some text first.");
      item={...current,...common,title:current.title.trim()||current.text.trim().split("\n")[0].slice(0,80)};
      item.history=versions(saved?.kind==="note"?saved:undefined,item);
    }
    if(protect){setLocking(item);return}
    put(item);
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

  function rowLock(item:Entry){
    if(item.lock){
      if(item.id===current.id)setItemView(itemView==="preview"?undefined:"prompt");
      else discardChanges(()=>{openEntry(item);setItemView("prompt")});
    }else if(editing&&current.id===item.id)setProtect(!protect);
    else setLocking(item);
  }
  function replaceProtection(next:Entry){
    if(status!=="saved"||next.kind!==current.kind)return;
    if(put(next)){
      setLocking(undefined);
      if(next.id!==current.id)return;
      setItemView(undefined);
      resetEditor();
      setFilters([]);
      setDraft(next);
      setQuery("");
      setFocus(false);
    }
  }
  function restore(revision:Revision){
    if(current.kind!=="note")return;
    const next={...current,title:revision.title,text:revision.text,doc:revision.doc,updated:Date.now()};
    next.history=versions(current,next);
    if(put(next))setDraft(next);
  }
  function toggleFlag(item:Entry,flag:"pinned"|"favorite"){
    const value=!item[flag];
    if(blocked||!put({...item,[flag]:value})||item.id!==current.id)return;
    if(preview&&view==="favorites"&&flag==="favorite"&&!value){
      setFocus(false);
      openEntry(results.find(other=>other.id!==item.id)??newEntry(item.kind));
      return;
    }
    // Only the saved version goes to sync. Keep any edits in the draft.
    setDraft(prev=>({...prev,[flag]:value}));
  }
  function act(action:Action){
    if(action==="download")return download();
    if(action==="pin"||action==="favorite")return toggleFlag(current,action==="pin"?"pinned":"favorite");
    if(action==="trash")return ask({title:"Move "+noun+" to recycle bin?",description:"You have 7 days to restore “"+current.title+"” before it’s permanently deleted.",action:"Move to bin",proceed:()=>changeFolder("trash")});
    if(action==="delete")return ask({title:"Delete "+noun+"?",description:"This permanently deletes "+current.title+" and its history.",action:"Delete",proceed:remove});
    changeFolder(action);
  }
  function changeFolder(action:"trash"|"archive"|"restore"|"duplicate"){
    let next={...current};
    if(action==="archive")next.folder="archive";
    if(expired(current))return;
    if(action==="trash")next=moveToBin(current);
    if(action==="restore"){next.folder=undefined;delete next.deletedAt}
    if(action==="duplicate")next=duplicateEntry(current);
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
    if(blocked||expired(item))return false;
    const restored={...item,folder:undefined,deletedAt:undefined};
    if(restore){
      if(!put(restored))return false;
    }else if(item.kind==="note"){
      if(!persist(notes.filter(n=>n.id!==item.id)))return false;
    }else if(item.kind==="url"){
      if(!persistUrls(bookmarks.filter(b=>b.id!==item.id)))return false;
    }else setCredentials(credentials.filter(c=>c.id!==item.id));
    if(current.kind===item.kind&&(current.id===item.id||(!editing&&!saved&&view==="active"&&restore))){
      if(view==="trash")openEntry(visible.find(i=>i.id!==item.id)??newEntry(item.kind));
      else openEntry(restored);
    }
    return true;
  }
  const expireTrash=useEffectEvent((now:number)=>{
    if(expired(current,now)){
      setFocus(false);
      openEntry(visible.find(item=>!expired(item,now))??newEntry(current.kind));
    }
    setData(prev=>cleanLibrary(prev,now));
  });
  useEffect(()=>{
    if(!Number.isFinite(deadline))return;
    let timer:number;
    function check(){
      clearTimeout(timer);
      const now=Date.now();
      const delay=deadline-now;
      if(delay<=0)expireTrash(now);
      else timer=window.setTimeout(check,delay);
    }
    check();
    document.addEventListener("visibilitychange",check);
    window.addEventListener("pageshow",check);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener("visibilitychange",check);
      window.removeEventListener("pageshow",check);
    };
  },[deadline]);
  const autoSave=useEffectEvent(()=>save(true));
  useEffect(()=>{
    if(protect||locking||confirming||!dirty||draft?.kind!=="note"||(!draft.text.trim()&&!draft.title.trim()))return;
    const timer=setTimeout(autoSave,1400);
    return ()=>clearTimeout(timer);
  },[draft,dirty,confirming,protect,locking]);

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


  const toneFor=(name:string)=>labelTone(name,colors[current.kind]);
  return <LabelToneContext.Provider value={toneFor}>
    {dialog}
    {locking&&<ItemLockDialog mode="lock" account={username} entry={locking} close={()=>setLocking(undefined)} done={replaceProtection}/>}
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
    {status==="error"&&<div role="alert" className="nb-warning">Changes haven’t reached Vault. Keep this tab open. <button onClick={retry}>Retry save</button></div>}
    {blocked&&<div role="alert" className="nb-warning">Your library changed elsewhere. Copy unsaved changes before reloading. <button onClick={()=>location.reload()}>Reload</button></div>}
    <div className="nb-body" data-kind={current.kind} data-focus={focus} inert={sealing}>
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
          {results.map(item=><div className="nb-result" key={item.id}>
            <button aria-current={item.id===current.id} onClick={()=>select(item)}>
            {item.lock&&item.folder?<LockKeyhole aria-label="Locked"/>:item.kind==="url"&&!item.lock?<SiteIcon entry={item}/>:<Icon/>}<span><strong>{item.title}</strong>
            {item.labels.length>0&&<small className="nb-row-labels" title={item.labels.join(", ")} aria-label={item.labels.join(", ")}>
              {item.labels.slice(0,2).map(name=><span key={name} data-tone={toneFor(name)}>{name}</span>)}
              {item.labels.length>2&&<span className="nb-more">+{item.labels.length-2}</span>}
            </small>}</span>
            </button>
            {!item.folder&&<ItemActions item={item} disabled={blocked} lockDisabled={!item.lock&&status!=="saved"}
              editing={editing&&item.id===current.id} protect={protect} temporary={item.id===current.id&&itemView==="preview"}
              onLock={()=>rowLock(item)} onToggle={flag=>toggleFlag(item,flag)}/>}
          </div>)}
          {!results.length&&(query||filters.length>0)&&<p>No matching {noun}s.</p>}
        </LibraryResults>
        <NotebookArt kind={current.kind}/>
        <footer className="nb-storage">
          <span>{dirty?"Unsaved":status==="saved"?"Synced":status==="saving"?"Saving…":"Unsaved"}</span>
          <RecycleBin entries={trash} onAction={binAction}/>
        </footer>
      </aside>
      {current.lock?<LockedItem key={current.kind+current.id+":"+!!itemView} entry={current} account={username}
        view={itemView} setView={setItemView}
        disabled={status!=="saved"} replace={replaceProtection}/>:
      !editing&&!saved?<section className="nb-empty" key={current.kind} aria-label={noun+" collection"}>
        <div role="status">
          {view!=="active"?<><Icon/><h2>{view==="archive"?"Archive":view==="trash"?"Recycle bin":"Favourites"} is empty</h2><p>Use the item menu to organise your library.</p></>:<>
            <Icon aria-hidden="true"/>
            <h2>No {noun}s yet</h2>
            <p>Click <strong>New {noun}</strong> above to {isUrl?"save your first link":isCred?"save your first credential":"write your first note"}.</p>
          </>}
        </div>
      </section>:<section ref={editor} key={current.id} className="nb-editor" aria-label={noun+(preview?" preview":" editor")}>
        <header>
          <span className="nb-state" key={dirty?"pending":"ready"} role="status" data-dirty={dirty}>{protect?"Lock on save":dirty?(current.kind==="note"&&!message&&!blocked&&(current.text.trim()||current.title.trim())?"Saving\u2026":"Unsaved changes"):!saved?"New "+noun:status==="saved"?"Saved in Vault":status==="saving"?"Saving…":"Unsaved changes"}</span>
          <button title="Focus mode (Ctrl Shift F)" aria-label={focus?"Exit focus mode":"Focus mode"} onClick={()=>changeFocus(!focus)}>{focus?<Shrink/>:<Expand/>}</button>
          {preview&&current.kind==="note"&&<CopyValue name="note" value={current.text}/>}
          {preview?<>{!current.folder&&<button title="Lock item" aria-label="Lock item" disabled={status!=="saved"} onClick={()=>setLocking(current)}><LockIcon/></button>}
          <EntryActions entry={current} act={act} restore={restore}/>
          {!current.folder&&<button className="nb-save" onClick={()=>setEditing(true)}><PencilLine/>Edit</button>}</>:<>
          <button title="Lock on save" aria-label="Lock on save" aria-pressed={protect} onClick={()=>setProtect(!protect)}><LockIcon closed={protect}/></button>
          {(dirty||!saved||protect)&&<button onClick={()=>discardChanges(()=>{setFocus(false);openEntry(saved??visible[0]??newEntry(current.kind))})}>Cancel</button>}
          <button className="nb-save" onClick={()=>save()} disabled={(!dirty&&!saved)||blocked||(protect&&status!=="saved")}>{dirty?<Save/>:<Check/>}{protect?"Save & lock":!dirty&&saved?"Done":"Save"}</button></>}
        </header>
        {protect&&<p className="nb-warning"><LockKeyhole/>Only this item will be locked.{current.kind==="note"?" Autosave is paused.":""}</p>}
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
        <Templates fields={current.fields} templates={templates} setTemplates={templates=>setData(prev=>({...prev,templates}))} change={fields=>edit({...current,fields})}/>
        <CredentialFields fields={current.fields}
          confirmRemove={proceed=>ask({title:"Remove field?",description:"This will remove the field and its value from this draft.",action:"Remove",proceed})} onChange={fields=>edit({...current,fields})}/></>}
        </>}
        {saved&&<EntryDates entry={saved}/>}
        </div>
      </section>}
    </div>
  </LabelToneContext.Provider>;
}
