import { buildPreview, validPreviewFiles } from './preview';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
const app = express();
const dir = resolve(process.env.SNIPPETS_DIR || 'data/snippets');
await mkdir(dir, { recursive: true });
app.use(express.json({limit:'5mb'}));
app.use((req,res,next) => { const origin=req.get('origin'); if(origin && origin !== 'http://127.0.0.1:10081' && origin !== 'http://localhost:10081') { res.status(403).json({error:'Invalid origin'}); return; } next(); });
type FileItem={name:string; language:string; code:string};
type Snippet={id:string; title:string; description:string; technologies:string[]; category:string; tags:string[]; files:FileItem[]; favorite:boolean; createdAt:string; updatedAt:string; revision:number};
const idValid=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
async function get(id:string):Promise<Snippet>{if(!idValid(id)) throw new Error('Invalid ID'); return JSON.parse(await readFile(join(dir,`${id}.json`),'utf8'));}
async function all():Promise<Snippet[]>{return Promise.all((await readdir(dir)).filter(f=>f.endsWith('.json')&&idValid(f.slice(0,-5))).map(f=>get(f.slice(0,-5))));}
function validate(v:Snippet){return v && typeof v.title==='string' && !!v.title.trim() && typeof v.description==='string' && typeof v.category==='string' && Array.isArray(v.technologies) && v.technologies.every(x=>typeof x==='string') && Array.isArray(v.tags) && v.tags.every(x=>typeof x==='string') && typeof v.favorite==='boolean' && Array.isArray(v.files) && v.files.length>0 && v.files.every(f=>f && typeof f.name==='string' && !!f.name.trim() && typeof f.language==='string' && typeof f.code==='string') && new Set(v.files.map(f=>f.name.trim())).size===v.files.length;}
async function save(s:Snippet){const target=join(dir,`${s.id}.json`);const temp=join(dir,`.${s.id}.${randomUUID()}.tmp`);try{await writeFile(temp,JSON.stringify(s,null,2)+'\n');await rename(temp,target);}finally{await unlink(temp).catch(()=>{});}}
let queue=Promise.resolve();
function locked(fn:()=>Promise<void>){const job=queue.then(fn,fn);queue=job.catch(()=>{});return job;}
app.post('/api/preview',async(req,res)=>{if(!validPreviewFiles(req.body?.files)){res.status(400).json({error:'プレビューファイルの形式を確認してください'});return;}try{res.json({html:await buildPreview(req.body.files)});}catch(e){const error=e as {message?:string;errors?:{text:string}[]};res.status(422).json({error:error.errors?.map(x=>x.text).join('\n')||error.message||'プレビューの生成に失敗しました'});}});
app.get('/api/snippets',async (_req,res)=>{try{res.json(await all());}catch{res.status(500).json({error:'読み込みに失敗しました'});}});
app.get('/api/export',async (_req,res)=>{try{res.setHeader('Content-Disposition','attachment; filename="snippets.json"');res.json({version:1,snippets:await all()});}catch{res.status(500).json({error:'エクスポートに失敗しました'});}});
app.post('/api/snippets',async (req,res)=>{if(!validate(req.body)){res.status(400).json({error:'タイトルとファイルを確認してください'});return;} const now=new Date().toISOString();const s={...req.body,id:randomUUID(),createdAt:now,updatedAt:now,revision:1};try{await locked(async()=>save(s));res.status(201).json(s);}catch{res.status(500).json({error:'保存に失敗しました'});}});
app.put('/api/snippets/:id',async (req,res)=>{if(!idValid(req.params.id)||!validate(req.body)){res.status(400).json({error:'入力を確認してください'});return;}try{await locked(async()=>{const old=await get(req.params.id);if(req.body.revision!==old.revision){res.status(409).json({error:'別の画面で更新されています。再読み込みしてください'});return;}const s={...req.body,id:old.id,createdAt:old.createdAt,updatedAt:new Date().toISOString(),revision:old.revision+1};await save(s);res.json(s);});}catch(e){res.status((e as NodeJS.ErrnoException).code==='ENOENT'?404:500).json({error:'更新に失敗しました'});}});
app.delete('/api/snippets/:id',async(req,res)=>{if(!idValid(req.params.id)){res.status(400).end();return;}try{await locked(async()=>{const old=await get(req.params.id);if(Number(req.query.revision)!==old.revision){res.status(409).json({error:'別の画面で更新されています。再読み込みしてください'});return;}await unlink(join(dir,`${old.id}.json`));res.status(204).end();});}catch{res.status(404).json({error:'見つかりません'});}});
app.listen(20080,'127.0.0.1',()=>console.log('API http://127.0.0.1:20080'));
