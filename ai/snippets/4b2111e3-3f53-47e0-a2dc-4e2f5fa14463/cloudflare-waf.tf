# Cloudflare WAF: カスタムルール（管理画面の国・IP 制限、怪しいパスの遮断）+ レート制限（ログイン・API）
# 無料プランでもカスタムルール 5 件・レート制限 1 件まで使える（上限はプランで異なる）。
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
  }
}

variable "zone_id" { type = string }
variable "admin_path_prefix" {
  type    = string
  default = "/admin"
}
variable "admin_allowed_ips" {
  type        = list(string)
  default     = []
  description = "管理画面に入れる IP / CIDR。空なら管理画面の制限ルールを作らない"
}
variable "blocked_countries" {
  type        = list(string)
  default     = []
  description = "ISO 3166-1 alpha-2（例: [\"XX\"]）。空ならルールを作らない"
}
variable "rate_limit_paths" {
  type        = list(string)
  default     = ["/api/", "/login"]
  description = "このパスで始まるリクエストを IP ごとに数える"
}
variable "rate_limit_requests" {
  type    = number
  default = 100
}
variable "rate_limit_period" {
  type        = number
  default     = 60
  description = "秒（無料プランは 10 のみ）"
}

locals {
  q             = "\""
  admin_rule    = length(var.admin_allowed_ips) == 0 ? [] : [{ ref = "admin_ip_allowlist", description = "Block admin except allowed IPs", action = "block", enabled = true, expression = "(starts_with(http.request.uri.path, ${local.q}${var.admin_path_prefix}${local.q}) and not ip.src in {${join(" ", var.admin_allowed_ips)}})" }]
  country_rule  = length(var.blocked_countries) == 0 ? [] : [{ ref = "blocked_countries", description = "Block countries", action = "block", enabled = true, expression = "(ip.src.country in {${join(" ", [for c in var.blocked_countries : "${local.q}${c}${local.q}"])}})" }]
  scanner_rule  = [{ ref = "block_scanners", description = "Block common exploit probes", action = "block", enabled = true, expression = "(http.request.uri.path contains \"/.env\" or http.request.uri.path contains \"/.git/\" or http.request.uri.path contains \"/wp-login.php\" or http.request.uri.path contains \"/xmlrpc.php\")" }]
  rl_expression = join(" or ", [for p in var.rate_limit_paths : "starts_with(http.request.uri.path, ${local.q}${p}${local.q})"])
}

resource "cloudflare_ruleset" "custom" {
  zone_id     = var.zone_id
  name        = "custom firewall rules"
  description = "Managed by Terraform"
  kind        = "zone"
  phase       = "http_request_firewall_custom"
  rules       = concat(local.admin_rule, local.country_rule, local.scanner_rule)
}

resource "cloudflare_ruleset" "rate_limit" {
  zone_id     = var.zone_id
  name        = "rate limits"
  description = "Managed by Terraform"
  kind        = "zone"
  phase       = "http_ratelimit"
  rules = [{
    ref         = "rate_limit_sensitive_paths"
    description = "Rate limit login and API per IP"
    action      = "block"
    enabled     = true
    expression  = "(${local.rl_expression})"
    ratelimit = {
      characteristics     = ["ip.src", "cf.colo.id"]
      period              = var.rate_limit_period
      requests_per_period = var.rate_limit_requests
      mitigation_timeout  = var.rate_limit_period
    }
  }]
}

output "custom_ruleset_id" { value = cloudflare_ruleset.custom.id }
output "rate_limit_ruleset_id" { value = cloudflare_ruleset.rate_limit.id }
