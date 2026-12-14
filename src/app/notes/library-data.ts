import {fieldTypes,tones,webAddress,type Note,type Bookmark,type Credential,type Colors,type Entry} from "./collection.ts";
import type {Template} from "./credential-tools";

export type Library={
  notes:Note[];bookmarks:Bookmark[];credentials:Credential[];templates:Template[];
  catalog:Record<Entry["kind"],string[]>;colors:Record<Entry["kind"],Colors>;
};

const strings=(value:unknown)=>Array.isArray(value)&&value.every(v=>typeof v==="string");
function field(f:Credential["fields"][number]){
  return fieldTypes.includes(f?.type)&&typeof f.name==="string"&&typeof f.secret==="boolean";
}
function entry(e:Entry){
  if(e?.lock!==undefined){
    const lock=e.lock;
    if((lock?.version!==1&&lock?.version!==2&&!(lock?.version===3&&typeof lock.wrappedKey==="string"&&lock.wrappedKey.length===344))||typeof lock.salt!=="string"||lock.salt.length!==24||
      typeof lock.iv!=="string"||lock.iv.length!==16||typeof lock.ciphertext!=="string"||lock.ciphertext.length<24)return false;
    if(e.kind==="note"?(e.text!==""||e.doc||e.history):e.kind==="url"?(e.url!==""||e.description||e.favicon):e.fields?.length!==0)return false;
  }
  return typeof e?.id==="string"&&typeof e.title==="string"&&strings(e.labels)&&Number.isFinite(e.updated);
}
export function validLibrary(value:unknown):value is Library{
  const data=value as Library;
  return Array.isArray(data?.notes)&&data.notes.every(n=>entry(n)&&n.kind==="note"&&typeof n.text==="string"&&
      (n.history===undefined||Array.isArray(n.history)&&n.history.every(h=>typeof h?.text==="string"&&typeof h.title==="string"&&Number.isFinite(h.updated))))&&
    Array.isArray(data.bookmarks)&&data.bookmarks.every(b=>entry(b)&&b.kind==="url"&&typeof b.url==="string"&&(b.lock||webAddress(b.url)?.href===b.url))&&
    Array.isArray(data.credentials)&&data.credentials.every(c=>entry(c)&&c.kind==="credential"&&Array.isArray(c.fields)&&
      c.fields.every(f=>field(f)&&typeof f.id==="string"&&typeof f.value==="string"))&&
    Array.isArray(data.templates)&&data.templates.every(t=>typeof t?.name==="string"&&Array.isArray(t.fields)&&
      t.fields.every(f=>field({...f,id:"",value:""})&&!("value" in f)))&&
    (["note","url","credential"] as const).every(k=>strings(data.catalog?.[k])&&data.colors?.[k]&&
      typeof data.colors[k]==="object"&&Object.values(data.colors[k]).every(t=>tones.includes(t)));
}
