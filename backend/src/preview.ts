import { build, type Plugin } from 'esbuild';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { createRequire } from 'node:module';
import { demos } from './preview-demos';
export type PreviewFile = { name: string; language: string; code: string };
const require = createRequire(import.meta.url);
const packages = new Set(['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'prism-react-renderer', 'react-icons/fi', 'react-icons/io5']);

export function previewEntry(files: PreviewFile[]): string {
 const custom = files.find(f=>f.name==='Preview.tsx'||f.name==='Preview.jsx');
 if(custom) return `export { default } from './${custom.name}';`;
 const component=files.find(f=>/\.(tsx|jsx)$/.test(f.name));
 if(!component) throw Error('このスニペットにはUIがありません。Preview.tsxで使用例を追加すると表示できます。');
 const demo=demos[component.name];
 if(!demo) return `export { default } from './${component.name}';`;
 const exportName=component.name.replace(/\.(tsx|jsx)$/,'');
 const imported=exportName==='JSONViewer'?`import C from './${component.name}';`:`import { ${exportName} as C } from './${component.name}';`;
 return `import React, { useState } from 'react'; ${imported}
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4">${demo}</div>}`;
}

export async function buildPreview(files: PreviewFile[]): Promise<string> {
 const entry=previewEntry(files);
 const modules=new Map(files.map(f=>[f.name,f.code]));
 modules.set('__demo.tsx',entry);
 modules.set('__entry.tsx',`import React from 'react';import {createRoot} from 'react-dom/client';import Demo from './__demo.tsx';
 const show=e=>{document.getElementById('root').textContent='プレビューを表示できません: '+String(e?.message||e)};
 window.addEventListener('error',e=>show(e.error||e.message));window.addEventListener('unhandledrejection',e=>show(e.reason));
 class Boundary extends React.Component{state={error:null};static getDerivedStateFromError(error){return {error}};render(){return this.state.error?<div role="alert">プレビューを表示できません: {String(this.state.error.message||this.state.error)}</div>:this.props.children}}
 createRoot(document.getElementById('root')).render(<Boundary><Demo/></Boundary>);`);
 const plugin:Plugin={name:'snippet-files',setup(b){
  b.onResolve({filter:/.*/,namespace:'snippet'},args=>{
   if(args.path.startsWith('.')){
    const name=args.path.replace(/^\.\//,'');const found=[name,name+'.tsx',name+'.ts',name+'.jsx',name+'.js',name+'.css',name+'.json'].find(n=>modules.has(n));
    if(!found)return {errors:[{text:`ファイルが見つかりません: ${args.path}`}]};
    return {path:found,namespace:'snippet'};
   }
   if(!packages.has(args.path))return {errors:[{text:`未対応の依存ライブラリ: ${args.path}`}]};
   return {path:require.resolve(args.path)};
  });
  b.onResolve({filter:/^__entry.tsx$/},()=>({path:'__entry.tsx',namespace:'snippet'}));
  b.onLoad({filter:/.*/,namespace:'snippet'},args=>({contents:modules.get(args.path)!,loader:args.path.endsWith('.json')?'json':args.path.endsWith('.css')?'css':'tsx',resolveDir:process.cwd()}));
 }};
 const result=await build({entryPoints:['__entry.tsx'],bundle:true,write:false,outdir:'out',plugins:[plugin],jsx:'automatic',platform:'browser',format:'iife',define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent'});
 const js=result.outputFiles.find(f=>f.path.endsWith('.js'))?.text||'';
 const extraCss=result.outputFiles.find(f=>f.path.endsWith('.css'))?.text||'';
 const css=await postcss([tailwindcss({content:[{raw:files.map(f=>f.code).join('\n')+entry,extension:'tsx'}],corePlugins:{preflight:true}})]).process('@tailwind base;@tailwind components;@tailwind utilities;',{from:undefined});
 const escape=(s:string)=>s.replace(/<\//g,'<\\/');
 return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'"><style>${(css.css+extraCss+'body{padding:24px;font-family:system-ui,sans-serif}').replace(/<\/style/gi,'<\\/style')}</style></head><body><div id="root"></div><script>${escape(js)}</script></body></html>`;
}

export function validPreviewFiles(value: unknown): value is PreviewFile[] {
 if(!Array.isArray(value)||value.length===0||value.length>30)return false;
 const names=new Set<string>();
 return value.every(f=>{if(!f||typeof f.name!=='string'||!/^[-\w.]+\.(tsx?|jsx?|css|json)$/.test(f.name)||names.has(f.name)||typeof f.code!=='string'||typeof f.language!=='string')return false;names.add(f.name);return true});
}
