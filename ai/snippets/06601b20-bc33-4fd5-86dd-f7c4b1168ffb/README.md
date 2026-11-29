# オーロラ・漂うグラデーション球・回る縁グラデーション

ID: 06601b20-bc33-4fd5-86dd-f7c4b1168ffb
Revision: 1
Fingerprint: 90280f39c133fff12589d7b38f0677560e00914f5d2e68e0c8e6575dcb4f724a

## 用途
オーロラのように揺らめく帯、カーソルを追う色の球が漂う背景、カードやボタンの後ろで回る縁グラデーション。
- オーロラ・漂うグラデーション球・回る縁グラデーションが必要な画面を実装するとき。
- オーロラのように揺らめく帯、カーソルを追う色の球が漂う背景、カードやボタンの後ろで回る縁グラデーション。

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
- AuroraBackground.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル AuroraBackground.tsx を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/AuroraBackground.tsx",
    "commit": null,
    "sha256": "dc774f3f30e2c44dc8648267d480f88038937932bb6b02c3197951c71cdede3d",
    "modified": false
  },
  "provenance": [
    {
      "file": "AuroraBackground.tsx",
      "path": "scripts/catalog/ui-library/AuroraBackground.tsx",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: Aceternity Aurora Background, Aceternity Background Gradient Animation, Aceternity Background Gradient"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
