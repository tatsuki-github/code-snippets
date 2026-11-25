# aws-budget-alerts.tf の使い方

```hcl
module "cost_alerts" {
  source             = "./modules/aws-budget-alerts"
  monthly_budget_usd = 1500
  service_budgets_usd = {
    "Amazon Elastic Compute Cloud - Compute" = 600
    "Amazon Relational Database Service"     = 400
  }
  alert_emails          = ["infra@example.co.jp"]
  anomaly_threshold_usd = 50
}
```

- 管理アカウント（請求をまとめているアカウント）に作ると、組織全体の費用を見張れる
- Slack へは、AWS Chatbot（Amazon Q Developer in chat applications）で `sns_topic_arn` を Slack のチャンネルにつなぐ
- 予算の通知は費用の確定に数時間〜1 日の遅れがある。急な暴走（GPU インスタンスの消し忘れなど）は異常検知のほうが早い
- 予算を超えても AWS は止めない。止めたい場合は Budgets のアクション（IAM ポリシーの付与・インスタンス停止）を別に設定する
