# pre-commit-config.yaml の使い方

```bash
pipx install pre-commit          # または brew install pre-commit
cp pre-commit-config.yaml .pre-commit-config.yaml
pre-commit install               # git commit のたびに動く
pre-commit run --all-files       # 初回はすべてのファイルで実行して直す
pre-commit autoupdate            # rev を最新へ（その後の差分をレビューする）
```

GitHub Actions でも走らせる（ローカルで入れ忘れた人の分も止める）:

```yaml
  pre-commit:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install pre-commit && pre-commit run --all-files --show-diff-on-failure
```

- 使わない言語のフック（terraform・hadolint など）は消す。フックが無いファイルしか無いと何もしないだけなので害はない
- 秘密情報を一度でもコミットしたら、フックで消しても履歴に残る。キーを無効化して作り直す
- `no-commit-to-branch` は main への直接のコミットを止める（ブランチ保護と合わせて使う）
