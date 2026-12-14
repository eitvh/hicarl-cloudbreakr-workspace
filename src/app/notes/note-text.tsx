"use client";

import {useRef,useState} from "react";
import {EditorContent,useEditor,type Editor,type JSONContent} from "@tiptap/react";
import {Collapsible} from "@base-ui/react/collapsible";
import {useLibraryConfirmation} from "./library-confirmation";
import {BubbleMenu} from "@tiptap/react/menus";
import StarterKit from "@tiptap/starter-kit";
import {TaskItem,TaskList} from "@tiptap/extension-list";
import {TableKit} from "@tiptap/extension-table";
import {TextStyle,Color} from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import {common,createLowlight} from "lowlight";
import {Bold,Italic,Underline,Strikethrough,Heading1,Heading2,Highlighter,Link2,List,ListOrdered,ListChecks,SquareCode,Table2,Undo2,Redo2,Search,Palette,X,ArrowDown,RemoveFormatting,type LucideIcon} from "lucide-react";
import {fromText,plainText} from "./document";
import {webAddress,type Revision} from "./collection";

const extensions=[
  StarterKit.configure({codeBlock:false,heading:{levels:[1,2]},link:{openOnClick:false,autolink:false,defaultProtocol:"https",
    isAllowedUri:url=>/^https?:\/\//i.test(url)&&!!webAddress(url),HTMLAttributes:{rel:"noopener noreferrer",target:"_blank"}}}),
  TextStyle,Color,Highlight.configure({multicolor:true}),TaskList,TaskItem.configure({nested:true}),
  CodeBlockLowlight.configure({lowlight:createLowlight(common)}),TableKit
];
const bubbleOptions={placement:"bottom",offset:8} as const;
const colors=["#be6510","#bc536f","#9671cf","#228878","#808080"];
type Panel="find"|"link"|"color"|"highlight"|null;

function FindBar({editor}:{editor:Editor}){
  const [find,setFind]=useState("");
  const [replace,setReplace]=useState("");
  const matches:{from:number;to:number}[]=[];
  if(find)editor.state.doc.descendants((node,pos)=>{
    if(!node.isTextblock)return;
    const text=node.textBetween(0,node.content.size,"","\n");
    let index=0;
    while((index=text.indexOf(find,index))!==-1){
      matches.push({from:pos+1+index,to:pos+1+index+find.length});
      index+=find.length;
    }
    return false;
  });
  function next(){
    const target=matches.find(m=>m.from>=editor.state.selection.to)??matches[0];
    if(target)editor.chain().setTextSelection(target).scrollIntoView().run();
  }
  function change(all:boolean){
    const {state,view}=editor;
    const targets=all?matches:[matches.find(m=>m.from===state.selection.from)??matches[0]];
    const tr=state.tr;
    for(const {from,to} of targets.slice().reverse())tr.insertText(replace,from,to);
    view.dispatch(tr.scrollIntoView());
  }
  return <>
    <input aria-label="Find text" placeholder="Find" value={find} onChange={e=>setFind(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")next()}}/>
    <small>{matches.length} found</small>
    <button disabled={!matches.length} aria-label="Next match" onClick={next}><ArrowDown/></button>
    <input aria-label="Replace with" placeholder="Replace with" value={replace} onChange={e=>setReplace(e.target.value)}/>
    <button disabled={!matches.length} onClick={()=>change(false)}>Replace</button>
    <button disabled={!matches.length} onClick={()=>change(true)}>Replace all</button>
  </>;
}

function Toolbar({editor,panel:activePanel,setPanel}:{editor:Editor;panel:Panel;setPanel:(value:Panel)=>void}){
  // Keep the current tool rendered while its panel animates closed.
  const [lastPanel,setLastPanel]=useState<Panel>(activePanel);
  if(activePanel&&lastPanel!==activePanel)setLastPanel(activePanel);
  const panel=activePanel??lastPanel;
  const [address,setAddress]=useState("");
  const chain=()=>editor.chain().focus();
  const {ask,dialog}=useLibraryConfirmation();
  function confirmDelete(part:string,proceed:()=>void){
    ask({title:"Delete "+part+"?",description:"This removes the "+part+" and all its contents from the note.",action:"Delete",proceed});
  }
  function tool(label:string,Icon:LucideIcon,run:()=>void,active?:boolean,disabled=false){
    return <button type="button" key={label} aria-label={label} title={label} aria-pressed={active} disabled={disabled}
      onMouseDown={e=>e.preventDefault()} onClick={run}><Icon/></button>;
  }
  const marks=[
    tool("Bold",Bold,()=>chain().toggleBold().run(),editor.isActive("bold")),
    tool("Italic",Italic,()=>chain().toggleItalic().run(),editor.isActive("italic")),
    tool("Underline",Underline,()=>chain().toggleUnderline().run(),editor.isActive("underline")),
    tool("Strikethrough",Strikethrough,()=>chain().toggleStrike().run(),editor.isActive("strike")),
  ];
  function toggle(value:Panel){setPanel(activePanel===value?null:value)}
  function link(){
    const url=webAddress(address);
    if(!url)return;
    const action=chain().extendMarkRange("link");
    if(editor.state.selection.empty&&!editor.isActive("link")){
      action.insertContent({type:"text",text:url.href,marks:[{type:"link",attrs:{href:url.href}}]}).run();
    }else action.setLink({href:url.href}).run();
    setPanel(null);
  }
  return <>
    <div className="nb-format" role="group" aria-label="Formatting">
      {tool("Undo",Undo2,()=>chain().undo().run(),undefined,!editor.can().undo())}
      {tool("Redo",Redo2,()=>chain().redo().run(),undefined,!editor.can().redo())}
      <i/>{marks}
      {tool("Text colour",Palette,()=>toggle("color"),activePanel==="color")}
      {tool("Highlight",Highlighter,()=>toggle("highlight"),editor.isActive("highlight")||activePanel==="highlight")}
      <i/>
      {tool("Heading",Heading1,()=>chain().toggleHeading({level:1}).run(),editor.isActive("heading",{level:1}))}
      {tool("Subheading",Heading2,()=>chain().toggleHeading({level:2}).run(),editor.isActive("heading",{level:2}))}
      {tool("Bulleted list",List,()=>chain().toggleBulletList().run(),editor.isActive("bulletList"))}
      {tool("Numbered list",ListOrdered,()=>chain().toggleOrderedList().run(),editor.isActive("orderedList"))}
      {tool("Checklist",ListChecks,()=>chain().toggleTaskList().run(),editor.isActive("taskList"))}
      <i/>
      {tool("Link",Link2,()=>{setAddress(editor.getAttributes("link").href??"");toggle("link")},editor.isActive("link"))}
      {tool("Code block",SquareCode,()=>chain().toggleCodeBlock().run(),editor.isActive("codeBlock"))}
      {tool("Insert table",Table2,()=>chain().insertTable({rows:3,cols:3,withHeaderRow:true}).run(),editor.isActive("table"),editor.isActive("table"))}
      {tool("Clear formatting",RemoveFormatting,()=>chain().unsetAllMarks().clearNodes().run())}
      {tool("Find and replace",Search,()=>toggle("find"),activePanel==="find")}
    </div>
    <BubbleMenu editor={editor} className="nb-bubble" options={bubbleOptions}>{marks}</BubbleMenu>
    <Collapsible.Root open={editor.isActive("table")}><Collapsible.Panel className="nb-expand"><div className="nb-subtools">
      <button onClick={()=>chain().addRowAfter().run()}>+ Row</button>
      <button onClick={()=>chain().addColumnAfter().run()}>+ Column</button>
      <button onClick={()=>confirmDelete("row",()=>chain().deleteRow().run())}>Remove row</button>
      <button onClick={()=>confirmDelete("column",()=>chain().deleteColumn().run())}>Remove column</button>
      <button onClick={()=>confirmDelete("table",()=>chain().deleteTable().run())}>Delete table</button>
    </div></Collapsible.Panel></Collapsible.Root>
    {dialog}
    <Collapsible.Root open={!!activePanel}><Collapsible.Panel className="nb-expand">
    <div key={panel} className="nb-subtools" onKeyDown={e=>{if(e.key==="Escape")setPanel(null)}}>
      {panel==="find"?<FindBar editor={editor}/>:panel==="link"?<>
        <input type="url" aria-label="Link address" placeholder="https://example.com" value={address} onChange={e=>setAddress(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")link()}}/>
        <button disabled={!webAddress(address)} onClick={link}>Apply link</button>
        {editor.isActive("link")&&<button onClick={()=>{chain().extendMarkRange("link").unsetLink().run();setPanel(null)}}>Unlink</button>}
      </>:<>
        {colors.map((color,i)=><button key={color} className="nb-swatch" aria-label={["Amber","Rose","Violet","Jade","Grey"][i]} style={{background:color}}
          onClick={()=>{if(panel==="color")chain().setColor(color).run();else chain().setHighlight({color:color+"50"}).run();setPanel(null)}}/>)}
        <button onClick={()=>{if(panel==="color")chain().unsetColor().run();else chain().unsetHighlight().run();setPanel(null)}}>Reset</button>
      </>}
      <button aria-label="Close tools" onClick={()=>setPanel(null)}><X/></button>
    </div>
    </Collapsible.Panel></Collapsible.Root>
  </>;
}

export function NoteText({note,onChange}:{note:Pick<Revision,"text"|"doc">;onChange?:(text:string,doc:JSONContent)=>void}){
  const [panel,setPanel]=useState<Panel>(null);
  const root=useRef<HTMLDivElement>(null);
  const editor=useEditor({
    extensions,immediatelyRender:false,editable:!!onChange,shouldRerenderOnTransaction:!!onChange,
    content:note.doc??fromText(note.text),
    editorProps:{attributes:{"aria-label":"Note text",role:"textbox","aria-multiline":"true"},handleKeyDown:(_,e)=>{
      if(onChange&&!e.shiftKey&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="f"){
        setPanel("find");
        requestAnimationFrame(()=>root.current?.querySelector<HTMLInputElement>('[aria-label="Find text"]')?.focus());
        return true;
      }
      return false;
    }},
    onUpdate:({editor})=>{
      if(onChange){const doc=editor.getJSON();onChange(plainText(doc),doc)}
    }
  });
  if(!editor)return <p role="status">Opening note…</p>;
  const count=note.text.trim()?note.text.trim().split(/\s+/).length:0;
  return <div className={onChange?"nb-writing":"nb-reading"} ref={root}>
    {onChange&&<Toolbar editor={editor} panel={panel} setPanel={setPanel}/>}
    <EditorContent editor={editor} className="nb-document"/>
    {onChange&&<footer><span>Rich text</span><span>{count} words · {note.text.length} characters</span></footer>}
  </div>;
}
