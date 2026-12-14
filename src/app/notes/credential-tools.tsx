"use client";

import {useState} from "react";
import {Collapsible} from "@base-ui/react/collapsible";
import {LibrarySelect} from "./library-motion";
import {useLibraryConfirmation} from "./library-confirmation";
import {ChevronDown,Dices,LayoutTemplate,Plus,Trash2} from "lucide-react";
import {newField,type Field} from "./collection";

export type Template={name:string;fields:Pick<Field,"type"|"name"|"secret">[]};

function generate(length:number){
  const alphabet="abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?";
  const bytes=crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes,n=>alphabet[n&63]).join("");
}

export function PasswordTools({field,change}:{field:Field;change:(value:string)=>void}){
  const lengths=[12,16,20,24,32];
  const [length,setLength]=useState(20);
  const value=field.value;
  const groups=[/[a-z]/,/[A-Z]/,/[0-9]/,/[^a-zA-Z0-9]/].filter(re=>re.test(value)).length;
  const score=!value?0:value.length<10||new Set(value).size<6||/password|qwerty|123456/i.test(value)?1:
    value.length>=16&&groups>=3?3:2;
  return <div className="nb-password">
    <span title="Estimate based on length and character variety" data-score={score}>
      <i/><i/><i/>{["Strength","Weak","Fair","Strong"][score]}
    </span>
    <LibrarySelect label="Password length" unit="characters" options={lengths.map(String)} value={lengths.indexOf(length)} onSelect={i=>setLength(lengths[i])}/>
    <button type="button" onClick={()=>change(generate(length))}><Dices/>Generate</button>
  </div>;
}

export function Templates({fields,templates,setTemplates,change}:{
  fields:Field[];templates:Template[];setTemplates:(next:Template[])=>void;change:(fields:Field[])=>void;
}){
  const [name,setName]=useState("");
  const {ask,dialog}=useLibraryConfirmation();
  const [open,setOpen]=useState(false);
  const presets:Template[]=[
    {name:"Login",fields:[newField("Username"),newField("Password")]},
    {name:"Email sign-in",fields:[newField("Email"),newField("Password")]},
    {name:"API",fields:[{type:"Custom",name:"Endpoint",secret:false},{type:"Custom",name:"API key",secret:true}]},
    ...templates
  ];
  const valid=name.trim()&&fields.length&&fields.every(f=>f.name.trim())&&!presets.some(t=>t.name.toLowerCase()===name.trim().toLowerCase());
  return <Collapsible.Root className="nb-templates" open={open} onOpenChange={setOpen}>
    <Collapsible.Trigger><LayoutTemplate/>Templates<ChevronDown/></Collapsible.Trigger>
    <Collapsible.Panel className="nb-expand">
      <p>Apply a layout or save field names and masking settings in your private vault. Values are excluded.</p>
      <div className="nb-presets">{presets.map((t,i)=><div key={t.name}>
        <button onClick={()=>{
          const additions=t.fields.map(f=>({...newField(f.type),name:f.name,secret:f.secret}));
          change([...fields.filter(f=>f.value||f.sealed),...additions]);
          setOpen(false);
        }}>{t.name}</button>
        {i>=3&&<button aria-label={"Remove template "+t.name} onClick={()=>ask({
          title:"Delete template?",description:"Deleting “"+t.name+"” leaves existing credentials unchanged.",
          action:"Delete",proceed:()=>setTemplates(templates.filter(item=>item!==t))
        })}><Trash2/></button>}
      </div>)}</div>
      <div className="nb-subtools">
        <input aria-label="Template name" placeholder="New template name" maxLength={32} value={name} onChange={e=>setName(e.target.value)}/>
        <button disabled={!valid} onClick={()=>{
          setTemplates([...templates,{name:name.trim(),fields:fields.map(({type,name,secret})=>({type,name,secret}))}]);
          setName("");
        }}><Plus/>Save layout</button>
      </div>
    </Collapsible.Panel>
    {dialog}
  </Collapsible.Root>;
}
