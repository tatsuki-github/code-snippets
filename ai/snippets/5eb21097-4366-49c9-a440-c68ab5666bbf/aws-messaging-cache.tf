# AWS メッセージングとキャッシュ: SNS → SQS（デッドレターキュー・暗号化）+ ElastiCache（Valkey/Redis、TLS・AUTH・暗号化）
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws    = { source = "hashicorp/aws", version = "~> 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "name" { type = string }
variable "vpc_id" { type = string }
variable "private_subnet_ids" { type = list(string) }
variable "allowed_security_group_ids" { type = list(string) }
variable "visibility_timeout_seconds" {
  type        = number
  default     = 60
  description = "処理にかかる最大時間の 6 倍程度（Lambda なら関数のタイムアウトの 6 倍）"
}
variable "max_receive_count" {
  type    = number
  default = 5
}
variable "cache_engine" {
  type    = string
  default = "valkey"
}
variable "cache_engine_version" {
  type    = string
  default = "8.0"
}
variable "cache_node_type" {
  type    = string
  default = "cache.t4g.small"
}
variable "cache_replicas" {
  type    = number
  default = 1
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals { tags = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags) }

# ---- SNS → SQS ----
resource "aws_sns_topic" "this" {
  name              = var.name
  kms_master_key_id = "alias/aws/sns"
  tags              = local.tags
}

resource "aws_sqs_queue" "dlq" {
  name                      = "${var.name}-dlq"
  message_retention_seconds = 1209600 # 14 日
  sqs_managed_sse_enabled   = true
  tags                      = local.tags
}

resource "aws_sqs_queue" "this" {
  name                       = var.name
  visibility_timeout_seconds = var.visibility_timeout_seconds
  message_retention_seconds  = 345600 # 4 日
  receive_wait_time_seconds  = 20     # ロングポーリング
  sqs_managed_sse_enabled    = true
  redrive_policy             = jsonencode({ deadLetterTargetArn = aws_sqs_queue.dlq.arn, maxReceiveCount = var.max_receive_count })
  tags                       = local.tags
}

resource "aws_sqs_queue_redrive_allow_policy" "dlq" {
  queue_url            = aws_sqs_queue.dlq.id
  redrive_allow_policy = jsonencode({ redrivePermission = "byQueue", sourceQueueArns = [aws_sqs_queue.this.arn] })
}

data "aws_iam_policy_document" "queue" {
  statement {
    actions   = ["sqs:SendMessage"]
    resources = [aws_sqs_queue.this.arn]
    principals {
      type        = "Service"
      identifiers = ["sns.amazonaws.com"]
    }
    condition {
      test     = "ArnEquals"
      variable = "aws:SourceArn"
      values   = [aws_sns_topic.this.arn]
    }
  }
}

resource "aws_sqs_queue_policy" "this" {
  queue_url = aws_sqs_queue.this.id
  policy    = data.aws_iam_policy_document.queue.json
}

resource "aws_sns_topic_subscription" "this" {
  topic_arn            = aws_sns_topic.this.arn
  protocol             = "sqs"
  endpoint             = aws_sqs_queue.this.arn
  raw_message_delivery = true
}

# DLQ にメッセージが溜まったら気づけるように
resource "aws_cloudwatch_metric_alarm" "dlq" {
  alarm_name          = "${var.name}-dlq-not-empty"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.dlq.name }
  statistic           = "Maximum"
  period              = 300
  evaluation_periods  = 1
  threshold           = 0
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  tags                = local.tags
}

# ---- ElastiCache ----
resource "random_password" "cache_auth" {
  length  = 48
  special = false
}

resource "aws_secretsmanager_secret" "cache_auth" {
  name_prefix = "${var.name}-cache-auth-"
  tags        = local.tags
}

resource "aws_secretsmanager_secret_version" "cache_auth" {
  secret_id     = aws_secretsmanager_secret.cache_auth.id
  secret_string = random_password.cache_auth.result
}

resource "aws_elasticache_subnet_group" "this" {
  name       = var.name
  subnet_ids = var.private_subnet_ids
}

resource "aws_security_group" "cache" {
  name        = "${var.name}-cache"
  description = "Cache: only from app security groups"
  vpc_id      = var.vpc_id
  tags        = local.tags
}

resource "aws_vpc_security_group_ingress_rule" "cache" {
  for_each                     = toset(var.allowed_security_group_ids)
  security_group_id            = aws_security_group.cache.id
  referenced_security_group_id = each.value
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id       = var.name
  description                = "${var.name} cache"
  engine                     = var.cache_engine
  engine_version             = var.cache_engine_version
  node_type                  = var.cache_node_type
  num_cache_clusters         = 1 + var.cache_replicas
  automatic_failover_enabled = var.cache_replicas > 0
  multi_az_enabled           = var.cache_replicas > 0
  subnet_group_name          = aws_elasticache_subnet_group.this.name
  security_group_ids         = [aws_security_group.cache.id]
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
  auth_token                 = random_password.cache_auth.result
  snapshot_retention_limit   = 3
  tags                       = local.tags
}

output "topic_arn" { value = aws_sns_topic.this.arn }
output "queue_url" { value = aws_sqs_queue.this.id }
output "queue_arn" { value = aws_sqs_queue.this.arn }
output "dlq_url" { value = aws_sqs_queue.dlq.id }
output "cache_endpoint" { value = aws_elasticache_replication_group.this.primary_endpoint_address }
output "cache_auth_secret_arn" { value = aws_secretsmanager_secret.cache_auth.arn }
