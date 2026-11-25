# cloud-init.yaml の使い方

```bash
cloud-init schema --config-file cloud-init.yaml   # 書き方の確認（cloud-init の入った Ubuntu で）

# 例: AWS
aws ec2 run-instances --image-id ami-xxxxxxxx --instance-type t3.small \
  --user-data file://cloud-init.yaml --key-name none ...

# 起動後の確認
ssh deploy@<IP> 'cloud-init status --long; sudo ufw status; sudo fail2ban-client status sshd'
```

- 最初の行の `#cloud-config` は必須（無いとシェルスクリプトとして扱われる）
- SSH の受け付けをクラウドのファイアウォール（セキュリティグループ）でも自分の IP に絞る。ufw だけに頼らない
- Cloudflare Tunnel（cloudflare-tunnel.tf）で公開するなら、80 / 443 も開けなくてよい（ufw の allow を消す）
- 1 回目の起動でしか動かない。変えた設定を既存のサーバーに反映するには Ansible などを使うか、作り直す
