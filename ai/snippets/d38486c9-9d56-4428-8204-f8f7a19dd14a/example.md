# kustomization.yaml の使い方

本番用の差分（`k8s/overlays/production/kustomization.yaml`）:

```yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: shop-prod
resources:
  - ../../base
images:
  - name: ghcr.io/example/app
    digest: sha256:0123...   # CI が書き換える
patches:
  - target: { kind: Deployment, name: app }
    patch: |-
      - op: replace
        path: /spec/replicas
        value: 6
  - target: { kind: Ingress, name: app }
    patch: |-
      - op: replace
        path: /spec/rules/0/host
        value: shop.example.co.jp
      - op: replace
        path: /spec/tls/0/hosts/0
        value: shop.example.co.jp
configMapGenerator:
  - name: app-config
    behavior: merge
    literals:
      - LOG_LEVEL=warn
```

```bash
kubectl kustomize k8s/overlays/production | less   # 出来上がる YAML を確認
kubectl apply -k k8s/overlays/production
```

- 差分は小さく保つ（台数・イメージ・ドメイン・設定値だけ）。構成の違いが大きいなら base を分ける
- 秘密は configMapGenerator に入れない（External Secrets / Sealed Secrets / SOPS で管理する）
