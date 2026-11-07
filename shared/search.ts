import type { Snippet } from './snippet';
/** Deterministic Japanese/English keyword search shared by UI, HTTP and MCP. */
export function rankSnippets(snippets:Snippet[],query:string){
 const norm=(s:string)=>s.normalize('NFKC').toLocaleLowerCase();const terms=norm(query).trim().split(/\s+/).filter(Boolean);
 const ranked=snippets.map(s=>{
  const primary=norm([s.title,...s.reuse.aliases,...s.tags,...s.reuse.exports.map(x=>x.name)].join(' '));const secondary=norm([s.reuse.purpose,...s.reuse.useCases,s.description].join(' '));const code=norm(s.files.filter(f=>f.role==='implementation').map(f=>f.code).join('\n'));
  const scores=terms.map(t=>primary.includes(t)?5:secondary.includes(t)?2:code.includes(t)?1:0);
  return {snippet:s,score:scores.reduce<number>((a,b)=>a+b,0),matched:scores.every(x=>x>0),hits:scores.filter(x=>x>0).length,reasons:terms.filter((_,i)=>scores[i]>0)};
 });
 // 全語一致を優先。0件のときだけ一部一致(ヒット語数→スコア順)に緩める(自然文の複数語クエリが0件になる不具合の修正)。
 const all=ranked.filter(x=>x.matched);const pool=all.length||terms.length<2?all:ranked.filter(x=>x.hits>0);
 return pool.sort((a,b)=>b.hits-a.hits||b.score-a.score||a.snippet.title.localeCompare(b.snippet.title,'ja')||a.snippet.id.localeCompare(b.snippet.id));
}
