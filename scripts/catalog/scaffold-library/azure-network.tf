# Azure ネットワーク基盤: VNet・用途別サブネット・NSG（受信は既定で拒否）・NAT Gateway（固定の送信元 IP）
# サブネット: app（Container Apps などの委任用）・data（DB の委任用）・private-endpoints・aks。
terraform {
  required_version = ">= 1.6"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = ">= 4.65, < 5.0" }
  }
}

variable "name" { type = string }
variable "resource_group_name" { type = string }
variable "location" { type = string }
variable "address_space" {
  type    = string
  default = "10.10.0.0/16"
}
variable "tags" {
  type    = map(string)
  default = {}
}

locals {
  tags = merge({ ManagedBy = "terraform", Stack = var.name }, var.tags)
  subnets = {
    app               = { cidr = cidrsubnet(var.address_space, 7, 0), delegation = "Microsoft.App/environments" } # /23
    data              = { cidr = cidrsubnet(var.address_space, 8, 2), delegation = "Microsoft.DBforPostgreSQL/flexibleServers" }
    private-endpoints = { cidr = cidrsubnet(var.address_space, 8, 3), delegation = null }
    aks               = { cidr = cidrsubnet(var.address_space, 4, 1), delegation = null } # /20
  }
}

resource "azurerm_virtual_network" "this" {
  name                = "vnet-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  address_space       = [var.address_space]
  tags                = local.tags
}

resource "azurerm_subnet" "this" {
  for_each                          = local.subnets
  name                              = "snet-${each.key}"
  resource_group_name               = var.resource_group_name
  virtual_network_name              = azurerm_virtual_network.this.name
  address_prefixes                  = [each.value.cidr]
  default_outbound_access_enabled   = false
  private_endpoint_network_policies = each.key == "private-endpoints" ? "Enabled" : "Disabled"
  dynamic "delegation" {
    for_each = each.value.delegation == null ? [] : [each.value.delegation]
    content {
      name = "delegation"
      service_delegation { name = delegation.value }
    }
  }
}

# 受信は VNet 内と Azure Load Balancer のみ（Azure の既定ルール）。インターネットからの受信は明示的に拒否。
resource "azurerm_network_security_group" "this" {
  for_each            = local.subnets
  name                = "nsg-${var.name}-${each.key}"
  resource_group_name = var.resource_group_name
  location            = var.location
  security_rule {
    name                       = "DenyInternetInbound"
    priority                   = 4000
    direction                  = "Inbound"
    access                     = "Deny"
    protocol                   = "*"
    source_port_range          = "*"
    destination_port_range     = "*"
    source_address_prefix      = "Internet"
    destination_address_prefix = "*"
  }
  tags = local.tags
}

resource "azurerm_subnet_network_security_group_association" "this" {
  for_each                  = { for k, v in local.subnets : k => v if k != "app" } # Container Apps の環境は自前で管理する
  subnet_id                 = azurerm_subnet.this[each.key].id
  network_security_group_id = azurerm_network_security_group.this[each.key].id
}

resource "azurerm_public_ip" "nat" {
  name                = "pip-${var.name}-nat"
  resource_group_name = var.resource_group_name
  location            = var.location
  allocation_method   = "Static"
  sku                 = "Standard"
  zones               = ["1", "2", "3"]
  tags                = local.tags
}

resource "azurerm_nat_gateway" "this" {
  name                = "ng-${var.name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku_name            = "Standard"
  tags                = local.tags
}

resource "azurerm_nat_gateway_public_ip_association" "this" {
  nat_gateway_id       = azurerm_nat_gateway.this.id
  public_ip_address_id = azurerm_public_ip.nat.id
}

resource "azurerm_subnet_nat_gateway_association" "this" {
  for_each       = toset(["app", "aks"])
  subnet_id      = azurerm_subnet.this[each.key].id
  nat_gateway_id = azurerm_nat_gateway.this.id
}

output "vnet_id" { value = azurerm_virtual_network.this.id }
output "subnet_ids" { value = { for k, s in azurerm_subnet.this : k => s.id } }
output "nat_public_ip" { value = azurerm_public_ip.nat.ip_address }
