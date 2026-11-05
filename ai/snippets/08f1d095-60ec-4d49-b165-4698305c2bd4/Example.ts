import {assessOutboundUrl,assertSafeOutboundUrlResolved} from './outboundUrlSafety';
export const sync=assessOutboundUrl('https://example.test/path');
export async function example(raw:string){return assertSafeOutboundUrlResolved(raw);}
