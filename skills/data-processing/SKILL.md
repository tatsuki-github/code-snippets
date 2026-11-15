---
name: data-processing
description: 「CSV・JSON・YAML・TOML のデータを結合・集計・変換・比較したい／設定ファイルを安全に読みたい／表記ゆれを名寄せしたい／移動平均・外れ値・ヒストグラムなどの統計を出したい／JSON の差分やパッチを作りたい」という依頼で使う。code-snippets カタログのデータ処理の部品を取得して組み立てる手順と、できないことを示す。
---

# データを処理・変換する手順

データ処理は **結果が静かに間違う** のが最大のリスク（キーの型の違いで結合が外れる・null を 0 として足す・日付や郵便番号の先頭の 0 が消える）。作る前に「どの値をどう扱うか」を決め、**元のデータは変えずに結果を別に作る**。

## 部品の選び方

| 依頼 | 部品 | 使い方の要点 |
|---|---|---|
| 巨大な CSV（数 GB）を読む・集計する | `csvStream` | メモリ一定で 1 行ずつ。`aggregateRows`・`jsonToCsv` |
| 表の結合・集計・ピボット・重複除去・並べ替え | `tableOps` | `joinRows`（inner / left / right / full）・`groupBy`・`pivot`・`dedupeRows`・`sortRows`。値の扱いは SQL と同じ（null のキーは一致しない） |
| 列の型を調べる（CSV のスキーマ推定） | `tableOps` の `inferSchema` | 先頭 0 の郵便番号・桁あふれの ID は文字列。存在しない日付は日付にしない |
| YAML・TOML の設定ファイルを読む | `configFormats` | `parseYaml` / `parseYamlAll` / `parseToml`。タグ・YAML 爆弾・深い入れ子を拒否し、エラーは行番号つき |
| JSON の差分・パッチ | `jsonDiff` | `diffJson(a, b)` → `applyPatch(a, ops)`（全か無か）。履歴・監査ログ・同期向け |
| 統計・移動平均・外れ値・ヒストグラム | `statsKit` | numpy と同じ定義。null・NaN は無視。巨大なデータは `RunningStats` で 1 件ずつ |
| 時系列を一定間隔にまとめる | `statsKit` の `resample` | `origin` で日本時間の日付ごとにそろえる |
| 名寄せ・表記ゆれ・近い文字列 | `fuzzyMatch` | `normalizeForMatch`（全角半角・カナ・法人格）→ `bestMatches` / `groupSimilar` |
| XML ⇄ JSON の変換 | `xmlConvert`（`xmlLite` を同梱） | `xmlToJson(xml)`（属性は `@名前`・本文は `#text`・同名の子は配列）・`jsonToXml`。DOCTYPE・ENTITY は拒否。XML を読むだけなら既存の「安全な XML の読み取りと書き出し」 |
| HTML の表（`<table>`）をデータにする | `htmlTables` | `extractTables(html)` → `expandTable`（colspan / rowspan を展開）→ `tableToObjects`。閉じタグが省略された崩れた HTML・入れ子の表に対応。取得は `httpClient` / スクレイピング基盤で |
| JSON から条件で値を取り出す（JSONPath） | `jsonPath` | `jsonPath('$.store.book[?@.price < 10].title', doc)`（RFC 9535）。値と正規化パス（`jsonPathNodes`）。選ぶだけで、変換・集計はできない |
| Markdown → HTML | `markdown` | `markdownToHtml(md)`（CommonMark + 表・取り消し線）。生の HTML は文字になり、`javascript:` の URL は無効。信頼できる入力だけ `{ html: true }` |
| Parquet を読む | `parquet` | `parquetFileRows(path, { columns })`（必要な列のバイトだけ）・`parquetMetadata`。snappy / gzip / brotli / zstd / lz4・辞書・DELTA に対応。入れ子の列は未対応 |
| 単位・通貨の換算 | `unitConvert` | `convertUnit(5, 'km', 'mi')`・`convertCurrency('100', 'USD', 'JPY', rates)`（10 進で正確・小数桁で 1 回だけ丸める。レートは文字列で渡す） |
| JSON Schema で値を検証する | `jsonSchema` | `compileSchema(schema)` → `validate(x)`。エラーは場所（JSON Pointer）・キーワード・日本語のメッセージ。`format` は `{ formats: true }` で有効 |
| テキストの差分・パッチ | `textDiff` | `unifiedDiff`（git・patch と互換）・`applyUnifiedDiff`・`diffWords` + `renderInlineHtml`（変更箇所の強調） |
| ログの解析 | `logAnalyzer`（pc-automation スキル） | |
| 全角半角・かな変換 | 既存の「全角・半角・かな変換と検索用正規化」 | |

使う前に `search_snippets` で依頼文を検索し、`get_integration_bundle` → `get_snippet_files` で取得する。

## 作り方の原則

1. **型をそろえてから比べる**: 数の `1` と文字列の `"1"` は別の値として扱われる。CSV から来た値は文字列なので、結合の前に `inferSchema` で型を確かめ、変換してそろえる。
2. **null の意味を決める**: 結合では一致しない、集計では無視、並べ替えでは最後。「0 として足す」にしたいときは先に変換する。
3. **元のデータを変えない**: 部品は新しい配列・オブジェクトを返す。上書きはあとから別に行う。
4. **しきい値は実データで決める**: `fuzzyMatch` のしきい値は、実際の組を見て（正しい組・誤った組の両方で）決め、人が確認する前提にする。自動で統合しない。
5. **件数の上限を意識する**: `tableOps` と `groupSimilar` はメモリ上・件数の 2 乗の処理。大きなデータは先に絞る・分ける。

## できないこと・注意

- Excel の数式の評価・jq の式（変換・集計）・HTML → Markdown・Parquet の書き出し・入れ子の Parquet は、まだ専用の部品がない（Excel の読み書きは既存の部品を検索する）。
- `markdown` は脚注・タスクリスト・数式・linkify に未対応。`parquet` は読み取り専用で、暗号化・LZO・Hadoop 形式の LZ4 に未対応。`unitConvert` の為替レートは呼び出し側が最新のものを渡す（取得は別）。
- `htmlTables` は JavaScript で描画される表を取れない（実行しない）。HTML5 のツリー構築を完全には再現しない。
- `jsonSchema` は unevaluatedProperties・$dynamicRef・外部の $ref に未対応。`textDiff` は行の移動の検出・バイナリの差分を含まない。
- `configFormats` は YAML の全仕様ではない（複雑なキー・タグ・書き出しは非対応）。YAML 1.1 の `yes` / `no` / `on` / `off` は文字列として読む（真偽値は `true` / `false` のみ）。
- 統計は記述統計まで。検定・信頼区間・機械学習は含まない。
- 漢字とひらがなの対応（山田 ↔ やまだ）は `fuzzyMatch` では扱わない。
