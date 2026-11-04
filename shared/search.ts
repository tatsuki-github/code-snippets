import type { Snippet } from './snippet';
/** Deterministic Japanese/English keyword search shared by UI, HTTP and MCP. */
export function rankSnippets(snippets:Snippet[],query:string){
 const norm=(s:string)=>s.normalize('NFKC').toLocaleLowerCase();const terms=norm(query).trim().split(/\s+/).filter(Boolean);
 return snippets.map(s=>{
  const primary=norm([s.title,...s.reuse.aliases,...s.tags,...s.reuse.exports.map(x=>x.name)].join(' '));const secondary=norm([s.reuse.purpose,...s.reuse.useCases,s.description].join(' '));const code=norm(s.files.filter(f=>f.role==='implementation').map(f=>f.code).join('\n'));
  const scores=terms.map(t=>primary.includes(t)?5:secondary.includes(t)?2:code.includes(t)?1:0);
  return {snippet:s,score:scores.reduce<number>((a,b)=>a+b,0),matched:scores.every(x=>x>0),reasons:terms.filter((_,i)=>scores[i]>0)};
 }).filter(x=>x.matched).sort((a,b)=>b.score-a.score||a.snippet.title.localeCompare(b.snippet.title,'ja')||a.snippet.id.localeCompare(b.snippet.id));
}
