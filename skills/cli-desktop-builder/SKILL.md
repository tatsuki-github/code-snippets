---
name: cli-desktop-builder
description: 「CLI ツール／コマンドラインアプリを作りたい／デスクトップアプリ（Electron）・ブラウザ拡張・VS Code 拡張の雛形が欲しい／設定の保存・階層設定・二重起動の防止・ログのローテーション・クラッシュレポートが欲しい」という依頼で使う。code-snippets カタログの cliTerminal・appState・desktopScaffold を取得して組み立てる手順と、できないことを示す。
---

# CLI・デスクトップアプリを作る手順

CLI・常駐アプリ・拡張機能は「動く」だけでなく **壊れ方が行儀よい** ことが品質になる（途中で入力が閉じても、設定ファイルが壊れても、2 つ起動しても、`| head` で切られても、利用者のデータを失わない）。

## 部品の選び方

| 依頼 | 部品 | 使い方の要点 |
|---|---|---|
| 色・表・進捗・対話・標準入力・終了コード・シェル補完 | `cliTerminal` | `createColors(supportsColor())`・`renderTable`（日本語でも桁がそろう）・`Progress`（TTY は 1 行を書き換え、ログでは間引く）・`createPrompter`（EOF のとき既定値）・`readAllInput` / `readInputLines`・`runMain`（例外を 1 行 + 終了コードに）・`generateCompletion` |
| 設定の階層（既定値 < ファイル < 環境変数 < フラグ） | `appState` の `loadLayeredConfig` | 型・範囲・選択肢を検証し、`sources` で出どころを表示できる（`--show-config` に便利）。未知のフラグはエラー |
| ユーザー設定の保存・版の移行 | `appState` の `createSettingsStore` | 原子的に書く。古い版は `.bak-vN` を残して移行。壊れたファイルは退避して既定値。新しすぎる版は読まない |
| 二重起動の防止 | `appState` の `acquireInstanceLock` | 落ちたプロセスのロックは引き継ぐ。取れなければ `ownerPid` を表示して終了 |
| ログ・クラッシュ | `createRotatingLogger` / `installCrashReporter` | 秘密のキーは自動で伏せる。クラッシュレポートは保存までで、送るときは利用者の同意を取る |
| OS ごとの保存先 | `appDirs(appName)` | config / data / logs / cache（XDG・Application Support・AppData） |
| Electron・ブラウザ拡張・VS Code 拡張の雛形 | `desktopScaffold` | `generateScaffold({ kind, name, ... })` → ファイルの一覧。書き出すときは外へ出るパスを拒否し、既存のファイルを上書きしない |
| 引数の解析・サブコマンド | 既存の「コマンドラインツールの引数解析」または `loadLayeredConfig` | |
| 外部コマンドを呼ぶ | `runCommand` | シェルを使わない（`pc-automation` スキル参照） |

使う前に `search_snippets` で依頼文を検索し、`get_integration_bundle` → `get_snippet_files` で取得する。

## 作り方の原則

1. **非対話でも動くこと**: 質問は既定値・`--yes`・引数で省略でき、入力が閉じても（CI・パイプ）止まらない。
2. **終了コードを使い分ける**: 成功 0、失敗 1、使い方の誤り 2（`EXIT`）。メッセージは標準エラーへ、結果は標準出力へ。
3. **設定は検証する**: 壊れた設定・未知のキーは、何がどこで間違っているかを言って止まる（黙って無視しない）。
4. **ファイルは原子的に書く**: `atomicWriteFile`。書き込み中に落ちても、空や半端なファイルを残さない。
5. **Electron は安全な既定値を外さない**: `contextIsolation: true`・`nodeIntegration: false`・`sandbox: true`・CSP・IPC の呼び出し元の検証。外部の URL を読み込む窓を作るときは、さらに別途の検討が必要。
6. **ブラウザ拡張は最小の権限**: `<all_urls>` は避ける（`allowBroadHosts` を付けないと雛形が作れない）。

## できないこと・注意

- 雛形は **偽のモジュールでの検証まで**。実際の Electron・Chrome・VS Code での起動、見た目、OS ごとの挙動は未確認なので、作ったら実機で動かす。
- Tauri（Rust）・署名・公証・自動更新・配布（electron-builder）・ストア申請・システムトレイ・単一実行ファイル化・npm への公開は含まない。
- パスワード入力の非表示（raw mode）・矢印キーの選択・TUI（全画面）は含まない。
- 設定ファイルは JSON のみ。ロックはローカルのファイルシステム上で 1 台での排他。
