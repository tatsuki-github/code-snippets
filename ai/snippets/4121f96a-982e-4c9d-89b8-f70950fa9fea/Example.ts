import {parseLocalDateTime,formatLocalDateTime} from './localDateTime'; export const parts=parseLocalDateTime('2026-01-02 12:34');export const label=formatLocalDateTime(new Date(2026,0,2,12,34));
