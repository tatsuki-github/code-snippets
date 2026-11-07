import { describe, expect, it } from 'vitest';
import { rankSnippets } from '../shared/search';
import type { Snippet } from '../shared/snippet';
const mk=(id:string,title:string,tags:string[]=[])=>({id,title,tags,description:'',files:[],reuse:{aliases:[],exports:[],purpose:'',useCases:[]}}) as unknown as Snippet;
const items=[mk('1','和暦と西暦の相互変換',['wareki']),mk('2','CSV取り込み',['csv']),mk('3','無関係',[])];
describe('rankSnippets 複数語クエリ',()=>{
 it('全語一致があればそれだけを返す',()=>{expect(rankSnippets(items,'和暦 相互').map(x=>x.snippet.id)).toEqual(['1']);});
 it('全語一致が0件なら一部一致に緩める(ヒット語数順)',()=>{expect(rankSnippets(items,'和暦 カレンダー 日程').map(x=>x.snippet.id)).toEqual(['1']);});
 it('どの語にも当たらなければ0件',()=>{expect(rankSnippets(items,'存在しない 語')).toEqual([]);});
 it('単語1つの挙動は変えない',()=>{expect(rankSnippets(items,'存在しない')).toEqual([]);});
});
