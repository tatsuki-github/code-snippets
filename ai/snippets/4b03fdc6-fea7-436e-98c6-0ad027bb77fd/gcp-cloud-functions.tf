# GCP サーバーレス関数: Cloud Run functions（第 2 世代）+ ソース用バケット + 専用サービスアカウント（HTTP トリガー・既定は認証必須）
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
variable "source_zip_path" {
  type        = string
  description = "関数のソースを固めた zip"
}
variable "runtime" {
  type    = string
  default = "nodejs22"
}
variable "entry_point" {
  type    = string
  default = "handler"
}
variable "memory" {
  type    = string
  default = "256M"
}
variable "timeout_seconds" {
  type    = number
  default = 60
}
variable "max_instances" {
  type    = number
  default = 10
}
variable "environment" {
  type    = map(string)
  default = {}
}
variable "public" {
  type    = bool
  default = false
}

resource "google_project_service" "this" {
  for_each           = toset(["cloudfunctions.googleapis.com", "run.googleapis.com", "cloudbuild.googleapis.com", "artifactregistry.googleapis.com"])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_storage_bucket" "source" {
  project                     = var.project_id
  name                        = "${var.project_id}-${var.name}-src"
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  lifecycle_rule {
    condition { age = 30 }
    action { type = "Delete" }
  }
}

resource "google_storage_bucket_object" "source" {
  name   = "${var.name}-${filemd5(var.source_zip_path)}.zip" # 内容が変わったら再デプロイ
  bucket = google_storage_bucket.source.name
  source = var.source_zip_path
}

resource "google_service_account" "fn" {
  project      = var.project_id
  account_id   = substr("${var.name}-fn", 0, 30)
  display_name = "${var.name} function"
}

resource "google_cloudfunctions2_function" "this" {
  project  = var.project_id
  name     = var.name
  location = var.region
  build_config {
    runtime     = var.runtime
    entry_point = var.entry_point
    source {
      storage_source {
        bucket = google_storage_bucket.source.name
        object = google_storage_bucket_object.source.name
      }
    }
  }
  service_config {
    available_memory               = var.memory
    timeout_seconds                = var.timeout_seconds
    max_instance_count             = var.max_instances
    ingress_settings               = "ALLOW_ALL"
    all_traffic_on_latest_revision = true
    service_account_email          = google_service_account.fn.email
    environment_variables          = var.environment
  }
  depends_on = [google_project_service.this]
}

resource "google_cloud_run_service_iam_member" "public" {
  count    = var.public ? 1 : 0
  project  = var.project_id
  location = var.region
  service  = google_cloudfunctions2_function.this.service_config[0].service
  role     = "roles/run.invoker"
  member   = "allUsers"
}

output "url" { value = google_cloudfunctions2_function.this.service_config[0].uri }
output "service_account_email" { value = google_service_account.fn.email }
