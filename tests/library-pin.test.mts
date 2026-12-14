import test from "node:test";
import assert from "node:assert/strict";
import {libraryAccess,libraryStore} from "../src/lib/library-access.ts";
import {masterKey,readField,encryptLibrary,decryptLibrary,migrateFields,type Envelope} from "../src/app/notes/vault-crypto.ts";
import {accountVault,createAccountVault,createItemKeys,openItem,pinKeys,preparePin,sealItem,unwrapAccessKey,unwrapVault} from "../src/app/notes/pin-crypto.ts";
import {lockItem,unlockItem} from "../src/app/notes/item-lock.ts";
import type {Cipher,Note} from "../src/app/notes/collection.ts";
import type {Library} from "../src/app/notes/library-data.ts";
import {binItems,cleanLibrary,expired,moveToBin,retentionMs} from "../src/app/notes/retention.ts";
import {decryptSnapshot,encryptSnapshot,type BinBox} from "../src/app/notes/vault-crypto.ts";

const account="test account";
const pin="015934";
const note:Note={kind:"note",id:"test-note",title:"Private",text:"Only after PIN",updated:1,labels:[]};
const legacy:Library={notes:[],bookmarks:[],templates:[],catalog:{note:[],credential:[],url:[]},
  colors:{note:{},credential:{},url:{}},credentials:[
    {id:"1",kind:"credential",title:"test",updated:1,labels:[],fields:[
      {id:"2",name:"test",type:"Password",value:"secret value",secret:true}
    ]}
  ]};

function database(initial:Envelope|null=null){
  let state:{data:unknown;revision:string|null}={data:initial,revision:initial?crypto.randomUUID():null};
  const store=libraryStore(async params=>{
    const {expected,operation,snapshot}=params as {expected:string|null;operation:string|null;snapshot:unknown};
    if(!operation)return state;
    if(expected!==state.revision)return {...state,conflict:true};
    return state={revision:operation,data:snapshot};
  });
  return (input:Record<string,unknown>,now=1000)=>libraryAccess(input,store,now);
}

test("legacy deleted items get seven days regardless of edit time, with an exclusive recovery deadline",()=>{
  const start=1_800_000_000_000;
  const migrated=cleanLibrary({...legacy,notes:[{...note,folder:"trash"}]},start);
  const item=migrated.notes[0];
  assert.equal(item.deletedAt,start);
  assert.equal(cleanLibrary(migrated,start+1),migrated);
  assert.ok(!expired(item,start+retentionMs-1));
  assert.deepEqual(binItems(cleanLibrary(migrated,start+retentionMs)),[]);
  assert.equal(moveToBin({...item,folder:undefined},start+500).deletedAt,start+500);
});

test("expired encrypted bin entries are removed before load and stale saves cannot reinsert them",async()=>{
  const request=database();
  const {accessKey,encrypted,vault,data}=await createAccountVault(account,legacy,"");
  const operation=crypto.randomUUID();
  const {token}=(await request({action:"initialize",expected:null,operation,accessKey,data:encrypted})).body as {token:string};
  const start=1000,end=start+retentionMs;
  const snapshot=await encryptSnapshot(vault,{...data,notes:[{...note,folder:"trash",deletedAt:start}],
    bookmarks:[{kind:"url",id:"b",title:"URL",url:"https://example.org/",labels:[],updated:1,folder:"trash",deletedAt:start}],
    credentials:data.credentials.map(item=>({...item,folder:"trash",deletedAt:start+1}))},start+1);
  assert.equal(snapshot.bin.length,3);
  assert.equal(binItems(await decryptLibrary(vault,snapshot.data)).length,0);
  assert.equal(binItems(await decryptSnapshot(vault,snapshot.data,snapshot.bin,end-1)).length,3);
  await assert.rejects(decryptSnapshot(vault,snapshot.data,[{...snapshot.bin[0],expires:end+1}],start));
  const save={action:"save",token,operation:crypto.randomUUID(),expected:operation,...snapshot};
  assert.equal((await request(save,start+1)).status,200);
  const load=async(now:number)=>(await request({action:"load"},now)).body as {bin:BinBox[]};
  assert.equal((await load(end-1)).bin.length,3);
  const live=await load(end);
  assert.equal(live.bin.length,1);
  const reopened=await decryptSnapshot(vault,snapshot.data,live.bin,end);
  assert.equal(await readField(vault,reopened.credentials[0].fields[0]),"secret value");
  assert.equal((await request({...save,operation:crypto.randomUUID(),expected:save.operation},end+1)).status,200);
  assert.deepEqual((await load(end+1)).bin,[]);
});

