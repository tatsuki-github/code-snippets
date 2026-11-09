import { it,expect } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
it('a real stdio MCP client searches, reads and bundles without the HTTP app or cwd dependency',async()=>{
 await build({entryPoints:['mcp/index.ts'],bundle:true,platform:'node',format:'esm',packages:'external',outfile:'dist-mcp/index.mjs'});
 const transport=new StdioClientTransport({command:process.execPath,args:[resolve('dist-mcp/index.mjs')],cwd:tmpdir(),stderr:'pipe'});
 const client=new Client({name:'integration-check',version:'1.0.0'});
 const result=(r:{content:unknown})=>{const content=r.content as {type:string;text:string}[];return JSON.parse(content.find(x=>x.type==='text')!.text)};
 try{await client.connect(transport);const tools=await client.listTools();expect(tools.tools.map(t=>t.name).sort()).toEqual(['get_integration_bundle','get_snippet','get_snippet_file','search_snippets']);
 const ready=result(await client.callTool({name:'search_snippets',arguments:{readiness:'ready',limit:2}}));expect(ready.length).toBe(2);expect(ready.every((s:{readiness:string})=>s.readiness==='ready')).toBe(true);
 const drafts=result(await client.callTool({name:'search_snippets',arguments:{readiness:'draft',limit:2}}));expect(drafts.length).toBe(2);expect(drafts.every((s:{readiness:string})=>s.readiness==='draft')).toBe(true);
 const candidates=result(await client.callTool({name:'search_snippets',arguments:{query:'useNeedsVerticalScroll'}}));expect(candidates.length).toBeGreaterThan(0);const id=candidates[0].id;
 const detail=result(await client.callTool({name:'get_snippet',arguments:{id}}));expect(detail.files.some((f:{name:string})=>f.name==='elementNeedsVerticalScroll.ts')).toBe(true);
 const file=result(await client.callTool({name:'get_snippet_file',arguments:{id,filename:'useNeedsVerticalScroll.ts'}}));expect(file.code).toContain('export function useNeedsVerticalScroll');
 const bundle=result(await client.callTool({name:'get_integration_bundle',arguments:{ids:[id],target:{framework:'nextjs',runtime:'browser'}}}));expect(bundle.guides[0].markdown).toContain("'use client'");expect(bundle.usageTemplate.snippets[0].id).toBe(id);expect(bundle.placement.files.every((f:{stagingPath:string})=>f.stagingPath.startsWith(`snippets/${id}/`))).toBe(true);
 const denied=await client.callTool({name:'get_snippet_file',arguments:{id,filename:'../../package.json'}});expect(denied.isError).toBe(true);
 }finally{await client.close();await transport.close()}
},15000);
