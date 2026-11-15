# GCP メッセージングとキャッシュ: Pub/Sub（トピック・サブスクリプション・デッドレター・再試行）+ Memorystore for Redis（プライベート・TLS・AUTH）
terraform {
  required_version = ">= 1.6"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 7.0" }
  }
}

variable "project_id" { type = string }
variable "name" { type = string }
variable "region" {
  type    = string
  default = "asia-northeast1"
}
variable "network_id" {
  type        = string
  description = "プライベートサービスアクセス設定済みの VPC（gcp-cloud-sql.tf の設定を共用できる）"
}
variable "push_endpoint" {
  type        = string
  default     = null
  description = "push 配信する場合の HTTPS URL（null なら pull）"
}
variable "push_service_account_email" {
  type    = string
  default = null
}
variable "max_delivery_attempts" {
  type    = number
  default = 5
}
variable "redis_memory_gb" {
  type    = number
  default = 1
}
variable "redis_tier" {
  type    = string
  default = "STANDARD_HA"
}

data "google_project" "this" { project_id = var.project_id }

resource "google_project_service" "this" {
  for_each           = toset(["pubsub.googleapis.com", "redis.googleapis.com"])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_pubsub_topic" "this" {
  project                    = var.project_id
  name                       = var.name
  message_retention_duration = "604800s"
  depends_on                 = [google_project_service.this]
}

resource "google_pubsub_topic" "dead_letter" {
  project = var.project_id
  name    = "${var.name}-dead-letter"
}

resource "google_pubsub_subscription" "dead_letter" {
  project                    = var.project_id
  name                       = "${var.name}-dead-letter"
  topic                      = google_pubsub_topic.dead_letter.id
  message_retention_duration = "1209600s"
}

resource "google_pubsub_subscription" "this" {
  project                    = var.project_id
  name                       = var.name
  topic                      = google_pubsub_topic.this.id
  ack_deadline_seconds       = 60
  message_retention_duration = "604800s"
  enable_message_ordering    = false
  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.dead_letter.id
    max_delivery_attempts = var.max_delivery_attempts
  }
  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }
  dynamic "push_config" {
    for_each = var.push_endpoint == null ? [] : [1]
    content {
      push_endpoint = var.push_endpoint
      oidc_token { service_account_email = var.push_service_account_email }
    }
  }
}

# デッドレターへの転送には Pub/Sub のサービスエージェントの権限が要る
locals { pubsub_agent = "serviceAccount:service-${data.google_project.this.number}@gcp-sa-pubsub.iam.gserviceaccount.com" }

resource "google_pubsub_topic_iam_member" "dlq_publisher" {
  project = var.project_id
  topic   = google_pubsub_topic.dead_letter.name
  role    = "roles/pubsub.publisher"
  member  = local.pubsub_agent
}

resource "google_pubsub_subscription_iam_member" "dlq_subscriber" {
  project      = var.project_id
  subscription = google_pubsub_subscription.this.name
  role         = "roles/pubsub.subscriber"
  member       = local.pubsub_agent
}

resource "google_redis_instance" "this" {
  project                 = var.project_id
  name                    = var.name
  region                  = var.region
  tier                    = var.redis_tier
  memory_size_gb          = var.redis_memory_gb
  redis_version           = "REDIS_7_2"
  authorized_network      = var.network_id
  connect_mode            = "PRIVATE_SERVICE_ACCESS"
  auth_enabled            = true
  transit_encryption_mode = "SERVER_AUTHENTICATION"
  maintenance_policy {
    weekly_maintenance_window {
      day = "SUNDAY"
      start_time {
        hours   = 19
        minutes = 0
      }
    }
  }
  depends_on = [google_project_service.this]
}

output "topic_id" { value = google_pubsub_topic.this.id }
output "subscription_id" { value = google_pubsub_subscription.this.id }
output "redis_host" { value = google_redis_instance.this.host }
output "redis_port" { value = google_redis_instance.this.port }
output "redis_auth_string" {
  value     = google_redis_instance.this.auth_string
  sensitive = true
}
output "redis_server_ca_certs" { value = google_redis_instance.this.server_ca_certs }
