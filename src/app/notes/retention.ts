import type {Entry} from "./collection";
import type {Library} from "./library-data";

export const retentionMs=7*24*60*60*1000;
export const expiresAt=(item:Entry)=>(item.deletedAt??Infinity)+retentionMs;
export const expired=(item:Entry,now=Date.now())=>item.folder==="trash"&&expiresAt(item)<=now;
export const moveToBin=(item:Entry,now=Date.now()):Entry=>({...item,folder:"trash",deletedAt:now});
export const binItems=(data:Library)=>[...data.notes,...data.bookmarks,...data.credentials].filter(i=>i.folder==="trash");

// Pre-retention items have only an edit time. Give them a full recovery window.
export function cleanLibrary(data:Library,now:number){
  function clean<T extends Entry>(list:T[]):T[]{
    if(!list.some(item=>item.folder==="trash"&&(!Number.isFinite(item.deletedAt)||expired(item,now))))return list;
    return list.filter(item=>!expired(item,now)).map(item=>
      item.folder==="trash"&&!Number.isFinite(item.deletedAt)?{...item,deletedAt:now}:item);
  }
  const notes=clean(data.notes),bookmarks=clean(data.bookmarks),credentials=clean(data.credentials);
  return notes===data.notes&&bookmarks===data.bookmarks&&credentials===data.credentials?
    data:{...data,notes,bookmarks,credentials};
}
