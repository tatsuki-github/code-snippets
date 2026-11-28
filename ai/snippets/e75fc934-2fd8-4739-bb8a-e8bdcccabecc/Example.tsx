import { Prose } from "./Prose";

const chart = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 120"><rect width="320" height="120" fill="#f8fafc"/><polyline points="10,100 70,80 130,86 190,50 250,40 310,20" fill="none" stroke="#2563eb" stroke-width="4" stroke-linecap="round"/></svg>',
)}`;

export default function Demo() {
  return (
    <Prose
      as="article"
      className="rounded-lg border border-slate-200 bg-white p-6"
    >
      <h1>スニペット運用ガイド</h1>
      <p>
        このページは Markdown から変換した HTML に{" "}
        <strong>読みやすい文字組み</strong> を付けた例です。リンクは{" "}
        <a href="#usage">使い方</a> のように表示されます。
      </p>
      <h2 id="usage">使い方</h2>
      <ol>
        <li>
          <code>npm run catalog:sync</code> でカタログを更新する
        </li>
        <li>
          検索欄でキーワードを入力する
          <ul>
            <li>日本語でも英語でも検索できます</li>
            <li>タグで絞り込めます</li>
          </ul>
        </li>
      </ol>
      <blockquote>
        迷ったら、まず既存のスニペットを探してから作りましょう。
      </blockquote>
      <h3>コード例</h3>
      <pre>
        <code>{`export const sum = (a: number, b: number) => a + b;`}</code>
      </pre>
      <h3>件数</h3>
      <table>
        <thead>
          <tr>
            <th>種類</th>
            <th>件数</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>UI 部品</td>
            <td>180</td>
          </tr>
          <tr>
            <td>フック</td>
            <td>24</td>
          </tr>
        </tbody>
      </table>
      <img src={chart} alt="登録件数の推移（右肩上がり）" />
      <hr />
      <p>最終更新: 2026 年 11 月</p>
    </Prose>
  );
}
