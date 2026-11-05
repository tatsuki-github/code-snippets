import {redactForLogDisplay} from './redactForLogDisplay';
export const short=redactForLogDisplay({ok:true,note:'hello'});
export const omitted=redactForLogDisplay({data:'A'.repeat(2048)+'===='});
