# GCP データベース: Cloud SQL for PostgreSQL（プライベート IP のみ・TLS 必須・高可用性・PITR・削除保護）+ パスワードは Secret Manager
terraform {
  required_version = ">= 1.6"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 7.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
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
  description = "google_compute_network の id"
}
variable "database_version" {
  type    = string
  default = "POSTGRES_17"
}
variable "tier" {
  type    = string
  default = "db-custom-2-7680"
}
variable "edition" {
  type    = string
  default = "ENTERPRISE"
}
variable "high_availability" {
  type    = bool
  default = true
}
variable "disk_size_gb" {
  type    = number
  default = 20
}

resource "google_project_service" "this" {
  for_each           = toset(["sqladmin.googleapis.com", "servicenetworking.googleapis.com", "secretmanager.googleapis.com"])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# プライベートサービスアクセス（VPC と Google 管理のネットワークをつなぐ）
resource "google_compute_global_address" "psa" {
  project       = var.project_id
  name          = "${var.name}-psa"
  purpose       = "VPC_PEERING"
  address_type  = "INTERNAL"
  prefix_length = 20
  network       = var.network_id
}

resource "google_service_networking_connection" "psa" {
  network                 = var.network_id
  service                 = "servicenetworking.googleapis.com"
  reserved_peering_ranges = [google_compute_global_address.psa.name]
  depends_on              = [google_project_service.this]
}

resource "google_sql_database_instance" "this" {
  project             = var.project_id
  name                = var.name
  region              = var.region
  database_version    = var.database_version
  deletion_protection = true
  settings {
    tier                        = var.tier
    edition                     = var.edition
    availability_type           = var.high_availability ? "REGIONAL" : "ZONAL"
    disk_type                   = "PD_SSD"
    disk_size                   = var.disk_size_gb
    disk_autoresize             = true
    deletion_protection_enabled = true
    ip_configuration {
      ipv4_enabled                                  = false
      private_network                               = var.network_id
      ssl_mode                                      = "ENCRYPTED_ONLY"
      enable_private_path_for_google_cloud_services = true
    }
    backup_configuration {
      enabled                        = true
      start_time                     = "18:00" # UTC（日本時間 3 時）
      point_in_time_recovery_enabled = true
      transaction_log_retention_days = 7
      backup_retention_settings { retained_backups = 14 }
    }
    maintenance_window {
      day  = 7
      hour = 19
    }
    insights_config {
      query_insights_enabled  = true
      record_application_tags = true
    }
    database_flags {
      name  = "cloudsql.iam_authentication"
      value = "on"
    }
  }
  depends_on = [google_service_networking_connection.psa]
}

resource "google_sql_database" "app" {
  project  = var.project_id
  name     = "app"
  instance = google_sql_database_instance.this.name
}

resource "random_password" "app" {
  length  = 40
  special = false
}

resource "google_sql_user" "app" {
  project  = var.project_id
  name     = "app"
  instance = google_sql_database_instance.this.name
  password = random_password.app.result
}

resource "google_secret_manager_secret" "db_password" {
  project   = var.project_id
  secret_id = "${var.name}-db-password"
  replication {
    auto {}
  }
  depends_on = [google_project_service.this]
}

resource "google_secret_manager_secret_version" "db_password" {
  secret      = google_secret_manager_secret.db_password.id
  secret_data = random_password.app.result
}

output "private_ip" { value = google_sql_database_instance.this.private_ip_address }
output "connection_name" {
  value       = google_sql_database_instance.this.connection_name
  description = "Cloud SQL Auth Proxy / Cloud Run の Cloud SQL 接続に使う"
}
output "password_secret_id" { value = google_secret_manager_secret.db_password.secret_id }
