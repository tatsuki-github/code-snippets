from detect_encoding import decode_japanese, detect_encoding

text = "請求書一覧：山田商店"
for enc in ("utf-8", "cp932", "euc_jp", "utf-16"):
    data = text.encode(enc)
    print(enc, "->", detect_encoding(data), decode_japanese(data) == text)
