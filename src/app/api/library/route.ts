import {type NextRequest,NextResponse} from "next/server";
import {SESSION_COOKIE,readSession} from "@/lib/auth";
import {libraryAccess,libraryStore} from "@/lib/library-access";

function reply(body:unknown,status=200){
  return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
}

export async function POST(request:NextRequest){
  const session=readSession(request.cookies.get(SESSION_COOKIE)?.value);
  if(!session?.sub)return reply({},401);
  // Reject stale tabs after switching accounts. Never use this header for ownership.
  if(request.headers.get("x-library-account")!==session.sub)return reply({},403);
  if(request.headers.get("content-type")!=="application/json")return reply({},415);
  const input=await request.json().catch(()=>null);
  if(process.env.NODE_ENV==="development"&&input?.action==="local-check"){
    const {verify}=await import("./live-check");
    return verify(request,session.sub,POST);
  }
  if(!input||typeof input.action!=="string")return reply({},400);
  const key=process.env.SUPABASE_PUBLISHABLE_KEY;
  const secret=process.env.CLOUDBREAKR_ACCESS_KEY;
  if(!key||!secret)return reply({},503);
  try{
    const store=libraryStore(async params=>{
      const response=await fetch("https://sqxgtwepknpzsllfoxee.supabase.co/rest/v1/rpc/cloudbreakr_library_sync",{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(15000),
        headers:{apikey:key,"Content-Type":"application/json"},
        body:JSON.stringify({
          server_key:secret,account_email:session.email,google_id:session.sub,
          current_session:session.id??"00000000-0000-0000-0000-000000000000",...params
        })
      });
      if(!response.ok)throw Error("Vault unavailable");
      return response.json();
    });
    const result=await libraryAccess(input,store);
    return reply(result.body,result.status);
  }catch{/* Never echo database diagnostics or library contents. */}
  return reply({},503);
}
