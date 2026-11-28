from mail_message import build_message

msg = build_message(
    subject="請求書のご送付",
    body="お世話になっております。請求書を添付します。",
    sender="billing@example.com",
    to=["taro@example.co.jp"],
    cc=["boss@example.co.jp"],
    html="<p>お世話になっております。<b>請求書</b>を添付します。</p>",
)
assert msg["Subject"] == "請求書のご送付"
print(msg.get_content_type())  # multipart/alternative
# send(msg, host="smtp.example.com", user="...", password="...")  # 実際の送信
