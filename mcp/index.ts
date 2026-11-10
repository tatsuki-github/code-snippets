import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { resolve } from 'node:path';
import { createServer } from './server';
const index=process.argv.indexOf('--data-dir');
if(index!==-1&&!process.argv[index+1])throw Error('--data-dir requires a path');
const miss=process.argv.indexOf('--miss-log');
if(miss!==-1){if(!process.argv[miss+1])throw Error('--miss-log requires a path');process.env.SNIPPETS_MISS_LOG=resolve(process.argv[miss+1]);}
serveStdio(()=>createServer(index===-1?undefined:resolve(process.argv[index+1])));
