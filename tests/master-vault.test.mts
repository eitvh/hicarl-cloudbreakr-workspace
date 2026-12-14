import test from "node:test";
import assert from "node:assert/strict";
import {masterKey,encryptLibrary,decryptLibrary,isEnvelope,migrateFields,readField,sealEntry,suspend,resume} from "../src/app/notes/vault-crypto.ts";
import type {Library} from "../src/app/notes/library-data.ts";
import {lockItem,unlockItem} from "../src/app/notes/item-lock.ts";

const password="master passphrase for the test only";
const legacy:Library={
  notes:[{kind:"note",id:"a",title:"private title",text:"private note",labels:[],updated:1}],
  bookmarks:[{kind:"url",id:"b",title:"private URL",url:"https://example.org/",labels:[],updated:1}],
  credentials:[{kind:"credential",id:"c",title:"private login",labels:[],updated:1,fields:[
    {id:"1",name:"Email",type:"Email",secret:false,value:"hidden@example.org"},
    {id:"2",name:"Password",type:"Password",secret:true,value:"sensitive password"}
  ]}],
  templates:[],catalog:{note:[],url:[],credential:[]},colors:{note:{},url:{},credential:{}}
};

test("migration, metadata encryption, and field-level decryption",async()=>{
  const vault=await masterKey("a",password);
  assert.equal(vault.key.extractable,false);
  assert.equal(isEnvelope(legacy),false);
  await assert.rejects(encryptLibrary(vault,legacy));
  const data=await migrateFields(vault,legacy);
  const box=await encryptLibrary(vault,data);
  assert.ok(isEnvelope(box));
  assert.equal(isEnvelope({...box,legacy}),false);
  assert.notEqual(box.iv,(await encryptLibrary(vault,data)).iv);
  assert.doesNotMatch(JSON.stringify(box),/private|hidden|sensitive|example.org|master passphrase/);
  const restored=await decryptLibrary(vault,box);
  assert.deepEqual(restored.notes,legacy.notes);
  assert.doesNotMatch(JSON.stringify(restored),/sensitive password|hidden@example/);
  const [email,secret]=restored.credentials[0].fields;
  assert.equal(email.value,"");
  assert.equal(secret.value,"");
  assert.equal(await readField(vault,email),"hidden@example.org");
  assert.equal(await readField(vault,secret),"sensitive password");
  await assert.rejects(readField(vault,{...secret,id:"1"}));
  await assert.rejects(readField(vault,{...email,sealed:box}));
  const wrong=await masterKey("a","different master password",box.salt);
  const other=await masterKey("b",password,box.salt);
  for(const key of [wrong,other]){
    await assert.rejects(decryptLibrary(key,box));
    await assert.rejects(readField(key,email));
  }
  await assert.rejects(decryptLibrary(vault,{...box,ciphertext:box.ciphertext.slice(4)}));
});

test("idle recovery and individual locks preserve the separate field protection",async()=>{
  const vault=await masterKey("a",password);
  const data=await migrateFields(vault,legacy);
  const locked=await lockItem("a",data.credentials[0],"independent item password","Nickname");
  const opened=await unlockItem("a",locked,"independent item password");
  assert.equal(opened.kind,"credential");
  assert.equal(opened.fields[0].value,"");
  assert.equal(await readField(vault,opened.fields[0]),"hidden@example.org");
  const edited=await sealEntry(vault,{...opened,fields:[{...opened.fields[0],sealed:undefined,value:"replacement"}]});
  assert.equal(edited.kind,"credential");
  assert.equal(await readField(vault,edited.fields[0]),"replacement");
  const state={protect:true,draft:legacy.credentials[0],revision:"one",pending:data};
  const checkpoint=await suspend(vault,state);
  assert.doesNotMatch(JSON.stringify(checkpoint),/private|sensitive/);
  assert.deepEqual(await resume(vault,checkpoint),state);
  await assert.rejects(resume(await masterKey("b",password,vault.salt),checkpoint));
});
