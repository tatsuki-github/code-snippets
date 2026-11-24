import { describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import ts from 'typescript';
import { normalizeSnippet } from '../shared/snippet';
import { CatalogStore } from '../backend/src/catalog/store';
import { CatalogService, compatibility, guide, search } from '../backend/src/catalog/service';
import { placementPlan } from '../backend/src/catalog/placement';
import { analyzeFiles } from '../backend/src/catalog/analyze';
import { rangesHaveCommonVersion } from '../backend/src/catalog/versions';

const sample=()=>normalizeSnippet({
 id:'550e8400-e29b-41d4-a716-446655440000',title:'helper',description:'helper',
 technologies:['TypeScript'],category:'Utilities',tags:[],favorite:false,
 createdAt:'',updatedAt:'',revision:1,
 files:[{name:'helper.ts',language:'typescript',code:'export const value=1;'}],
});

describe('cross-project reuse',()=>{
 it('ships the relative import targets of every TS/JS implementation and example',async()=>{
  for(const s of await new CatalogStore().list())for(const f of s.files){
   if(!/\.[jt]sx?$/.test(f.name))continue;
   for(const ref of ts.preProcessFile(f.code,true,true).importedFiles){
    if(!ref.fileName.startsWith('.'))continue;
    const name=ref.fileName.replace(/^\.\//,'');
    const base=name.replace(/\.(js|jsx)$/,'');
    const candidates=[name,...['.ts','.tsx','.js','.jsx'].map(ext=>name+ext),base+'.ts',base+'.tsx'];
    expect(s.files.some(file=>candidates.includes(file.name)),`${s.title}: ${f.name} imports ${ref.fileName}`).toBe(true);
   }
  }
 });
 it('lists dependencies by package or module name, not by raw import syntax',async()=>{
  // Go の import ( や "sync"、Java の java.util.List; のような構文の断片を依存にしない
  for(const s of await new CatalogStore().list())for(const d of s.reuse.dependencies)
   expect(d.name,`${s.title}: ${JSON.stringify(d.name)}`).toMatch(/^(@[\w.-]+\/)?[\w.-]+(\/[\w.@-]+)*$/);
 });
 it('does not label a snippet whose main file imports node: modules as browser or universal',async()=>{
  // 同梱の補助ファイル（httpClient の mockServer など）は対象外。主の実装ファイルが node: を使うならブラウザでは動かない
  for(const s of await new CatalogStore().list()){
   const main=s.files.find(f=>f.role==='implementation');
   if(s.reuse.runtime==='node'||!main)continue;
   const nodeImports=analyzeFiles([main]).imports.filter(x=>x.startsWith('node:'));
   expect(nodeImports,`${s.title}（${s.reuse.runtime}）`).toEqual([]);
  }
 });
 it('filters readiness before falling back to partial search matches',()=>{
  const ready=sample();ready.reuse.status='ready';ready.title='フォーム';
  const draft=sample();draft.id='550e8400-e29b-41d4-a716-446655440001';draft.title='フォーム 検証';
  expect(search([ready,draft],'フォーム 検証',{readiness:'ready'}).map(s=>s.id)).toEqual([ready.id]);
  expect(search([ready,draft],'',{readiness:'draft'}).map(s=>s.id)).toEqual([draft.id]);
  expect(compatibility(draft).status).toBe('review-required');
  expect(guide(draft)).toContain('draft: 案件固有の前提');
 });
 it('filters by implementation language before ranking, including TSX for TypeScript', () => {
  const typescript = sample();
  typescript.files[0] = { name: 'Helper.tsx', role: 'implementation', language: 'tsx', code: '' };
  typescript.files.push({ name: 'example.py', role: 'example', language: 'python', code: '' });
  const python = sample();
  python.id = '550e8400-e29b-41d4-a716-446655440001';
  python.files[0] = { name: 'helper.py', role: 'implementation', language: 'python', code: '' };
  expect(search([typescript, python], 'helper', { language: 'Python' }).map(item => item.id)).toEqual([python.id]);
  expect(search([typescript, python], 'helper', { language: 'TypeScript' }).map(item => item.id)).toEqual([typescript.id]);
 });
 it('pins default and individual file reads to the manifest fingerprint and separates old verification', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'reuse-revision-'));
  try {
   const service = new CatalogService(new CatalogStore(dir));
   const snippet = sample();
   snippet.files.push(
    { name: 'example.ts', role: 'example', language: 'typescript', code: '' },
    { name: 'helper.test.ts', role: 'test', language: 'typescript', code: '' },
   );
   snippet.reuse.exampleFiles.push('example.ts');
   await service.store.write(snippet);
   const first = (await service.bundle([snippet.id], {}, 'compact')).manifest[0];
   snippet.verification = {
    fingerprint: first.fingerprint, checkedAt: '2026-11-10',
    checks: [{ kind: 'unit', environment: 'Node', command: 'npm test' }],
   };
   await service.store.write(snippet);
   expect((await service.bundle([snippet.id])).manifest[0].verification).toEqual({
    state: 'current', checks: snippet.verification.checks,
   });
   const batch = await service.files(snippet.id, first.fingerprint);
   expect(batch.files.map(file => file.name)).toEqual(['helper.ts', 'example.ts']);
   const selected = await service.files(snippet.id, first.fingerprint, ['helper.test.ts', 'helper.test.ts']);
   expect(selected.files.map(file => file.name)).toEqual(['helper.test.ts']);
   await expect(service.files(snippet.id, first.fingerprint, ['helper.ts', 'missing.ts'])).rejects.toMatchObject({ status: 404 });

   snippet.files[0].code = 'export const value=2;';
   snippet.revision += 1;
   await service.store.write(snippet);
   await expect(service.files(snippet.id, first.fingerprint)).rejects.toMatchObject({ status: 409 });
   await expect(service.file(snippet.id, 'helper.ts', first.fingerprint)).rejects.toMatchObject({ status: 409 });
   const updated = (await service.bundle([snippet.id], {}, 'compact')).manifest[0];
   expect(updated.fingerprint).not.toBe(first.fingerprint);
   expect(updated.verification).toEqual({ state: 'stale', checks: [] });
   expect((await service.file(snippet.id, 'helper.ts', updated.fingerprint)).code).toContain('value=2');
  } finally {
   await rm(dir, { recursive: true, force: true });
  }
 });
 it('reports missing packages without suggesting npm installs for builtins',()=>{
  const s=sample();s.reuse.status='ready';
  s.reuse.dependencies=[
   {name:'react',range:'^18',kind:'peer',notes:''},
   {name:'tailwindcss',range:'^3',kind:'style',notes:''},
   {name:'crypto',range:null,kind:'builtin',notes:''},
  ];
  const c=compatibility(s,{packages:{}});
  expect(c.issues).toHaveLength(2);
  expect(c.issues.join()).toContain('react: 対象の依存一覧にありません');
  expect(c.issues.join()).toContain('tailwindcss: 対象の依存一覧にありません');
  expect(c.issues.join()).not.toContain('crypto');
  expect(compatibility(s).issues).toEqual([]); // no inventory supplied
 });
 it('does not equate a partly overlapping dependency range with compatibility',()=>{
  const s=sample();s.reuse.status='ready';s.reuse.dependencies=[{name:'react',range:'^18',kind:'peer',notes:''}];
  expect(compatibility(s,{packages:{react:'^18 || ^19'}}).issues.join()).toContain('一部');
  expect(compatibility(s,{packages:{react:'19.0.0'}}).issues.join()).toContain('不一致');
  expect(compatibility(s,{packages:{react:'18.3.1'}}).status).toBe('no-known-conflict');
  expect(compatibility(s,{packages:{react:'workspace:*'}}).issues.join()).toContain('未確認');
 });
 it.each([
  [['>1.2.3', '<1.2.4'], false],
  [['>1.2.3', '<1.2.4-rc.1'], false],
  [['>1.2.4-rc.1', '<1.2.4-rc.2'], true],
  [['*', '<1.0.0-alpha'], true],
  [['*', '<0.0.0-alpha'], false],
  [['^1.2.3', '1.4 - 2.0', '~1.5'], true],
 ])('finds a common SemVer version in %j', (ranges, expected) => {
  expect(rangesHaveCommonVersion(ranges)).toBe(expected);
 });
 it('separates different bodies and case-insensitive filename collisions',()=>{
  const a=sample(),b=sample();b.id='550e8400-e29b-41d4-a716-446655440001';
  b.files[0]={...b.files[0],name:'Helper.ts',code:'export const value=2;'};
  const p=placementPlan([a,b]);
  expect(p.collisions).toEqual([{filename:'helper.ts',identical:false,sources:[
   {snippetId:a.id,filename:'helper.ts'},{snippetId:b.id,filename:'Helper.ts'},
  ]}]);
  expect(new Set(p.files.map(f=>f.stagingPath.toLowerCase())).size).toBe(2);
  expect(JSON.stringify(p)).not.toContain('export const');
  b.files[0].code=a.files[0].code;
  expect(placementPlan([a,b]).collisions[0].identical).toBe(true);
 });
 it('states the correct environment in all SQLite catalog entries',async()=>{
  const snippets=(await new CatalogStore().list()).filter(s=>s.files.some(f=>f.role==='implementation'&&f.code.includes('node:sqlite')));
  expect(snippets.length).toBeGreaterThanOrEqual(11); // 件数は下限（部品の追加で増える）
  for(const s of snippets){
   expect(s.description).not.toContain('Node.js 20');
   expect(s.reuse.requirements.join()).toContain('Node.js 22.13');
  }
 });
 it('copies real bundles to a fresh consumer and runs the SQLite example without the repository',async()=>{
  const service=new CatalogService();const all=await service.store.list();
  const idem=all.find(s=>s.source?.path==='scripts/catalog/scaffold-library/sqliteIdempotency.ts')!;
  const db=all.find(s=>s.source?.path==='scripts/catalog/scaffold-library/sqliteDb.ts')!;
  const bundle=await service.bundle([idem.id,db.id],{runtime:'node',packages:{}});
  expect(bundle.placement.collisions.find(c=>c.filename==='sqliteDb.ts')?.identical).toBe(true);
  expect(bundle.placement.collisions.find(c=>c.filename==='example.ts')?.identical).toBe(false);
  const dir=await mkdtemp(join(tmpdir(),'reuse-consumer-'));
  try{
   for(const f of bundle.placement.files){
    const content=await service.file(f.snippetId,f.filename);
    const path=join(dir,f.stagingPath);
    await mkdir(dirname(path),{recursive:true});await writeFile(path,content.code);
   }
   const example=join(dir,`snippets/${idem.id}/example.ts`);
   await build({entryPoints:[example],bundle:true,platform:'node',format:'esm',outfile:join(dir,'example.mjs')});
   const output=execFileSync(process.execPath,['example.mjs'],{cwd:dir,encoding:'utf8'});
   expect(output).toContain('replayed: false');
   expect(output).toContain('replayed: true');
   expect(output.match(/id: 1,/g)).toHaveLength(2);
   expect(output).toContain('IdempotencyConflictError');
  }finally{await rm(dir,{recursive:true,force:true})}
 });
});
