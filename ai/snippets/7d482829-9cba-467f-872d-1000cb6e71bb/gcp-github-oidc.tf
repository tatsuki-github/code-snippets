# GCP × GitHub Actions: Workload Identity 連携（鍵ファイルなしでデプロイ・リポジトリで信頼を絞る）
terraform {
  required_version = ">= 1.6"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 7.0" }
  }
}

variable "project_id" { type = string }
variable "name" {
  type    = string
  default = "github"
}
variable "github_repository" {
  type        = string
  description = "owner/repo"
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "owner/repo の形で指定する。"
  }
}
variable "allowed_ref" {
  type        = string
  default     = "refs/heads/main"
  description = "このブランチ（ref）からの実行だけ許可。空文字ならリポジトリ全体"
}
variable "project_roles" {
  type    = list(string)
  default = []
}

resource "google_project_service" "this" {
  for_each           = toset(["iam.googleapis.com", "iamcredentials.googleapis.com", "sts.googleapis.com"])
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

resource "google_iam_workload_identity_pool" "this" {
  project                   = var.project_id
  workload_identity_pool_id = var.name
  display_name              = "GitHub Actions"
  depends_on                = [google_project_service.this]
}

resource "google_iam_workload_identity_pool_provider" "this" {
  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.this.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-actions"
  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }
  # 必ず条件で絞る（絞らないと GitHub 上の誰のワークフローでも通る）
  attribute_condition = var.allowed_ref == "" ? "assertion.repository == '${var.github_repository}'" : "assertion.repository == '${var.github_repository}' && assertion.ref == '${var.allowed_ref}'"
  oidc { issuer_uri = "https://token.actions.githubusercontent.com" }
}

resource "google_service_account" "deployer" {
  project      = var.project_id
  account_id   = substr("${var.name}-deployer", 0, 30)
  display_name = "GitHub Actions deployer"
}

resource "google_service_account_iam_member" "wif" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.this.name}/attribute.repository/${var.github_repository}"
}

resource "google_project_iam_member" "deployer" {
  for_each = toset(var.project_roles)
  project  = var.project_id
  role     = each.value
  member   = "serviceAccount:${google_service_account.deployer.email}"
}

output "workload_identity_provider" {
  value       = google_iam_workload_identity_pool_provider.this.name
  description = "google-github-actions/auth の workload_identity_provider"
}
output "service_account_email" { value = google_service_account.deployer.email }
