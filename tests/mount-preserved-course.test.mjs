import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
const script=path.resolve("scripts/mount-subsystem.mjs");
function fixture(conflict=false) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"academy-compose-test-"));
 fs.mkdirSync(path.join(root,"courses","my-course"),{recursive:true});
 fs.writeFileSync(path.join(root,"courses","my-course","index.html"),"preserved");
 fs.mkdirSync(path.join(root,"build","courses"),{recursive:true});
 fs.writeFileSync(path.join(root,"build","courses.html"),"catalogue");
 if(conflict){fs.mkdirSync(path.join(root,"build","courses","my-course"));fs.writeFileSync(path.join(root,"build","courses","my-course","index.html"),"collision")}
 return root;
}
function run(root,route="my-course") {return spawnSync(process.execPath,[script,"--source","build","--mount","courses","--landing","courses.html","--preserve",route],{cwd:root,encoding:"utf8"})}
test("composition preserves the selected route and builds catalogue",()=>{const root=fixture();try{const r=run(root);assert.equal(r.status,0,r.stderr);assert.equal(fs.readFileSync(path.join(root,"courses/my-course/index.html"),"utf8"),"preserved");assert.equal(fs.readFileSync(path.join(root,"courses/index.html"),"utf8"),"catalogue")}finally{fs.rmSync(root,{recursive:true,force:true})}});
test("composition rejects catalogue collisions",()=>{const root=fixture(true);try{const r=run(root);assert.notEqual(r.status,0);assert.match(r.stderr,/conflicts with preserved route/)}finally{fs.rmSync(root,{recursive:true,force:true})}});
test("composition rejects traversal paths",()=>{const root=fixture();try{const r=run(root,"../outside");assert.notEqual(r.status,0)}finally{fs.rmSync(root,{recursive:true,force:true})}});
