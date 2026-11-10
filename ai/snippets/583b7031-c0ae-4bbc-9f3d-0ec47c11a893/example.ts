import { buildRedactionFilter } from './redactionFilter';

console.log(buildRedactionFilter({ width: 64, height: 48 }, [
  { x: 8, y: 8, width: 16, height: 16, startMs: 500, endMs: 1500 },
]));
