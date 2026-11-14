---
name: pc-automation
description: 「PC の作業を自動化したい／ファイルを整理・バックアップ・同期したい／動画・画像・PDF を変換したい／コマンドや SSH を実行したい／定期実行したい／ZIP を扱いたい」という依頼で使う。code-snippets カタログの PC 操作の部品（fsScan・fsPlan・fsRename・fsDuplicates・fsRetention・fsSync・runCommand・zipArchive・jobScheduler）で、安全に（dry-run → 確認 → 実行 → 取り消し）作る手順。
---

# PC の作業を自動化する手順

自動化は **間違えたときに被害が大きい**（ファイルを消す・上書きする・外へ送る）。そのため、作る前に「何を変更するか」を依頼者に見せられる形にし、必ず **取り消せる** ようにする。

## 原則（破らない）

1. **計画 → 検査 → dry-run → 確認 → 実行 → 取り消し** の順にする。ファイルを変更する処理は `fsPlan`（`applyPlan`）を通し、既定の dry-run の結果（何が移動・コピー・削除されるか）を **依頼者に見せて確認を取ってから** `dryRun: false` で実行する。
2. 削除は **ごみ箱へ移す**（`fsPlan` の既定）。完全な削除（`permanentDelete`）は、依頼者が明示したときだけ。
3. 外部コマンドは **シェルを通さない**（`runCommand`）。ユーザー入力・ファイル名をコマンド文字列に連結しない。引数は配列で渡し、ffmpeg などは検査つきのビルダーを使う。
4. 受け取った ZIP は **必ず `extractZip`** で展開する（外へ出るパス・圧縮爆弾・シンボリックリンクの防止）。
5. 秘密（API キー・パスワード）はコード・ログ・コマンドラインに書かない。`runCommand` は環境変数を許可したものだけ子プロセスへ渡す。
6. 定期実行するジョブは **同じ入力で 2 回動いても壊れない** ように作る（再試行・取りこぼしの再実行・ロックの引き継ぎで重複しうる）。

## 依頼 → 部品

| やりたいこと | 部品 | 使い方の要点 |
|---|---|---|
| ファイルを探す・一覧・容量の調査 | `fsScan` | `scanAll(root, { include, exclude, minSize, modifiedBefore })`。`summarize` で拡張子別・大きい順。読み取りだけ |
| 重複ファイルの整理 | `fsDuplicates` | `findDuplicates(entries)` → `planDedupe(groups, { keep })`（必ず 1 つ残る）→ `applyPlan` |
| 一括リネーム・写真の整理 | `fsRename` | `planRename(items, rules)`（置換・連番・日付・全角半角・禁止文字）/ `planSort(items, rules)`（種類・日付・サイズ・パターン）→ `applyPlan` |
| バックアップの世代管理・古いファイルの削除 | `fsRetention` | `planRetention(items, { daily: 7, weekly: 4, monthly: 12 })` / `planOlderThan` → `applyPlan` |
| フォルダの同期・ミラーリング | `fsSync` | `diffTrees(src, dst)` → `planSync(diff, { mode: 'update' \| 'mirror', srcRoot })` → `applyPlan(dstRoot, ops, { sourceRoots: [srcRoot] })` |
| 動画・画像・PDF・OCR の変換 | `runCommand` | `ffmpegConvert` / `ffmpegThumbnail` / `magickResize` / `pdfToImages` / `tesseractOcr` で引数を作り、`runCommand` で実行（要: 各ツールのインストール） |
| SSH・rsync・デスクトップ通知 | `runCommand` | `sshCommand`（BatchMode・ホスト鍵確認）/ `rsyncCommand`（既定は dry-run）/ `notifyDesktop` |
| ZIP の作成・展開 | `zipArchive` | `createZip` / `readZip` / `extractZip`（日本語名・Shift_JIS の古い ZIP に対応） |
| 定期実行・夜間バッチ | `jobScheduler` | cron（`tzOffsetMinutes: 540`）・間隔・再試行・タイムアウト・`lockDir` で二重実行防止・`catchUp` で取りこぼし |
| 巨大な CSV（数 GB）の処理・集計・JSON との変換 | `csvStream` | `for await (const { row } of parseCsvStream(readCsvFile(path), { header: true }))` でメモリ一定。`aggregateRows`・`serializeCsv`（`formulaGuard`・BOM）・`jsonToCsv`。文字コードは `encoding: 'shift_jis'` |
| ログ解析（アクセスログ・アプリログ・syslog） | `logAnalyzer` | `analyzeLog(readLogLines(path), parseCombinedLog, opts)` → 件数・上位・パーセンタイル・時間帯別の推移。`findSpikes` で急増を検出。syslog は `year` と `tzOffsetMinutes` を渡す |
| フォルダの監視（置かれたファイルを自動処理） | `fsWatch` | `watchFolder(dir, async (files) => …, { stableMs, include, initialScan })`。書き込み完了を待ち、一時ファイルを無視し、処理は直列。`close()` で実行中の処理を待って停止 |
| 設定ファイル・CSV・Excel・API 連携・通知・Bot | 既存の部品（`csv`・Excel・Webhook・Slack・LINE・メール など） | `search_snippets` で探す |

使う前に `search_snippets` で依頼文を検索し、`get_integration_bundle` → `get_snippet_files` で取得する（`fsRename` `fsDuplicates` `fsSync` などは同梱の依存ファイルも一緒に取得される）。

## 典型的な組み立て

```ts
const entries = await scanAll(root, { exclude: ['.fsplan-trash'] });        // 1) 調べる（ごみ箱は除く）
const plan = planDedupe(await findDuplicates(entries), { keep: 'oldest' }); // 2) 計画を作る
const preview = await applyPlan(root, plan.ops);                            // 3) dry-run（既定）→ 依頼者に見せる
const done = await applyPlan(root, plan.ops, { dryRun: false, journalPath }); // 4) 確認後に実行（日記つき）
await undo(root, await readJournal(journalPath));                           // 5) 戻したくなったら
```

## 定期実行にするとき

- `jobScheduler` のジョブ内で、上の「計画 → 実行」を呼ぶ。**無人で動かすときは、削除を伴う処理は最初の数回を dry-run のまま運用し、ログを人が確認してから `dryRun: false` にする**。
- 履歴（`historyPath`）と通知（失敗時のメール・Slack）を必ず付け、止まっても気づけるようにする。

## できないこと・環境に依存すること（最初に伝える）

- **GUI アプリの画面操作・OS の設定変更・専用ハードウェア**は、このカタログの範囲外。ブラウザは Playwright、デスクトップの画面操作は `computer-use` など、環境の権限の範囲でのみ可能。
- `runCommand` のビルダーは各ツール（ffmpeg・ImageMagick・poppler・tesseract・ssh・rsync）が **インストールされている前提**。macOS / Windows の通知は引数の組み立てだけを検証していて、実機の表示は未確認。
- ffmpeg は上書きを拒否しても終了コード 0 を返すことがある。出力の有無を事前に確認する。
- ZIP64（4GB 以上）・暗号化 ZIP は非対応。`jobScheduler` は 1 台・1 プロセス前提で、分散ジョブキューではない。
- `fsWatch` の「書き込み完了」は一定時間の変化なしによる判定で、ネットワークドライブはイベントが届かず定期確認に頼る。`csvStream` は 1 回通しの逐次処理（並べ替え・結合は対象外）。`logAnalyzer` のパーセンタイルは標本による近似。
- ファイル操作は **ローカルのファイルシステム** が対象（クラウドストレージの API・ネットワークドライブの権限は別）。
