import { bpmShiftPct, keyScore, mixScore, orderSet, shiftedKey, toCamelot } from './harmonicMix';

console.log(toCamelot('Am'), toCamelot('F# minor'), toCamelot('Db'), toCamelot('08b')); // 8A / 11A / 3B / 8B
console.log(keyScore('Am', 'Em'), keyScore('Am', 'C'), keyScore('Am', 'Bm')); // 隣 0.9 / 平行調 0.9 / +2 エナジーブースト 0.6
console.log(bpmShiftPct(128, 64), bpmShiftPct(128, 124)); // 半テンポの 64 は 2 倍で合う(0%) / 124 → 128 は +3.23%
console.log(shiftedKey('Am', 6)); // ピッチ +6% は約 1 半音上: 9A ではなく A#m = 3A
console.log(mixScore({ id: 'a', bpm: 128, key: 'Am', energy: 6 }, { id: 'b', bpm: 126, key: 'Em', energy: 7 }));
console.log(orderSet([{ id: 'a', bpm: 128, key: 'Am' }, { id: 'c', bpm: 140, key: 'F#m' }, { id: 'b', bpm: 126, key: 'Em' }]).order); // a → b → c
