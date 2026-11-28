# Azure App Service（Linux）+ Node.js 22 LTS の Web アプリ（本番 + staging スロット）
# システム割り当てマネージド ID・HTTPS のみ・TLS 1.2 以上・FTP / 基本認証の無効化・Always On・正常性チェック。
# 秘密はアプリ設定に直接書かず Key Vault 参照（@Microsoft.KeyVault(...)）。MI に Key Vault Secrets User を付与する。
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "sku_name" {
  type    = string
  default = "P0v3" # スロットと Always On には S1 以上
}
variable "worker_count" {
  type    = number
  default = 2 # 正常性チェックで不健全なインスタンスを入れ替えるには 2 以上
}
variable "app_command_line" {
  type    = string
  default = "node dist/server.js"
}
variable "health_check_path" {
  type    = string
  default = "/healthz"
}
variable "key_vault_id" {
  type        = string
  description = "既存の Key Vault（RBAC モード）のリソース ID"
}
variable "key_vault_name" { type = string }
variable "key_vault_secret_settings" {
  type        = map(string)
  default     = {}
  description = "アプリ設定名 → Key Vault のシークレット名（値ではない）"
}
variable "app_settings" {
  type    = map(string)
  default = {}
}
variable "sticky_setting_names" {
  type    = list(string)
  default = []
}
variable "run_from_package" {
  type    = bool
  default = true
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals {
  tags = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags)
  app_settings = merge(
    {
      SCM_DO_BUILD_DURING_DEPLOYMENT      = "false" # ビルド済みの Zip（node_modules 込み）をデプロイする
      NODE_ENV                            = "production"
      WEBSITE_HEALTHCHECK_MAXPINGFAILURES = "5"
    },
    var.run_from_package ? { WEBSITE_RUN_FROM_PACKAGE = "1" } : {},
    var.app_settings,
    { for k, secret in var.key_vault_secret_settings : k => "@Microsoft.KeyVault(VaultName=${var.key_vault_name};SecretName=${secret})" },
  )
}

resource "azurerm_service_plan" "this" {
  name                = "asp-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  os_type             = "Linux"
  sku_name            = var.sku_name
  worker_count        = var.worker_count
  tags                = local.tags
}

resource "azurerm_linux_web_app" "this" {
  name                                           = "app-${var.name}"
  resource_group_name                            = var.resource_group_name
  location                                       = var.location
  service_plan_id                                = azurerm_service_plan.this.id
  https_only                                     = true
  client_affinity_enabled                        = false
  ftp_publish_basic_authentication_enabled       = false
  webdeploy_publish_basic_authentication_enabled = false
  app_settings                                   = local.app_settings

  identity {
    type = "SystemAssigned"
  }

  site_config {
    always_on                         = true
    minimum_tls_version               = "1.2"
    scm_minimum_tls_version           = "1.2"
    ftps_state                        = "Disabled"
    http2_enabled                     = true
    health_check_path                 = var.health_check_path
    health_check_eviction_time_in_min = 5
    app_command_line                  = var.app_command_line
    application_stack {
      node_version = "22-lts"
    }
  }

  sticky_settings {
    app_setting_names = var.sticky_setting_names
  }

  tags = local.tags
}

# staging スロット: ここへデプロイ → /healthz を確認 → スワップ
resource "azurerm_linux_web_app_slot" "staging" {
  name                                           = "staging"
  app_service_id                                 = azurerm_linux_web_app.this.id
  https_only                                     = true
  client_affinity_enabled                        = false
  ftp_publish_basic_authentication_enabled       = false
  webdeploy_publish_basic_authentication_enabled = false
  app_settings                                   = local.app_settings

  identity {
    type = "SystemAssigned" # スロットは別の ID。Key Vault のロールも別に付ける
  }

  site_config {
    always_on                         = true
    minimum_tls_version               = "1.2"
    scm_minimum_tls_version           = "1.2"
    ftps_state                        = "Disabled"
    http2_enabled                     = true
    health_check_path                 = var.health_check_path
    health_check_eviction_time_in_min = 5
    app_command_line                  = var.app_command_line
    application_stack {
      node_version = "22-lts"
    }
  }

  tags = local.tags
}

resource "azurerm_role_assignment" "kv_app" {
  scope                = var.key_vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_linux_web_app.this.identity[0].principal_id
  principal_type       = "ServicePrincipal"
}

resource "azurerm_role_assignment" "kv_staging" {
  scope                = var.key_vault_id
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_linux_web_app_slot.staging.identity[0].principal_id
  principal_type       = "ServicePrincipal"
}

output "app_name" { value = azurerm_linux_web_app.this.name }
output "default_hostname" { value = azurerm_linux_web_app.this.default_hostname }
output "staging_hostname" { value = azurerm_linux_web_app_slot.staging.default_hostname }
output "principal_id" { value = azurerm_linux_web_app.this.identity[0].principal_id }
output "staging_principal_id" { value = azurerm_linux_web_app_slot.staging.identity[0].principal_id }
