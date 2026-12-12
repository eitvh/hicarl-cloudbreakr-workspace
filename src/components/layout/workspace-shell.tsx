"use client";
import {createContext,useContext,useState} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import { PanelBrand, PanelWaves } from './workspace-brand';
import {BookOpen, Bookmark, NotebookPen, X, ChevronRight, Camera, UsersRound, Search} from 'lucide-react';
import {Sheet,SheetContent,SheetTitle,SheetDescription,SheetClose} from '@/components/ui/sheet';
import {Button} from '@/components/ui/button';
import {AccountMenu} from './account-menu';
import {AppearanceControl} from './appearance-control';
import {ModulePreview} from './module-preview';
import {LibraryPreview} from './library-preview';
const NavigationContext=createContext<()=>void>(()=>{});
export function WorkspaceMenuButton(){const open=useContext(NavigationContext);return <Button variant="outline" className="workspace-menu-button" aria-label="Open workspace navigation" onClick={open}><span className="workspace-menu-label">Menu</span><span className="menu-orbit" aria-hidden="true"><i/><i/></span></Button>;}
export function WorkspaceShell({children,username,authenticated=false}:{children:React.ReactNode;username:string;authenticated?:boolean}){
 const path=usePathname();const [open,setOpen]=useState(false);
 const [preview,setPreview]=useState(0);

 function showMenu(){
   setPreview(path.startsWith('/documentation') ? 5 : path === '/notes' ? 3 : 0);
   setOpen(true);
 }
 if(path==='/login')return children;
 if(!authenticated)return <NavigationContext.Provider value={showMenu}><div className="work-layout"><div className="work-content">{children}</div></div><Sheet open={open} onOpenChange={setOpen}><SheetContent side="right" className="guest-menu-sheet"><SheetTitle className="sr-only">Workspace navigation</SheetTitle><PanelBrand/><SheetDescription>Sign in to open your workspace.</SheetDescription><div className="guest-appearance"><AppearanceControl/></div><Link className="guest-signin" href="/login" onClick={()=>setOpen(false)}>Sign in <ChevronRight size={18}/></Link></SheetContent></Sheet></NavigationContext.Provider>;
 return <NavigationContext.Provider value={showMenu}><div className="work-layout"><div className="work-content">{children}</div></div><Sheet open={open} onOpenChange={setOpen}><SheetContent side="left" showCloseButton={false} className="workspace-flyout"><div className="flyout-links"><header><PanelBrand/><SheetClose render={<Button variant="outline" size="icon" aria-label="Close navigation"/>}><X size={17}/></SheetClose><PanelWaves/></header><SheetTitle className="sr-only">Workspace navigation</SheetTitle><SheetDescription className="sr-only">Switch workspace modules. Influencer search and Post search are coming soon.</SheetDescription><nav aria-label="Workspace modules"><span className="flyout-caption">Workspace</span>{[{title:'Instagram Post Monitoring',Icon:Camera,href:'/monitoring'},{title:'Influencer search',Icon:UsersRound},{title:'Post search',Icon:Search}].map(({title,Icon,href},index)=>{const content=<><span className="module-symbol" data-module={index}><Icon size={21} strokeWidth={1.8}/><span className="module-symbol-spark" aria-hidden="true"/></span><span className="module-label"><span className="module-title-line"><span className="module-title-text">{title}</span>{index===0&&<span className="module-new-pill">New</span>}</span>{href?<small>Embeddings, progress &amp; costs</small>:<small>Coming soon</small>}</span><span className="flyout-chevron"><ChevronRight size={16}/></span></>;const events={'data-module-target':index,onMouseEnter:()=>setPreview(index),onFocus:()=>setPreview(index)};return href?<Link key={title} {...events} href={href} onClick={()=>setOpen(false)} aria-current={path.startsWith(href)?'page':undefined}>{content}</Link>:<button key={title} {...events} type="button" aria-disabled="true">{content}</button>;})}</nav><div className="flyout-secondary"><span>Library</span><div><Link href="/notes" aria-current={path==="/notes"?"page":undefined} onMouseEnter={()=>setPreview(3)} onFocus={()=>setPreview(3)} onClick={()=>setOpen(false)} data-library-target="0" data-preview-active={preview===3}><NotebookPen size={17}/><span>Notes<small>Your scratchpad</small></span></Link><button type="button" className="library-saved" aria-disabled="true" onMouseEnter={()=>setPreview(4)} onFocus={()=>setPreview(4)} data-library-target="1" data-preview-active={preview===4} title="Coming soon: saved comparisons and bookmarks"><Bookmark size={17}/><span>Saved items<small>Your bookmarks</small></span><span className="library-soon">Soon</span></button><Link href="/documentation" aria-current={path.startsWith("/documentation")?"page":undefined} onMouseEnter={()=>setPreview(5)} onFocus={()=>setPreview(5)} onClick={()=>setOpen(false)} data-library-target="2" data-preview-active={preview===5}><BookOpen size={17}/><span>Documentation<small>Guides &amp; reference</small></span></Link></div></div><footer><AppearanceControl/><AccountMenu username={username}/></footer></div>{preview<3?<ModulePreview key={preview} active={preview}/>:<LibraryPreview key={preview} active={preview-3}/>}</SheetContent></Sheet></NavigationContext.Provider>;
}
