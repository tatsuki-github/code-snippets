# Azure メッセージングとキャッシュ: Service Bus（キュー + デッドレター・トピック・ローカル認証なし）+ Azure Managed Redis（TLS・Entra ID 認証）
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "app_principal_ids" {
  type        = list(string)
  default     = []
  description = "送受信を許可するマネージド ID の principal_id"
}
variable "queue_names" {
  type    = list(string)
  default = ["jobs"]
}
variable "topic_names" {
  type    = list(string)
  default = ["events"]
}
variable "max_delivery_count" {
  type    = number
  default = 5
}
variable "redis_sku" {
  type    = string
  default = "Balanced_B1"
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals { tags = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags) }

resource "azurerm_servicebus_namespace" "this" {
  name                = "sb-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "Standard"
  local_auth_enabled  = false # 接続文字列（SAS）を使わずマネージド ID で
  minimum_tls_version = "1.2"
  tags                = local.tags
}

resource "azurerm_servicebus_queue" "this" {
  for_each                             = toset(var.queue_names)
  name                                 = each.value
  namespace_id                         = azurerm_servicebus_namespace.this.id
  max_delivery_count                   = var.max_delivery_count
  dead_lettering_on_message_expiration = true
  lock_duration                        = "PT1M"
  default_message_ttl                  = "P4D"
}

resource "azurerm_servicebus_topic" "this" {
  for_each     = toset(var.topic_names)
  name         = each.value
  namespace_id = azurerm_servicebus_namespace.this.id
}

resource "azurerm_role_assignment" "servicebus" {
  for_each             = toset(var.app_principal_ids)
  scope                = azurerm_servicebus_namespace.this.id
  role_definition_name = "Azure Service Bus Data Owner"
  principal_id         = each.value
}

# Azure Cache for Redis は廃止予定のため、後継の Azure Managed Redis を使う
resource "azurerm_managed_redis" "this" {
  name                = "redis-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku_name            = var.redis_sku
  default_database {
    access_keys_authentication_enabled = false
    client_protocol                    = "Encrypted"
  }
  tags = local.tags
}

output "servicebus_namespace_fqdn" { value = "${azurerm_servicebus_namespace.this.name}.servicebus.windows.net" }
output "redis_hostname" { value = azurerm_managed_redis.this.hostname }
output "redis_id" { value = azurerm_managed_redis.this.id }
