import { DatabaseSync } from 'node:sqlite';
import { buildWhere, facetCounts, parseSearch, type Spec } from './facetSearch';

const db = new DatabaseSync(':memory:');
db.exec('CREATE TABLE cars (id INTEGER PRIMARY KEY, maker TEXT, model TEXT, price INTEGER, year INTEGER, hybrid INTEGER, active INTEGER)');
const run = (sql: string, ...args: (string | number)[]) => db.prepare(sql).all(...args) as Record<string, unknown>[];

// 画面の絞り込み項目を定義する(ここにある列だけが SQL に入る)
const spec: Spec = {
  maker: { type: 'enum', column: 'maker' },
  price: { type: 'range', column: 'price', min: 0, max: 100_000_000, integer: true },
  year: { type: 'range', column: 'year', integer: true },
  hybrid: { type: 'boolean', column: 'hybrid' },
  q: { type: 'text', columns: ['maker', 'model'] },
};
const { filters, errors } = parseSearch(new URLSearchParams('maker=toyota&maker=honda&price_max=1500000&hybrid=1&q=プリウス'), spec);
if (errors.length) throw new Error(errors.join('\n')); // 422 で返す

const base = { sql: 'active = 1', args: [] }; // 常に付ける条件(公開中の車だけ、など)
const where = buildWhere(filters, spec, { base });
const rows = run(`SELECT id, maker, model, price FROM cars WHERE ${where.sql} ORDER BY price LIMIT 20`, ...where.args);
const facets = facetCounts(run, 'cars', filters, spec, ['maker', 'price'], { base }); // メーカー別の件数・価格の最小/最大
console.log(rows, facets);
