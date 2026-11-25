# k6-load-test.js の使い方

```bash
brew install k6   # または docker run --rm -i grafana/k6 run - < k6-load-test.js
k6 run -e BASE_URL=https://staging.example.com -e TOKEN="$STAGING_TOKEN" k6-load-test.js
k6 run --summary-export=summary.json ...   # 結果を保存して前回と比べる
```

読み方:

- `http_req_duration` の p95 / p99 と `http_req_failed` を、段階（20 → 100 → 200 人）ごとに見る。どこで急に遅くなるか・エラーが出始めるかが限界の目安
- 遅いときは、アプリのメトリクス（CPU・DB の接続数・遅いクエリ）を同じ時間帯で見る（prometheus-alerts.yml の監視と合わせる）
- しきい値を外れると終了コード 1。CI の夜間ジョブで走らせ、性能の劣化を検知する

注意:

- 本番では実行しない。ステージングでも、決済・メールなど外部へ届く処理はテスト用の宛先・モックにする
- 注文は `Idempotency-Key` を付けている（再試行で二重注文にならない作りかを同時に確かめる）
- 実行する側のマシンの CPU・帯域が先に限界になることがある。k6 の出力の `dropped_iterations` と実行マシンの負荷も見る
