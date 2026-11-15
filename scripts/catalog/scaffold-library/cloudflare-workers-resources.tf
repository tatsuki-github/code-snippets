# Cloudflare Workers の周辺リソース: KV・R2・D1・Queues（デッドレター）+ Worker の独自ドメイン
# Worker 本体は wrangler でデプロイし、ここで作ったリソースの ID を wrangler.toml / wrangler.jsonc のバインディングに書く。
terraform {
  required_version = ">= 1.6"
  required_providers {
    cloudflare = { source = "cloudflare/cloudflare", version = ">= 5.14, < 6.0" }
  }
}

variable "account_id" { type = string }
variable "name" { type = string }
variable "kv_namespaces" {
  type    = list(string)
  default = ["cache"]
}
variable "r2_buckets" {
  type    = list(string)
  default = ["uploads"]
}
variable "r2_location" {
  type        = string
  default     = "apac"
  description = "apac / weur / eeur / wnam / enam / oc"
}
variable "d1_databases" {
  type    = list(string)
  default = ["main"]
}
variable "queues" {
  type    = list(string)
  default = ["jobs"]
}
variable "custom_domain" {
  type = object({
    hostname    = string
    zone_id     = string
    worker_name = string
  })
  default     = null
  description = "Worker に割り当てる独自ドメイン（Worker を先に wrangler でデプロイしておく）"
}

resource "cloudflare_workers_kv_namespace" "this" {
  for_each   = toset(var.kv_namespaces)
  account_id = var.account_id
  title      = "${var.name}-${each.value}"
}

resource "cloudflare_r2_bucket" "this" {
  for_each   = toset(var.r2_buckets)
  account_id = var.account_id
  name       = "${var.name}-${each.value}"
  location   = var.r2_location
}

resource "cloudflare_d1_database" "this" {
  for_each   = toset(var.d1_databases)
  account_id = var.account_id
  name       = "${var.name}-${each.value}"
}

resource "cloudflare_queue" "this" {
  for_each   = toset(var.queues)
  account_id = var.account_id
  queue_name = "${var.name}-${each.value}"
}

# 失敗を繰り返したメッセージの退避先（consumer の dead_letter_queue に指定する）
resource "cloudflare_queue" "dlq" {
  for_each   = toset(var.queues)
  account_id = var.account_id
  queue_name = "${var.name}-${each.value}-dlq"
}

resource "cloudflare_workers_custom_domain" "this" {
  count      = var.custom_domain == null ? 0 : 1
  account_id = var.account_id
  hostname   = var.custom_domain.hostname
  zone_id    = var.custom_domain.zone_id
  service    = var.custom_domain.worker_name
}

output "kv_namespace_ids" { value = { for k, v in cloudflare_workers_kv_namespace.this : k => v.id } }
output "r2_bucket_names" { value = { for k, v in cloudflare_r2_bucket.this : k => v.name } }
output "d1_database_ids" { value = { for k, v in cloudflare_d1_database.this : k => v.uuid } }
output "queue_names" { value = { for k, v in cloudflare_queue.this : k => v.queue_name } }
output "dead_letter_queue_names" { value = { for k, v in cloudflare_queue.dlq : k => v.queue_name } }
