# 日・週の予定表と予定一覧

ID: 78a69b2d-3c00-434b-95f8-a6c88a711e89
Revision: 1
Fingerprint: 983429e6c72ac536b8a90616600453f141d6973df70ebc679c4d16bf66a670e8

## 用途
時間軸に予定を並べる日表示・週表示（重なりは列に分け、現在時刻線付き）と、日ごとの予定一覧。
- 日・週の予定表と予定一覧が必要な画面を実装するとき。
- 時間軸に予定を並べる日表示・週表示（重なりは列に分け、現在時刻線付き）と、日ごとの予定一覧。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 標準ユーティリティのみ使用。テーマ拡張は不要。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- WeekSchedule.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル WeekSchedule.tsx を同じフォルダへ配置し、importパスを調整する。
3. Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.tsx

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 色（blue / slate 等）・角丸・余白を既存のデザイントークンへ置き換える。

## 維持すべき動作
- キーボード操作と ARIA 属性を維持する。
- イベント・タイマー・購読は破棄時に解放する。

## 制約
- 目視・キーボード操作の確認は利用先で行う。
- 日本語UI文言を含む。多言語化は利用先で対応する。

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 表示・クリック・キーボード操作・狭い画面（320px）を確認する。
- アンマウント後にイベント・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/ui-library/WeekSchedule.tsx",
    "commit": null,
    "sha256": "730249528795ba418a73db8bb38f5da23b853252c386e6c9184a56e551294a27",
    "modified": false
  },
  "provenance": [
    {
      "file": "WeekSchedule.tsx",
      "path": "scripts/catalog/ui-library/WeekSchedule.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Mantine Schedule DayView / WeekView / AgendaView, FullCalendar timeGridWeek"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
