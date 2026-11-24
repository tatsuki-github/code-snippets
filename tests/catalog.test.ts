import { describe,it,expect,vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtemp,readFile,rm,symlink,writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';
import { CatalogStore,projectRoot } from '../backend/src/catalog/store';
import { CatalogService,search,compatibility } from '../backend/src/catalog/service';
import { fingerprint,verificationState } from '../backend/src/catalog/analyze';
import { normalizeSnippet,defaultReuse } from '../shared/snippet';
const original=()=>({id:'550e8400-e29b-41d4-a716-446655440000',title:'test',description:'test',technologies:['TypeScript'],category:'Utilities',tags:['test'],files:[{name:'helper.ts',language:'typescript',code:'export const value=1;'}],favorite:false,createdAt:'2026-01-01',updatedAt:'2026-01-01',revision:1});
describe('catalog contracts',()=>{
 it('upgrades legacy data without losing source or IDs',()=>{const s=normalizeSnippet({...original(),source:{path:'source.ts'}});expect(s.schemaVersion).toBe(2);expect(s.id).toBe(original().id);expect(s.source?.path).toBe('source.ts');expect(s.reuse.status).toBe('draft')});
 it('rejects duplicate or traversing filenames and incomplete ready data',()=>{expect(()=>normalizeSnippet({...original(),files:[{name:'../secret.ts',language:'ts',code:''}]})).toThrow();expect(()=>normalizeSnippet({...original(),files:[...original().files,...original().files]})).toThrow();expect(()=>normalizeSnippet({...original(),reuse:{...defaultReuse(),status:'ready'}})).toThrow()});
 it('accepts Python implementation files',()=>{const s=normalizeSnippet({...original(),technologies:['Python'],files:[{name:'helper.py',language:'python',code:'def value():\n  return 1\n'}]});expect(s.files[0].name).toBe('helper.py')});
 it('marks verification stale only when fingerprint inputs change',()=>{const s=normalizeSnippet(original());s.verification={fingerprint:fingerprint(s),checkedAt:'now',checks:[]};expect(verificationState(s)).toBe('current');s.title='rename';expect(verificationState(s)).toBe('current');s.reuse.requirements.push('DOM');expect(verificationState(s)).toBe('stale')});
 it('searches Japanese aliases without returning code',()=>{const s=normalizeSnippet(original());s.reuse.aliases=['二重送信','重複防止'];const result=search([s],'二重送信');expect(result[0].id).toBe(s.id);expect(JSON.stringify(result)).not.toContain('export const');expect(search([s],'no-result')).toEqual([])});
 it('distinguishes unknown package support and known conflicts',()=>{const s=normalizeSnippet(original());s.reuse.dependencies=[{name:'react',range:null,kind:'peer',notes:''}];expect(compatibility(s,{packages:{react:'19'}}).issues.join()).toContain('未確認');s.reuse.dependencies[0].range='^18';expect(compatibility(s,{packages:{react:'19'}}).issues.join()).toContain('不一致')});
 it('returns whole files, prevents path access, and reports dependency conflicts',async()=>{const dir=await mkdtemp(join(tmpdir(),'catalog-'));try{const store=new CatalogStore(dir);const a=normalizeSnippet(original());a.reuse.dependencies=[{name:'react',range:'^18',kind:'peer',notes:''}];const b=normalizeSnippet({...original(),id:'550e8400-e29b-41d4-a716-446655440001'});b.reuse.dependencies=[{name:'react',range:'^19',kind:'peer',notes:''}];await store.write(a);await store.write(b);const service=new CatalogService(store);expect((await service.file(a.id,'helper.ts')).code).toBe(a.files[0].code);await expect(service.file(a.id,'../secret.ts')).rejects.toThrow();expect((await service.bundle([a.id,b.id])).conflicts).toHaveLength(1);expect(JSON.stringify(await service.detail(a.id))).not.toContain('export const value=1;')}finally{await rm(dir,{recursive:true,force:true})}});
 it('preserves server evidence, serializes writes and rejects stale edits',async()=>{const dir=await mkdtemp(join(tmpdir(),'catalog-'));try{const store=new CatalogStore(dir);const old=normalizeSnippet(original());old.verification={fingerprint:fingerprint(old),checkedAt:'original',checks:[]};old.source={path:'original.ts'};await store.write(old);const saved=await store.save({...old,title:'new',verification:{checkedAt:'forged'},source:{path:'forged'}},old.id);expect(saved.source?.path).toBe('original.ts');expect(saved.verification?.checkedAt).toBe('original');await expect(store.save(old,old.id)).rejects.toThrow('更新');expect((await store.list())).toHaveLength(1)}finally{await rm(dir,{recursive:true,force:true})}});
 it('all snippets have complete, separately classified examples',async()=>{const all=await new CatalogStore().list();expect(all.length).toBeGreaterThanOrEqual(79);expect(all.length).toBeGreaterThanOrEqual(644);for(const s of all){expect(s.reuse.status).toBe(s.tags.includes('app-specific')?'draft':'ready');expect(s.files.some(f=>f.role==='example')).toBe(true);expect(s.reuse.exports.length).toBeGreaterThan(0)}});
});

it('lists the remaining snippets if one is deleted during a read',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'catalog-delete-'));
 try{
  const store=new CatalogStore(dir);
  const kept=normalizeSnippet(original());
  const deleted=await store.save(original());
  await store.write(kept);
  await writeFile(join(dir,`${'-'.repeat(36)}.json`),'unrelated file');
  const get=store.get.bind(store);
  vi.spyOn(store,'get').mockImplementation(async id=>{
   if(id===deleted.id)await rm(join(dir,`${id}.json`));
   return get(id);
  });
  expect(await store.list()).toEqual([kept]);
  await expect(get(deleted.id)).rejects.toMatchObject({status:404});
  // 壊れた1件で一覧（MCP 検索）全体が失敗しないよう、読めない部品は警告して飛ばす
  await writeFile(join(dir,`${kept.id}.json`),'{invalid JSON');
  const warn=vi.spyOn(console,'warn').mockImplementation(()=>{});
  expect(await store.list()).toEqual([]);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining(kept.id));
  warn.mockRestore();
 }finally{await rm(dir,{recursive:true,force:true})}
});

