import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class Config:
    BASE_DIR = BASE_DIR
    DATA_DIR = BASE_DIR / "data"
    DB_PATH = Path(os.getenv("VELORA_DB_PATH", str(DATA_DIR / "velora.db")))
    UPLOAD_DIR = BASE_DIR / "uploads"
    PRODUCT_UPLOAD_DIR = UPLOAD_DIR / "products"
    CUSTOM_UPLOAD_DIR = UPLOAD_DIR / "custom"
    PROGRESS_UPLOAD_DIR = UPLOAD_DIR / "progress"
    REVIEW_UPLOAD_DIR = UPLOAD_DIR / "reviews"

    SECRET_KEY = os.getenv("FLASK_SECRET_KEY", "velora-woodcraft-local-dev-secret-2026")
    PORT = int(os.getenv("VELORA_PORT", "5050"))
    DEBUG = os.getenv("VELORA_DEBUG", "false").lower() == "true"
    PUBLIC_BASE_URL = os.getenv("VELORA_PUBLIC_BASE_URL", f"http://127.0.0.1:{PORT}").rstrip("/")

    MAX_CONTENT_LENGTH = 16 * 1024 * 1024  # 16 MB upload limit
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}

    # Brand & default shop (extensible multi-shop root)
    BRAND_NAME = "VELORA"
    BRAND_SUBTITLE = "Custom Furniture & Woodcraft"
    SELLER_NAME = os.getenv("VELORA_SELLER_NAME", "Velora Atelier")
    SELLER_EMAIL = os.getenv("VELORA_SELLER_EMAIL", "studio@velora.in")
    SELLER_PASSWORD = os.getenv("VELORA_SELLER_PASSWORD", "Velora@2026")
    SELLER_PHONE = os.getenv("VELORA_SELLER_PHONE", "+919876543210")

    # WhatsApp Integration
    WHATSAPP_PHONE_NUMBER_ID = os.getenv("WHATSAPP_PHONE_NUMBER_ID", "").strip()
    WHATSAPP_ACCESS_TOKEN = os.getenv("WHATSAPP_ACCESS_TOKEN", "").strip()
    WHATSAPP_BUSINESS_NUMBER = os.getenv("WHATSAPP_BUSINESS_NUMBER", "919876543210").replace("+", "").replace(" ", "").replace("-", "")

    # SMTP Email Notifications
    SMTP_HOST = os.getenv("SMTP_HOST", "").strip()
    SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USER = os.getenv("SMTP_USER", "").strip()
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "").strip()
    SMTP_FROM = os.getenv("SMTP_FROM", "VELORA Studio <studio@velora.in>")
    SMTP_USE_TLS = os.getenv("SMTP_USE_TLS", "true").lower() == "true"

    # Payments
    PAYMENT_PROVIDER = os.getenv("PAYMENT_PROVIDER", "razorpay").lower()
    RAZORPAY_KEY_ID = os.getenv("RAZORPAY_KEY_ID", "").strip()
    RAZORPAY_KEY_SECRET = os.getenv("RAZORPAY_KEY_SECRET", "").strip()

    CURRENCY = os.getenv("VELORA_CURRENCY", "INR")
    CURRENCY_SYMBOL = os.getenv("VELORA_CURRENCY_SYMBOL", "₹")
    TAX_RATE = float(os.getenv("VELORA_TAX_RATE", "0.18"))

    @classmethod
    def ensure_dirs(cls):
        for folder in (
            cls.DATA_DIR,
            cls.UPLOAD_DIR,
            cls.PRODUCT_UPLOAD_DIR,
            cls.CUSTOM_UPLOAD_DIR,
            cls.PROGRESS_UPLOAD_DIR,
            cls.REVIEW_UPLOAD_DIR,
        ):
            folder.mkdir(parents=True, exist_ok=True)
