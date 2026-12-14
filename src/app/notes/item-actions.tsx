"use client";

import type {Entry} from "./collection";

export function LockIcon({closed=false}:{closed?:boolean}){
  return <svg className="nb-padlock" data-closed={closed} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
    <path className="nb-shackle" d="M7 11V7a5 5 0 0 1 10 0v3"/>
    <rect x="4" y="10" width="16" height="12" rx="3.5" fill="currentColor" fillOpacity={closed ? .28 : .08}/>
    <path d="M12 15v2.2" strokeWidth="2.6"/>
  </svg>;
}

export function ItemActions({item,disabled,lockDisabled,temporary,editing,protect,onLock,onToggle}:{
  item:Entry;disabled:boolean;lockDisabled:boolean;temporary:boolean;editing:boolean;protect:boolean;
  onLock:()=>void;onToggle:(flag:"pinned"|"favorite")=>void;
}){
  const action=temporary?"Lock now":item.lock?"Unlock":editing?protect?"Cancel lock on save":"Lock on save":"Lock";
  const closed=item.lock?!temporary:editing&&protect;
  return <div className="nb-row-actions">
    <button disabled={lockDisabled} title={action} aria-label={action+" "+item.title}
      aria-pressed={closed} onClick={onLock}>
      <LockIcon closed={closed}/>
    </button>
    <button disabled={disabled} aria-pressed={!!item.pinned} title={item.pinned?"Unpin":"Pin to top"}
      aria-label={(item.pinned?"Unpin ":"Pin ")+item.title} onClick={()=>onToggle("pinned")}>
      <svg className="nb-tack" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
        <path d="M7 3h10a1 1 0 0 1 .7 1.7L16 6.5v4l2.6 2.8A1 1 0 0 1 18 15H6a1 1 0 0 1-.6-1.7L8 10.5v-4L6.3 4.7A1 1 0 0 1 7 3Z"/>
        <path d="M12 15v6"/>
      </svg>
    </button>
    <button disabled={disabled} aria-pressed={!!item.favorite} title={item.favorite?"Remove favourite":"Add to favourites"}
      aria-label={(item.favorite?"Unstar ":"Star ")+item.title} onClick={()=>onToggle("favorite")}>
      <svg className="nb-star" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true">
        <path d="M11 3a1.1 1.1 0 0 1 2 0l2.55 5.1 5.5.84a1.1 1.1 0 0 1 .61 1.88l-4 3.98.93 5.51a1.1 1.1 0 0 1-1.6 1.16L12 18.85l-4.99 2.62a1.1 1.1 0 0 1-1.6-1.16l.93-5.51-4-3.98a1.1 1.1 0 0 1 .61-1.88l5.5-.84Z"/>
      </svg>
    </button>
  </div>;
}
