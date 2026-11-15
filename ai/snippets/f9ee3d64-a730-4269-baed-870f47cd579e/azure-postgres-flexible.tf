# Azure データベース: PostgreSQL Flexible Server（VNet 統合・公開アクセスなし・Entra ID 認証・ゾーン冗長 HA）+ Key Vault に管理者パスワード
# TLS は既定で必須（require_secure_transport=on）。Key Vault は RBAC・論理削除・消去保護つき。
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "vnet_id" { type = string }
variable "delegated_subnet_id" {
  type        = string
  description = "Microsoft.DBforPostgreSQL/flexibleServers を委任したサブネット"
}
variable "postgres_version" {
  type    = string
  default = "17"
}
variable "sku_name" {
  type    = string
  default = "GP_Standard_D2ds_v5"
}
variable "storage_mb" {
  type    = number
  default = 65536
}
variable "high_availability" {
  type    = bool
  default = true
}
variable "backup_retention_days" {
  type    = number
  default = 14
}
variable "entra_admin_object_id" {
  type        = string
  description = "管理者にする Entra ID のユーザー/グループのオブジェクト ID"
}
variable "entra_admin_name" { type = string }
variable "entra_admin_type" {
  type    = string
  default = "Group"
}
variable "tags" {
  type    = map(string)
  default = {}
}

data "azurerm_client_config" "current" {}

locals {
  tags    = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags)
  kv_name = substr(replace(lower("kv-${var.name}"), "/[^a-z0-9-]/", ""), 0, 24)
}

resource "azurerm_private_dns_zone" "this" {
  name                = "${var.name}.private.postgres.database.azure.com"
  resource_group_name = var.resource_group_name
  tags                = local.tags
}

resource "azurerm_private_dns_zone_virtual_network_link" "this" {
  name                  = "link-${var.name}"
  private_dns_zone_name = azurerm_private_dns_zone.this.name
  resource_group_name   = var.resource_group_name
  virtual_network_id    = var.vnet_id
}

resource "random_password" "admin" {
  length  = 40
  special = false
}

resource "azurerm_postgresql_flexible_server" "this" {
  name                          = "psql-${var.name}"
  resource_group_name           = var.resource_group_name
  location                      = var.location
  version                       = var.postgres_version
  sku_name                      = var.sku_name
  storage_mb                    = var.storage_mb
  auto_grow_enabled             = true
  delegated_subnet_id           = var.delegated_subnet_id
  private_dns_zone_id           = azurerm_private_dns_zone.this.id
  public_network_access_enabled = false
  administrator_login           = "pgadmin"
  administrator_password        = random_password.admin.result
  backup_retention_days         = var.backup_retention_days
  zone                          = "1"
  authentication {
    active_directory_auth_enabled = true
    password_auth_enabled         = true
    tenant_id                     = data.azurerm_client_config.current.tenant_id
  }
  dynamic "high_availability" {
    for_each = var.high_availability ? [1] : []
    content {
      mode                      = "ZoneRedundant"
      standby_availability_zone = "2"
    }
  }
  lifecycle { prevent_destroy = true }
  tags       = local.tags
  depends_on = [azurerm_private_dns_zone_virtual_network_link.this]
}

resource "azurerm_postgresql_flexible_server_active_directory_administrator" "this" {
  server_name         = azurerm_postgresql_flexible_server.this.name
  resource_group_name = var.resource_group_name
  tenant_id           = data.azurerm_client_config.current.tenant_id
  object_id           = var.entra_admin_object_id
  principal_name      = var.entra_admin_name
  principal_type      = var.entra_admin_type
}

resource "azurerm_postgresql_flexible_server_database" "app" {
  name      = "app"
  server_id = azurerm_postgresql_flexible_server.this.id
  charset   = "UTF8"
  collation = "en_US.utf8"
}

resource "azurerm_key_vault" "this" {
  name                       = local.kv_name
  resource_group_name        = var.resource_group_name
  location                   = var.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  purge_protection_enabled   = true
  soft_delete_retention_days = 30
  tags                       = local.tags
}

resource "azurerm_role_assignment" "deployer_secrets" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

resource "azurerm_key_vault_secret" "admin_password" {
  name         = "postgres-admin-password"
  value        = random_password.admin.result
  key_vault_id = azurerm_key_vault.this.id
  content_type = "password"
  depends_on   = [azurerm_role_assignment.deployer_secrets]
}

output "fqdn" { value = azurerm_postgresql_flexible_server.this.fqdn }
output "key_vault_id" { value = azurerm_key_vault.this.id }
output "admin_password_secret_id" { value = azurerm_key_vault_secret.admin_password.versionless_id }
