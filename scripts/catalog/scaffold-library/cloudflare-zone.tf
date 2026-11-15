# Cloudflare ゾーン: ゾーン（任意で作成）+ 安全な既定設定（SSL Full (strict)・HTTPS 強制・TLS 1.2 以上・HSTS）+ DNS レコード
# 認証は環境変数 CLOUDFLARE_API_TOKEN（Zone 設定・DNS 編集の権限だけを持つトークン）。
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
  }
}

variable "account_id" { type = string }
variable "zone_name" {
  type        = string
  description = "example.com"
}
variable "create_zone" {
  type        = bool
  default     = true
  description = "既にゾーンがあるなら false（zone_name で参照する）"
}
variable "hsts_max_age" {
  type        = number
  default     = 15552000 # 180 日
  description = "HSTS の max-age。最初は短く（例: 300）して問題がないことを確かめてから伸ばす"
}
variable "records" {
  type = map(object({
    type    = string
    name    = string
    content = string
    proxied = optional(bool, true)
    ttl     = optional(number, 1) # 1 = 自動
    comment = optional(string)
  }))
  default     = {}
  description = "キー → DNS レコード（A / AAAA / CNAME / TXT / MX など）"
}

resource "cloudflare_zone" "this" {
  count   = var.create_zone ? 1 : 0
  account = { id = var.account_id }
  name    = var.zone_name
  type    = "full"
}

data "cloudflare_zone" "this" {
  count  = var.create_zone ? 0 : 1
  filter = { name = var.zone_name }
}

locals {
  zone_id = var.create_zone ? cloudflare_zone.this[0].id : data.cloudflare_zone.this[0].zone_id
  settings = {
    ssl                      = "strict" # オリジンの証明書も検証する（Flexible は使わない）
    always_use_https         = "on"
    min_tls_version          = "1.2"
    tls_1_3                  = "on"
    automatic_https_rewrites = "on"
    browser_check            = "on"
    opportunistic_encryption = "on"
  }
}

resource "cloudflare_zone_setting" "this" {
  for_each   = local.settings
  zone_id    = local.zone_id
  setting_id = each.key
  value      = each.value
}

resource "cloudflare_zone_setting" "hsts" {
  zone_id    = local.zone_id
  setting_id = "security_header"
  value = {
    strict_transport_security = {
      enabled            = true
      max_age            = var.hsts_max_age
      include_subdomains = true
      nosniff            = true
      preload            = false
    }
  }
}

resource "cloudflare_dns_record" "this" {
  for_each = var.records
  zone_id  = local.zone_id
  type     = each.value.type
  name     = each.value.name
  content  = each.value.content
  proxied  = contains(["A", "AAAA", "CNAME"], each.value.type) ? each.value.proxied : false
  ttl      = each.value.ttl
  comment  = each.value.comment
}

output "zone_id" { value = local.zone_id }
output "name_servers" {
  value       = var.create_zone ? cloudflare_zone.this[0].name_servers : null
  description = "レジストラでこのネームサーバーに切り替える"
}
