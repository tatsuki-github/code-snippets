import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { resolve } from 'node:path';
import { createServer } from './server';
const index=process.argv.indexOf('--data-dir');
if(index!==-1&&!process.argv[index+1])throw Error('--data-dir requires a path');
serveStdio(()=>createServer(index===-1?undefined:resolve(process.argv[index+1])));
