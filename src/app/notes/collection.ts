import type {JSONContent} from '@tiptap/react';
export const fieldTypes=["Email","Username","Password","Custom"] as const;
type FieldType=typeof fieldTypes[number];
export type Cipher={iv:string;ciphertext:string};
export type Field = {id:string;type:FieldType;name:string;value:string;secret:boolean;sealed?:Cipher};
export type ItemLock={salt:string;iv:string;ciphertext:string}&({version:1|2}|{version:3;wrappedKey:string});
type Item = {lock?:ItemLock;id:string;title:string;labels:string[];created?:number;updated:number;pinned?:boolean;favorite?:boolean;folder?:"archive"|"trash";deletedAt?:number};
export type Revision = {title:string;text:string;doc?:JSONContent;updated:number};
export type Note = Item & {kind:"note";text:string;doc?:JSONContent;history?:Revision[]};
export type Credential = Item & {kind:"credential";fields:Field[]};
export type Bookmark = Item & {kind:"url";url:string;description?:string;favicon?:boolean};
export type Entry = Note | Credential | Bookmark;

export function newField(type:FieldType):Field {
  return {id:crypto.randomUUID(),type,name:type==="Custom"?"":type,value:"",secret:type==="Password"||type==="Custom"};
}

export function newEntry(kind:Entry["kind"]):Entry{
  const base={id:crypto.randomUUID(),title:"",labels:[],updated:0};
  if(kind==="url")return {...base,kind,url:""};
  return kind==="note"?{...base,kind,text:""}:{...base,kind,fields:[newField("Email")]};
}


export const tones=["amber","rose","lilac","peach","mint","sky","indigo","lime","crimson","slate"] as const;
export type Tone=typeof tones[number];
export type Colors=Record<string,Tone>;
type Collection<T> = {entries:T[];labels:string[];colors:Colors};

function validColors(input:unknown):Colors{
  if(!input||typeof input!=="object")return {};
  return Object.fromEntries(Object.entries(input).filter(([,tone])=>tones.includes(tone)));
}

// Older collections stored an array, with labels only on the individual entries.
function unpack(raw:string){
  const data=JSON.parse(raw);
  if(Array.isArray(data))return {entries:data,labels:[],colors:{}};
  if(!Array.isArray(data?.entries)||!Array.isArray(data.labels)||
    !data.labels.every((label:unknown)=>typeof label==="string"))throw Error("Invalid collection");
  return {entries:data.entries,labels:data.labels as string[],colors:validColors(data.colors)};
}

export function collectLabels(items:Entry[],labels:string[]=[]){
  return addLabels([],[...labels,...items.flatMap(item=>item.labels)].join(","));
}

export function changeLabel<T extends Entry>(item:T,previous:string,next:string):T {
  const matches=(value:string)=>value.toLowerCase()===previous.toLowerCase();
  if(!previous||!item.labels.some(matches))return item;
  return {...item,labels:item.labels.map(value=>matches(value)?next:value).filter(Boolean)};
}

export function readNotes(storage:Storage,username:string):Note[]{
  return readNoteCollection(storage,username).entries;
}

export function readNoteCollection(storage:Storage,username:string):Collection<Note>{
  const raw=storage.getItem("workspace-notes:v2:"+username);
  if(raw===null){
    const text=storage.getItem("workspace-notes:"+username);
    return {colors:{},labels:[],entries:text?[{kind:"note",id:"original",title:"Personal notes",labels:[],updated:0,text}]:[]};
  }
  const {entries:notes,labels,colors}=unpack(raw);
  if(!Array.isArray(notes)||!notes.every(n=>n?.kind==="note"&&typeof n.id==="string"&&
    typeof n.title==="string"&&typeof n.text==="string"&&Number.isFinite(n.updated)&&
    Array.isArray(n.labels)&&n.labels.every((l:unknown)=>typeof l==="string")))throw Error("Invalid notes");
  return {entries:notes,colors,labels:collectLabels(notes,labels)};
}

