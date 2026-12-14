"use client";

import {useRef,useState} from "react";
import {Eye,EyeOff,LockKeyhole,Pencil,Plus,Trash2,Unlock} from "lucide-react";
import {PasswordTools} from "./credential-tools";
import {CopyValue,ProtectedValue} from "./entry-preview";
import {fieldTypes,newField,type Field} from "./collection";

function FieldRow({field,update,remove}:{field:Field;update:(change:Partial<Field>)=>void;remove:()=>void}){
  const nameInput=useRef<HTMLInputElement>(null);
  const [visible,setVisible]=useState(false);
  return <div className="nb-field">
    <div>
      {field.type==="Custom"?<>
        <input ref={nameInput} aria-label="Field name" title={field.name||"Field name"} value={field.name} placeholder="Field name" maxLength={60}
          onChange={e=>update({name:e.target.value})}/>
        <button type="button" aria-label={"Rename "+(field.name||"custom")+" field"} title="Rename field"
          onClick={()=>{nameInput.current?.focus();nameInput.current?.select()}}><Pencil/></button>
      </>:<strong>{field.type}</strong>}
      <button type="button" aria-label={field.secret?"Make plain":"Mask value"} title={field.secret?"Make plain":"Mask value"} aria-pressed={field.secret} onClick={()=>{setVisible(false);update({secret:!field.secret})}}>
        {field.secret?<LockKeyhole/>:<Unlock/>}
      </button>
      <button type="button" aria-label={"Remove "+field.name+" field"} onClick={remove}><Trash2/></button>
    </div>
    <div className="nb-value">
      {field.sealed?<ProtectedValue field={field} edit={value=>update({value,sealed:undefined})}/>:<>
      <input aria-label={field.name||"Custom value"} type={field.secret&&!visible?"password":"text"}
        value={field.value} autoComplete={field.secret?"new-password":"off"} spellCheck={false} autoCapitalize="none"
        placeholder="Enter value" onChange={e=>update({value:e.target.value})}/>
      {field.secret&&<button type="button" aria-label={visible?"Hide value":"Reveal value"} onClick={()=>setVisible(!visible)}>{visible?<EyeOff/>:<Eye/>}</button>}
      <CopyValue name={field.name} value={field.value}/></>}
    </div>
    {field.type==="Password"&&<PasswordTools field={field} change={value=>{setVisible(false);update({value,sealed:undefined})}}/>}
  </div>;
}

export function CredentialFields({fields,onChange,confirmRemove}:{fields:Field[];confirmRemove:(proceed:()=>void)=>void;onChange:(fields:Field[])=>void}){
  return <div className="nb-fields">
    {fields.map(field=><FieldRow key={field.id} field={field}
      update={patch=>onChange(fields.map(item=>item.id===field.id?{...item,...patch}:item))}
      remove={()=>{
        const remove=()=>onChange(fields.filter(item=>item.id!==field.id));
        confirmRemove(remove);
      }}/>)}
    <div className="nb-presets">
      {fieldTypes.map(name=><button type="button" key={name}
        onClick={()=>onChange([...fields,newField(name)])}>
        <Plus/>{name}
      </button>)}
    </div>
  </div>;
}
