import {createHash,randomBytes,randomUUID,timingSafeEqual} from "node:crypto";
import {isEnvelope,type BinBox,type Envelope} from "../app/notes/vault-crypto.ts";
import {retentionMs} from "../app/notes/retention.ts";
import {validLibrary} from "../app/notes/library-data.ts";
import type {Cipher} from "../app/notes/collection.ts";

type RecordV3={
  version:3;pinSalt:string;verifier:string;wrapped:Cipher;data:Envelope;
  token:string;itemFactor:string;revision:string;failures:number;retryAt:number;
};
type ItemAccess={pinSalt:string;verifier:string;publicKey:string;privateKey:Cipher;itemFactor:string};
type RecordV4={
  version:4;accessKey:string;data:Envelope;token:string;revision:string;
  pins?:ItemAccess;failures:number;retryAt:number;bin?:BinBox[];
};
type Snapshot={revision:string|null;data:unknown};
type Store={
  load:()=>Promise<Snapshot>;
  commit:(expected:string|null,data:RecordV3|RecordV4)=>Promise<boolean>;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const proofFormat=/^[a-zA-Z0-9+/]{43}=$/;
function hash(value:string){return createHash("sha256").update(value).digest("hex")}
function equal(a:string,b:string){
  return a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
const result=(status:number,body:object={})=>({status,body});
const conflict=()=>result(409);
const cooldown=15*60_000;

function itemAccess(input:Record<string,unknown>,itemFactor=randomBytes(32).toString("base64")):ItemAccess|null{
  const {pinSalt,publicKey,proof}=input;
  const box=input.privateKey as Cipher;
  if(typeof pinSalt!=="string"||!/^[A-Za-z0-9+/]{22}==$/.test(pinSalt)||typeof proof!=="string"||
    typeof publicKey!=="string"||!/^[A-Za-z0-9+/]{392}$/.test(publicKey)||
    typeof box?.iv!=="string"||!/^[A-Za-z0-9+/]{16}$/.test(box.iv)||
    typeof box.ciphertext!=="string"||!/^[A-Za-z0-9+/]{1600,1700}={0,2}$/.test(box.ciphertext))return null;
  return {pinSalt,publicKey,verifier:hash(proof),privateKey:{iv:box.iv,ciphertext:box.ciphertext},itemFactor};
}

export async function libraryAccess(input:Record<string,unknown>,store:Store,now=Date.now()){
  const {action,proof,operation,data,expected,token,pinSalt}=input;
  if(typeof action!=="string"||!["load","setup","unlock","save","confirm","initialize","migrate","enroll"].includes(action))return result(400);
  if(["setup","unlock","confirm","migrate","enroll"].includes(action)){
    if(typeof proof!=="string"||!proofFormat.test(proof))return result(400);
  }
  if(action==="save"||action==="setup"||action==="initialize"){
    if(typeof operation!=="string"||!uuid.test(operation)||!isEnvelope(data))return result(400);
  }
  // Supabase's physical revision serializes failed attempts as well as edits.
  // The separate content revision keeps a failed unlock from invalidating an open editor.
  for(let attempt=0;attempt<4;attempt++){
    const snapshot=await store.load();
    let row=snapshot.data as RecordV3|RecordV4|null;
    const accessKey=input.accessKey;
    if(row?.version!==3&&row?.version!==4){
      if(snapshot.data!==null&&!validLibrary(snapshot.data)&&!isEnvelope(snapshot.data))return result(503);
      if(action==="load")return result(200,{mode:isEnvelope(snapshot.data)?"convert":"setup",...snapshot});
      if(expected!==snapshot.revision)return conflict();
      const encrypted=data as Envelope;
      if(action!=="initialize"&&action!=="setup")return conflict();
      if(isEnvelope(snapshot.data)&&(["ciphertext","iv","salt"] as const).some(k=>encrypted[k]!== (snapshot.data as Envelope)[k]))return conflict();
      if(action==="initialize"){
        if(typeof accessKey!=="string"||!proofFormat.test(accessKey))return result(400);
        const record:RecordV4={version:4,accessKey,data:encrypted,token:randomBytes(32).toString("base64"),
          revision:operation as string,failures:0,retryAt:0};
        if(!await store.commit(snapshot.revision,record))return conflict();
        return result(200,{token:record.token});
      }
      const wrapped=input.wrapped as Cipher;
      if(typeof pinSalt!=="string"||!/^[A-Za-z0-9+/]{22}==$/.test(pinSalt)||
        typeof wrapped?.iv!=="string"||!/^[A-Za-z0-9+/]{16}$/.test(wrapped.iv)||
        typeof wrapped.ciphertext!=="string"||!/^[A-Za-z0-9+/]{64}$/.test(wrapped.ciphertext))return result(400);
      const record:RecordV3={version:3,pinSalt,verifier:hash(proof as string),
        wrapped:{iv:wrapped.iv,ciphertext:wrapped.ciphertext},data:encrypted,token:randomBytes(32).toString("base64"),
        itemFactor:randomBytes(32).toString("base64"),revision:operation as string,failures:0,retryAt:0};
      if(!await store.commit(snapshot.revision,record))return conflict();
      return result(200,{revision:record.revision,token:record.token});
    }
    if(!isEnvelope(row.data)||!snapshot.revision)return result(503);
    if(action==="load"&&row.version===4&&row.bin?.some(item=>item.expires<=now)){
      row={...row,bin:row.bin.filter(item=>item.expires>now)};
      if(!await store.commit(snapshot.revision,row))continue;
    }
    if(action==="load")return row.version===4?
      result(200,{mode:"ready",data:row.data,revision:row.revision,accessKey:row.accessKey,token:row.token,
        bin:row.bin??[],pinSalt:row.pins?.pinSalt,publicKey:row.pins?.publicKey}):
      result(200,{mode:"unlock",pinSalt:row.pinSalt,revision:row.revision,retryAt:row.retryAt});
    if(action==="setup"||action==="initialize")return conflict();
    if(action==="enroll"){
      if(row.version!==4||row.pins)return conflict();
      if(typeof token!=="string"||!proofFormat.test(token)||!equal(row.token,token))return result(403);
      const pins=itemAccess(input);
      if(!pins)return result(400);
      if(!await store.commit(snapshot.revision,{...row,pins}))continue;
      return result(200);
    }
    if(action==="save"){
      if(typeof token!=="string"||!proofFormat.test(token)||!equal(row.token,token))return result(403);
      if(operation===row.revision)return result(200,{revision:operation});
      const encrypted=data as Envelope;
      if(expected!==row.revision||row.data.salt!==encrypted.salt)return conflict();
      if(row.version===4){
        if(row.bin?.length&&input.bin===undefined)return conflict();
        const bin=input.bin??[];
        if(!Array.isArray(bin)||!bin.every(item=>Number.isSafeInteger(item?.expires)&&item.expires<=now+retentionMs+300000&&
          isEnvelope({version:2,salt:encrypted.salt,iv:item.iv,ciphertext:item.ciphertext})))return result(400);
        row={...row,bin:bin.filter(item=>item.expires>now).map(({expires,iv,ciphertext})=>({expires,iv,ciphertext}))};
      }
      if(!await store.commit(snapshot.revision,{...row,revision:operation as string,data:encrypted}))continue;
      return result(200,{revision:operation});
    }
    if(row.version===4&&action!=="confirm"||action==="migrate"&&row.version!==3)return conflict();
    const pins=row.version===4?row.pins:row;
    if(!pins)return conflict();
    if(row.retryAt>now)return result(429,{retryAt:row.retryAt});
    const correct=equal(pins.verifier,hash(proof as string));
    if(correct&&action==="migrate"&&row.version===3){
      if(typeof token!=="string"||!proofFormat.test(token)||!equal(row.token,token)||expected!==row.revision)return conflict();
      const enrolled=itemAccess(input,row.itemFactor);
      if(!enrolled||enrolled.pinSalt!==row.pinSalt||typeof accessKey!=="string"||!proofFormat.test(accessKey))return result(400);
      const next:RecordV4={version:4,pins:enrolled,accessKey,data:row.data,revision:row.revision,
        token:randomBytes(32).toString("base64"),failures:0,retryAt:0};
      if(!await store.commit(snapshot.revision,next))continue;
      return result(200,{token:next.token});
    }
    const failures=correct?0:row.failures+1;
    const retryAt=failures>=5?now+cooldown:0;
    if(!await store.commit(snapshot.revision,{...row,failures:retryAt?0:failures,retryAt}))continue;
    if(retryAt)return result(429,{retryAt});
    if(!correct)return result(403,{remaining:5-failures});
    if(row.version===4)return result(200,{itemFactor:pins.itemFactor,privateKey:row.pins!.privateKey});
    if(action==="confirm")return result(200,{itemFactor:row.itemFactor});
    return result(200,{revision:row.revision,data:row.data,wrapped:row.wrapped,token:row.token});
  }
  return result(503);
}

export function libraryStore(rpc:(params:object)=>Promise<Snapshot & {conflict?:boolean}>):Store{
  return {
    load:()=>rpc({operation:null,expected:null,snapshot:null}),
    async commit(expected,snapshot){
      const operation=randomUUID();
      const response=await rpc({expected,operation,snapshot});
      if(response.conflict)return false;
      if(response.revision!==operation)throw Error("Vault update failed");
      return true;
    }
  };
}
