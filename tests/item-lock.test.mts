import test from "node:test";
import assert from "node:assert/strict";
import {lockItem,unlockItem} from "../src/app/notes/item-lock.ts";
import {validLibrary} from "../src/app/notes/library-data.ts";
import type {Entry} from "../src/app/notes/collection.ts";

const pass="example passphrase for local tests";
const base={title:"private title",labels:["Work"],id:"item",updated:10};
const items:Entry[]=[
  {...base,kind:"note",text:"private text 💡",doc:{type:"doc",content:[{text:"private content"}]},
    history:[{title:"private revision",text:"private history",updated:5}]},
  {...base,kind:"credential",fields:[{type:"Password",id:"test",name:"private field",secret:true,value:"private key"}]},
  {...base,kind:"url",url:"https://private.example/",description:"private address",favicon:true}
];
function library(entry:Entry){
  return {notes:[],bookmarks:[],credentials:[],templates:[],catalog:{note:[],url:[],credential:[]},
    colors:{note:{},url:{},credential:{}},[{note:"notes",url:"bookmarks",credential:"credentials"}[entry.kind]]:[entry]};
}
for(const item of items)test("locked "+item.kind+" survives sync without exposing its contents",async()=>{
  const locked=await lockItem("a",item,pass,"Work item");
  const serialized=JSON.stringify(library(locked));
  assert.ok(!serialized.includes("private")&&!serialized.includes(pass));
  assert.ok(validLibrary(JSON.parse(serialized)));
  assert.equal(validLibrary(library({...item,lock:locked.lock})),false);
  const restored=await unlockItem("a",JSON.parse(JSON.stringify(locked)),pass);
  assert.deepEqual(JSON.parse(JSON.stringify(restored)),{...item,updated:locked.updated});
});

test("locks reject invalid passphrases, tampering and moving ciphertext across accounts or items",async()=>{
  await assert.rejects(lockItem("a",items[0],"123456",""));
  const locked=await lockItem("a",items[0],pass,"");
  const other=await lockItem("a",items[0],pass,"");
  assert.notEqual(locked.lock!.ciphertext,other.lock!.ciphertext);
  await assert.rejects(unlockItem("a",locked,"wrong"));
  await assert.rejects(unlockItem("b",locked,pass));
  await assert.rejects(unlockItem("a",{...locked,id:"another"},pass));
  const ciphertext=locked.lock!.ciphertext;
  const tampered=(ciphertext[0]==="A"?"B":"A")+ciphertext.slice(1);
  await assert.rejects(unlockItem("a",{...locked,lock:{...locked.lock!,ciphertext:tampered}},pass));
});
