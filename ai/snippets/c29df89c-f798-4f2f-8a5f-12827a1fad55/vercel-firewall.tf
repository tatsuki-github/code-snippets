# Vercel ファイアウォール: レート制限（API・ログイン）・怪しいパスの遮断・IP の遮断・ボット対策・OWASP（任意）
# マネージドルール（OWASP・ボット対策）が使えるかはプランによる。まず action = "log" で様子を見てから deny にする。
terraform {
  required_version = ">= 1.6"
  required_providers {
    vercel = { source = "vercel/vercel", version = ">= 5.4, < 6.0" }
  }
}

variable "project_id" { type = string }
variable "rate_limit_path_prefixes" {
  type    = list(string)
  default = ["/api", "/login"]
}
variable "rate_limit" {
  type    = number
  default = 100
}
variable "rate_limit_window_seconds" {
  type    = number
  default = 60
}
variable "blocked_ips" {
  type    = list(string)
  default = []
}
variable "enable_owasp" {
  type        = bool
  default     = false
  description = "OWASP のマネージドルール（プランによっては使えない）"
}
variable "owasp_action" {
  type    = string
  default = "log"
}

resource "vercel_firewall_config" "this" {
  project_id = var.project_id
  enabled    = true

  rules {
    rule {
      name        = "Block exploit probes"
      description = "dotfiles and common CMS probes"
      condition_group = [
        { conditions = [{ type = "path", op = "pre", value = "/.env" }] },
        { conditions = [{ type = "path", op = "pre", value = "/.git" }] },
        { conditions = [{ type = "path", op = "pre", value = "/wp-admin" }] },
        { conditions = [{ type = "path", op = "eq", value = "/xmlrpc.php" }] },
      ]
      action = { action = "deny" }
    }

    dynamic "rule" {
      for_each = var.rate_limit_path_prefixes
      content {
        name        = "Rate limit ${rule.value}"
        description = "per IP"
        condition_group = [{ conditions = [{ type = "path", op = "pre", value = rule.value }] }]
        action = {
          action = "rate_limit"
          rate_limit = {
            limit  = var.rate_limit
            window = var.rate_limit_window_seconds
            keys   = ["ip"]
            algo   = "fixed_window"
            action = "deny"
          }
          action_duration = "5m"
        }
      }
    }
  }

  dynamic "ip_rules" {
    for_each = length(var.blocked_ips) > 0 ? [1] : []
    content {
      dynamic "rule" {
        for_each = var.blocked_ips
        content {
          action   = "deny"
          ip       = rule.value
          hostname = "*"
        }
      }
    }
  }

  dynamic "managed_rulesets" {
    for_each = var.enable_owasp ? [1] : []
    content {
      owasp {
        xss  = { action = var.owasp_action }
        sqli = { action = var.owasp_action }
        rce  = { action = var.owasp_action }
        lfi  = { action = var.owasp_action }
        rfi  = { action = var.owasp_action }
        gen  = { action = var.owasp_action }
      }
    }
  }
}
