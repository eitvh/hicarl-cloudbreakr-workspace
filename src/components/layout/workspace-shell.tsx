"use client";
import {createContext,useContext,useEffect,useState} from 'react';
import {usePathname} from 'next/navigation';
import Link from 'next/link';
import { PanelBrand, PanelWaves } from './workspace-brand';
import {Bookmark, NotebookPen, X, ChevronRight, Camera, UsersRound, Search} from 'lucide-react';
import {Sheet,SheetContent,SheetTitle,SheetDescription,SheetClose} from '@/components/ui/sheet';
import {Button} from '@/components/ui/button';
import {AccountMenu} from './account-menu';
import {AppearanceControl} from './appearance-control';
import {ModulePreview} from './module-preview';
import {hasFullAccess} from '@/lib/permissions';

const FullAccessContext=createContext(false);
export function useFullAccess(){return useContext(FullAccessContext);}

function useWorkspaceRole(email:string){
 const [account,setAccount]=useState({email:'',role:''});
 useEffect(()=>{
   if(!email)return;
   let controller:AbortController | undefined;
   async function refreshRole(){
     if(document.hidden)return;
     controller?.abort();
     controller=new AbortController();
     const {signal}=controller;
     try{
       const response=await fetch('/api/auth/profile',{cache:'no-store',signal});
       if(response.status===401&&location.pathname==='/notes')location.reload();
       if(!response.ok)throw Error();
       const profile=await response.json();
       if(profile.email!==email&&location.pathname==='/notes')location.reload();
       if(profile.email!==email||!['owner','admin','member'].includes(profile.role))throw Error();
       if(!signal.aborted)setAccount({email,role:profile.role});
     }catch{
       if(!signal.aborted)setAccount({email,role:'unavailable'});
     }
   }
   void refreshRole();
   document.addEventListener('visibilitychange',refreshRole);
   const timer=setInterval(refreshRole,60000);
   return ()=>{
     controller?.abort();
     clearInterval(timer);
     document.removeEventListener('visibilitychange',refreshRole);
   };
 },[email]);
 return account.email===email?account.role:'';
}

const NavigationContext=createContext<()=>void>(()=>{});
export function WorkspaceMenuButton(){const open=useContext(NavigationContext);return <Button variant="outline" className="workspace-menu-button" aria-label="Open workspace navigation" onClick={open}><span className="workspace-menu-label">Menu</span><span className="menu-orbit" aria-hidden="true"><i/><i/></span></Button>;}
const destinations = [
 {title:'Instagram Post Monitoring',Icon:Camera,href:'/monitoring',detail:'Jobs, progress and costs'},
 {title:'Influencer search',Icon:UsersRound},
 {title:'Post search',Icon:Search},
 {title:'Personal library',Icon:NotebookPen,href:'/notes',detail:'Notes, URLs and credentials'},
 {title:'Saved items',Icon:Bookmark},
];

export function WorkspaceShell({children,username,displayName,picture,authenticated=false,signedInAt}:{
 children:React.ReactNode;username:string;displayName?:string;picture?:string;authenticated?:boolean;signedInAt?:number;
}){
 const path=usePathname();const [open,setOpen]=useState(false);
 const [preview,setPreview]=useState(0);

 const role=useWorkspaceRole(authenticated && path!=='/login' ? username : '');
 const fullAccess=hasFullAccess(role);

 function showMenu(){
   setPreview(path === '/notes' ? 3 : 0);
   setOpen(true);
 }
 if(path==='/login')return children;
 if(!authenticated)return <NavigationContext.Provider value={showMenu}><div className="work-layout"><div className="work-content">{children}</div></div><Sheet open={open} onOpenChange={setOpen}><SheetContent side="right" className="guest-menu-sheet"><SheetTitle className="sr-only">Workspace navigation</SheetTitle><PanelBrand/><SheetDescription>Sign in to open your workspace.</SheetDescription><div className="guest-appearance"><AppearanceControl/></div><Link className="guest-signin" href="/login" onClick={()=>setOpen(false)}>Sign in <ChevronRight size={18}/></Link></SheetContent></Sheet></NavigationContext.Provider>;
 return <FullAccessContext.Provider value={fullAccess}><NavigationContext.Provider value={showMenu}><div className="work-layout"><div className="work-content">{children}</div></div><Sheet open={open} onOpenChange={setOpen}><SheetContent side="left" showCloseButton={false} className="workspace-flyout"><div className="workspace-rail"><header><PanelBrand/><SheetClose render={<Button variant="outline" size="icon" aria-label="Close navigation"/>}><X size={17}/></SheetClose><PanelWaves/></header><SheetTitle className="sr-only">Workspace navigation</SheetTitle><SheetDescription className="sr-only">{fullAccess?'Switch workspace modules.':'Read-only monitoring and your personal library.'}</SheetDescription>
 <nav aria-label="Workspace modules">
  {['Workspace','Library'].map((label,section)=>(
    <section key={label} aria-label={label}>
      <h3>{label}</h3>
      {destinations.slice(section*3,section*3+(fullAccess?3:1)).map(({title,Icon,href,detail},i)=>{
        const index=section*3+i;
        const events={onMouseEnter:()=>setPreview(index),onFocus:()=>setPreview(index)};
        const content=<>
          <span className="rail-icon"><Icon size={19} strokeWidth={1.8}/></span>
          <span className="rail-label">{title}{detail&&<small>{detail}</small>}</span>
          {href?<ChevronRight size={15} aria-hidden="true"/>:<span className="rail-soon">Soon</span>}
        </>;
        return href
          ?<Link key={title} {...events} href={href} aria-current={path.startsWith(href)?'page':undefined}
             onClick={()=>setOpen(false)}>{content}</Link>
          :<button key={title} {...events} type="button" aria-disabled="true">{content}</button>;
      })}
    </section>
  ))}
 </nav>
 <footer>
   <AccountMenu role={role} email={username} displayName={displayName} picture={picture} signedInAt={signedInAt}/>
   <AppearanceControl compact/>
 </footer></div><ModulePreview active={fullAccess || preview===3 ? preview : 0}/></SheetContent></Sheet></NavigationContext.Provider></FullAccessContext.Provider>;
}
