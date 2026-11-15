# Azure Kubernetes: AKS（Entra ID + Azure RBAC・ローカルアカウント無効・ワークロード ID・Azure CNI Overlay + Cilium・自動アップグレード・Container Insights）
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "subnet_id" { type = string }
variable "kubernetes_version" {
  type    = string
  default = null
}
variable "api_server_authorized_ip_ranges" {
  type        = list(string)
  default     = []
  description = "kubectl を使う場所の CIDR（空なら制限なし。本番は必ず絞る）"
}
variable "admin_group_object_ids" {
  type    = list(string)
  default = []
}
variable "node_vm_size" {
  type    = string
  default = "Standard_D4ds_v5"
}
variable "node_min" {
  type    = number
  default = 2
}
variable "node_max" {
  type    = number
  default = 6
}
variable "log_analytics_workspace_id" {
  type    = string
  default = null
}
variable "tags" {
  type    = map(string)
  default = {}
}

data "azurerm_client_config" "current" {}
locals { tags = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags) }

resource "azurerm_kubernetes_cluster" "this" {
  name                      = "aks-${var.name}"
  resource_group_name       = var.resource_group_name
  location                  = var.location
  dns_prefix                = var.name
  kubernetes_version        = var.kubernetes_version
  sku_tier                  = "Standard"
  automatic_upgrade_channel = "patch"
  node_os_upgrade_channel   = "NodeImage"
  local_account_disabled    = true
  oidc_issuer_enabled       = true
  workload_identity_enabled = true
  azure_policy_enabled      = true

  default_node_pool {
    name                         = "system"
    vm_size                      = var.node_vm_size
    vnet_subnet_id               = var.subnet_id
    zones                        = ["1", "2", "3"]
    auto_scaling_enabled         = true
    min_count                    = var.node_min
    max_count                    = var.node_max
    only_critical_addons_enabled = false
    upgrade_settings { max_surge = "33%" }
  }

  identity { type = "SystemAssigned" }

  azure_active_directory_role_based_access_control {
    azure_rbac_enabled     = true
    tenant_id              = data.azurerm_client_config.current.tenant_id
    admin_group_object_ids = var.admin_group_object_ids
  }

  network_profile {
    network_plugin      = "azure"
    network_plugin_mode = "overlay"
    network_data_plane  = "cilium"
    network_policy      = "cilium"
    outbound_type       = "loadBalancer"
  }

  dynamic "api_server_access_profile" {
    for_each = length(var.api_server_authorized_ip_ranges) > 0 ? [1] : []
    content { authorized_ip_ranges = var.api_server_authorized_ip_ranges }
  }

  dynamic "oms_agent" {
    for_each = var.log_analytics_workspace_id == null ? [] : [1]
    content {
      log_analytics_workspace_id      = var.log_analytics_workspace_id
      msi_auth_for_monitoring_enabled = true
    }
  }

  maintenance_window_auto_upgrade {
    frequency   = "Weekly"
    interval    = 1
    day_of_week = "Sunday"
    duration    = 4
    start_time  = "18:00"
    utc_offset  = "+00:00"
  }

  lifecycle { ignore_changes = [default_node_pool[0].node_count] }
  tags = local.tags
}

output "cluster_name" { value = azurerm_kubernetes_cluster.this.name }
output "oidc_issuer_url" {
  value       = azurerm_kubernetes_cluster.this.oidc_issuer_url
  description = "ワークロード ID のフェデレーション資格情報に使う"
}
output "kubelet_identity_object_id" { value = azurerm_kubernetes_cluster.this.kubelet_identity[0].object_id }
