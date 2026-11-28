"""メールの組み立てと送信（日本語の件名・本文・添付・ヘッダーインジェクションの拒否）。標準ライブラリのみ。"""
from __future__ import annotations

import mimetypes
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formatdate, make_msgid
from pathlib import Path


def _clean(value: str, name: str) -> str:
    if "\r" in value or "\n" in value:
        raise ValueError(f"{name} に改行は使えません（ヘッダーインジェクションの疑い）")
    return value


def build_message(
    *,
    subject: str,
    body: str,
    sender: str,
    to: list[str],
    cc: list[str] | None = None,
    bcc: list[str] | None = None,
    reply_to: str | None = None,
    html: str | None = None,
    attachments: list[str | Path] | None = None,
) -> EmailMessage:
    """EmailMessage を作る。件名・宛先に改行が入っていたら拒否。html を渡すと multipart/alternative にする。

    bcc はヘッダーに載せない（send_message が宛先として扱う）。ファイル名の日本語は RFC 2231 で入る。
    """
    if not to:
        raise ValueError("to が空です")
    msg = EmailMessage()
    msg["Subject"] = _clean(subject, "件名")
    msg["From"] = _clean(sender, "From")
    msg["To"] = ", ".join(_clean(a, "To") for a in to)
    if cc:
        msg["Cc"] = ", ".join(_clean(a, "Cc") for a in cc)
    if reply_to:
        msg["Reply-To"] = _clean(reply_to, "Reply-To")
    msg["Date"] = formatdate(localtime=True)
    msg["Message-ID"] = make_msgid(domain=sender.rsplit("@", 1)[-1].strip(">") or None)
    msg.set_content(body, charset="utf-8")
    if html:
        msg.add_alternative(html, subtype="html", charset="utf-8")
    for path in attachments or []:
        p = Path(path)
        ctype, _ = mimetypes.guess_type(p.name)
        maintype, subtype = (ctype or "application/octet-stream").split("/", 1)
        msg.add_attachment(p.read_bytes(), maintype=maintype, subtype=subtype, filename=p.name)
    # bcc は保存しておき、送信時の宛先にだけ使う
    msg._bcc = list(bcc or [])  # type: ignore[attr-defined]
    return msg


def send(msg: EmailMessage, *, host: str, port: int = 587, user: str | None = None, password: str | None = None, starttls: bool = True, timeout: float = 30.0) -> None:
    """SMTP で送る。587 は STARTTLS、465 は SSL（starttls=False かつ port=465 で SSL）。証明書は検証する。"""
    ctx = ssl.create_default_context()
    recipients = [*msg.get_all("To", []), *msg.get_all("Cc", []), *getattr(msg, "_bcc", [])]
    if port == 465 and not starttls:
        server: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=timeout, context=ctx)
    else:
        server = smtplib.SMTP(host, port, timeout=timeout)
    with server:
        if port != 465 and starttls:
            server.starttls(context=ctx)
        if user and password:
            server.login(user, password)
        server.send_message(msg, to_addrs=[a.strip() for r in recipients for a in r.split(",") if a.strip()])