test("ordinary library opens without a PIN, item enrollment is one-time and only confirmation releases the private key",async()=>{
  const request=database();
  const {accessKey,encrypted,vault,data}=await createAccountVault(account,legacy,"");
  const operation=crypto.randomUUID();
  const init=await request({action:"initialize",expected:null,operation,accessKey,data:encrypted});
  assert.equal(init.status,200);
  const {token}=init.body as {token:string};
  const keys=await pinKeys(account,pin);
  const pair=await createItemKeys(keys);
  const enroll={action:"enroll",token,proof:keys.proof,pinSalt:keys.salt,...pair};
  assert.equal((await request({...enroll,token:undefined})).status,403);
  assert.equal((await request(enroll)).status,200);
  assert.equal((await request(enroll)).status,409);
  const locked=await sealItem(account,note,pair.publicKey,"Work");
  assert.equal(locked.kind,"note");
  if(locked.kind!=="note")throw Error();
  const next=await encryptLibrary(vault,{...data,notes:[locked]});
  assert.equal((await request({action:"save",operation:crypto.randomUUID(),expected:operation,token,data:next})).status,200);
  const wrong=await pinKeys(account,"888888",keys.salt);
  for(let i=1;i<=5;i++)assert.equal((await request({action:"confirm",proof:wrong.proof})).status,i===5?429:403);
  const loaded=(await request({action:"load"})).body as {mode:string;accessKey:string;data:Envelope};
  assert.equal(loaded.mode,"ready");
  assert.ok(!("privateKey" in loaded||"verifier" in loaded||"itemFactor" in loaded));
  const reopened=await accountVault(account,loaded.accessKey,loaded.data.salt);
  const library=await decryptLibrary(reopened,loaded.data);
  assert.equal(library.notes[0].text,"");
  assert.equal(library.notes[0].title,"Work");
  assert.equal(await readField(reopened,library.credentials[0].fields[0]),"secret value");
  assert.equal((await request({action:"unlock",proof:keys.proof})).status,409);
  const {privateKey}=(await request({action:"confirm",proof:keys.proof},901000)).body as {privateKey:Cipher};
  await assert.rejects(openItem(account,locked,wrong,privateKey));
  await assert.rejects(openItem("other",locked,keys,privateKey));
  assert.equal((await openItem(account,library.notes[0],keys,privateKey)).title,note.title);
});

test("migration preserves existing PIN locks and encrypted fields, and retires the whole-library gate",async()=>{
  const request=database();
  const keys=await pinKeys(account,pin);
  const {encrypted,wrapped,vault,data}=await preparePin(account,keys,legacy,"");
  const operation=crypto.randomUUID();
  const {token}=(await request({action:"setup",operation,expected:null,proof:keys.proof,pinSalt:keys.salt,data:encrypted,wrapped})).body as {token:string};
  const confirm={action:"confirm",proof:keys.proof};
  const factor=(await request(confirm)).body as {itemFactor:string};
  const locked=await lockItem(account,note,keys.itemSecret+factor.itemFactor,"Old",2);
  if(locked.kind!=="note")throw Error();
  const next=await encryptLibrary(vault,{...data,notes:[locked]});
  const expected=crypto.randomUUID();
  await request({action:"save",token,expected:operation,operation:expected,data:next});
  const accessKey=await unwrapAccessKey(keys,wrapped);
  const migrate={action:"migrate",expected,token,accessKey,pinSalt:keys.salt,proof:keys.proof,...await createItemKeys(keys)};
  assert.equal((await request({...migrate,expected:operation})).status,409);
  assert.equal((await request(migrate)).status,200);
  assert.equal((await request(migrate)).status,409);
  const loaded=(await request({action:"load"})).body as {mode:string;accessKey:string;data:Envelope};
  assert.equal(loaded.mode,"ready");
  const reopened=await accountVault(account,loaded.accessKey,loaded.data.salt);
  const library=await decryptLibrary(reopened,loaded.data);
  assert.equal(await readField(reopened,library.credentials[0].fields[0]),"secret value");
  const {itemFactor}=(await request(confirm)).body as {itemFactor:string};
  assert.equal((await unlockItem(account,library.notes[0],keys.itemSecret+itemFactor)).title,note.title);
});

