import { join } from 'node:path';
import { CatalogStore,projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import semver from 'semver';
const snippets=await new CatalogStore(join(projectRoot,'data/snippets')).list();
for(const s of snippets){
 for(const dep of s.reuse.dependencies)if(dep.range&&!semver.validRange(dep.range))throw Error(`${s.id}: invalid dependency range ${dep.name}`);
 for(const path of s.reuse.exampleFiles)if(!s.files.some(f=>f.name===path&&['example','preview'].includes(f.role)))throw Error(`${s.id}: exampleFiles must reference example/preview files`);
 const analysis=analyzeFiles(s.files);
 for(const dep of analysis.imports.filter(x=>!x.startsWith('.'))){const name=dep.startsWith('node:')?dep.slice(5).split('/')[0]:dep.startsWith('@')?dep.split('/').slice(0,2).join('/'):dep.split('/')[0];if(!s.reuse.dependencies.some(d=>d.name===name||d.name===`node:${name}`))throw Error(`${s.id}: undeclared dependency ${name}`)}
 if(JSON.stringify(analysis.exports)!==JSON.stringify(s.reuse.exports))throw Error(`${s.id}: export declarations are stale; refresh before verification`);
}
console.log(`Schema, dependency and export metadata valid for ${snippets.length} snippets`);
