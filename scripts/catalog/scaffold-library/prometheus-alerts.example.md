# prometheus-alerts.yml の使い方

```bash
promtool check rules prometheus-alerts.yml        # 書き方の確認（Prometheus に同梱）
promtool test rules alerts-test.yml               # 期待どおり鳴るかの単体テスト（任意）
```

prometheus.yml:

```yaml
rule_files:
  - /etc/prometheus/rules/prometheus-alerts.yml
alerting:
  alertmanagers:
    - static_configs: [{ targets: ["alertmanager:9093"] }]
```

kube-prometheus-stack を使う場合は、`groups:` の中身を PrometheusRule の `spec.groups` に入れる。

Alertmanager の振り分けの例:

```yaml
route:
  receiver: slack-ticket
  group_by: [alertname, job]
  routes:
    - matchers: [severity="page"]
      receiver: pagerduty
inhibit_rules:
  - source_matchers: [alertname="TargetDown"]
    target_matchers: [alertname=~"ErrorBudgetBurn.*|HighLatencyP95"]
    equal: [job]
```

調整すること:

- SLO の目標（99.9%）を変えたら、式の `0.001`（= 1 - 0.999）を合わせる
- 呼び出し（page）は「利用者に影響がある・すぐ直せる」ものだけにする。鳴りすぎるアラートは誰も見なくなる
- `runbook_url` に対応手順（operations-runbook-template.md）を置く
