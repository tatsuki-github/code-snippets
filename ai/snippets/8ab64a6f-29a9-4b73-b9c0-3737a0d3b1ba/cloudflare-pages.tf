# Cloudflare Pages: プロジェクト（Git 連携またはダイレクトアップロード）+ 独自ドメイン + 本番/プレビューの環境変数（秘密は secret_text）
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
  }
}

variable "account_id" { type = string }
variable "name" { type = string }
variable "production_branch" {
  type    = string
  default = "main"
}
variable "build_command" {
  type    = string
  default = "npm run build"
}
variable "destination_dir" {
  type    = string
  default = "dist"
}
variable "github" {
  type = object({
    owner = string
    repo  = string
  })
  default     = null
  description = "Git 連携する場合（事前に Cloudflare の GitHub アプリを入れておく）。null ならダイレクトアップロード（wrangler pages deploy）"
}
variable "env_vars" {
  type    = map(string)
  default = {}
}
variable "secrets" {
  type      = map(string)
  default   = {}
  sensitive = true
}
variable "compatibility_date" {
  type    = string
  default = "2026-01-01"
}
variable "custom_domain" {
  type = object({
    hostname = string
    zone_id  = string
  })
  default = null
}

locals {
  vars = merge(
    { for k, v in var.env_vars : k => { type = "plain_text", value = v } },
    { for k, v in var.secrets : k => { type = "secret_text", value = v } },
  )
  deployment = {
    compatibility_date  = var.compatibility_date
    compatibility_flags = ["nodejs_compat"]
    env_vars            = local.vars
  }
}

resource "cloudflare_pages_project" "this" {
  account_id        = var.account_id
  name              = var.name
  production_branch = var.production_branch
  build_config = {
    build_caching   = true
    build_command   = var.build_command
    destination_dir = var.destination_dir
  }
  source = var.github == null ? null : {
    type = "github"
    config = {
      owner                          = var.github.owner
      repo_name                      = var.github.repo
      production_branch              = var.production_branch
      pr_comments_enabled            = true
      production_deployments_enabled = true
      preview_deployment_setting     = "all"
    }
  }
  deployment_configs = {
    production = local.deployment
    preview    = local.deployment
  }
}

resource "cloudflare_pages_domain" "this" {
  count        = var.custom_domain == null ? 0 : 1
  account_id   = var.account_id
  project_name = cloudflare_pages_project.this.name
  name         = var.custom_domain.hostname
}

resource "cloudflare_dns_record" "this" {
  count   = var.custom_domain == null ? 0 : 1
  zone_id = var.custom_domain.zone_id
  type    = "CNAME"
  name    = var.custom_domain.hostname
  content = cloudflare_pages_project.this.subdomain
  proxied = true
  ttl     = 1
}

output "subdomain" { value = cloudflare_pages_project.this.subdomain }
output "project_name" { value = cloudflare_pages_project.this.name }
