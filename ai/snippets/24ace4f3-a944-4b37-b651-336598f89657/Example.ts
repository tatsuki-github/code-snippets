import {parseMessageTimestampMs,messageTimestampSortKey} from './messageTimestamp';
export const ms=parseMessageTimestampMs('2026-01-02T12:34:56Z');
export const key=messageTimestampSortKey('2026/01/02 12:34');
