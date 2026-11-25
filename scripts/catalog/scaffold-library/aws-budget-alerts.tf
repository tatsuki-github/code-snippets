# AWS の費用の見張り: 月の予算（実績と予測）・サービス別の予算・異常な支出の検知を、メールと Slack（SNS 経由）へ通知する
# - 実績が予算の 80% / 100%、月末の予測が 100% を超えたら通知
# - Cost Anomaly Detection: サービスごとの普段と違う支出（1 日 USD 50 以上かつ 20% 以上の増加）を毎日まとめて通知
# - 金額は USD。予算と宛先を変数で渡す

terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

variable "monthly_budget_usd" {
  description = "月の予算（USD）"
  type        = number
  validation {
    condition     = var.monthly_budget_usd > 0
    error_message = "0 より大きい金額にしてください。"
  }
}

variable "service_budgets_usd" {
  description = "サービス別の月の予算（Cost Explorer のサービス名 → USD）。例: { \"Amazon Elastic Compute Cloud - Compute\" = 300 }"
  type        = map(number)
  default     = {}
}

variable "alert_emails" {
  description = "通知先のメールアドレス"
  type        = list(string)
  validation {
    condition     = length(var.alert_emails) > 0
    error_message = "通知先を 1 つ以上指定してください。"
  }
}

variable "anomaly_threshold_usd" {
  description = "異常として通知する 1 日の増加額（USD）"
  type        = number
  default     = 50
}

resource "aws_sns_topic" "cost_alerts" {
  name              = "cost-alerts"
  kms_master_key_id = "alias/aws/sns"
}

data "aws_iam_policy_document" "cost_alerts" {
  statement {
    sid       = "AllowBudgetsAndAnomalyDetection"
    actions   = ["SNS:Publish"]
    resources = [aws_sns_topic.cost_alerts.arn]
    principals {
      type        = "Service"
      identifiers = ["budgets.amazonaws.com", "costalerts.amazonaws.com"]
    }
  }
}

resource "aws_sns_topic_policy" "cost_alerts" {
  arn    = aws_sns_topic.cost_alerts.arn
  policy = data.aws_iam_policy_document.cost_alerts.json
}

resource "aws_budgets_budget" "monthly" {
  name         = "monthly-total"
  budget_type  = "COST"
  limit_amount = tostring(var.monthly_budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "notification" {
    for_each = [
      { type = "ACTUAL", threshold = 80 },
      { type = "ACTUAL", threshold = 100 },
      { type = "FORECASTED", threshold = 100 },
    ]
    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value.threshold
      threshold_type             = "PERCENTAGE"
      notification_type          = notification.value.type
      subscriber_email_addresses = var.alert_emails
      subscriber_sns_topic_arns  = [aws_sns_topic.cost_alerts.arn]
    }
  }
}

resource "aws_budgets_budget" "service" {
  for_each     = var.service_budgets_usd
  name         = "monthly-${substr(replace(lower(each.key), "/[^a-z0-9]+/", "-"), 0, 80)}"
  budget_type  = "COST"
  limit_amount = tostring(each.value)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  cost_filter {
    name   = "Service"
    values = [each.key]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = var.alert_emails
  }
}

resource "aws_ce_anomaly_monitor" "services" {
  name              = "per-service"
  monitor_type      = "DIMENSIONAL"
  monitor_dimension = "SERVICE"
}

resource "aws_ce_anomaly_subscription" "daily" {
  name             = "daily-anomalies"
  frequency        = "DAILY"
  monitor_arn_list = [aws_ce_anomaly_monitor.services.arn]

  dynamic "subscriber" {
    for_each = var.alert_emails
    content {
      type    = "EMAIL"
      address = subscriber.value
    }
  }

  threshold_expression {
    and {
      dimension {
        key           = "ANOMALY_TOTAL_IMPACT_ABSOLUTE"
        match_options = ["GREATER_THAN_OR_EQUAL"]
        values        = [tostring(var.anomaly_threshold_usd)]
      }
    }
    and {
      dimension {
        key           = "ANOMALY_TOTAL_IMPACT_PERCENTAGE"
        match_options = ["GREATER_THAN_OR_EQUAL"]
        values        = ["20"]
      }
    }
  }
}

output "sns_topic_arn" {
  description = "Slack（AWS Chatbot / Amazon Q Developer in chat applications）をつなぐ SNS トピック"
  value       = aws_sns_topic.cost_alerts.arn
}
