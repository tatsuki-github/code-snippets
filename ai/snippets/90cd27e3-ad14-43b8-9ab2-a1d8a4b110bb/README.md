# useBarcodeScanner（カメラで QR コード・バーコードを読み取る）

ID: 90cd27e3-ad14-43b8-9ab2-a1d8a4b110bb
Revision: 1
Fingerprint: a3943204960ed1a32bba7bc890a99a0ce2bc5cf911fc236db714f4b27177dd18

## 用途
カメラ（背面）で QR コード・バーコードを読み取るフック（BarcodeDetector API + getUserMedia）。未対応の判定、開始と停止、同じコードの連続通知の抑止（dedupeMs）、カメラの許可の拒否、アンマウント時の確実な停止を扱う。
- useBarcodeScanner（カメラで QR コード・バーコードを読み取る）が必要な画面を実装するとき。
- カメラ（背面）で QR コード・バーコードを読み取るフック（BarcodeDetector API + getUserMedia）。未対応の判定、開始と停止、同じコードの連続通知の抑止（dedupeMs）、カメラの許可の拒否、アンマウント時の確実な停止を扱う。

## 適さない場面
- サーバー処理だけで完結させる用途
- 外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替

## 環境と依存
Runtime: browser; SSR: client-only
- react: 対応バージョン未確認 (peer) React 18 以上。確認済みの組み合わせは検証記録を参照。
- DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。

## 配置する実装
- useBarcodeScanner.ts

## 導入手順
1. 対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。
2. 実装ファイル useBarcodeScanner.ts を同じフォルダへ配置し、importパスを調整する。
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
    "path": "scripts/catalog/ui-library/useBarcodeScanner.ts",
    "commit": null,
    "sha256": "6a4e0cec29cab6b4b2730cb695cc2bd1408632578d63299c7449bfcbd51f7792",
    "modified": false
  },
  "provenance": [
    {
      "file": "useBarcodeScanner.ts",
      "path": "scripts/catalog/ui-library/useBarcodeScanner.ts",
      "commit": null,
      "note": "本リポジトリで作成。設計参考: MDN Barcode Detection API, MDN getUserMedia"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
