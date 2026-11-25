# k8s-cronjob.yaml の使い方

```bash
kubectl -n shop apply -f k8s-cronjob.yaml
# スケジュールを待たずに 1 回だけ試す
kubectl -n shop create job --from=cronjob/nightly-report nightly-report-manual-1
kubectl -n shop logs -f job/nightly-report-manual-1
```

確認すること:

- ジョブは途中で止まっても再実行で同じ結果になるように作る（冪等。取り込みは「どこまで終わったか」を保存して続きから）
- `backoffLimit` の再試行はコンテナごと最初からやり直す。外部への書き込み（メール送信など）が二重にならないようにする
- `activeDeadlineSeconds` を超えると強制終了される。処理時間の実績より十分長くする
- 失敗の通知は、ジョブの失敗を監視（`kube_job_status_failed` のアラート。prometheus-alerts.yml にあり）で受ける
