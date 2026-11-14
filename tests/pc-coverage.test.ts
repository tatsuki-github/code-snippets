import { describe, expect, it } from 'vitest';
import { CatalogService } from '../backend/src/catalog/service';

// 「PC でやりたいこと」の依頼文が、狙いの部品に（上位 3 件以内で）当たること。検索の改善・部品の追加で、順位が崩れないようにする。
const cases: [string, RegExp][] = [
  ['重複ファイルを探して整理したい', /重複ファイルの検出/],
  ['ファイルを一括でリネームしたい', /一括リネーム/],
  ['拡張子ごとにファイルを仕分けしたい', /仕分け/],
  ['フォルダの差分を比較して同期したい', /フォルダの差分と同期/],
  ['古いファイルを自動で削除したい', /世代管理と古いファイル/],
  ['バックアップの世代管理（日次・週次・月次）', /世代管理/],
  ['定期実行するジョブをスケジュールしたい', /定期実行ジョブ/],
  ['同じジョブの二重実行を防ぎたい', /定期実行ジョブ/],
  ['外部コマンドを安全に実行したい', /外部コマンドの安全な実行/],
  ['ZIPで圧縮・展開したい', /ZIP の作成/],
  ['SSHでサーバーにコマンドを実行したい', /外部コマンドの安全な実行/],
  ['大きなファイルを探したい', /ファイル走査/],
  ['ファイルを安全に削除したい（取り消せるように）', /ファイル操作の計画/],
  ['画像をリサイズ・変換したい', /外部コマンドの安全な実行/],
  // 複合部品（業務システム・サイト）が、単機能の依頼を横取りしないこと
  ['QRコードを生成したい', /QR コードの生成/],
  ['LPを作る', /ランディングページ/],
];
describe('PC 操作の依頼が狙いの部品に当たる', async () => {
  const service = new CatalogService();
  for (const [query, expected] of cases) {
    it(query, async () => {
      const results = await service.search(query, { limit: 3 });
      expect(results.slice(0, 3).map((r) => r.title).some((t) => expected.test(t)), `${query} → ${results.slice(0, 3).map((r) => r.title.slice(0, 20)).join(' | ')}`).toBe(true);
    });
  }
  it('複合部品（業務システムの生成実行・サイト一式の生成）は、CSV・メール・通知・QR・ZIP などの単機能の依頼で先頭に出ない', async () => {
    for (const q of ['CSVを読み込んで集計したい', 'メールを送信したい', 'QRコードを生成したい', 'ZIPで圧縮・展開したい', 'Slackに通知したい', 'ファイルのハッシュを計算したい']) {
      const top = (await service.search(q, { limit: 1 }))[0];
      expect(top?.title ?? '', q).not.toMatch(/^(業務システムの生成実行|サイト一式の生成)/);
    }
  });
});
