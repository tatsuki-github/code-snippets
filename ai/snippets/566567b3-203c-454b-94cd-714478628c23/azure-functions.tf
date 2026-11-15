# Azure サーバーレス: Functions（Linux・Flex Consumption）+ Storage（キーなし・マネージド ID）+ Application Insights
# デプロイ用ストレージへの接続はマネージド ID（共有キーは無効）。HTTPS のみ・TLS 1.2 以上。
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "runtime_name" {
  type    = string
  default = "node"
}
variable "runtime_version" {
  type    = string
  default = "22"
}
variable "instance_memory_in_mb" {
  type    = number
  default = 2048
}
variable "maximum_instance_count" {
  type    = number
  default = 40
}
variable "app_settings" {
  type    = map(string)
  default = {}
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals {
  tags         = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags)
  storage_name = substr(replace(lower("st${var.name}fn"), "/[^a-z0-9]/", ""), 0, 24)
}

resource "azurerm_storage_account" "this" {
  name                            = local.storage_name
  resource_group_name             = var.resource_group_name
  location                        = var.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_2"
  https_traffic_only_enabled      = true
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = false
  tags                            = local.tags
}

resource "azurerm_storage_container" "deploy" {
  name                  = "deployments"
  storage_account_id    = azurerm_storage_account.this.id
  container_access_type = "private"
}

resource "azurerm_log_analytics_workspace" "this" {
  name                = "log-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.tags
}

resource "azurerm_application_insights" "this" {
  name                = "appi-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  workspace_id        = azurerm_log_analytics_workspace.this.id
  application_type    = "web"
  tags                = local.tags
}

resource "azurerm_user_assigned_identity" "fn" {
  name                = "id-${var.name}-fn"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = local.tags
}

resource "azurerm_role_assignment" "storage" {
  scope                = azurerm_storage_account.this.id
  role_definition_name = "Storage Blob Data Owner"
  principal_id         = azurerm_user_assigned_identity.fn.principal_id
}

resource "azurerm_service_plan" "this" {
  name                = "asp-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  os_type             = "Linux"
  sku_name            = "FC1"
  tags                = local.tags
}

resource "azurerm_function_app_flex_consumption" "this" {
  name                              = "func-${var.name}"
  resource_group_name               = var.resource_group_name
  location                          = var.location
  service_plan_id                   = azurerm_service_plan.this.id
  storage_container_type            = "blobContainer"
  storage_container_endpoint        = "${azurerm_storage_account.this.primary_blob_endpoint}${azurerm_storage_container.deploy.name}"
  storage_authentication_type       = "UserAssignedIdentity"
  storage_user_assigned_identity_id = azurerm_user_assigned_identity.fn.id
  runtime_name                      = var.runtime_name
  runtime_version                   = var.runtime_version
  instance_memory_in_mb             = var.instance_memory_in_mb
  maximum_instance_count            = var.maximum_instance_count
  https_only                        = true
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.fn.id]
  }
  site_config {
    minimum_tls_version                    = "1.2"
    application_insights_connection_string = azurerm_application_insights.this.connection_string
  }
  app_settings = merge(var.app_settings, { AZURE_CLIENT_ID = azurerm_user_assigned_identity.fn.client_id })
  tags         = local.tags
  depends_on   = [azurerm_role_assignment.storage]
}

output "function_app_name" { value = azurerm_function_app_flex_consumption.this.name }
output "default_hostname" { value = azurerm_function_app_flex_consumption.this.default_hostname }
output "identity_principal_id" { value = azurerm_user_assigned_identity.fn.principal_id }
