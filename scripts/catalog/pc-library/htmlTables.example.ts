import { expandTable, extractTables, tableToObjects } from './htmlTables';

const html = `
<table class="prices">
  <caption>価格表</caption>
  <tr><th>品名<th>価格<th colspan=2>在庫          <!-- 閉じタグがなくてもよい -->
  <tr><td>りんご<td>120<td>東京<td>10
  <tr><td rowspan=2>みかん<td>80<td>東京<td>5
  <tr><td>85<td>大阪<td>7
</table>`;

const [table] = extractTables(html); // 入れ子の表は別々の表として取り出される
console.log(table!.caption, table!.rows.length); // 価格表 4
const grid = expandTable(table!); // colspan / rowspan を展開して長方形にする
console.log(grid);
console.log(tableToObjects(grid)); // 1 行目を列名に: [{ 品名: 'りんご', 価格: '120', 在庫: '東京', 在庫_2: '10' }, …]
