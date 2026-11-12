# 労働時間の集計（休憩・深夜・法定外残業・週40時間・法定休日・締め日）

ID: 28622e2d-aca1-403d-86ee-17d0ed2114fb
Revision: 3
Fingerprint: e5db48beac7b9ae4be8fc1b2594aae4277ebeb137fbaafff2b1bc6a7d34a9017

## 用途
打刻列から勤務を組み立て、日ごとの労働時間・休憩・深夜（22時〜5時）・法定外残業・法定休日労働を計算し、週40時間・月60時間超を加えて期間集計する。締め日の期間計算、打刻漏れ・順序の乱れの検出付き。
- 労働時間の集計（休憩・深夜・法定外残業・週40時間・法定休日・締め日）が必要な案件の立ち上げで。
- 打刻列から勤務を組み立て、日ごとの労働時間・休憩・深夜（22時〜5時）・法定外残業・法定休日労働を計算し、週40時間・月60時間超を加えて期間集計する。締め日の期間計算、打刻漏れ・順序の乱れの検出付き。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 対象プロジェクトに合わせて配置する。
- TypeScript（strict）。

## 配置する実装
- workHours.ts
- bookingSlots.ts

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル workHours.ts、bookingSlots.ts を配置する。
3. example.ts を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.ts

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 労働基準法の一般的な考え方（1日8時間・週40時間・休憩45/60分・深夜22〜5時・法定休日）による計算で、法令適合や給与計算の正しさを保証するものではない（法定休日の暦日またぎ、変形労働時間制、みなし労働、フレックス、管理監督者は未対応）。丸め（roundUnitMin）は労働者に不利になり得るので、既定は丸めなし。最終的な賃金計算は社労士・給与担当の確認を受ける。日本（JST 固定）専用。
- tests/scaffold-workhours.test.ts で、日またぎ・深夜帯の休憩・法定休日・週40時間と日の残業の二重計上防止・60時間超・締め日（20日/末日/年またぎ）・打刻漏れの扱いを確認済み。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.ts の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/workHours.ts",
    "commit": null,
    "sha256": "b90c3d2d8f0db1edb0f9be3a19dc88f881d60d426179029079000d756a168502",
    "modified": false
  },
  "provenance": [
    {
      "file": "workHours.ts",
      "path": "scripts/catalog/scaffold-library/workHours.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "bookingSlots.ts",
      "path": "scripts/catalog/scaffold-library/bookingSlots.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
