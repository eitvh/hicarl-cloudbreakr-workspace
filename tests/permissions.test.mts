import test from "node:test";
import assert from "node:assert/strict";
import {canAccessWorkspace, hasFullAccess, canReadManualJobs} from "../src/lib/permissions.ts";

const jobs = "/api/monitoring/manual-jobs";
function allowed(role:string,path:string,method="GET"){
  return canAccessWorkspace(role,method,new URL(path,"https://example.org"));
}

test("members can monitor runs and timings without management access",()=>{
  for(const path of ["/","/monitoring","/api/monitoring/mysql?view=comparison","/api/monitoring/runs/123",
      jobs+"?clockJob=example&attempt=1",jobs+"?sourceWindows=1"]){
    assert.ok(allowed("member",path),path);
  }
  assert.ok(allowed("member","/notes"));
  assert.ok(allowed("member","/api/library","POST"));
  assert.equal(allowed("member","/api/library","DELETE"),false);
  assert.equal(allowed("unknown","/api/library","POST"),false);
  assert.equal(hasFullAccess("member"),false);
  for(const path of ["/api/other", jobs, jobs+"?action=stop"]){
    assert.equal(allowed("member",path),false,path);
  }
  assert.equal(canReadManualJobs("member",new URLSearchParams()),false);
  for(const method of ["POST","DELETE","PATCH","PUT"]){
    assert.equal(allowed("member",jobs+"?sourceWindows=1",method),false);
  }
});

test("admins and owners have full workspace access, unknown roles have none",()=>{
  for(const role of ["admin","owner"]){
    assert.ok(hasFullAccess(role));
    assert.ok(allowed(role,"/notes"));
    assert.ok(allowed(role,"/api/library","POST"));
    assert.ok(allowed(role,jobs));
    assert.ok(allowed(role,jobs,"POST"));
  }
  assert.equal(allowed("","/monitoring"),false);
  assert.equal(allowed("unknown",jobs,"POST"),false);
});
