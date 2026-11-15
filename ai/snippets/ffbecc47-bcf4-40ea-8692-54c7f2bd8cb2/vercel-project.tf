# Vercel プロジェクト: Git 連携・プレビューの保護（Vercel 認証）・フォーク PR の承認・環境変数（秘密は sensitive）・独自ドメイン（www→apex のリダイレクト）
# 認証は環境変数 VERCEL_API_TOKEN。チームのプロジェクトは provider "vercel" { team = "..." } で指定する。
terraform {
  required_version = ">= 1.6"
  required_providers {
    vercel = { source = "vercel/vercel", version = ">= 5.4, < 6.0" }
  }
}

variable "name" { type = string }
variable "framework" {
  type    = string
  default = "nextjs"
}
variable "github_repository" {
  type        = string
  default     = null
  description = "owner/repo（事前に Vercel の GitHub アプリをリポジトリに入れておく）"
}
variable "root_directory" {
  type    = string
  default = null
}
variable "node_version" {
  type    = string
  default = "22.x"
}
variable "env" {
  type        = map(string)
  default     = {}
  description = "秘密でない環境変数（production と preview）"
}
variable "secrets" {
  type        = map(string)
  default     = {}
  sensitive   = true
  description = "秘密の環境変数（sensitive = true で、後から画面で値を読めない）"
}
variable "domain" {
  type        = string
  default     = null
  description = "apex（example.com）。www.example.com は apex へリダイレクト"
}

resource "vercel_project" "this" {
  name           = var.name
  framework      = var.framework
  root_directory = var.root_directory
  node_version   = var.node_version
  git_repository = var.github_repository == null ? null : {
    type = "github"
    repo = var.github_repository
  }
  vercel_authentication = {
    deployment_type = "standard_protection_new" # プレビューはチームのメンバーだけが見られる
  }
  git_fork_protection  = true # フォークからの PR は承認されるまでデプロイしない（秘密の環境変数を守る）
  protected_sourcemaps = true
}

resource "vercel_project_environment_variables" "this" {
  count      = length(var.env) + length(var.secrets) > 0 ? 1 : 0
  project_id = vercel_project.this.id
  variables = concat(
    [for k, v in var.env : { key = k, value = v, target = ["production", "preview"], sensitive = false }],
    [for k, v in var.secrets : { key = k, value = v, target = ["production", "preview"], sensitive = true }],
  )
}

resource "vercel_project_domain" "apex" {
  count      = var.domain == null ? 0 : 1
  project_id = vercel_project.this.id
  domain     = var.domain
}

resource "vercel_project_domain" "www" {
  count                = var.domain == null ? 0 : 1
  project_id           = vercel_project.this.id
  domain               = "www.${var.domain}"
  redirect             = vercel_project_domain.apex[0].domain
  redirect_status_code = 308
}

output "project_id" { value = vercel_project.this.id }
