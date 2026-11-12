# ci-databricks.yml の使い方

1. `.github/workflows/databricks.yml` として置く。
2. `requirements-dev.txt` に、利用する Databricks Runtime と同じ系列の版を書く（例: DBR 16.4 LTS なら `pyspark==3.5.*`・`delta-spark==3.2.*`、DBR 17 なら `pyspark==4.0.*`・`delta-spark==4.0.*`）と `pytest`。
3. Databricks でサービスプリンシパルを作り、開発と本番のワークスペースに追加する。OAuth シークレットを発行し、GitHub の Secrets / Variables に登録する。
4. GitHub の Environments に `dev` と `prod` を作り、`prod` には承認者を設定する。
5. プルリクエストでテストと `bundle validate` が走り、main へのマージで本番へ配置される。

注意:
- テストはローカルの Spark で動く（クラスターの費用はかからない）。Unity Catalog・Auto Loader・パイプラインの実行は、開発環境へ配置して確認する。
- `databricks/setup-cli@main` は、再現性が必要ならコミットのハッシュか版のタグに固定する。
- フォークからのプルリクエストでは Secrets が渡らないので、`validate` は失敗する（社内のリポジトリを想定）。
