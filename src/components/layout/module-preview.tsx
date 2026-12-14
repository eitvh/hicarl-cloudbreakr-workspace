"use client";

import {useEffect, useRef} from "react";
import {Activity, Bookmark, NotebookPen, ScanSearch, UsersRound} from "lucide-react";
import type {createPreview} from "./preview-scene";

const previews = [
  {name:"Instagram Post Monitoring", title:"Monitor every", focus:"stage.", description:"Track each job from fetching posts to publishing results. Check progress, usage and costs.", tags:["Lambda","Manual"], Icon:Activity},
  {name:"Influencer search", title:"Discover", focus:"creators.", description:"Explore creators by audience, interests and the content they share.", tags:["Coming soon"], Icon:UsersRound},
  {name:"Post search", title:"Find the right", focus:"posts.", description:"Search for posts by topic and see the context behind each result.", tags:["Coming soon"], Icon:ScanSearch},
  {name:"Personal library", title:"Keep it", focus:"handy.", description:"Organize notes, URLs and credentials in your private vault. Only your account can open them in this workspace.", tags:["Notes","URLs","Credentials"], Icon:NotebookPen},
  {name:"Saved items", title:"Keep useful", focus:"references.", description:"Return to the posts and comparisons you’ve bookmarked.", tags:["Coming soon"], Icon:Bookmark},
];

export function ModulePreview({active}:{active:number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<ReturnType<typeof createPreview>>(null);
  const item = previews[active];

  useEffect(() => {
    const node = canvas.current!;
    const visible = matchMedia("(min-width: 561px)");
    let disposed = false;
    async function sync() {
      if (!visible.matches) {
        scene.current?.dispose();
        scene.current = null;
        return;
      }
      const {createPreview} = await import("./preview-scene");
      if (disposed || !visible.matches || scene.current) return;
      scene.current = createPreview(node);
      scene.current?.select(Number(node.dataset.index));
    }
    void sync();
    visible.addEventListener("change",sync);
    return () => {
      disposed = true;
      visible.removeEventListener("change",sync);
      scene.current?.dispose();
      scene.current = null;
    };
  }, []);
  useEffect(() => {scene.current?.select(active)},[active]);

  return <aside className="workspace-preview" aria-hidden="true" data-preview={active}>
    <div className="preview-caption"><item.Icon size={16}/>{item.name}<span>0{active+1} / {String(previews.length).padStart(2,"0")}</span></div>
    <h2 key={item.name}>{item.title}<br/><em>{item.focus}</em></h2>
    <div className="preview-stage">
      <item.Icon size={88} strokeWidth={1}/>
      <canvas ref={canvas} data-index={active}/>
    </div>
    <div key={active} className="preview-info">
      <p>{item.description}</p>
      <div>{item.tags.map(tag=><span key={tag}>{tag}</span>)}</div>
    </div>
  </aside>;
}
