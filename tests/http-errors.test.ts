import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { request, type Server } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../backend/src/app';
import { CatalogStore } from '../backend/src/catalog/store';

let server:Server,store:CatalogStore,directory:string,url:string;
beforeAll(async()=>{
 directory=await mkdtemp(join(tmpdir(),'snippet-errors-'));
 store=new CatalogStore(directory);
 server=createApp(store).listen(0,'127.0.0.1');
 await new Promise<void>((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
 const address=server.address();
 if(!address||typeof address==='string')throw Error('Missing server address');
 url=`http://127.0.0.1:${address.port}/api/snippets`;
});
afterAll(async()=>{
 if(server?.listening)await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));
 if(directory)await rm(directory,{recursive:true,force:true});
});
const post=(body:string,headers:Record<string,string>={})=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body});

it('returns 400 for malformed JSON without echoing request contents',async()=>{
 const r=await post('{"secret":"private",');
 expect(r.status).toBe(400);
 expect(await r.json()).toEqual({error:'JSONの形式を確認してください'});
});
it('returns 413 for an oversized body',async()=>{
 const r=await post(JSON.stringify({description:'x'.repeat(5*1024*1024)}));
 expect(r.status).toBe(413);
 expect(await r.json()).toEqual({error:'リクエストのサイズが上限を超えています'});
});
it('returns 415 for unsupported JSON character encodings',async()=>{
 const r=await post('{}',{'Content-Type':'application/json; charset=iso-8859-1'});
 expect(r.status).toBe(415);
});
it('treats unsupported schema versions as invalid input',async()=>{
 const r=await post('{"schemaVersion":99}');
 expect(r.status).toBe(400);
});
it('checks Host and Origin before parsing an untrusted body',async()=>{
 const cases:Record<string,string>[]=[{Host:'evil.example'},{Origin:'https://evil.example'}];
 for(const headers of cases){
  const status=await new Promise<number|undefined>((resolve,reject)=>{
   const req=request(url,{method:'POST',headers:{'Content-Type':'application/json',...headers}},res=>{
    res.resume();res.on('end',()=>resolve(res.statusCode));
   });
   req.on('error',reject);req.end('{');
  });
  expect(status).toBe(403);
 }
});
it('hides internal errors while logging them on the server',async()=>{
 const failure=Error('EACCES: /private/internal/catalog.json');
 const list=vi.spyOn(store,'list').mockRejectedValueOnce(failure);
 const log=vi.spyOn(console,'error').mockImplementation(()=>{});
 try{
  const r=await fetch(url);
  expect(r.status).toBe(500);
  expect(await r.json()).toEqual({error:'処理に失敗しました'});
  expect(log).toHaveBeenCalledWith(failure);
 }finally{list.mockRestore();log.mockRestore()}
});