export function writeNotes(storage:Storage,username:string,notes:Note[],labels=collectLabels(notes),colors:Colors={}){
  const data=notes.map(({id,kind,title,labels,text,created,updated,doc,history,pinned,favorite,folder})=>{
    if(kind!=="note")throw Error("Only plain notes can be saved");
    return {id,kind,title,labels,text,created,updated,doc,history,pinned,favorite,folder};
  });
  storage.setItem("workspace-notes:v2:"+username,JSON.stringify({entries:data,labels,colors}));
}

export function addLabels(existing:string[],input:string){
  const labels=[...existing];
  for(const label of input.split(",").map(s=>s.trim()).filter(Boolean)){
    if(!labels.some(item=>item.toLowerCase()===label.toLowerCase()))labels.push(label);
  }
  return labels;
}

export function webAddress(input:string){
  try{
    const value=input.trim();
    const url=new URL(/^[a-z][a-z0-9+.-]*:/i.test(value)?value:"https://"+value);
    if(!["https:","http:"].includes(url.protocol)||url.username||url.password)return null;
    return url;
  }catch{return null}
}

export function readBookmarks(storage:Storage,username:string):Bookmark[]{
  return readUrlCollection(storage,username).entries;
}

export function readUrlCollection(storage:Storage,username:string):Collection<Bookmark>{
  const raw=storage.getItem("workspace-urls:"+username);
  if(raw===null)return {entries:[],labels:[],colors:{}};
  const {entries:bookmarks,labels,colors}=unpack(raw);
  if(!Array.isArray(bookmarks)||!bookmarks.every(b=>b?.kind==="url"&&typeof b.id==="string"&&
    typeof b.title==="string"&&typeof b.url==="string"&&webAddress(b.url)?.href===b.url&&Number.isFinite(b.updated)&&
    Array.isArray(b.labels)&&b.labels.every((label:unknown)=>typeof label==="string")))throw Error("Invalid URLs");
  return {entries:bookmarks,colors,labels:collectLabels(bookmarks,labels)};
}

export function writeBookmarks(storage:Storage,username:string,bookmarks:Bookmark[],labels=collectLabels(bookmarks),colors:Colors={}){
  const data=bookmarks.map(({id,kind,title,labels,url,created,updated,description,favicon,pinned,favorite,folder})=>{
    if(kind!=="url"||webAddress(url)?.href!==url)throw Error("Invalid URL");
    return {id,kind,title,labels,url,created,updated,description,favicon,pinned,favorite,folder};
  });
  storage.setItem("workspace-urls:"+username,JSON.stringify({entries:data,labels,colors}));
}

export type View="active"|"favorites"|"archive"|"trash";
export type Sort="updated"|"created"|"title";
export function visibleEntries<T extends Entry>(entries:T[],view:View,sort:Sort){
  return entries.filter(item=>view==="favorites"?item.favorite&&!item.folder:(item.folder??"active")===view)
    .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||
      (sort==="title"?a.title.localeCompare(b.title,undefined,{numeric:true}):(b[sort]??0)-(a[sort]??0)));
}

export function snapshot(note:Note):Revision{
  const {title,text,doc,updated}=note;
  return {title,text,doc,updated};
}

export function versions(saved:Note|undefined,next:Note){
  if(!saved)return [];
  const history=saved.history??[];
  if(saved.text===next.text&&saved.title===next.title&&JSON.stringify(saved.doc)===JSON.stringify(next.doc))return history;
  return [snapshot(saved),...history].slice(0,12);
}

export function labelTone(label:string,colors:Colors={}):Tone{
  const key=label.toLowerCase();
  if(Object.hasOwn(colors,key))return colors[key];
  let hash=0;
  for(const char of label.toLowerCase())hash=(hash*31+char.charCodeAt(0))|0;
  return tones[Math.abs(hash)%5];
}
