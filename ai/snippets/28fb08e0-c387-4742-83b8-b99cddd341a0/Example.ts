import {cleanseJsonDocumentText} from './jsonTextCleanse';
export const short=cleanseJsonDocumentText('{"a":1}');
export const omitted=cleanseJsonDocumentText(JSON.stringify({data:'A'.repeat(2048)+'===='}));
