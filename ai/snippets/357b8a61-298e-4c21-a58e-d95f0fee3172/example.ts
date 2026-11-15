import { jsonPath, jsonPathNodes, compileJsonPath, JsonPathError } from './jsonPath';

const store = {
  book: [
    { title: '吾輩は猫である', price: 8.95, tags: ['novel'] },
    { title: 'こころ', price: 12.99, tags: ['novel', 'classic'] },
    { title: '坊っちゃん', price: 5, tags: [] },
  ],
  owner: 'Alice',
};
console.log(jsonPath('$.book[*].title', store)); // 全部のタイトル
console.log(jsonPath('$.book[?@.price < 10].title', store)); // フィルター: 10 未満
console.log(jsonPath("$.book[?@.tags[?@ == 'classic']].title", store)); // 入れ子のフィルター
console.log(jsonPath('$..price', store)); // どの深さの price も（子孫）
console.log(jsonPath('$.book[-1:]', store)); // スライス（最後の 1 件）
console.log(jsonPath('$.book[?length(@.tags) > 1 && match(@.title, "こ.*")]', store)); // 関数 length / count / match / search / value
console.log(jsonPathNodes('$.book[0].price', store)); // [{ value: 8.95, path: "$['book'][0]['price']" }]

const q = compileJsonPath('$.book[?@.price > 6].title'); // 1 回だけ解析して使い回す
console.log(q.values(store));
try {
  compileJsonPath('$.book[?@.price >');
} catch (e) {
  if (e instanceof JsonPathError) console.error(e.message); // 位置つきのエラー
}
