import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { buildPreview, previewEntry, validPreviewFiles } from '../backend/src/preview';
import { demos } from '../backend/src/preview-demos';
const file=(name:string,code:string)=>({name,code,language:'tsx'});
describe('preview isolation and compilation',()=>{
 it('validates filenames and rejects traversal and duplicates',()=>{
  expect(validPreviewFiles([file('Preview.tsx','')])).toBe(true);
  expect(validPreviewFiles([file('../secret.tsx','')])).toBe(false);
  expect(validPreviewFiles([file('Preview.tsx',''),file('Preview.tsx','')])).toBe(false);
 });
 it('prefers an explicit preview over built-in demos',()=>{
  expect(previewEntry([file('Button.tsx',''),file('Preview.tsx','')])).toContain("'./Preview.tsx'");
 });
 it('explains why utility-only code has no visual preview',()=>{
  expect(()=>previewEntry([file('util.ts','export const a=1')])).toThrow('UIがありません');
 });
 it('bundles multiple files and generates local Tailwind styles',async()=>{
  const html=await buildPreview([file('Preview.tsx',"import {Label} from './Label';import './style.css';export default function Demo(){return <Label/>}"),file('Label.tsx','export const Label=()=> <span className="text-red-500">Test</span>'),{name:'style.css',language:'css',code:'.custom { color: blue; }'}]);
  expect(html).toContain('.text-red-500');expect(html).toContain('.custom');expect(html).toContain("connect-src 'none'");
 });
 it('does not let a script closing tag escape the generated script',async()=>{
  const html=await buildPreview([file('Preview.tsx','export default function Demo(){return <p>{"</script><script>BAD</script>"}</p>}')]);
  expect(html.match(/<\/script>/g)).toHaveLength(1);expect(html).not.toContain('</script><script>BAD');
 });
 it('rejects imports outside the dependency allowlist',async()=>{
  await expect(buildPreview([file('Preview.tsx',"import fs from 'node:fs';export default()=> <p>{fs}</p>")])).rejects.toThrow();
 });
 it('reports syntax errors instead of executing invalid code',async()=>{
  await expect(buildPreview([file('Preview.tsx','export default function () { return <')])).rejects.toThrow();
 });
 const snippets=readdirSync('data/snippets').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(readFileSync(`data/snippets/${f}`,'utf8')));
 for(const name of Object.keys(demos)){
  const snippet=snippets.find(s=>s.files.some((f:{name:string})=>f.name===name));
  it(`compiles the saved ${name} with its demo`,async()=>{expect(snippet).toBeDefined();expect(await buildPreview(snippet.files)).toContain('<div id="root">');});
 }
});