test("PIN-only enrollment with a leading zero, retries, lockout and versioned saves",async()=>{
  const request=database();
  await assert.rejects(pinKeys(account,"12345"));
  await assert.rejects(pinKeys(account,"abcdef"));
  const keys=await pinKeys(account,pin);
  const wrong=await pinKeys(account,"888888",keys.salt);
  const {encrypted,wrapped}=await preparePin(account,keys,legacy,"");
  const setup={action:"setup",operation:crypto.randomUUID(),expected:null,proof:keys.proof,pinSalt:keys.salt,data:encrypted,wrapped};
  const enrolled=await request(setup);
  assert.equal(enrolled.status,200);
  assert.equal((await request(setup)).status,409);
  const status=await request({action:"load"});
  assert.deepEqual(status.body,{mode:"unlock",pinSalt:keys.salt,revision:setup.operation,retryAt:0});
  const save={action:"save",operation:crypto.randomUUID(),expected:setup.operation,data:encrypted};
  assert.equal((await request(save)).status,403);
  for(let n=1;n<=4;n++){
    const rejected=await request({action:n%2?"unlock":"confirm",proof:wrong.proof});
    assert.equal(rejected.status,403);
    assert.deepEqual(rejected.body,{remaining:5-n});
  }
  assert.equal((await request({action:"unlock",proof:wrong.proof})).status,429);
  const unlock={action:"unlock",proof:keys.proof};
  assert.equal((await request(unlock,900999)).status,429);
  const success=await request(unlock,901000);
  assert.equal(success.status,200);
  const {token}=success.body as {token:string};
  assert.equal((await request({...save,token})).status,200);
  assert.equal((await request({...save,token})).status,200);
  assert.equal((await request({...save,token,operation:crypto.randomUUID()})).status,409);
  const afterRefresh=await pinKeys(account,pin,keys.salt);
  const vault=await unwrapVault(account,afterRefresh,wrapped,encrypted.salt);
  assert.equal(vault.key.extractable,false);
  const plain=await decryptLibrary(vault,encrypted);
  assert.equal(await readField(vault,plain.credentials[0].fields[0]),"secret value");
  await assert.rejects(unwrapVault(account,wrong,wrapped,encrypted.salt));
  await assert.rejects(unwrapVault("other",await pinKeys("other",pin,keys.salt),wrapped,encrypted.salt));
});

test("a one-time conversion preserves the existing key and encrypted fields",async()=>{
  const previous="old test password long enough";
  const old=await masterKey(account,previous);
  const original=await encryptLibrary(old,await migrateFields(old,legacy));
  const request=database(original);
  const {mode,revision}= (await request({action:"load"})).body as {mode:string;revision:string};
  assert.equal(mode,"convert");
  const keys=await pinKeys(account,pin);
  await assert.rejects(preparePin(account,keys,original,"wrong previous password"));
  const converted=await preparePin(account,keys,original,previous);
  assert.deepEqual(converted.encrypted,original);
  const save={action:"setup",operation:crypto.randomUUID(),expected:revision,proof:keys.proof,pinSalt:keys.salt,
    data:original,wrapped:converted.wrapped};
  assert.equal((await request({...save,data:{...original,ciphertext:original.ciphertext.slice(4)}})).status,409);
  assert.equal((await request(save)).status,200);
  const vault=await unwrapVault(account,keys,converted.wrapped,original.salt);
  const data=await decryptLibrary(vault,original);
  assert.equal(await readField(vault,data.credentials[0].fields[0]),"secret value");
});
