import { keyBetween, keyForMove, keysBetween } from './fractionalIndex';

// 最初の 3 件
const [a, b, c] = keysBetween(null, null, 3);
console.log(a, b, c); // 辞書順に並ぶキー

// b と c の間に新しい行を入れる（ほかの行は更新しない）
const d = keyBetween(b!, c!);
console.log([a, b, d, c]);

// 先頭の行を末尾へドラッグ: その 1 行のキーだけ更新すればよい
console.log(keyForMove([a!, b!, c!], 0, 2));
