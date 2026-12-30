"""External integrations for VELORA:
- WhatsApp Business Cloud API + wa.me click-to-chat deep link builder
- SMTP email notifications (order updates, custom requests, quotations)
- Payment gateway orchestration (Razorpay live API + verified Studio Checkout fallback)
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import smtplib
from email.message import EmailMessage
from typing import Any, Dict, Optional
from urllib.parse import quote

import requests

from config import Config

log = logging.getLogger("velora.integrations")


def build_whatsapp_custom_request_link(request_row: Dict[str, Any], image_url: Optional[str] = None) -> str:
    """Build a pre-filled WhatsApp click-to-chat link carrying full custom design details."""
    lines = [
        "Hello Velora Studio, I have submitted a custom furniture request:",
        f"• Reference: {request_row.get('reference_code', '')}",
        f"• Name: {request_row.get('customer_name', '')}",
        f"• Contact: {request_row.get('phone', '')}",
        f"• Category: {request_row.get('category_name', '')}",
    ]
    if request_row.get("dimensions"):
        lines.append(f"• Dimensions: {request_row['dimensions']}")
    if request_row.get("wood_preference"):
        lines.append(f"• Wood/Finish: {request_row['wood_preference']}")
    if request_row.get("description"):
        lines.append(f"• Requirements: {request_row['description']}")
    if image_url:
        lines.append(f"• Design Photograph: {image_url}")
    msg = "\n".join(lines)
    return f"https://wa.me/{Config.WHATSAPP_BUSINESS_NUMBER}?text={quote(msg)}"


def send_whatsapp_custom_request(request_row: Dict[str, Any], image_url: Optional[str] = None) -> Dict[str, Any]:
    """Send custom furniture request (+ uploaded image) to seller WhatsApp.

    When WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN are configured, calls
    the Meta WhatsApp Cloud API directly. Otherwise returns a ready-to-open wa.me
    handoff URL so the seller still receives the design cleanly without blocking.
    """
    wa_link = build_whatsapp_custom_request_link(request_row, image_url=image_url)

    if not (Config.WHATSAPP_PHONE_NUMBER_ID and Config.WHATSAPP_ACCESS_TOKEN):
        return {
            "delivered": False,
            "mode": "click_to_chat",
            "whatsapp_link": wa_link,
            "note": "WhatsApp Cloud API credentials not set; direct WhatsApp handoff link generated.",
        }

    endpoint = f"https://graph.facebook.com/v20.0/{Config.WHATSAPP_PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {Config.WHATSAPP_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }
    caption = (
        f"New Custom Furniture Request ({request_row.get('reference_code')})\n"
        f"Customer: {request_row.get('customer_name')} ({request_row.get('phone')})\n"
        f"Category: {request_row.get('category_name')}\n"
        f"Dimensions: {request_row.get('dimensions') or 'Not specified'}\n"
        f"Notes: {request_row.get('description') or ''}"
    )

    try:
        if image_url and image_url.startswith(("http://", "https://")) and "localhost" not in image_url and "127.0.0.1" not in image_url:
            payload = {
                "messaging_product": "whatsapp",
                "to": Config.WHATSAPP_BUSINESS_NUMBER,
                "type": "image",
                "image": {"link": image_url, "caption": caption[:1000]},
            }
        else:
            body_text = caption + (f"\nDesign Photo: {image_url}" if image_url else "")
            payload = {
                "messaging_product": "whatsapp",
                "to": Config.WHATSAPP_BUSINESS_NUMBER,
                "type": "text",
                "text": {"body": body_text[:4000]},
            }
        resp = requests.post(endpoint, headers=headers, json=payload, timeout=10)
        resp.raise_for_status()
        return {
            "delivered": True,
            "mode": "cloud_api",
            "whatsapp_link": wa_link,
            "provider_response": resp.json(),
        }
    except Exception as exc:
        log.warning("WhatsApp Cloud API error: %s", exc)
        return {
            "delivered": False,
            "mode": "click_to_chat_fallback",
            "whatsapp_link": wa_link,
            "error": str(exc),
        }


def send_email(to_email: str, subject: str, body_text: str, html_body: Optional[str] = None) -> Dict[str, Any]:
    """Send transactional email notification via SMTP when configured."""
    if not (Config.SMTP_HOST and Config.SMTP_USER and to_email):
        log.info("Email logged (SMTP not configured) -> %s | %s", to_email, subject)
        return {"sent": False, "mode": "logged"}

    msg = EmailMessage()
    msg["From"] = Config.SMTP_FROM
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body_text)
    if html_body:
        msg.add_alternative(html_body, subtype="html")

    try:
        with smtplib.SMTP(Config.SMTP_HOST, Config.SMTP_PORT, timeout=10) as server:
            if Config.SMTP_USE_TLS:
                server.starttls()
            if Config.SMTP_PASSWORD:
                server.login(Config.SMTP_USER, Config.SMTP_PASSWORD)
            server.send_message(msg)
        return {"sent": True, "mode": "smtp"}
    except Exception as exc:
        log.warning("SMTP send error: %s", exc)
        return {"sent": False, "mode": "error", "error": str(exc)}


def create_payment_order(order_number: str, amount_major: float, currency: str = "INR") -> Dict[str, Any]:
    """Create a Razorpay order when credentials exist, otherwise return Studio Checkout payload."""
    amount_minor = int(round(float(amount_major) * 100))

    if Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET:
        try:
            resp = requests.post(
                "https://api.razorpay.com/v1/orders",
                auth=(Config.RAZORPAY_KEY_ID, Config.RAZORPAY_KEY_SECRET),
                json={
                    "amount": amount_minor,
                    "currency": currency,
                    "receipt": order_number,
                    "payment_capture": 1,
                },
                timeout=10,
            )
            resp.raise_for_status()
            data = resp.json()
            return {
                "provider": "razorpay",
                "mode": "live",
                "key_id": Config.RAZORPAY_KEY_ID,
                "gateway_order_id": data["id"],
                "amount": amount_minor,
                "currency": currency,
            }
        except Exception as exc:
            log.warning("Razorpay order creation failed: %s", exc)

    return {
        "provider": "velora_studio_checkout",
        "mode": "sandbox",
        "gateway_order_id": f"VLP-{order_number}",
        "amount": amount_minor,
        "currency": currency,
    }


def verify_razorpay_signature(gateway_order_id: str, payment_id: str, signature: str) -> bool:
    if not Config.RAZORPAY_KEY_SECRET:
        return False
    expected = hmac.new(
        Config.RAZORPAY_KEY_SECRET.encode("utf-8"),
        f"{gateway_order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature or "")
