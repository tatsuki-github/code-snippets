import { compilePattern, matchesAny } from './urlMatch';

const product = compilePattern('/products/*');
console.log(product('https://shop.example.com/products/123?ref=ad')); // true（クエリは無視）
console.log(product('/products/123/reviews')); // false（* は 1 区間だけ）
console.log(compilePattern('/blog/**')('/blog/2026/11/post')); // true（** は任意の深さ）
console.log(compilePattern('https://shop.example.com/cart')('https://evil.example.com/cart')); // false（ホストも比較）
console.log(matchesAny([], '/anything')); // true（パターン未指定は全ページ）

// 運営画面で入力された不正なパターンは保存前に弾く（compilePattern が例外を投げる）
try { compilePattern('/a*b/c'); } catch (e) { console.log((e as Error).message); }
