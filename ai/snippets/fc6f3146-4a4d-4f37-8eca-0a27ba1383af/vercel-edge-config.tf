# Vercel Edge Config: 機能フラグ・リダイレクト表・メンテナンス切り替えを、再デプロイなしで即時に配る
# 接続文字列は sensitive な環境変数 EDGE_CONFIG としてプロジェクトに入れる（@vercel/edge-config が読む）。
terraform {
  required_version = ">= 1.6"
  required_providers {
    vercel = { source = "vercel/vercel", version = ">= 5.4, < 6.0" }
  }
}

variable "name" { type = string }
variable "project_id" { type = string }
variable "items" {
  type        = map(any)
  default     = { maintenance = false }
  description = "キー → JSON 値（真偽値・文字列・配列・オブジェクト）"
}

resource "vercel_edge_config" "this" {
  name = var.name
}

resource "vercel_edge_config_item" "this" {
  for_each       = var.items
  edge_config_id = vercel_edge_config.this.id
  key            = each.key
  value_json     = each.value
}

resource "vercel_edge_config_token" "this" {
  edge_config_id = vercel_edge_config.this.id
  label          = "${var.name}-runtime"
}

resource "vercel_project_environment_variable" "this" {
  project_id = var.project_id
  key        = "EDGE_CONFIG"
  value      = vercel_edge_config_token.this.connection_string
  target     = ["production", "preview"]
  sensitive  = true
}

output "edge_config_id" { value = vercel_edge_config.this.id }
