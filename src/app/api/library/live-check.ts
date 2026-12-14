// Local, opt-in verification. Never retain cookies, master passwords or snapshots.
import {NextRequest,NextResponse} from "next/server";
import {writeFile} from "node:fs/promises";
import {createHash} from "node:crypto";
type Actor={subject:string;fingerprint:string;checked:boolean};
const actors=new Map<string,Actor>();

export async function verify(req:NextRequest,subject:string,post:(request:NextRequest)=>Promise<Response>){
  const reply=(status:string)=>NextResponse.json({status},{headers:{"Cache-Control":"no-store"}});
  if(process.env.NODE_ENV!=="development"||req.headers.get("host")!=="localhost:3000"||
    req.headers.get("origin")!=="http://localhost:3000")return reply("Unavailable");
  async function call(account:string,action="load"){
    const headers=new Headers(req.headers);
    headers.delete("content-length");
    headers.set("x-library-account",account);
    return post(new NextRequest(req.url,{method:"POST",headers,body:JSON.stringify({action})}));
  }
  const own=await call(subject);
  if(!own.ok)return reply("Own read failed");
  const snapshot=await own.json();
  if(snapshot.mode!=="ready")return reply("Open your library first.");
  const fingerprint=createHash("sha256").update(snapshot.revision).digest("hex");
  if(!actors.has(subject)&&actors.size===2)return reply("Two accounts already participating.");
  const other=[...actors.values()].find(a=>a.subject!==subject);
  const me={subject,fingerprint,checked:false};
  actors.set(subject,me);
  let status="Waiting for a second account";
  if(other){
    const read=await call(other.subject);
    const write=await call(other.subject,"save");
    const again=await call(subject);
    const ownAgain=again.ok?await again.json():null;
    me.checked=read.status===403&&write.status===403&&other.fingerprint!==fingerprint&&
      ownAgain?.revision===snapshot.revision;
    status=!me.checked?"Failed":other.checked?"Passed":"Waiting for the other profile to recheck";
  }
  await writeFile(".next/library-check.json",JSON.stringify({accounts:actors.size,status}));
  return reply(status);
}
