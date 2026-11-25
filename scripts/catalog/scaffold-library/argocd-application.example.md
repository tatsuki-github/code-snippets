# argocd-application.yaml の使い方

```bash
kubectl apply -n argocd -f argocd-application.yaml
argocd app get shop-production        # 同期の状態と差分
argocd app history shop-production    # これまでの同期（戻すときは Git を revert する）
```

運用の流れ:

1. アプリのリポジトリの CI がイメージを作り、インフラのリポジトリの `k8s/overlays/production` のダイジェストを書き換える PR を出す
2. PR をレビューしてマージすると、Argo CD が数分以内に反映する（手で `kubectl apply` しない）
3. 障害時の切り戻しは Git の revert。selfHeal が有効なので、クラスターを直接直しても Git の内容へ戻される

注意:

- `repoURL` が非公開なら、読み取り専用のデプロイキーを Argo CD に登録する
- `prune: true` は Git から消したものを本当に消す。最初は `argocd app diff` で差分を確認してから有効にする
