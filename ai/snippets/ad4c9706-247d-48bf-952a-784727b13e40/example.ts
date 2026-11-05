import { formatPostalCode, lookupAddress } from './postalCode';

console.log(formatPostalCode('〒１００－０００１')); // 100-0001
const candidates = await lookupAddress('1000001').catch(() => []); // 障害時は手入力へフォールバック
console.log(candidates[0]?.prefecture, candidates[0]?.city);
