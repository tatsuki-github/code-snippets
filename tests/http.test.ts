import { it,expect } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join,resolve } from 'node:path';
it('HTTP editing preserves provenance and invalidates evidence across schema-compatible updates',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'snippet-http-'));const child=spawn(process.execPath,[resolve('node_modules/tsx/dist/cli.mjs'),resolve('backend/src/index.ts')],{env:{...process.env,PORT:'20082',SNIPPETS_DIR:dir},stdio:'pipe'});
 try{await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.stderr?.on('data',()=>{});child.once('exit',(code)=>reject(Error(`server failed (${code})`)));setTimeout(()=>reject(Error('startup timed out')),15000).unref()});
 const request=async(path:string,method='GET',body?:unknown)=>fetch('http://127.0.0.1:20082/api'+path,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const created=await request('/snippets','POST',{title:'Legacy helper',description:'old',technologies:['TypeScript'],category:'Utilities',tags:[],files:[{name:'helper.ts',language:'typescript',code:'export const n=1;'}],favorite:false,source:{path:'source.ts'}});expect(created.status).toBe(201);const s=await created.json();expect(s.schemaVersion).toBe(2);
 const updated=await request('/snippets/'+s.id,'PUT',{...s,reuse:{...s.reuse,purpose:'変更した用途'}});expect(updated.status).toBe(200);expect((await updated.json()).source.path).toBe('source.ts');
 expect((await request('/snippets/'+s.id+'/guide')).status).toBe(200);
 expect((await request('/snippets/search?q=helper')).status).toBe(200);
 expect((await request('/snippets/'+s.id,'PUT',s)).status).toBe(409);
 expect((await request('/export')).status).toBe(200);
 }finally{child.kill();await new Promise<void>(r=>child.exitCode!==null?r():child.once('exit',()=>r()));await rm(dir,{recursive:true,force:true})}
},20000);
