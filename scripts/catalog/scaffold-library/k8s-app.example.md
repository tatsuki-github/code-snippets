# k8s-app.yaml の使い方

```bash
# 名前空間を作って、設定と秘密を先に入れる（秘密は External Secrets / Sealed Secrets などで管理する）
kubectl create namespace shop
kubectl -n shop create configmap app-config --from-literal=LOG_LEVEL=info
kubectl -n shop create secret generic app-secrets --from-literal=DATABASE_URL='postgres://...'

# 置き換える箇所: app（名前とラベル）・ghcr.io/example/app@sha256:...（CI で作ったイメージのダイジェスト）・app.example.com
kubectl -n shop apply --dry-run=server -f k8s-app.yaml   # クラスター側の検証だけ
kubectl -n shop apply -f k8s-app.yaml
kubectl -n shop rollout status deploy/app
```

確認すること:

- アプリが `/healthz`（生存）と `/readyz`（依存先を含めた受付可否）に答え、SIGTERM で受付をやめてから終了する（`healthChecks` 部品と組み合わせる）
- 書き込みは `/tmp` だけ（ルート FS は読み取り専用）。キャッシュなどの書き込み先が他にあれば emptyDir を足す
- NetworkPolicy は CNI（Calico・Cilium など）が対応している場合だけ効く。Ingress コントローラーの名前空間名・DB のラベルを実際の値に合わせる
- `preStop.sleep` は Kubernetes 1.30 以上。古いクラスターでは `exec: { command: ["sleep", "5"] }`（イメージに sleep が必要）
- メモリは requests と limits を指定し、CPU の limits は付けない（スロットリングで応答が遅くなるのを避ける）
