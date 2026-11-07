import express from 'express';
import { z } from 'zod';
import { buildPreview, validPreviewFiles } from './preview';
import { CatalogStore,CatalogError } from './catalog/store';
import { verificationState } from './catalog/analyze';
import { CatalogService,guide } from './catalog/service';
const app=express(),store=new CatalogStore(),service=new CatalogService(store);
app.use(express.json({limit:'5mb'}));
app.use((req,res,next)=>{const host=(req.get('host')||'').replace(/:\d+$/,'');if(!['127.0.0.1','localhost','[::1]'].includes(host)){res.status(403).json({error:'Invalid host'});return;}next()}); // DNS リバインディング対策: Origin が付かない GET も、ローカル以外の Host は拒否する
app.use((req,res,next)=>{const origin=req.get('origin');if(origin&&!['http://127.0.0.1:10081','http://localhost:10081'].includes(origin)){res.status(403).json({error:'Invalid origin'});return;}next()});
const route=(fn:(req:express.Request,res:express.Response)=>Promise<unknown>):express.RequestHandler=>(req,res,next)=>{void fn(req,res).catch(next)};
app.post('/api/preview',route(async(req,res)=>{if(!validPreviewFiles(req.body?.files))throw new CatalogError('プレビューファイルの形式を確認してください');try{res.json({html:await buildPreview(req.body.files)})}catch(e){const error=e as {message?:string;errors?:{text:string}[]};res.status(422).json({error:error.errors?.map(x=>x.text).join('\n')||error.message||'プレビュー生成失敗'})}}));
app.get('/api/snippets',route(async(_req,res)=>res.json((await store.list()).map(s=>({...s,verificationStatus:verificationState(s)})))));
app.get('/api/snippets/search',route(async(req,res)=>res.json(await service.search(String(req.query.q||'')))));
app.get('/api/snippets/:id/guide',route(async(req,res)=>res.json({markdown:guide(await store.get(req.params.id))})));
app.get('/api/export',route(async(_req,res)=>{res.attachment('snippets.json');res.json({version:2,snippets:await store.list()})}));
app.post('/api/snippets',route(async(req,res)=>res.status(201).json(await store.save(req.body))));
app.put('/api/snippets/:id',route(async(req,res)=>res.json(await store.save(req.body,req.params.id))));
app.delete('/api/snippets/:id',route(async(req,res)=>{await store.remove(req.params.id,Number(req.query.revision));res.status(204).end()}));
app.use((error:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
 const status=error instanceof CatalogError?error.status:error instanceof z.ZodError?400:500;
 console.error(error);
 res.status(status).json({error:error instanceof z.ZodError?error.issues.map(x=>x.message).join('\n'):error instanceof Error?error.message:'処理に失敗しました'});
});
app.listen(Number(process.env.PORT||20080),'127.0.0.1',()=>console.log('API ready'));
