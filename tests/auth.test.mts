import test from "node:test";
import assert from "node:assert/strict";
import {createSession,readSession,authorizedSession,SESSION_SECONDS} from "../src/lib/auth.ts";

const identity={email:"member@example.com",sub:"subject"};
process.env.DASHBOARD_SESSION_SECRET="unit-test-secret";
test("signed sessions preserve the Google name and support older sessions",()=>{
  assert.equal(readSession(createSession({...identity,name:"  Alex Tan "},"membership"))?.name,"Alex Tan");
  assert.equal(readSession(createSession(identity,"membership"))?.name,undefined);
});
test("Google profile photos are optional and cannot overflow the session",()=>{
  const google="https://lh3.googleusercontent.com/a/example";
  for(const picture of [google,"https://lh3.googleusercontent.com.example.com/photo",google.repeat(70)]){
    const session=readSession(createSession({...identity,name:"Alex Tan",picture},"membership"));
    assert.equal(session?.name,"Alex Tan");
    assert.equal(session?.picture,picture===google?google:undefined);
  }
});
test("signed sessions reject tampering, expiry and unknown keys",()=>{
  const now=1700000000000, token=createSession(identity,"membership",now);
  assert.equal(readSession(token,now)?.email,identity.email);
  assert.equal(readSession(token+"x",now),null);
  assert.equal(readSession(token,now+SESSION_SECONDS*1000),null);
  assert.equal(readSession(undefined,now),null);
  process.env.DASHBOARD_SESSION_SECRET="new-secret";
  assert.equal(readSession(token,now),null);
});

test("protected requests recheck membership and fail closed",async t=>{
  process.env.SUPABASE_PUBLISHABLE_KEY="test";
  process.env.CLOUDBREAKR_ACCESS_KEY="test";
  const token=createSession(identity,"membership");
  let result: unknown={role:"member",id:"membership"};
  t.mock.method(globalThis,"fetch",async (_url:string,options:RequestInit)=>{
    const body=JSON.parse(String(options.body));
    assert.equal(body.current_session,"membership");
    assert.equal(body.google_id,"subject");
    return Response.json(result);
  });
  assert.equal((await authorizedSession(token))?.role,"member");
  result={role:"admin",id:"membership"};
  assert.equal((await authorizedSession(token))?.role,"admin");
  result=null;
  assert.equal(await authorizedSession(token),null);
  result={role:"admin",id:"replacement"};
  assert.equal(await authorizedSession(token),null);
  delete process.env.CLOUDBREAKR_ACCESS_KEY;
  await assert.rejects(authorizedSession(token));
});
