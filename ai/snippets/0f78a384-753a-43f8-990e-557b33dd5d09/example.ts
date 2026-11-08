import { parseSampleId, parseWell, sampleId, wellAt, wellIndex } from './labIds';

console.log(parseWell('a1')); // { row: 0, col: 1, label: 'A01' }
console.log(parseWell('I1'), parseWell('A13')); // null null（96 穴の範囲外）
console.log(wellAt(0), wellAt(8), wellAt(95)); // A01, A02, H12（列順）
console.log(wellIndex(parseWell('B3')!)); // 17

const id = sampleId(123); // 'S00000123' + 検査文字
console.log(id, parseSampleId(id.toLowerCase())?.seq); // 123
const typo = id.slice(0, 3) + (id[3] === '0' ? '1' : '0') + id.slice(4);
console.log(parseSampleId(typo)); // null（1 文字の読み間違いは必ず検出される）
