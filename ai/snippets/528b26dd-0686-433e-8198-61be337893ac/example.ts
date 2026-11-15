import { applyPatch, diffJson, PatchError } from './jsonDiff';

const before = { name: 'app', tags: ['a', 'b', 'c'], db: { host: 'localhost', port: 5432 } };
const after = { name: 'app', tags: ['a', 'c', 'd'], db: { host: 'db.internal', port: 5432, ssl: true } };

const patch = diffJson(before, after); // RFC 6902 の JSON Patch（add / remove / replace）
console.log(patch);
// [ {op:'remove',path:'/tags/1'}, {op:'add',path:'/tags/2',value:'d'}, {op:'replace',path:'/db/host',...}, {op:'add',path:'/db/ssl',value:true} ]

console.log(applyPatch(before, patch)); // after と同じ（before は変更されない）

try {
  // 1 つでも失敗したら何も適用されない（test で前提を確かめてから変更できる）
  applyPatch(before, [{ op: 'test', path: '/db/port', value: 3306 }, { op: 'replace', path: '/db/port', value: 1 }]);
} catch (e) {
  if (e instanceof PatchError) console.error(e.message); // 操作 0: test が一致しません: /db/port
}
