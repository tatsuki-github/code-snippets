# AWS × GitHub Actions: OIDC でアクセスキーなしにデプロイする（リポジトリとブランチ/環境で信頼を絞る）
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
  }
}

variable "role_name" { type = string }
variable "github_repository" {
  type        = string
  description = "owner/repo"
  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$", var.github_repository))
    error_message = "owner/repo の形で指定する（ワイルドカード不可）。"
  }
}
variable "allowed_subjects" {
  type        = list(string)
  default     = ["ref:refs/heads/main"]
  description = "sub の repo:owner/repo: 以降。例: ref:refs/heads/main / environment:production"
}
variable "policy_arns" {
  type    = list(string)
  default = []
}
variable "create_provider" {
  type        = bool
  default     = true
  description = "アカウントに OIDC プロバイダーが既にあれば false"
}
variable "tags" {
  type    = map(string)
  default = {}
}

data "aws_caller_identity" "current" {}

resource "aws_iam_openid_connect_provider" "github" {
  count          = var.create_provider ? 1 : 0
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
  tags           = var.tags
}

locals {
  provider_arn = var.create_provider ? aws_iam_openid_connect_provider.github[0].arn : "arn:aws:iam::${data.aws_caller_identity.current.account_id}:oidc-provider/token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [local.provider_arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [for s in var.allowed_subjects : "repo:${var.github_repository}:${s}"]
    }
  }
}

resource "aws_iam_role" "this" {
  name                 = var.role_name
  assume_role_policy   = data.aws_iam_policy_document.trust.json
  max_session_duration = 3600
  tags                 = var.tags
}

resource "aws_iam_role_policy_attachment" "this" {
  for_each   = toset(var.policy_arns)
  role       = aws_iam_role.this.name
  policy_arn = each.value
}

output "role_arn" {
  value       = aws_iam_role.this.arn
  description = "aws-actions/configure-aws-credentials の role-to-assume に指定"
}
