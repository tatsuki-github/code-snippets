import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const require = createRequire(import.meta.url);
const snippets = readdirSync('data/snippets').filter(f=>f.endsWith('.json')).map(f=>JSON.parse(readFileSync(`data/snippets/${f}`,'utf8')));
function load(name:string):Record<string,any>{
 const file=snippets.flatMap(s=>s.files).find(f=>f.name===name);
 if(!file)throw Error(`Missing ${name}`);
 const result=ts.transpileModule(file.code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});
 const module={exports:{}};
 new Function('exports','require','module',result.outputText)(module.exports,require,module);
 return module.exports;
}
describe('extracted utility behavior',()=>{
 it('shares an inflight promise and permits another call after completion',async()=>{
  const {createDedupeInFlightRunner}=load('dedupeInFlightAsync.ts');let runs=0;
  const run=createDedupeInFlightRunner(async()=>++runs);
  const first=run();expect(run()).toBe(first);expect(await first).toBe(1);expect(await run()).toBe(2);
 });
 it('permits retry after rejection',async()=>{
  const {createDedupeInFlightRunner}=load('dedupeInFlightAsync.ts');let runs=0;
  const run=createDedupeInFlightRunner(async()=>{if(++runs===1)throw Error('failed');return runs});
  await expect(run()).rejects.toThrow('failed');expect(await run()).toBe(2);
 });
 it('limits concurrency and preserves input order',async()=>{
  const {mapWithConcurrency}=load('concurrency.ts');let active=0,peak=0;
  const result=await mapWithConcurrency([3,2,1,0],2,async(n:number)=>{peak=Math.max(peak,++active);await new Promise(r=>setTimeout(r,n));active--;return n*2});
  expect(peak).toBe(2);expect(result).toEqual([6,4,2,0]);
 });
 it('decodes UTF-8 and UTF-16 BOM input',()=>{
  const {decodeTextBytesToUtf8}=load('decodeTextBytes.ts');expect(decodeTextBytesToUtf8(new TextEncoder().encode('日本語'))).toBe('日本語');
  expect(decodeTextBytesToUtf8(new Uint8Array([255,254,65,0]))).toBe('A');
 });
 it('adds a string BOM only once',()=>{
  const {addBOMToString}=load('bomUtils.ts');expect(addBOMToString(addBOMToString('日本語'))).toBe('\uFEFF日本語');
 });
 it('restores mojibake and preserves already decoded file names',()=>{
  const {decodeMultipartFilename}=load('decodeMultipartFilename.ts');expect(decodeMultipartFilename(Buffer.from('日本語.csv').toString('latin1'))).toBe('日本語.csv');expect(decodeMultipartFilename('日本語.csv')).toBe('日本語.csv');expect(decodeMultipartFilename('café.csv')).toBe('café.csv');
 });
 it('validates UUID versions and normalizes IP display',()=>{
  const {isUuid}=load('isUuid.ts');expect(isUuid('550e8400-e29b-41d4-a716-446655440000')).toBe(true);expect(isUuid('invalid')).toBe(false);
  expect(load('normalizeClientIp.ts').normalizeClientIp('::ffff:127.0.0.1')).toBe('127.0.0.1');
 });
 it('matches only allowed origins',()=>{
  const {isOriginInAllowedList}=load('allowedOriginMatch.ts');expect(isOriginInAllowedList('https://app.example.com',['https://*.example.com'])).toBe(true);expect(isOriginInAllowedList('https://app.example.com.evil.test',['https://*.example.com'])).toBe(false);
 });
 it('masks nested sensitive fields',()=>{
  const {maskSensitiveData}=load('maskSensitiveData.ts');expect(maskSensitiveData({password:'secret',nested:{email:'example@example.test'},ok:123})).toEqual({password:'[REDACTED]',nested:{email:'[REDACTED]'},ok:123});
 });
 it('derives MIME and display information',()=>{
  const {getMimeTypeFromExtension,getDocumentFileTypeInfo}=load('documentFileTypeInfo.ts');expect(getMimeTypeFromExtension('sample.PDF')).toBe('application/pdf');expect(getDocumentFileTypeInfo('','sample.tsx').label).toBe('TS');
 });
});
describe('extracted UI rendering',()=>{
 for(const [name,props,child] of [
  ['Button',{loading:true},'保存'],['Badge',{variant:'green'},'完了'],['Alert',{variant:'error',title:'エラー'},'内容'],['Card',{},'カード'],['EmptyState',{title:'データなし'},null],['Input',{label:'名前',error:'必須'},null],['Select',{label:'選択',options:[{label:'A',value:'a'}]},null],['SearchInput',{value:'検索',onValueChange:()=>{}},null],['Pagination',{page:2,totalPages:5,onPageChange:()=>{}},null],['Skeleton',{width:'100%'},null]
 ] as const){it(`renders ${name}`,()=>{const module=load(name+'.tsx');expect(renderToStaticMarkup(createElement(module[name],props,child))).not.toBe('')})}
});

