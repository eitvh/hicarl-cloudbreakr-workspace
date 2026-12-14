// Run with node --test tests/library-vault.mjs.
// Stubs stand in for the hosted Vault extension and existing membership function.
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {test} from "node:test";

test("Vault RPC isolates accounts, denies invalid sessions and prevents stale saves",async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema vault;
    create table vault.secrets(id uuid primary key default gen_random_uuid(), decrypted_secret text);
    create view vault.decrypted_secrets as select * from vault.secrets;
    create function vault.create_secret(text) returns uuid language sql as $$
      insert into vault.secrets(decrypted_secret) values($1) returning id
    $$;
    create function vault.update_secret(uuid,text) returns void language sql as $$
      update vault.secrets set decrypted_secret=$2 where id=$1
    $$;
    create function public.cloudbreakr_access(server_key text,account_email text,google_id text,current_session uuid)
    returns jsonb language sql as $$
      select case when server_key='test' and account_email=google_id||'@example.com'
      then jsonb_build_object('role','member','id',md5(google_id)::uuid) end
    $$;`);
  const sql=readFileSync("supabase/personal-library.sql","utf8").replace(/^create extension .*;/m,"");
  await db.exec(sql);
  await db.exec("set role anon");
  async function call(user,expected=null,operation=null,data=null,key="test",session=user){
    const result=await db.query("select public.cloudbreakr_library_sync($1,$2,$3,md5($4)::uuid,$5,$6,$7) as result",
      [key,user+"@example.com",user,session,expected,operation,data]);
    return result.rows[0].result;
  }
  const first=crypto.randomUUID(),second=crypto.randomUUID();
  await call("a",null,first,{title:"private"});
  assert.deepEqual(await call("b"),{revision:null,data:null});
  await call("b",null,second,{title:"other"});
  assert.deepEqual((await call("a")).data,{title:"private"});
  await assert.rejects(call("a",null,null,null,"invalid"),{code:"42501"});
  await assert.rejects(call("a",null,null,null,"test","b"),{code:"42501"});
  await assert.rejects(db.query("select * from cloudbreakr_library.accounts"),{code:"42501"});
  assert.deepEqual(await call("a",null,crypto.randomUUID(),{}),{conflict:true});
  assert.deepEqual(await call("a",null,first,{title:"private"}),{revision:first});
  await call("a",first,crypto.randomUUID(),{title:"updated"});
  assert.deepEqual((await call("a")).data,{title:"updated"});
  assert.deepEqual((await call("b")).data,{title:"other"});
  const active={expires:Date.now()+86400000,ciphertext:"recoverable"};
  const prior=(await call("a")).revision;
  const op=crypto.randomUUID();
  await call("a",prior,op,{revision:"keep",bin:[{expires:1,ciphertext:"expired"},active]});
  await assert.rejects(db.query("select cloudbreakr_library.purge_expired()"),{code:"42501"});
  await db.exec("reset role; select cloudbreakr_library.purge_expired(); set role anon");
  const cleaned=await call("a");
  assert.notEqual(cleaned.revision,op);
  assert.deepEqual(cleaned.data,{revision:"keep",bin:[active]});
  assert.deepEqual((await call("b")).data,{title:"other"});
  assert.deepEqual(await call("a",op,crypto.randomUUID(),{}),{conflict:true});
});