it('generates a guide alongside user README files in the repository catalog',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'catalog-generate-'));
 try{
  await writeFile(join(dir,'package.json'),JSON.stringify({name:'code-snippets'}));
  await symlink(join(projectRoot,'node_modules'),join(dir,'node_modules'),'junction');
  const generator=join(dir,'generate.mjs');
  await build({entryPoints:[join(projectRoot,'scripts/catalog/generate.ts')],bundle:true,platform:'node',format:'esm',packages:'external',outfile:generator});
  const run=(...args:string[])=>execFileSync(process.execPath,[generator,...args],{
   cwd:dir,env:{...process.env,SNIPPETS_DIR:join(dir,'custom-catalog')},stdio:'pipe',
  });
  const store=new CatalogStore(join(dir,'data/snippets'));
  const snippet=normalizeSnippet(original());
  const readOutput=(path:string)=>readFile(join(dir,'ai',path),'utf8');
  await store.write(snippet);
  run();
  expect(await readOutput(`snippets/${snippet.id}/README.md`)).toContain('# test');

  snippet.files.push(
   {name:'readme.md',language:'markdown',code:'# User README',role:'implementation'},
   {name:'README.guide.md',language:'markdown',code:'# Another file',role:'example'},
  );
  await store.write(snippet);
  run();
  run('--check');
  const catalog=await readOutput('catalog.json');
  const [{guide}]=JSON.parse(catalog).snippets;
  expect(guide).toBe(`snippets/${snippet.id}/README.guide-2.md`);
  expect(await readOutput(guide)).toContain('# test');
  expect(await readOutput(`snippets/${snippet.id}/readme.md`)).toBe('# User README');

  snippet.files.push({...snippet.files[0],name:'HELPER.ts'});
  await store.write(snippet);
  expect(()=>run()).toThrow('生成先のファイル名が重複しています');
  expect(await readOutput('catalog.json')).toBe(catalog);
 }finally{await rm(dir,{recursive:true,force:true})}
});
