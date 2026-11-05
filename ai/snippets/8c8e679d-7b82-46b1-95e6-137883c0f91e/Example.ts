import {redactIncomingHttpHeadersForLog,redactCookiesForLog} from './httpLogRedaction';
export const headers=redactIncomingHttpHeadersForLog({'authorization':'Bearer secret','content-type':'application/json'});
export const cookies=redactCookiesForLog({sid:'abc'});
