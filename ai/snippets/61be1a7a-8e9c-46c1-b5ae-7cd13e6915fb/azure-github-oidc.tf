# Azure × GitHub Actions: ユーザー割り当てマネージド ID + フェデレーション資格情報（シークレットなしでデプロイ）
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "github_repository" {
  type        = string
  description = "owner/repo"
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "owner/repo の形で指定する。"
  }
}
variable "subjects" {
  type        = map(string)
  default     = { main = "ref:refs/heads/main" }
  description = "名前 → sub の repo:owner/repo: 以降（ref:refs/heads/main・environment:production・pull_request など）"
}
variable "role_assignments" {
  type        = map(object({ scope = string, role = string }))
  default     = {}
  description = "例: { rg = { scope = <リソースグループ ID>, role = \"Contributor\" } }"
}
variable "tags" {
  type    = map(string)
  default = {}
}

data "azurerm_client_config" "current" {}

resource "azurerm_user_assigned_identity" "this" {
  name                = "id-${var.name}-github"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = var.tags
}

resource "azurerm_federated_identity_credential" "this" {
  for_each            = var.subjects
  name                      = "github-${each.key}"
  user_assigned_identity_id = azurerm_user_assigned_identity.this.id
  issuer                    = "https://token.actions.githubusercontent.com"
  audience                  = ["api://AzureADTokenExchange"]
  subject                   = "repo:${var.github_repository}:${each.value}"
}

resource "azurerm_role_assignment" "this" {
  for_each             = var.role_assignments
  scope                = each.value.scope
  role_definition_name = each.value.role
  principal_id         = azurerm_user_assigned_identity.this.principal_id
}

output "client_id" {
  value       = azurerm_user_assigned_identity.this.client_id
  description = "azure/login の client-id"
}
output "tenant_id" { value = data.azurerm_client_config.current.tenant_id }
output "subscription_id" { value = data.azurerm_client_config.current.subscription_id }
