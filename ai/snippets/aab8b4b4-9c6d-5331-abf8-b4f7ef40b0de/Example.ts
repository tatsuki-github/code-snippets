import {decodeTextBytesToUtf8} from './decodeTextBytes'; export const decoded=decodeTextBytesToUtf8(new TextEncoder().encode('日本語'));
