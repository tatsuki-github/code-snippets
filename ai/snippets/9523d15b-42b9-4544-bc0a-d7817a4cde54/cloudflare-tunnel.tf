# Cloudflare Tunnel: 受信ポートを開けずにサーバー/社内サービスを公開する（cloudflared が外向きに接続）
# 設定はダッシュボード管理（config_src = cloudflare）。サーバーでは出力の token で cloudflared を起動するだけ。
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
    random = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "account_id" { type = string }
variable "zone_id" { type = string }
variable "name" { type = string }
variable "ingress" {
  type = map(object({
    hostname = string
    service  = string # 例: http://localhost:3000
  }))
  description = "キー → 公開するホスト名とサーバー内のサービス"
}

resource "random_id" "secret" { byte_length = 32 }

resource "cloudflare_zero_trust_tunnel_cloudflared" "this" {
  account_id    = var.account_id
  name          = var.name
  config_src    = "cloudflare"
  tunnel_secret = random_id.secret.b64_std
}

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "this" {
  account_id = var.account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.this.id
  config = {
    ingress = concat(
      [for k, v in var.ingress : { hostname = v.hostname, service = v.service }],
      [{ service = "http_status:404" }], # どれにも当たらないものは 404
    )
  }
}

resource "cloudflare_dns_record" "this" {
  for_each = var.ingress
  zone_id  = var.zone_id
  type     = "CNAME"
  name     = each.value.hostname
  content  = "${cloudflare_zero_trust_tunnel_cloudflared.this.id}.cfargotunnel.com"
  proxied  = true
  ttl      = 1
}

data "cloudflare_zero_trust_tunnel_cloudflared_token" "this" {
  account_id = var.account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.this.id
}

output "tunnel_id" { value = cloudflare_zero_trust_tunnel_cloudflared.this.id }
output "tunnel_token" {
  value       = data.cloudflare_zero_trust_tunnel_cloudflared_token.this.token
  sensitive   = true
  description = "サーバーで: cloudflared tunnel run --token <token>（systemd などで常駐）"
}
