"""Lightweight Gmail / SMTP email sender using Python's built-in smtplib."""

import smtplib
import threading
from email.message import EmailMessage

from . import config


def is_smtp_configured() -> bool:
    """Return True when SMTP host, user, and app password are provided."""
    return bool(config.SMTP_HOST and config.SMTP_USER and config.SMTP_APP_PASSWORD)


def _filter_deliverable(recipients: str | list[str]) -> list[str]:
    raw = [recipients] if isinstance(recipients, str) else list(recipients)
    valid: list[str] = []
    for addr in raw:
        cleaned = addr.strip()
        if not cleaned or "@" not in cleaned or cleaned.lower().endswith(".local"):
            continue
        valid.append(cleaned)
    return list(dict.fromkeys(valid))


def send_email(
    to_emails: str | list[str],
    subject: str,
    body_text: str,
    html_body: str | None = None,
) -> bool:
    """Send an email synchronously via SMTP (Gmail App Password compatible)."""
    if not is_smtp_configured():
        return False
    recipients = _filter_deliverable(to_emails)
    if not recipients:
        return False

    msg = EmailMessage()
    sender = config.SMTP_FROM_EMAIL or config.SMTP_USER
    msg["From"] = f"{config.SMTP_FROM_NAME} <{sender}>" if config.SMTP_FROM_NAME else sender
    msg["To"] = ", ".join(recipients)
    msg["Subject"] = subject
    msg.set_content(body_text)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        if config.SMTP_PORT == 465:
            with smtplib.SMTP_SSL(config.SMTP_HOST, config.SMTP_PORT, timeout=10) as server:
                server.login(config.SMTP_USER, config.SMTP_APP_PASSWORD)
                server.send_message(msg)
        else:
            with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=10) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(config.SMTP_USER, config.SMTP_APP_PASSWORD)
                server.send_message(msg)
        return True
    except Exception:
        return False


def send_email_async(
    to_emails: str | list[str],
    subject: str,
    body_text: str,
    html_body: str | None = None,
) -> None:
    """Dispatch an email on a background daemon thread so API responses stay fast."""
    if not is_smtp_configured():
        return
    recipients = _filter_deliverable(to_emails)
    if not recipients:
        return
    threading.Thread(
        target=send_email,
        args=(recipients, subject, body_text, html_body),
        daemon=True,
    ).start()