describe('smaller extracted functions',()=>{
 it('quotes commas, embedded quotes and newlines in CSV cells',()=>{
  const {wrapInvoiceCsvValue}=load('csvCell.ts');expect(wrapInvoiceCsvValue('a,"b"\nc')).toBe('"a,""b""\nc"');
 });
 it('rejects nonexistent local calendar dates',()=>{
  const {parseLocalDateTime}=load('localDateTime.ts');expect(parseLocalDateTime('2025-02-29')).toBe(null);expect(parseLocalDateTime('2024-02-29 12:34')).toMatchObject({y:2024,m:2,d:29,h:12,min:34});
 });
 it('checks email shape without accepting whitespace',()=>{
  const {isValidEmail}=load('isValidEmail.ts');expect(isValidEmail('user@example.test')).toBe(true);expect(isValidEmail('user name@example.test')).toBe(false);
 });
 it('escapes OData string literals and builds equality filters',()=>{
  const {escapeODataString,oDataEquals,buildFindUserByEmailFilter}=load('odataEscape.ts');
  expect(escapeODataString("O'Brien")).toBe("O''Brien");
  expect(oDataEquals('displayName',"O'Brien")).toBe("displayName eq 'O''Brien'");
  expect(buildFindUserByEmailFilter("a'b@example.test")).toContain("mail eq 'a''b@example.test'");
 });
 it('strips Cosmos system properties recursively',()=>{
  const {stripCosmosSystemProperties}=load('cosmosSystemProperties.ts');
  expect(stripCosmosSystemProperties({id:'1',_etag:'x',nested:{_ts:1,ok:true}})).toEqual({id:'1',nested:{ok:true}});
 });
 it('rejects private outbound hosts at URL assessment',()=>{
  const {assessOutboundUrl}=load('outboundUrlSafety.ts');
  expect(assessOutboundUrl('https://127.0.0.1/').ok).toBe(false);
  expect(assessOutboundUrl('https://example.test/path').ok).toBe(true);
 });
 it('masks sensitive HTTP headers for logs',()=>{
  const {redactIncomingHttpHeadersForLog}=load('httpLogRedaction.ts');
  expect(redactIncomingHttpHeadersForLog({authorization:'Bearer x','content-type':'application/json'})).toEqual({authorization:'[REDACTED]','content-type':'application/json'});
 });
 it('applies gross profit margin to cost',()=>{
  const {applyGrossProfitMarginUsd,normalizeMarginPct}=load('grossProfitMarginMath.ts');
  expect(normalizeMarginPct('35')).toBe(35);
  expect(applyGrossProfitMarginUsd(65,35)).toBeCloseTo(100);
 });
 it('detects Claude sampling temperature deprecation',()=>{
  const {isClaudeSamplingTemperatureDeprecated}=load('claudeSamplingTemperature.ts');
  expect(isClaudeSamplingTemperatureDeprecated('claude-sonnet-5-5')).toBe(true);
  expect(isClaudeSamplingTemperatureDeprecated('claude-sonnet-4-5')).toBe(false);
 });
 it('sanitizes same-origin return paths only',()=>{
  const {sanitizeReturnPath}=load('sanitizeReturnPath.ts');
  expect(sanitizeReturnPath('/home?x=1','https://app.example.test')).toBe('/home?x=1');
  expect(sanitizeReturnPath('https://evil.example.test/','https://app.example.test')).toBe(null);
 });
 it('renders prompt template variables',()=>{
  const {extractVariableKeys,renderTemplate}=load('promptTemplateRender.ts');
  expect(extractVariableKeys('hi {{名前}}')).toEqual(['名前']);
  expect(renderTemplate('hi {{名前}}',{名前:'太郎'})).toBe('hi 太郎');
 });
});
