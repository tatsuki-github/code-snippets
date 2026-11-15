# Cloudflare Zero Trust Access: 管理画面や社内ツールを、ログイン（メール・IdP）した人だけに見せる
# アプリ側を改修せずに入口で認証できる。オリジンは Cloudflare 経由の通信だけを受けるようにする（Tunnel が確実）。
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
  }
}

variable "account_id" { type = string }
variable "name" { type = string }
variable "domain" {
  type        = string
  description = "保護する host/path（例: admin.example.com や example.com/admin）"
}
variable "allowed_emails" {
  type    = list(string)
  default = []
}
variable "allowed_email_domains" {
  type        = list(string)
  default     = []
  description = "例: [\"example.co.jp\"]（このドメインのメールでログインした人を許可）"
}
variable "session_duration" {
  type    = string
  default = "12h"
}

locals {
  include = concat(
    [for e in var.allowed_emails : { email = { email = e } }],
    [for d in var.allowed_email_domains : { email_domain = { domain = d } }],
  )
}

resource "cloudflare_zero_trust_access_policy" "this" {
  account_id       = var.account_id
  name             = "${var.name} allow"
  decision         = "allow"
  include          = local.include
  session_duration = var.session_duration
  lifecycle {
    precondition {
      condition     = length(local.include) > 0
      error_message = "allowed_emails か allowed_email_domains を 1 つ以上指定する（空だと誰も許可されない）。"
    }
  }
}

resource "cloudflare_zero_trust_access_application" "this" {
  account_id                 = var.account_id
  name                       = var.name
  type                       = "self_hosted"
  domain                     = var.domain
  session_duration           = var.session_duration
  app_launcher_visible       = true
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "lax"
  policies = [{
    id         = cloudflare_zero_trust_access_policy.this.id
    precedence = 1
  }]
}

output "application_aud" {
  value       = cloudflare_zero_trust_access_application.this.aud
  description = "オリジン側で Cf-Access-Jwt-Assertion を検証するときの audience"
}
