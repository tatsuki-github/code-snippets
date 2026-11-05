import { readdir, readFile, mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');
const dir = await mkdtemp(resolve('.snippet-check-'));
try {
 const snippets=await Promise.all((await readdir('data/snippets')).filter(f=>f.endsWith('.json')).map(async f=>({filename:f,...JSON.parse(await readFile(join('data/snippets',f),'utf8'))})));
 const ids=new Set(),files=[];
 for(const [i,s] of snippets.entries()){
  if(!s.id||s.filename!==`${s.id}.json`||ids.has(s.id)||!s.title||!Array.isArray(s.files)||!s.files.length||!Array.isArray(s.tags)||!Array.isArray(s.technologies))throw Error(`Invalid metadata: ${s.filename}`);
  ids.add(s.id);const names=new Set();await mkdir(join(dir,String(i)));
  for(const f of s.files){
   if(!/^[\w.-]+\.(ts|tsx|js|jsx|css|json)$/.test(f.name)||names.has(f.name)||typeof f.code!=='string')throw Error(`Invalid file: ${s.title}/${f.name}`);
   names.add(f.name);const p=join(dir,String(i),f.name);await writeFile(p,f.code);if(/\.tsx?$/.test(f.name))files.push(p);
  }
 }
 execFileSync(process.execPath,[tsc,'--noEmit','--resolveJsonModule','--allowJs','--strict','--skipLibCheck','--esModuleInterop','--target','ES2022','--moduleResolution','bundler','--module','esnext','--jsx','react-jsx',...files],{stdio:'inherit'});
 console.log(`${snippets.length} snippets: metadata and extracted TypeScript checked`);
} finally {await rm(dir,{recursive:true,force:true})}
