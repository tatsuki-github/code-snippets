import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { CatalogStore } from '../backend/src/catalog/store';
import { CatalogService } from '../backend/src/catalog/service';
const target=z.object({runtime:z.enum(['browser','node']).optional(),framework:z.enum(['vite','nextjs','express']).optional(),packages:z.record(z.string(),z.string()).optional()});
export function createServer(directory?:string){
 const server=new McpServer({name:'code-snippets',version:'2.0.0'});
 const service=new CatalogService(new CatalogStore(directory));
 const run=async(fn:()=>Promise<unknown>)=>{try{const result=await fn();const text=JSON.stringify(result);if(text.length>180000)throw Error('出力上限を超えます。件数を減らしget_snippet_fileで個別取得してください');return {content:[{type:'text' as const,text}],structuredContent:{result}}}catch(e){return {isError:true,content:[{type:'text' as const,text:e instanceof Error?e.message:String(e)}]}}};
 const annotations={readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false};
 server.registerTool('search_snippets',{description:'用途・名前・タグから再利用部品を検索。readiness:ready で再利用可能な候補に絞れる。候補の環境と制約を比較し、採用前にget_snippetを読む。',inputSchema:z.object({query:z.string().default(''),readiness:z.enum(['ready','draft']).optional(),category:z.string().optional(),runtime:z.enum(['browser','node']).optional(),limit:z.number().int().min(1).max(20).default(10),target:target.optional()}),annotations},args=>run(()=>service.search(args.query,args)));
 server.registerTool('get_snippet',{description:'指定IDの導入条件・使用例・検証情報とファイル一覧を取得。コードはget_snippet_fileで必要なものだけ読む。',inputSchema:z.object({id:z.string().uuid()}),annotations},args=>run(()=>service.detail(args.id)));
 server.registerTool('get_snippet_file',{description:'同一スニペット内の指定ファイルを全文取得。実装・使用例・プレビューの役割を確認し、対象アプリのルールを優先する。',inputSchema:z.object({id:z.string().uuid(),filename:z.string()}),annotations},args=>run(()=>service.file(args.id,args.filename)));
 server.registerTool('get_integration_bundle',{description:'最大10件の部品の導入手順・依存競合・同名ファイルの衝突と配置例・検証項目・利用記録テンプレートを取得。対象アプリへの書き込みや依存の自動追加はしない。',inputSchema:z.object({ids:z.array(z.string().uuid()).min(1).max(10),target:target.optional()}),annotations},args=>run(()=>service.bundle(args.ids,args.target)));
 return server;
}
