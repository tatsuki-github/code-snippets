# GCP Kubernetes: GKE Autopilot（限定公開ノード・承認済みネットワーク・リリースチャンネル・Workload Identity・削除保護）
terraform {
  required_version = ">= 1.6"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 7.0" }
  }
}

variable "project_id" { type = string }
variable "name" { type = string }
variable "region" {
  type    = string
  default = "asia-northeast1"
}
variable "network_self_link" { type = string }
variable "subnet_self_link" { type = string }
variable "pods_range_name" {
  type    = string
  default = "pods"
}
variable "services_range_name" {
  type    = string
  default = "services"
}
variable "master_authorized_cidrs" {
  type        = map(string)
  default     = {}
  description = "名前 → kubectl を使う場所の CIDR"
}
variable "release_channel" {
  type    = string
  default = "REGULAR"
}

resource "google_project_service" "container" {
  project            = var.project_id
  service            = "container.googleapis.com"
  disable_on_destroy = false
}

resource "google_container_cluster" "this" {
  project             = var.project_id
  name                = var.name
  location            = var.region
  enable_autopilot    = true
  network             = var.network_self_link
  subnetwork          = var.subnet_self_link
  deletion_protection = true
  release_channel { channel = var.release_channel }
  ip_allocation_policy {
    cluster_secondary_range_name  = var.pods_range_name
    services_secondary_range_name = var.services_range_name
  }
  private_cluster_config {
    enable_private_nodes    = true
    enable_private_endpoint = false
  }
  master_authorized_networks_config {
    dynamic "cidr_blocks" {
      for_each = var.master_authorized_cidrs
      content {
        display_name = cidr_blocks.key
        cidr_block   = cidr_blocks.value
      }
    }
  }
  maintenance_policy {
    recurring_window {
      start_time = "2026-01-04T18:00:00Z"
      end_time   = "2026-01-04T22:00:00Z"
      recurrence = "FREQ=WEEKLY;BYDAY=SU"
    }
  }
  depends_on = [google_project_service.container]
}

output "cluster_name" { value = google_container_cluster.this.name }
output "endpoint" { value = google_container_cluster.this.endpoint }
output "workload_pool" { value = "${var.project_id}.svc.id.goog" }
