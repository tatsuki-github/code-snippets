# 稼働報告書テンプレート（月次・準委任の時間精算：基準時間と超過・控除・日別の稼働・作業ごとの時間・成果物・課題とご相談・確認欄）

ID: 6d362c50-7464-4f28-924c-21215a193552
Revision: 2
Fingerprint: eca81638dbc3d5d24213b87ee4cb0f3469d1e2e2873f967b50fa8e3b5f67e67e

## 用途
準委任（時間精算）の業務で、月末に委託者へ出す稼働報告書の雛形。精算幅（基準時間）と超過・不足の計算、日別の稼働表、チケット単位の作業と結果、成果物の置き場所、判断してほしい課題と期限、翌月の予定、確認欄をそろえる。
- 案件運営のテンプレートとして、案件の開始時・月末に使う。
- 準委任（時間精算）の業務で、月末に委託者へ出す稼働報告書の雛形。精算幅（基準時間）と超過・不足の計算、日別の稼働表、チケット単位の作業と結果、成果物の置き場所、判断してほしい課題と期限、翌月の予定、確認欄をそろえる。

## 適さない場面
- 法的助言の代わりにすること（契約内容は専門家に確認する）
- 取引先の様式が決まっている案件で、そちらを置き換えること

## 環境と依存
Runtime: universal; SSR: compatible



## 配置する実装
- work-report-template.md

## 導入手順
1. 案件の契約形態（準委任・請負）と取引先の様式の有無を確認する。
2. work-report-template.md を配置する。
3. example.md を参考に組み込む。
4. 〔 〕の箇所を埋め、相手先と内容をすり合わせる。

## 使用例
- example.md

## 調整できる箇所
- 取引先の書式・用語に合わせて項目を足し引きする。
- 金額・日付・氏名などは案件ごとに埋め、雛形には残さない。

## 維持すべき動作
- 法的助言ではない旨の注記を消さない。
- 個人名・社名・金額を雛形に書き込まない。

## 制約
- 一般的な雛形であり法的助言ではない。精算幅・単価・端数の扱いは個別契約の条件に合わせ、食い違う場合は契約書が優先する。準委任では指揮命令を受けないので、出退勤の管理表として扱わない。
- 記入例の手順と、契約書テンプレート（outsourcing-contract-template.md）の報告・精算の条項と項目がそろっていることを目視で確認。

## 導入先での確認
- example.md の内容を開発環境で試す。
- 相手先と条項・様式をすり合わせ、必要なら専門家に確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/templates/work-report-template.md",
    "commit": null,
    "sha256": "41f3fd05b7312d0d2fe3f0f81f0bc780d11aa7a5854d7597d8709a25f607c7cf",
    "modified": false
  },
  "provenance": [
    {
      "file": "work-report-template.md",
      "path": "scripts/catalog/stack-library/templates/work-report-template.md",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
