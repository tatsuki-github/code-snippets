/** Idempotent v1 -> v2 enrichment. Existing v2 author edits are never overwritten. */
import { readFile,readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { CatalogStore } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';
import { demos } from '../../backend/src/preview-demos';
function previewEntry(files:{name:string}[]){const name=files[0].name;const symbol=name.replace(/\.tsx$/,'');return `import React,{useState} from 'react';${symbol==='JSONViewer'?`import C from './${name}';`:`import {${symbol} as C} from './${name}';`}export default function Example(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4">${demos[name]}</div>}`}
const examples:Record<string,string>={
 'isValidEmail.ts':`import {isValidEmail} from './isValidEmail';export const valid=isValidEmail('alice@example.test');`,
 'isDefined.ts':`import {isDefined} from './isDefined'; export const example = [1,null,2,undefined].filter(isDefined); // [1,2]`,
 'csvNumeric.ts':`import {parseCsvNumericCell} from './csvNumeric'; export const example = parseCsvNumericCell('"12.5"'); // 12.5`,
 'decodeMultipartFilename.ts':`import {decodeMultipartFilename} from './decodeMultipartFilename'; export const example = decodeMultipartFilename(Buffer.from('日本語.csv','utf8').toString('latin1'));`,
 'bomUtils.ts':`import {addBOMToCSV,createBlobWithBOM} from './bomUtils'; export const text=addBOMToCSV('name,value\\nA,1'); export const blob=createBlobWithBOM('name,value\\nA,1');`,
 'userDisplayUtils.ts':`import {getDisplayName,getUserInitials} from './userDisplayUtils'; export const name=getDisplayName(undefined,'alice@example.test'); export const initial=getUserInitials(name,'alice@example.test');`,
 'upstreamStreamAbort.ts':`import {readUpstreamUntilDisconnect} from './upstreamStreamAbort'; export async function example(response:Response,signal:AbortSignal){const reader=response.body!.getReader();return readUpstreamUntilDisconnect({read:()=>reader.read(),cancel:()=>reader.cancel(),isClientDisconnected:()=>signal.aborted,onChunk:value=>{console.log(value)}})}`,
 'pendingNavigationRegistry.ts':`import {upsertPendingNavigationLock,hasActivePendingNavigationLocks,removePendingNavigationLock} from './pendingNavigationRegistry'; const registry=upsertPendingNavigationLock(new Map(),{id:'editor',message:'未保存の変更があります',active:true});export const shouldConfirm=hasActivePendingNavigationLocks(registry);export const cleared=removePendingNavigationLock(registry,'editor');`,
 'cookie.ts':`import {setCookie,getCookie,deleteCookie} from './cookie'; export function example(){setCookie('theme','dark',30);const value=getCookie('theme');deleteCookie('theme');return value;}`,
 'taxUtils.ts':`import {calculateTotalWithTax} from './taxUtils'; export const total=calculateTotalWithTax(1000,10); // 1100。端数丸めは利用側で行う。`,
 'formatRelativeTimeJa.ts':`import {formatRelativeTimeJa} from './formatRelativeTimeJa'; export const label=formatRelativeTimeJa('2026-01-01T00:00:00Z',Date.parse('2026-01-01T00:03:00Z')); // 3分前`,
 'localDateTime.ts':`import {parseLocalDateTime,formatLocalDateTime} from './localDateTime'; export const parts=parseLocalDateTime('2026-01-02 12:34');export const label=formatLocalDateTime(new Date(2026,0,2,12,34));`,
 'documentFileTypeInfo.ts':`import {getDocumentFileTypeInfo} from './documentFileTypeInfo'; export const badge=getDocumentFileTypeInfo('','report.pdf'); // {ext,color,label}`,
 'lazyWithRetry.ts':`import {createRetryableImport} from './lazyWithRetry'; export function example<T>(loader:()=>Promise<T>){return createRetryableImport(loader);} // 実際の画面のimport関数をloaderに渡す。`,
 'memberAvatar.ts':`import {getMemberInitials,getMemberAvatarColorClass} from './memberAvatar'; export const initials=getMemberInitials('alice@example.test');export const className=getMemberAvatarColorClass('alice@example.test');`,
 'mergeFileReorder.ts':`import {reorderListByIndex} from './mergeFileReorder'; export const items=reorderListByIndex(['a','b','c'],0,2);`,
 'detectDisplayMode.ts':`import {detectDisplayMode} from './detectDisplayMode'; export const mode=detectDisplayMode('# タイトル'); // markdown。HTMLサニタイズには使用しない。`,
 'concurrency.ts':`import {mapWithConcurrency} from './concurrency'; export async function example(){return mapWithConcurrency([1,2,3],2,async value=>value*2);}`,
 'file-utils.ts':`import {formatFileSize,buildMergedText} from './file-utils'; export const size=formatFileSize(1024);export const merged=buildMergedText([{name:'note.txt',content:'内容'}]);`,
 'csvCell.ts':`import {wrapInvoiceCsvValue} from './csvCell'; export const cell=wrapInvoiceCsvValue('a,"b"');`,
 'normalizeClientIp.ts':`import {normalizeClientIp} from './normalizeClientIp'; export const ip=normalizeClientIp('::ffff:127.0.0.1');`,
 'fileUtils.ts':`import {convertFileToBase64} from './fileUtils'; export async function example(file:File){return convertFileToBase64(file);}`,
 'codeBlockCopy.ts':`import {tryHandleCodeBlockCopyClick} from './codeBlockCopy'; export function attach(container:HTMLElement){const listener=(event:Event)=>{tryHandleCodeBlockCopyClick(container,event)};container.addEventListener('click',listener);return ()=>container.removeEventListener('click',listener);}`,
 'colorPalette.ts':`import {getColorFromPalette} from './colorPalette'; export const colors=[0,1,2].map(getColorFromPalette);`,
 'dialogBodyScrollLock.ts':`import {acquireDialogBodyScrollLock} from './dialogBodyScrollLock'; export function example(){const release=acquireDialogBodyScrollLock();return release;} // モーダルのクローズ・アンマウント時にrelease()。`,
 'isUuid.ts':`import {isUuid} from './isUuid'; export const valid=isUuid('550e8400-e29b-41d4-a716-446655440000');`,
 'escapeHtml.ts':`import {escapeHtml} from './escapeHtml'; export function example(){return escapeHtml('<strong>本文</strong>');} // HTML本文用。属性やURLには使わない。`,
 'decodeTextBytes.ts':`import {decodeTextBytesToUtf8} from './decodeTextBytes'; export const decoded=decodeTextBytesToUtf8(new TextEncoder().encode('日本語'));`,
 'audioAttachmentPlaybackRegistry.ts':`import {registerAudioBlob,revokeAudioBlobsByOwner} from './audioAttachmentPlaybackRegistry'; export function example(file:File){const url=registerAudioBlob('editor','audio-1',file);return {url,dispose:()=>revokeAudioBlobsByOwner('editor')};}`,
 'eventBus.ts':`import {flowEventBus} from './eventBus'; export function example(){const unsubscribe=flowEventBus.subscribe('saved',data=>console.log(data));flowEventBus.publish('saved',{id:'1'});unsubscribe();}`,
 'appendSpeechTranscript.ts':`import {appendSpeechTranscript} from './appendSpeechTranscript'; export const text=appendSpeechTranscript('既存の内容','認識結果');`,
 'eraserUtils.ts':`import {polylineIntersectsRectangle} from './eraserUtils';export const hit=polylineIntersectsRectangle([[0,0],[20,20]],{x:5,y:5,width:5,height:5});`,
 'markdownFenceSafety.ts':`import {wrapWithMarkdownFence,closeUnclosedMarkdownFences} from './markdownFenceSafety'; export const fenced=wrapWithMarkdownFence('const a = 1;','ts');export const repaired=closeUnclosedMarkdownFences('~~~ts\\nconst a = 1;');`,
 'markdownCodeFence.ts':`import {parseMarkdownCodeLanguage,isMarkdownFencedCode} from './markdownCodeFence'; export const language=parseMarkdownCodeLanguage('language-typescript');export const block=isMarkdownFencedCode({'data-md-code':'block'});`,
 'allowedOriginMatch.ts':`import {isOriginInAllowedList} from './allowedOriginMatch';export const allowed=isOriginInAllowedList('https://app.example.test',['https://app.example.test']);`,
 'dedupeInFlightAsync.ts':`import {createDedupeInFlightRunner} from './dedupeInFlightAsync';export const loadOnce=createDedupeInFlightRunner(async()=>({value:1}));export async function example(){return Promise.all([loadOnce(),loadOnce()]);}`,
 'bomBuffer.ts':`import {createBomBuffer} from './bomBuffer';export const {buffer,length}=createBomBuffer('name,value\\nA,1');`,
 'dialogEscapeStack.ts':`import {pushDialogEscapeLayer} from './dialogEscapeStack';export function example(close:()=>void){const remove=pushDialogEscapeLayer(close);return remove;} // 破棄時にremove()を呼ぶ。`,
 'jstCalendar.ts':`import {formatJstDate,yyyyMmJst} from './jstCalendar';export const date=formatJstDate('2026-01-01T15:00:00Z');export const month=yyyyMmJst(new Date('2026-01-31T15:00:00Z'));`,
 'vectorFileName.ts':`import {validateVectorFileName,buildRenamedFileName} from './vectorFileName';export const result=validateVectorFileName('report.pdf');export const renamed=buildRenamedFileName('new-report','report.pdf');`,
 'sseKeepAlive.ts':`import type {Request,Response} from 'express';import {applySseResponseHeaders,startSseKeepAlive} from './sseKeepAlive';export async function example(req:Request,res:Response,work:()=>Promise<void>){applySseResponseHeaders(res);const keepAlive=startSseKeepAlive(req,res);try{await work();res.end()}finally{keepAlive.stop()}}`,
 'maskSensitiveData.ts':`import {maskSensitiveData} from './maskSensitiveData';export const safeLog=maskSensitiveData({password:'secret',nested:{email:'alice@example.test'}});`,
};
const hooks:Record<string,string>={
 'useDebounce.ts':`import {useState} from 'react';import {useDebounce} from './useDebounce';export default function Example(){const [value,setValue]=useState('');const result=useDebounce(value,300);return <><input value={value} onChange={e=>setValue(e.target.value)}/><p>{result}</p></>}`,
 'useOutsideClick.ts':`import {useRef,useState} from 'react';import useOutsideClick from './useOutsideClick';export default function Example(){const ref=useRef<HTMLDivElement>(null);const [open,setOpen]=useState(true);useOutsideClick(ref,()=>setOpen(false));return <div ref={ref}><button onClick={()=>setOpen(true)}>開く</button>{open&&<p>外側クリックで閉じます</p>}</div>}`,
 'useAutoScroll.ts':`import {useState} from 'react';import {useAutoScroll} from './useAutoScroll';export default function Example(){const [items,setItems]=useState([1]);const {containerRef,scrollToBottom,showScrollButton}=useAutoScroll(items);return <><div ref={containerRef} style={{height:150,overflow:'auto'}}>{items.map(i=><p key={i}>項目 {i}</p>)}</div><button onClick={()=>setItems(x=>[...x,x.length+1])}>追加</button>{showScrollButton&&<button onClick={scrollToBottom}>一番下へ</button>}</>}`,
 'useNeedsVerticalScroll.ts':`import {useRef} from 'react';import {useNeedsVerticalScroll} from './useNeedsVerticalScroll';export default function Example(){const ref=useRef<HTMLDivElement>(null);const needed=useNeedsVerticalScroll(ref,1);return <><div ref={ref} style={{height:50,overflow:'auto'}}><p>内容</p><p>内容</p><p>内容</p></div><p>スクロール: {String(needed)}</p></>}`,
};
const store=new CatalogStore();let count=0;
for(const filename of (await readdir(store.directory)).filter(x=>x.endsWith('.json'))){
 const raw=JSON.parse(await readFile(join(store.directory,filename),'utf8'));if(raw.schemaVersion===2)continue;
 const s=normalizeSnippet(raw);const implementation=s.files[0];const name=implementation.name;
 let example=hooks[name]||examples[name];let exampleName='Example.ts';
 if(hooks[name])exampleName='Example.tsx';
 if(name.endsWith('.tsx')){example=previewEntry(s.files);exampleName='Example.tsx';if(s.title==='Button')example=`import {Button} from './Button';export default function Example(){return <Button>クリック</Button>}`;}
 if(!example)throw Error('Usage example missing: '+name);
 s.files.push({name:exampleName,language:exampleName.endsWith('x')?'tsx':'typescript',role:'example',code:example.replace(/(from ['"]\.\/[^'"]+)\.tsx(['"])/g,'$1$2')+'\n'});
 const analyzed=analyzeFiles(s.files);const deps=analyzed.imports.filter(x=>!x.startsWith('.')).map(x=>x.startsWith('@')?x.split('/').slice(0,2).join('/'):x.split('/')[0]);
 const isNode=['sseKeepAlive.ts','bomBuffer.ts','decodeMultipartFilename.ts'].includes(name);const isBrowser=!!hooks[name]||name.endsWith('x')||/\b(document|window|navigator|HTML\w+Element|FileReader)\b/.test(implementation.code);
 const purpose=s.description.split(/\n|出典:/)[0].trim();
 const limitations=s.description.split('出典:')[0].replace(purpose,'').trim();
 const tailwind=/\b(bg-|text-|rounded|className)/.test(implementation.code)&&(!['codeBlockCopy.ts','documentFileTypeInfo.ts'].includes(name));
 s.reuse={status:'ready',purpose,useCases:[`対象アプリで${s.title}が必要な場面`],notFor:[isBrowser?'サーバー処理だけで完結させる用途':isNode?'ブラウザへ直接配布する用途':'アプリ固有のAPI・認証処理を含む完成機能'],aliases:[name.replace(/\.[^.]+$/,''),...s.tags,...(s.category==='Components'?['UI','画面','フォーム','部品']:s.category==='Hooks'?['フック','React Hook']:['共通処理','関数'])],runtime:isNode?'node':isBrowser?'browser':'universal',ssr:isBrowser?'client-only':'compatible',dependencies:[...new Set(deps)].map(d=>({name:d,range:null,kind:'react'===d?'peer' as const:'runtime' as const,notes:'元コードに依存。確認済みの組み合わせは検証記録を参照。'})),requirements:[...(tailwind?['Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。']:[]),...(isBrowser?['DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。']:isNode?['Node.js環境で使用する。']:['必要な標準APIが実行環境にあることを確認する。'])],exports:analyzed.exports,exampleFiles:[exampleName],steps:['対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。',`実装ファイル ${s.files.filter(f=>f.role==='implementation').map(f=>f.name).join(' / ')} を同じフォルダへ配置し、利用先のimportパスを調整する。`, '必要な依存を確認し、既存バージョンを優先して互換性を確認する。',`${exampleName}を参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。`],adaptations:['配置先・importパス・名前を対象アプリの規約に合わせる。',s.category==='Components'?'色・余白・ラベルを既存のデザインに合わせる。':'関数の入力と戻り値を利用先の型に合わせ、不要な機能を削る場合は動作を確認する。'],invariants:[isBrowser?'イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。':'入力条件とエラー時の挙動を維持する。','元コードのexportと利用側の型・呼び出しを整合させる。'],limitations:[limitations||'個別アプリとの組み合わせは未検証。', '利用先での動作を検証する。対応バージョンの推定は行わない。'],checks:['対象アプリの型チェック・ビルドを実行する。',s.category==='Components'?'表示・クリック・キーボード操作・狭い画面を確認する。':'使用例の入力・空値・境界値・エラー時の結果を確認する。',...(isBrowser?['アンマウント後にイベント・購読・タイマーが残らないことを確認する。']:[])]};
 if(tailwind)s.reuse.dependencies.push({name:'tailwindcss',range:null,kind:'style',notes:'元コードのクラスと利用先のバージョン差を確認する。'});
 s.provenance=s.files.filter(f=>f.role==='implementation').map(f=>{const match=s.description.match(new RegExp('([^ ;\\n]+/'+f.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+') \\(commit ([a-f0-9]+)\\)'));return {file:f.name,path:typeof s.source?.path==='string'?s.source.path:match?.[1]||null,commit:typeof s.source?.commit==='string'?s.source.commit:match?.[2]||null,note:s.source?'元メタデータを保持。':'説明から復元。未記録の原本ハッシュは推定しない。'}});
 s.schemaVersion=2;s.revision++;s.updatedAt=new Date().toISOString();await store.write(normalizeSnippet(s));count++;
}
console.log(`Enriched ${count} snippets`);
