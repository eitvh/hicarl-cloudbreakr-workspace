import type {JSONContent} from "@tiptap/react";
import {parseLine} from "./note-lists.ts";

export function fromText(text:string):JSONContent{
  const content:JSONContent[]=[];
  for(const line of text.split(/\r?\n/)){
    const list=parseLine(line);
    const body=list?.body??line;
    const paragraph={type:"paragraph",content:body?[{type:"text",text:body}]:[]};
    if(!list){content.push(paragraph);continue}
    const type={task:"taskList",bullet:"bulletList",number:"orderedList"}[list.style];
    const start=parseInt(list.marker,10);
    let block=content.at(-1);
    if(block?.type!==type||(type==="orderedList"&&block.attrs?.start+block.content!.length!==start)){
      block={type,attrs:type==="orderedList"?{start}:undefined,content:[]};
      content.push(block);
    }
    block.content!.push({type:list.style==="task"?"taskItem":"listItem",attrs:list.style==="task"?{checked:list.marker==="☑"}:undefined,content:[paragraph]});
  }
  return {type:"doc",content};
}

export function plainText(node:JSONContent):string{
  const parts=node.content??[];
  switch(node.type){
    case "text":return node.text??"";
    case "hardBreak":return "\n";
    case "horizontalRule":return "---";
    case "taskList":
    case "orderedList":
    case "bulletList":
      return parts.map((child,i)=>{
        const marker=node.type==="orderedList"?(Number(node.attrs?.start??1)+i)+".":
          node.type==="taskList"?(child.attrs?.checked?"☑":"☐"):"•";
        return marker+" "+plainText(child).replaceAll("\n","\n  ");
      }).join("\n");
    case "paragraph":case "heading":case "codeBlock":return parts.map(plainText).join("");
    default:return parts.map(plainText).join(node.type==="tableRow"?"\t":"\n");
  }
}
