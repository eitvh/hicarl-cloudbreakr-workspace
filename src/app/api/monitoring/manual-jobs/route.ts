import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { awsCredentialsProvider } from "@vercel/functions/oidc";
import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, authorizedSession } from "@/lib/auth";
import { canReadManualJobs, hasFullAccess } from "@/lib/permissions";

export async function GET(request:NextRequest) {
  const account = await authorizedSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!account) return fail("Sign in again.",401);
  const params=request.nextUrl.searchParams;
  if (!canReadManualJobs(account.role, params)) return fail("Admin access required.",403);
  if (params.has("sourceWindows")) {
    try {
      const result = await client.send(new InvokeCommand({
        FunctionName: "ig-post-manual-lambda",
        Payload: Buffer.from(JSON.stringify({action: "source_windows"})),
      }));
      if (result.FunctionError || !result.Payload) throw Error();
      const {windows} = JSON.parse(Buffer.from(result.Payload).toString("utf8"));
      if (!windows || typeof windows !== "object" || Array.isArray(windows)) throw Error();
      return NextResponse.json(windows, {headers: {"Cache-Control": "private, no-store"}});
    } catch {
      return NextResponse.json({error: "Exact source windows unavailable."}, {status: 503});
    }
  }
  if(params.has("clockJob")){
    const job=params.get("clockJob")??"";
    const attempt=Number(params.get("attempt"));
    if(!/^manual-(HK|MY)-(aws|[0-9]{8}T[0-9]{6})-[0-9a-f-]{36}$/.test(job) || !Number.isSafeInteger(attempt) || attempt<1)
      return NextResponse.json({error:"Invalid manual attempt."},{status:400});
    try{
      const result=await client.send(new InvokeCommand({
        FunctionName:"ig-post-manual-lambda", InvocationType:"RequestResponse",
        Payload:Buffer.from(JSON.stringify({action:"summary_clock",job_id:job,attempt_no:attempt}))
      }));
      if(result.FunctionError || !result.Payload)throw Error();
      const clock=JSON.parse(Buffer.from(result.Payload).toString("utf8"));
      if(!Number.isFinite(Date.parse(clock.observed_at)) ||
         (clock.summary_due!==null && !Number.isFinite(Date.parse(clock.summary_due))))throw Error();
      return NextResponse.json(clock,{headers:{"Cache-Control":"private, no-store"}});
    }catch{
      return NextResponse.json({error:"Worker schedule unavailable."},{status:503});
    }
  }
  try {
    const result = await client.send(new InvokeCommand({
      FunctionName: "ig-post-manual-lambda",
      InvocationType: "RequestResponse",
      Payload: Buffer.from(JSON.stringify({action: "worker_ownership"})),
    }));
    if (result.FunctionError || !result.Payload) throw new Error("Ownership lookup failed");
    const {transferred} = JSON.parse(Buffer.from(result.Payload).toString("utf8"));
    if (!transferred || typeof transferred !== "object" || Array.isArray(transferred)) {
      throw new Error("Unexpected ownership response");
    }
    return NextResponse.json(transferred,{headers:{"Cache-Control":"private, no-store"}});
  } catch {
    return NextResponse.json({error:"Could not check worker ownership."},{status:503});
  }
}

export const maxDuration = 60;
const roleArn = process.env.AWS_ROLE_ARN;

const client = new LambdaClient({
  region: "ap-southeast-1",
  credentials: roleArn ? awsCredentialsProvider({ roleArn }) : undefined,
});
const fail = (error:string,status:number) => NextResponse.json({error},{status});
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+08:00$/;

export async function POST(request:NextRequest) {
  const account = await authorizedSession(request.cookies.get(SESSION_COOKIE)?.value);
  if (!account) return fail("Sign in again.",401);
  if (!hasFullAccess(account.role)) return fail("Admin access required.",403);
  if (request.headers.get("origin") !== request.nextUrl.origin) return fail("Invalid request origin.",403);
  const body = await request.json().catch(()=>null);
  const control = body?.action === "stop" || body?.action === "retry" || body?.action === "resume_from_pc";
  if (control && (typeof body.job_id !== "string" || !/^manual-(HK|MY)-(?:aws|\d{8}T\d{6})-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(body.job_id) ||
      !Number.isSafeInteger(body.attempt_no) || body.attempt_no < 1)) return fail("Invalid manual job attempt.",400);
  if (!control && (!body || ![1,3].includes(body.location_id) || !Number.isSafeInteger(body.limit) || body.limit < 0 ||
      typeof body.request_id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.request_id) ||
      ![body.from_time,body.until_time].every(v=>typeof v==="string" && timestamp.test(v) && Number.isFinite(Date.parse(v))) ||
      Date.parse(body.from_time)>=Date.parse(body.until_time))) return fail("Check the region, post limit and time window.",400);
  if (!control) {
    const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
    if ([body.from_time, body.until_time].some(value => value.slice(0, 10) > today)) {
      return fail("Choose today or an earlier post date (UTC+8).", 400);
    }
  }
  const {request_id,location_id,limit,from_time,until_time}=body;
  try {
    const result=await client.send(new InvokeCommand({
      FunctionName:"ig-post-manual-lambda",InvocationType:"RequestResponse",
      Payload:Buffer.from(JSON.stringify(control ? {action:body.action,job_id:body.job_id,attempt_no:body.attempt_no} : {action:"start",request_id,location_id,limit,from_time,until_time}))
    }));
    if(result.FunctionError || !result.Payload) return fail("The dashboard worker could not complete the request. Check the manual worker logs and regional lock.",502);
    const job=JSON.parse(Buffer.from(result.Payload).toString("utf8"));
    if(typeof job.job_id!=="string") return fail("Unexpected worker response.",502);
    return NextResponse.json({job_id:job.job_id,status:job.status});
  } catch (error) {
    if (error instanceof Error && error.name === "CredentialsProviderError") {
      return NextResponse.json({outcome:"rejected",error:process.env.NODE_ENV === "development"
        ? "This local dashboard has no usable worker credentials. Open the production dashboard to send this request."
        : "The dashboard could not authenticate to the manual worker. Check the deployment credentials."},{status:503});
    }
    return fail("Could not confirm the request. Check dashboard worker access, then retry with the same settings.",502);
  }
}
