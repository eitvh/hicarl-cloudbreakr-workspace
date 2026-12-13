import {fromText,plainText} from "../src/app/notes/document.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {labelTone,tones,versions,visibleEntries,changeLabel,readNoteCollection,readUrlCollection,webAddress,readBookmarks,writeBookmarks,type Bookmark,addLabels,newEntry,readNotes,writeNotes,type Note} from "../src/app/notes/collection.ts";

function storage(){
  const values=new Map<string,string>();
  return {
    getItem:(key:string)=>values.get(key)??null,
    setItem:(key:string,value:string)=>values.set(key,value),
  } as unknown as Storage;
}

test("the original scratchpad is imported once and collections stay separate",()=>{
  const store=storage();
  store.setItem("workspace-notes:a","First draft");
  const [original]=readNotes(store,"a");
  assert.equal(original.text,"First draft");
  const notes=[{...original,labels:["Planning"]}];
  writeNotes(store,"a",notes);
  assert.deepEqual(readNotes(store,"a"),notes);
  assert.deepEqual(readNotes(store,"b"),[]);
  writeNotes(store,"a",[]);
  assert.deepEqual(readNotes(store,"a"),[]);
});

test("plain note storage rejects credentials and drops unrelated fields",()=>{
  const store=storage();
  assert.throws(()=>writeNotes(store,"a",[newEntry("credential") as Note]));
  assert.equal(store.getItem("workspace-notes:v2:a"),null);
  const note={...newEntry("note") as Note,fields:["sample-only"]};
  writeNotes(store,"a",[note]);
  assert(!store.getItem("workspace-notes:v2:a")?.includes("sample-only"));
});

test("invalid saved data is reported",()=>{
  const store=storage();
  store.setItem("workspace-notes:v2:a","[{}]");
  assert.throws(()=>readNotes(store,"a"));
});

test("label input handles commas, whitespace and duplicates",()=>{
  assert.deepEqual(addLabels(["Work"],"work, Release ,release, "),["Work","Release"]);
});

test("URL entries are scoped to the account and only accept web links",()=>{
  const store=storage();
  const url=webAddress("example.org/guide")!.href;
  assert.equal(url,"https://example.org/guide");
  const entry={...newEntry("url") as Bookmark,url,labels:["Guide"]};
  writeBookmarks(store,"a",[entry]);
  assert.deepEqual(readBookmarks(store,"a"),[entry]);
  assert.deepEqual(readBookmarks(store,"b"),[]);
  for(const invalid of ["javascript:alert(1)","data:text/plain,hello","https://user:pass@example.org","file:///example"]){
    assert.equal(webAddress(invalid),null);
    assert.throws(()=>writeBookmarks(store,"a",[{...entry,url:invalid}]));
  }
  writeBookmarks(store,"a",[]);
  assert.deepEqual(readBookmarks(store,"a"),[]);
});

test("existing labels migrate and unused names stay scoped to one collection",()=>{
  const store=storage();
  const note={...newEntry("note") as Note,labels:["Work"]};
  store.setItem("workspace-notes:v2:a",JSON.stringify([note]));
  const original=readNoteCollection(store,"a");
  assert.deepEqual(original.labels,["Work"]);
  const renamed=changeLabel(note,"work","Projects");
  writeNotes(store,"a",[renamed],["Projects","Unused"]);
  writeBookmarks(store,"a",[],["Links"]);
  assert.deepEqual(readNoteCollection(store,"a").labels,["Projects","Unused"]);
  assert.deepEqual(readUrlCollection(store,"a").labels,["Links"]);
  assert.deepEqual(readNoteCollection(store,"b").labels,[]);
  assert.deepEqual(readNotes(store,"a")[0].labels,["Projects"]);
  assert.deepEqual(changeLabel(renamed,"Projects","").labels,[]);
});


test("plain notes import as structured lists and export with original numbering and tasks",()=>{
  const text="Title\n\n3. Alpha\n4. Beta\n\u2022 Item\n\u2611 Done\n\u2610 Next";
  const doc=fromText(text);
  assert.deepEqual(doc.content?.map(n=>n.type),["paragraph","paragraph","orderedList","bulletList","taskList"]);
  assert.equal(plainText(doc),text);
});

test("history stores the last 12 content snapshots without recursive copies",()=>{
  const store=storage();
  let note=newEntry("note") as Note;
  for(let i=0;i<16;i++){
    const next={...note,text:String(i),doc:fromText(String(i)),updated:i};
    note={...next,history:versions(note,next)};
  }
  writeNotes(store,"demo",[note]);
  const [loaded]=readNotes(store,"demo");
  assert.equal(loaded.history?.length,12);
  assert.equal(loaded.history?.[0].text,"14");
  assert.equal(loaded.history?.[11].text,"3");
  assert.equal(versions(loaded,{...loaded,pinned:true}),loaded.history);
  assert.equal(plainText(loaded.doc!),"15");
});

test("active, favourite, archived and recycled items stay separate with pinned entries first",()=>{
  const note=newEntry("note") as Note;
  const items:Note[]=[{...note,title:"A",updated:1},{...note,title:"B",favorite:true,pinned:true},
    {...note,title:"C",folder:"archive",favorite:true},{...note,title:"D",folder:"trash"}];
  assert.deepEqual(visibleEntries(items,"active","title").map(n=>n.title),["B","A"]);
  assert.deepEqual(visibleEntries(items,"favorites","updated").map(n=>n.title),["B"]);
  assert.equal(visibleEntries(items,"archive","created")[0].title,"C");
  assert.equal(visibleEntries(items,"trash","title")[0].title,"D");
});

test("ten label colours persist independently for notes, URLs and accounts",()=>{
  const store=storage();
  assert.equal(new Set(tones).size,10);
  writeNotes(store,"a",[],["Work"],{work:"sky"});
  writeBookmarks(store,"a",[],["Work"],{work:"rose"});
  assert.equal(labelTone("Work",readNoteCollection(store,"a").colors),"sky");
  assert.equal(labelTone("WORK",readUrlCollection(store,"a").colors),"rose");
  assert.deepEqual(readNoteCollection(store,"b").colors,{});
  assert.equal(labelTone("Work",{}),labelTone("work"));
});
