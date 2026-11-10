import { startTraceSpan } from './traceContext';

console.log(startTraceSpan(null, { trustIncoming: false }));
