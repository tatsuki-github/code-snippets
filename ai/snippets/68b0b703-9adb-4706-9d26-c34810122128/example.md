# security-scan.yml の使い方

```bash
cp security-scan.yml .github/workflows/security-scan.yml
```

- 非公開リポジトリで CodeQL の結果を Security タブに出すには GitHub Advanced Security（Code Security）が必要。無い場合は SARIF のアップロードの手順を外し、Trivy の表の出力（`format: table`）にする
- Dockerfile がリポジトリの直下に無い場合は `docker build -f path/to/Dockerfile` に直す
- 誤検知・すぐ直せない脆弱性は `.trivyignore` に CVE 番号と理由・期限をコメントで書いて除外する（理由の無い除外を残さない）
- 必須チェックにするのは trivy-image と gitleaks から始め、CodeQL は結果を見ながら必須にする
- Gitleaks で秘密が見つかったら、コミットから消すだけでなく、そのキーを無効化して作り直す
