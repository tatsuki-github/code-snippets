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
 it('日本語の依頼文を分割し、検索語の根拠を返す', () => {
  const results = rankSnippets(items, '和暦を西暦に変換したい');
  expect(results[0]).toMatchObject({ snippet: items[0], mode: 'segmented', reasons: ['和暦', '西暦', '変換'] });
 });
 it('別名が完全一致する部品を本文だけの一致より優先する', () => {
  const named = mk('1', '専用キャッシュ');
  named.reuse.aliases = ['ttl cache'];
  const mention = mk('2', 'cache と ttl の使い方');
  expect(rankSnippets([mention, named], 'TTL Cache')[0].snippet.id).toBe('1');
 });
});

describe('camelCase の識別子の検索', () => {
 const hooks = [mk('1', 'useClipboard（クリップボードへコピー）', ['clipboard', 'copy']), mk('2', 'useLockBodyScroll', ['scroll', 'lock']), mk('3', 'useDebounce', ['debounce'])];
 it('useCopyToClipboard は単語に分けて clipboard を見つける', () => {
  expect(rankSnippets(hooks, 'useCopyToClipboard')[0]?.snippet.id).toBe('1');
 });
 it('useScrollLock も scroll・lock の部品を見つける', () => {
  expect(rankSnippets(hooks, 'useScrollLock')[0]?.snippet.id).toBe('2');
 });
 it('そのままで当たるものは変えない', () => {
  expect(rankSnippets(hooks, 'useDebounce')[0]?.snippet.id).toBe('3');
 });
 it('識別子でないクエリ・無関係な識別子は従来どおり', () => {
  expect(rankSnippets(hooks, 'zzzUnknownThing')).toEqual([]);
  expect(rankSnippets(hooks, 'ログイン')).toEqual([]);
 });
});
