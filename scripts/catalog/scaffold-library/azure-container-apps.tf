# Azure コンテナ実行: ACR（管理者ユーザー無効）+ Container Apps（マネージド ID で pull・HTTPS のみ・自動スケール・ヘルスチェック）+ Log Analytics
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "infrastructure_subnet_id" {
  type        = string
  default     = null
  description = "VNet に統合するなら Microsoft.App/environments を委任した /23 以上のサブネット"
}
variable "image_tag" {
  type    = string
  default = "latest"
}
variable "target_port" {
  type    = number
  default = 8080
}
variable "health_path" {
  type    = string
  default = "/healthz"
}
variable "cpu" {
  type    = number
  default = 0.5
}
variable "memory" {
  type    = string
  default = "1Gi"
}
variable "min_replicas" {
  type    = number
  default = 1
}
variable "max_replicas" {
  type    = number
  default = 5
}
variable "environment" {
  type    = map(string)
  default = {}
}
variable "external" {
  type    = bool
  default = true
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals {
  tags     = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags)
  acr_name = substr(replace(lower("acr${var.name}"), "/[^a-z0-9]/", ""), 0, 50)
}

resource "azurerm_log_analytics_workspace" "this" {
  name                = "log-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "PerGB2018"
  retention_in_days   = 30
  tags                = local.tags
}

resource "azurerm_container_registry" "this" {
  name                = local.acr_name
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "Standard"
  admin_enabled       = false
  tags                = local.tags
}

resource "azurerm_user_assigned_identity" "app" {
  name                = "id-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = local.tags
}

resource "azurerm_role_assignment" "acr_pull" {
  scope                = azurerm_container_registry.this.id
  role_definition_name = "AcrPull"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}

resource "azurerm_container_app_environment" "this" {
  name                       = "cae-${var.name}"
  resource_group_name        = var.resource_group_name
  location                   = var.location
  log_analytics_workspace_id = azurerm_log_analytics_workspace.this.id
  infrastructure_subnet_id   = var.infrastructure_subnet_id
  tags                       = local.tags
}

resource "azurerm_container_app" "this" {
  name                         = "ca-${var.name}"
  resource_group_name          = var.resource_group_name
  container_app_environment_id = azurerm_container_app_environment.this.id
  revision_mode                = "Single"
  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.app.id]
  }
  registry {
    server   = azurerm_container_registry.this.login_server
    identity = azurerm_user_assigned_identity.app.id
  }
  ingress {
    external_enabled           = var.external
    target_port                = var.target_port
    allow_insecure_connections = false
    traffic_weight {
      latest_revision = true
      percentage      = 100
    }
  }
  template {
    min_replicas = var.min_replicas
    max_replicas = var.max_replicas
    container {
      name   = "app"
      image  = "${azurerm_container_registry.this.login_server}/${var.name}:${var.image_tag}"
      cpu    = var.cpu
      memory = var.memory
      dynamic "env" {
        for_each = var.environment
        content {
          name  = env.key
          value = env.value
        }
      }
      env {
        name  = "AZURE_CLIENT_ID" # DefaultAzureCredential がこの ID を使う
        value = azurerm_user_assigned_identity.app.client_id
      }
      liveness_probe {
        transport = "HTTP"
        port      = var.target_port
        path      = var.health_path
      }
      readiness_probe {
        transport = "HTTP"
        port      = var.target_port
        path      = var.health_path
      }
    }
    http_scale_rule {
      name                = "http"
      concurrent_requests = "50"
    }
  }
  tags       = local.tags
  depends_on = [azurerm_role_assignment.acr_pull]
}

output "acr_login_server" { value = azurerm_container_registry.this.login_server }
output "app_fqdn" { value = azurerm_container_app.this.ingress[0].fqdn }
output "identity_principal_id" {
  value       = azurerm_user_assigned_identity.app.principal_id
  description = "Key Vault・Storage などへのロール割り当てに使う"
}
output "log_analytics_workspace_id" { value = azurerm_log_analytics_workspace.this.id }
