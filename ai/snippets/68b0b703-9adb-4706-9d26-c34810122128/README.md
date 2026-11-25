# GitHub Actions: セキュリティの自動検査（CodeQL・Trivy・Gitleaks）

ID: 68b0b703-9adb-4706-9d26-c34810122128
Revision: 1
Fingerprint: 954294a660c0f5f07072ba4459414f3d68fd984dedcbbbf1dd1e0890884d45e2

## 用途
CodeQL でコードの脆弱性、Trivy で依存関係・設定ファイル・ビルドしたイメージの脆弱性（修正のある重大・高で失敗）、Gitleaks で履歴を含めた秘密情報の混入を調べ、結果を SARIF で Security タブへ送る。
- GitHub Actions: セキュリティの自動検査（CodeQL・Trivy・Gitleaks）が必要な案件の立ち上げで。
- CodeQL でコードの脆弱性、Trivy で依存関係・設定ファイル・ビルドしたイメージの脆弱性（修正のある重大・高で失敗）、Gitleaks で履歴を含めた秘密情報の混入を調べ、結果を SARIF で Security タブへ送る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え

## 環境と依存
Runtime: universal; SSR: compatible

- 配置先: .github/workflows/security-scan.yml
- 対象ツールのバージョンを確認する。

## 配置する実装
- security-scan.yml

## 導入手順
1. 対象プロジェクトの規約・既存の構成を確認する。
2. 実装ファイル security-scan.yml を配置する（.github/workflows/security-scan.yml）。
3. example.md を参考に組み込む。
4. 前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。

## 使用例
- example.md

## 調整できる箇所
- 名前・パス・ポート・バージョンを対象プロジェクトに合わせる。
- ログ・環境変数・認証の方式を既存の設計に合わせる。

## 維持すべき動作
- セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。

## 制約
- 非公開リポジトリで Security タブに出すには GitHub Advanced Security が必要。誤検知は理由と期限を書いて除外する。
- 構造と安全設定を静的テスト（tests/scaffold-ops.test.ts）で確認済み。実環境への適用は未確認。

## 導入先での確認
- 対象プロジェクトのビルド・型検査・テストを実行する。
- example.md の内容を実際に試す。
- 本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/scaffold-library/security-scan.yml",
    "commit": null,
    "sha256": "618241ff25f9f943f0ea13be7ecb44d0ff8d21aae4ab0c640b9c9c18c1b3c0ca",
    "modified": false
  },
  "provenance": [
    {
      "file": "security-scan.yml",
      "path": "scripts/catalog/scaffold-library/security-scan.yml",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
