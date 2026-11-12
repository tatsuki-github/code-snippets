# ポータル型フローティングメニュー

ID: 96ea639a-8638-5728-a010-6f1c614fcc4d
Revision: 3
Fingerprint: 99c164d99b7e993b985d646e2c0f75b961e7a87f762fefd87668f6f4d2e2aea6

## 用途
画面の端を考慮して配置する選択メニュー。
- ドロップダウン・ポップオーバーを実装するとき。
- 画面の端を考慮して配置する選択メニュー。

## 適さない場面
- 他案件へのそのままの流用
- サーバー処理だけで完結させる用途

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- react-dom: 対応バージョン未確認 (runtime) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- react-icons: 対応バージョン未確認 (runtime) 元コードに依存。確認済みの組み合わせは検証記録を参照。
- tailwindcss: 対応バージョン未確認 (style) 元コードのクラスと利用先のバージョン差を確認する。
- Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界内に配置する。

## 配置する実装
- FloatingSelectMenu.tsx

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル FloatingSelectMenu.tsx を同じフォルダへ配置し、利用先のimportパスを調整する。
3. 必要な依存を確認し、既存バージョンを優先して互換性を確認する。
4. Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。

## 使用例
- Example.tsx

## 調整できる箇所
- 配置先・importパス・名前を対象アプリの規約に合わせる。
- 色・余白・ラベルを既存のデザインに合わせる。

## 維持すべき動作
- イベント・タイマー・購読・Blob URLを取得した場合は破棄時に解放する。
- 元コードのexportと利用側の型・呼び出しを整合させる。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 前提・注意: React・ブラウザ・Tailwind CSSが必要。FloatingSelectMenuはreact-iconsも必要。
- 利用先での動作を検証する。対応バージョンの推定は行わない。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック・ビルドを実行する。
- 表示・クリック・キーボード操作・狭い画面を確認する。
- アンマウント後にイベント・購読・タイマーが残らないことを確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/frontend/src/components/common/FloatingSelectMenu.tsx",
    "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
    "sha256": "6fb2d5309632e1119a080cf2f89a6e91906dbdf1f3bb6036b518e1c9dd6c06a2",
    "modified": false
  },
  "provenance": [
    {
      "file": "FloatingSelectMenu.tsx",
      "path": "narekomu-ai-agent-studio/frontend/src/components/common/FloatingSelectMenu.tsx",
      "commit": "eb00870864462a7fb554cd526a16bdabd381a806",
      "note": "元メタデータを保持。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
