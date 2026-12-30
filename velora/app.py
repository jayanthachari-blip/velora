"""VELORA – Custom Furniture & Woodcraft REST API & Web Server."""
from __future__ import annotations

import functools
import io
import os
import re
import secrets
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

from flask import (
    Flask,
    Response,
    jsonify,
    render_template,
    request,
    send_from_directory,
    session,
)
from werkzeug.security import check_password_hash, generate_password_hash
from werkzeug.utils import secure_filename

import db
import integrations
from config import Config
from pdf_invoice import generate_invoice_pdf

app = Flask(
    __name__,
    static_folder=str(Config.BASE_DIR / "static"),
    template_folder=str(Config.BASE_DIR / "templates"),
)
app.config["SECRET_KEY"] = Config.SECRET_KEY
app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

Config.ensure_dirs()
db.init_db()

ORDER_STAGES = [
    "Order Confirmed",
    "Design & CAD Approval",
    "Wood Selection & Milling",
    "Hand Joinery & Craftsmanship",
    "Sanding & Oil Finishing",
    "Upholstery & Quality Check",
    "Ready for Dispatch",
    "Delivered",
]


def _slugify(value: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9]+", "-", str(value or "").strip().lower()).strip("-")
    return s or f"item-{secrets.token_hex(3)}"


def _allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in Config.ALLOWED_EXTENSIONS


def _save_upload(file_storage, folder_name: str) -> Optional[str]:
    if not file_storage or not file_storage.filename:
        return None
    if not _allowed_file(file_storage.filename):
        raise ValueError("Unsupported file type. Please upload PNG, JPG, JPEG, or WEBP.")
    ext = file_storage.filename.rsplit(".", 1)[1].lower()
    fname = f"{datetime.utcnow().strftime('%Y%m%d%H%M%S')}_{uuid.uuid4().hex[:8]}.{ext}"
    folder = Config.UPLOAD_DIR / folder_name
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / secure_filename(fname)
    file_storage.save(str(target))
    return f"/uploads/{folder_name}/{target.name}"


def _current_user() -> Optional[Dict[str, Any]]:
    uid = session.get("user_id")
    if not uid:
        return None
    conn = db.get_conn()
    try:
        row = conn.execute(
            "SELECT id, shop_id, name, email, phone, role, avatar_url, address, created_at FROM users WHERE id = ?",
            (uid,),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def login_required(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if not user:
            return jsonify({"error": "Authentication required."}), 401
        request.user = user
        return fn(*args, **kwargs)
    return wrapper


def seller_required(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        user = _current_user()
        if not user:
            return jsonify({"error": "Seller authentication required."}), 401
        if user["role"] not in ("seller", "admin"):
            return jsonify({"error": "Seller access required."}), 403
        request.user = user
        return fn(*args, **kwargs)
    return wrapper


def _get_default_shop(conn) -> Dict[str, Any]:
    row = conn.execute("SELECT * FROM shops ORDER BY id ASC LIMIT 1").fetchone()
    return dict(row) if row else {
        "id": 1,
        "name": "VELORA",
        "subtitle": "Custom Furniture & Woodcraft",
        "email": Config.SELLER_EMAIL,
        "phone": Config.SELLER_PHONE,
        "whatsapp_number": Config.WHATSAPP_BUSINESS_NUMBER,
        "address": "42 Artisan Timber Lane, Bengaluru",
        "currency": Config.CURRENCY,
        "currency_symbol": Config.CURRENCY_SYMBOL,
        "tax_rate": Config.TAX_RATE,
    }


def _gen_order_number() -> str:
    return f"VL-{datetime.utcnow().strftime('%y%m%d')}-{secrets.randbelow(9000) + 1000}"


# ---------------------------------------------------------------------------
# Pages & uploaded media serving
# ---------------------------------------------------------------------------

@app.route("/")
def index():
    return render_template("index.html")


@app.route("/uploads/<path:subpath>")
def serve_upload(subpath: str):
    return send_from_directory(str(Config.UPLOAD_DIR), subpath)


@app.route("/api/health")
def health():
    return jsonify({"ok": True, "brand": "VELORA", "timestamp": db.utcnow()})


# ---------------------------------------------------------------------------
# Public Storefront Data (Shop, Categories, Products, Featured Slides, Reviews)
# ---------------------------------------------------------------------------

@app.route("/api/bootstrap")
def bootstrap():
    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        cats = [dict(r) for r in conn.execute("SELECT * FROM categories WHERE is_active = 1 ORDER BY display_order ASC, id ASC").fetchall()]
        subs = [dict(r) for r in conn.execute("SELECT * FROM subcategories ORDER BY display_order ASC, id ASC").fetchall()]
        sub_by_cat: Dict[int, List[Dict[str, Any]]] = {}
        for s in subs:
            sub_by_cat.setdefault(s["category_id"], []).append(s)
        for c in cats:
            c["subcategories"] = sub_by_cat.get(c["id"], [])

        slides = [dict(r) for r in conn.execute("SELECT * FROM featured_slides WHERE is_active = 1 ORDER BY display_order ASC, id ASC").fetchall()]
        reviews = [
            dict(r) for r in conn.execute(
                "SELECT * FROM reviews WHERE is_approved = 1 ORDER BY is_featured DESC, id DESC LIMIT 20"
            ).fetchall()
        ]
        user = _current_user()
        return jsonify({
            "shop": shop,
            "categories": cats,
            "featured_slides": slides,
            "reviews": reviews,
            "order_stages": ORDER_STAGES,
            "user": user,
            "integrations": {
                "whatsapp_cloud_configured": bool(Config.WHATSAPP_PHONE_NUMBER_ID and Config.WHATSAPP_ACCESS_TOKEN),
                "smtp_configured": bool(Config.SMTP_HOST and Config.SMTP_USER),
                "razorpay_configured": bool(Config.RAZORPAY_KEY_ID and Config.RAZORPAY_KEY_SECRET),
                "whatsapp_number": shop.get("whatsapp_number") or Config.WHATSAPP_BUSINESS_NUMBER,
            },
        })
    finally:
        conn.close()


@app.route("/api/categories")
def list_categories():
    conn = db.get_conn()
    try:
        cats = [dict(r) for r in conn.execute("SELECT * FROM categories ORDER BY display_order ASC, id ASC").fetchall()]
        subs = [dict(r) for r in conn.execute("SELECT * FROM subcategories ORDER BY display_order ASC, id ASC").fetchall()]
        sub_by_cat: Dict[int, List[Dict[str, Any]]] = {}
        for s in subs:
            sub_by_cat.setdefault(s["category_id"], []).append(s)
        for c in cats:
            c["subcategories"] = sub_by_cat.get(c["id"], [])
        return jsonify({"categories": cats})
    finally:
        conn.close()


@app.route("/api/products")
def list_products():
    category_slug = request.args.get("category", "").strip()
    subcategory_slug = request.args.get("subcategory", "").strip()
    q = request.args.get("q", "").strip().lower()
    featured = request.args.get("featured", "").strip()
    include_inactive = request.args.get("all", "").strip() == "1"

    conn = db.get_conn()
    try:
        sql = """
            SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                   s.name AS subcategory_name, s.slug AS subcategory_slug
            FROM products p
            JOIN categories c ON c.id = p.category_id
            LEFT JOIN subcategories s ON s.id = p.subcategory_id
            WHERE 1=1
        """
        params: List[Any] = []
        user = _current_user()
        if not (include_inactive and user and user["role"] in ("seller", "admin")):
            sql += " AND p.is_active = 1"
        if category_slug and category_slug != "all":
            sql += " AND c.slug = ?"
            params.append(category_slug)
        if subcategory_slug:
            sql += " AND s.slug = ?"
            params.append(subcategory_slug)
        if featured == "1":
            sql += " AND p.is_featured = 1"
        if q:
            sql += " AND (LOWER(p.name) LIKE ? OR LOWER(p.short_description) LIKE ? OR LOWER(p.materials) LIKE ? OR LOWER(c.name) LIKE ?)"
            like = f"%{q}%"
            params.extend([like, like, like, like])
        sql += " ORDER BY p.is_featured DESC, p.id ASC"
        rows = conn.execute(sql, params).fetchall()
        return jsonify({"products": [db.row_to_product(r) for r in rows]})
    finally:
        conn.close()


@app.route("/api/products/<slug_or_id>")
def get_product(slug_or_id: str):
    conn = db.get_conn()
    try:
        if slug_or_id.isdigit():
            row = conn.execute(
                """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                          s.name AS subcategory_name, s.slug AS subcategory_slug
                   FROM products p
                   JOIN categories c ON c.id = p.category_id
                   LEFT JOIN subcategories s ON s.id = p.subcategory_id
                   WHERE p.id = ?""",
                (int(slug_or_id),),
            ).fetchone()
        else:
            row = conn.execute(
                """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                          s.name AS subcategory_name, s.slug AS subcategory_slug
                   FROM products p
                   JOIN categories c ON c.id = p.category_id
                   LEFT JOIN subcategories s ON s.id = p.subcategory_id
                   WHERE p.slug = ?""",
                (slug_or_id,),
            ).fetchone()
        if not row:
            return jsonify({"error": "Product not found."}), 404
        prod = db.row_to_product(row)
        reviews = [
            dict(r) for r in conn.execute(
                "SELECT * FROM reviews WHERE product_id = ? AND is_approved = 1 ORDER BY id DESC",
                (prod["id"],),
            ).fetchall()
        ]
        prod["reviews"] = reviews
        return jsonify({"product": prod})
    finally:
        conn.close()


@app.route("/api/reviews")
def public_reviews():
    conn = db.get_conn()
    try:
        rows = conn.execute(
            "SELECT * FROM reviews WHERE is_approved = 1 ORDER BY is_featured DESC, id DESC"
        ).fetchall()
        return jsonify({"reviews": [dict(r) for r in rows]})
    finally:
        conn.close()


@app.route("/api/contact", methods=["POST"])
def contact_submit():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip()
    phone = (data.get("phone") or "").strip()
    subject = (data.get("subject") or "Studio Inquiry").strip()
    message = (data.get("message") or "").strip()
    if not name or not email or not message:
        return jsonify({"error": "Please provide your name, email, and message."}), 400

    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        conn.execute(
            """INSERT INTO contact_messages (shop_id, name, email, phone, subject, message, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (shop["id"], name, email, phone, subject, message, db.utcnow()),
        )
        conn.commit()
        integrations.send_email(
            shop.get("email") or Config.SELLER_EMAIL,
            f"VELORA Inquiry: {subject} — {name}",
            f"Name: {name}\nEmail: {email}\nPhone: {phone}\n\n{message}",
        )
        return jsonify({"ok": True, "message": "Thank you for reaching out. Our studio team will respond shortly."})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Authentication (Customer Registration, Login, Seller Login, Logout, Me)
# ---------------------------------------------------------------------------

@app.route("/api/auth/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    phone = (data.get("phone") or "").strip()
    password = data.get("password") or ""
    address = (data.get("address") or "").strip()

    if not name or not email or len(password) < 6:
        return jsonify({"error": "Name, valid email, and password (min 6 characters) are required."}), 400

    conn = db.get_conn()
    try:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            return jsonify({"error": "An account with this email already exists."}), 409
        shop = _get_default_shop(conn)
        cur = conn.execute(
            """INSERT INTO users (shop_id, name, email, phone, password_hash, role, address, created_at)
               VALUES (?, ?, ?, ?, ?, 'customer', ?, ?)""",
            (shop["id"], name, email, phone, generate_password_hash(password), address, db.utcnow()),
        )
        conn.commit()
        uid = cur.lastrowid
        session["user_id"] = uid
        user = conn.execute(
            "SELECT id, shop_id, name, email, phone, role, avatar_url, address, created_at FROM users WHERE id = ?",
            (uid,),
        ).fetchone()
        integrations.send_email(
            email,
            "Welcome to VELORA – Custom Furniture & Woodcraft",
            f"Dear {name},\n\nThank you for creating your Velora account. You can now track orders, review custom quotations, download invoices, and view workshop progress photographs.\n\nWarm regards,\nVelora Atelier",
        )
        return jsonify({"user": dict(user)}), 201
    finally:
        conn.close()


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    expected_role = (data.get("portal") or "").strip().lower()  # optional 'seller' check

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    conn = db.get_conn()
    try:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not check_password_hash(row["password_hash"], password):
            return jsonify({"error": "Invalid email or password."}), 401
        if expected_role == "seller" and row["role"] not in ("seller", "admin"):
            return jsonify({"error": "This account does not have seller access."}), 403
        session["user_id"] = row["id"]
        user = {
            "id": row["id"],
            "shop_id": row["shop_id"],
            "name": row["name"],
            "email": row["email"],
            "phone": row["phone"],
            "role": row["role"],
            "avatar_url": row["avatar_url"],
            "address": row["address"],
            "created_at": row["created_at"],
        }
        return jsonify({"user": user})
    finally:
        conn.close()


@app.route("/api/auth/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/auth/me")
def auth_me():
    return jsonify({"user": _current_user()})


@app.route("/api/auth/profile", methods=["PUT"])
@login_required
def update_profile():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or request.user["name"]).strip()
    phone = (data.get("phone") or "").strip()
    address = (data.get("address") or "").strip()
    conn = db.get_conn()
    try:
        conn.execute(
            "UPDATE users SET name = ?, phone = ?, address = ? WHERE id = ?",
            (name, phone, address, request.user["id"]),
        )
        conn.commit()
        row = conn.execute(
            "SELECT id, shop_id, name, email, phone, role, avatar_url, address, created_at FROM users WHERE id = ?",
            (request.user["id"],),
        ).fetchone()
        return jsonify({"user": dict(row)})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Custom Furniture Requests + Photo Upload + WhatsApp Handoff
# ---------------------------------------------------------------------------

@app.route("/api/custom-requests", methods=["POST"])
def create_custom_request():
    # Accepts multipart/form-data (with design photo) or JSON
    if request.content_type and "multipart/form-data" in request.content_type:
        form = request.form
        image_file = request.files.get("design_image")
    else:
        form = request.get_json(silent=True) or {}
        image_file = None

    customer_name = (form.get("customer_name") or "").strip()
    customer_email = (form.get("customer_email") or "").strip()
    phone = (form.get("phone") or "").strip()
    category_name = (form.get("category_name") or "Custom Furniture").strip()
    dimensions = (form.get("dimensions") or "").strip()
    wood_preference = (form.get("wood_preference") or "").strip()
    description = (form.get("description") or "").strip()

    if not customer_name or not phone or not description:
        return jsonify({"error": "Customer name, contact number, and design requirements are required."}), 400

    try:
        saved_rel_url = _save_upload(image_file, "custom") if image_file else ""
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    absolute_img_url = f"{Config.PUBLIC_BASE_URL}{saved_rel_url}" if saved_rel_url else None
    ref_code = f"CR-{datetime.utcnow().strftime('%y%m%d')}-{secrets.randbelow(9000) + 1000}"
    user = _current_user()
    now = db.utcnow()

    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        req_payload = {
            "reference_code": ref_code,
            "customer_name": customer_name,
            "phone": phone,
            "category_name": category_name,
            "dimensions": dimensions,
            "wood_preference": wood_preference,
            "description": description,
        }
        wa_result = integrations.send_whatsapp_custom_request(req_payload, image_url=absolute_img_url)
        wa_status = "sent_api" if wa_result.get("delivered") else wa_result.get("mode", "click_to_chat")

        cur = conn.execute(
            """INSERT INTO custom_requests (
                shop_id, reference_code, user_id, customer_name, customer_email,
                phone, category_name, dimensions, wood_preference, description,
                design_image_url, whatsapp_link, whatsapp_status, status,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New Inquiry', ?, ?)""",
            (
                shop["id"],
                ref_code,
                user["id"] if user else None,
                customer_name,
                customer_email or (user["email"] if user else ""),
                phone,
                category_name,
                dimensions,
                wood_preference,
                description,
                saved_rel_url or "",
                wa_result.get("whatsapp_link", ""),
                wa_status,
                now,
                now,
            ),
        )
        conn.commit()
        row = dict(conn.execute("SELECT * FROM custom_requests WHERE id = ?", (cur.lastrowid,)).fetchone())
        integrations.send_email(
            shop.get("email") or Config.SELLER_EMAIL,
            f"New Custom Furniture Request {ref_code}",
            f"Customer: {customer_name} ({phone})\nCategory: {category_name}\nDimensions: {dimensions}\nRequirements: {description}\nPhoto: {absolute_img_url or 'None'}",
        )
        return jsonify({
            "request": row,
            "whatsapp": wa_result,
            "message": "Your custom furniture request has been submitted to Velora craftsmen.",
        }), 201
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Orders, Checkout, Payments & PDF Invoices
# ---------------------------------------------------------------------------

@app.route("/api/orders", methods=["POST"])
def create_order():
    data = request.get_json(silent=True) or {}
    items = data.get("items") or []
    customer_name = (data.get("customer_name") or "").strip()
    customer_email = (data.get("customer_email") or "").strip()
    customer_phone = (data.get("customer_phone") or "").strip()
    shipping_address = (data.get("shipping_address") or "").strip()
    payment_method = (data.get("payment_method") or "UPI / Card").strip()
    notes = (data.get("notes") or "").strip()

    if not items:
        return jsonify({"error": "Your shopping cart is empty."}), 400
    if not customer_name or not customer_email or not shipping_address:
        return jsonify({"error": "Customer name, email, and delivery address are required."}), 400

    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        tax_rate = float(shop.get("tax_rate", Config.TAX_RATE))
        verified_items = []
        subtotal = 0.0

        for it in items:
            qty = max(1, int(it.get("quantity", 1)))
            pid = it.get("product_id")
            if pid:
                prow = conn.execute("SELECT * FROM products WHERE id = ?", (int(pid),)).fetchone()
                if not prow:
                    continue
                unit_price = float(prow["price"])
                imgs = []
                try:
                    import json as _j
                    imgs = _j.loads(prow["images_json"] or "[]")
                except Exception:
                    imgs = []
                verified_items.append({
                    "product_id": prow["id"],
                    "product_name": prow["name"],
                    "product_image": imgs[0] if imgs else "",
                    "variant_summary": (it.get("variant_summary") or "").strip(),
                    "quantity": qty,
                    "unit_price": unit_price,
                })
                subtotal += unit_price * qty
            elif it.get("custom_price") and it.get("product_name"):
                unit_price = float(it["custom_price"])
                verified_items.append({
                    "product_id": None,
                    "product_name": str(it["product_name"]),
                    "product_image": str(it.get("product_image") or ""),
                    "variant_summary": str(it.get("variant_summary") or "Custom Quotation"),
                    "quantity": qty,
                    "unit_price": unit_price,
                })
                subtotal += unit_price * qty

        if not verified_items:
            return jsonify({"error": "No valid items found in order."}), 400

        tax_amount = round(subtotal * tax_rate, 2)
        shipping_fee = 0.0  # Complimentary white-glove delivery
        total_amount = round(subtotal + tax_amount + shipping_fee, 2)

        order_no = _gen_order_number()
        inv_no = f"INV-{order_no}"
        user = _current_user()
        now = db.utcnow()

        gw = integrations.create_payment_order(order_no, total_amount, shop.get("currency", "INR"))

        cur = conn.execute(
            """INSERT INTO orders (
                shop_id, order_number, invoice_number, user_id,
                customer_name, customer_email, customer_phone, shipping_address,
                notes, subtotal, tax_rate, tax_amount, shipping_fee, total_amount,
                status, payment_status, payment_method, payment_ref, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Order Confirmed', 'pending', ?, ?, ?, ?)""",
            (
                shop["id"], order_no, inv_no, user["id"] if user else None,
                customer_name, customer_email, customer_phone, shipping_address,
                notes, subtotal, tax_rate, tax_amount, shipping_fee, total_amount,
                payment_method, gw.get("gateway_order_id", ""), now, now,
            ),
        )
        order_id = cur.lastrowid
        for vi in verified_items:
            conn.execute(
                """INSERT INTO order_items (order_id, product_id, product_name, product_image, variant_summary, quantity, unit_price)
                   VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (order_id, vi["product_id"], vi["product_name"], vi["product_image"], vi["variant_summary"], vi["quantity"], vi["unit_price"]),
            )
        conn.execute(
            """INSERT INTO order_progress (order_id, stage, note, photo_url, created_by, created_at)
               VALUES (?, 'Order Confirmed', 'Order received by Velora Atelier. Timber selection begins shortly.', '', ?, ?)""",
            (order_id, user["id"] if user else None, now),
        )
        conn.commit()
        order = db.fetch_order_full(conn, order_id)
        return jsonify({"order": order, "payment_gateway": gw}), 201
    finally:
        conn.close()


@app.route("/api/orders/<int:order_id>/confirm-payment", methods=["POST"])
def confirm_order_payment(order_id: int):
    data = request.get_json(silent=True) or {}
    payment_method = (data.get("payment_method") or "UPI / Card").strip()
    razorpay_payment_id = (data.get("razorpay_payment_id") or "").strip()
    razorpay_order_id = (data.get("razorpay_order_id") or "").strip()
    razorpay_signature = (data.get("razorpay_signature") or "").strip()
    mode = (data.get("mode") or "sandbox").strip()

    conn = db.get_conn()
    try:
        order_row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not order_row:
            return jsonify({"error": "Order not found."}), 404

        if mode == "live" and Config.RAZORPAY_KEY_SECRET:
            if not integrations.verify_razorpay_signature(razorpay_order_id, razorpay_payment_id, razorpay_signature):
                return jsonify({"error": "Payment signature verification failed."}), 400
            tx_ref = razorpay_payment_id
            provider = "razorpay"
        else:
            tx_ref = razorpay_payment_id or f"TXN-{secrets.token_hex(5).upper()}"
            provider = "velora_studio_checkout"

        now = db.utcnow()
        conn.execute(
            """UPDATE orders SET payment_status = 'paid', payment_method = ?, payment_ref = ?, updated_at = ?
               WHERE id = ?""",
            (payment_method, tx_ref, now, order_id),
        )
        conn.execute(
            """INSERT INTO payments (order_id, user_id, amount, currency, provider, method, gateway_order_id, transaction_ref, status, created_at)
               VALUES (?, ?, ?, 'INR', ?, ?, ?, ?, 'paid', ?)""",
            (order_id, order_row["user_id"], order_row["total_amount"], provider, payment_method, razorpay_order_id or order_row["payment_ref"], tx_ref, now),
        )
        conn.commit()
        order = db.fetch_order_full(conn, order_id)
        integrations.send_email(
            order["customer_email"],
            f"Payment Confirmed – Velora Order {order['order_number']}",
            f"Dear {order['customer_name']},\n\nWe have received your payment of INR {order['total_amount']:,.2f} (Ref: {tx_ref}).\nInvoice: {order['invoice_number']}\n\nWarm regards,\nVelora Atelier",
        )
        return jsonify({"order": order})
    finally:
        conn.close()


@app.route("/api/orders/<int:order_id>/invoice.pdf")
def download_invoice_pdf(order_id: int):
    conn = db.get_conn()
    try:
        order = db.fetch_order_full(conn, order_id)
        if not order:
            return jsonify({"error": "Order not found."}), 404
        user = _current_user()
        # Allow owner, seller, or matching email token lookup
        if user:
            if user["role"] not in ("seller", "admin") and order.get("user_id") != user["id"] and order.get("customer_email", "").lower() != user["email"].lower():
                return jsonify({"error": "Access denied."}), 403
        else:
            return jsonify({"error": "Please sign in to download invoices."}), 401

        shop = _get_default_shop(conn)
        pdf_bytes = generate_invoice_pdf(order, shop, currency=shop.get("currency", "INR"))
        filename = f"VELORA-{order['invoice_number']}.pdf"
        return Response(
            pdf_bytes,
            mimetype="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    finally:
        conn.close()


@app.route("/api/orders/track/<order_number>")
def track_order_public(order_number: str):
    email = request.args.get("email", "").strip().lower()
    conn = db.get_conn()
    try:
        row = conn.execute("SELECT id, customer_email FROM orders WHERE UPPER(order_number) = UPPER(?)", (order_number.strip(),)).fetchone()
        if not row:
            return jsonify({"error": "Order number not found."}), 404
        user = _current_user()
        is_owner = user and (user["role"] in ("seller", "admin") or user["email"].lower() == (row["customer_email"] or "").lower())
        if not is_owner and (not email or email != (row["customer_email"] or "").lower()):
            return jsonify({"error": "Please provide the email address used for this order."}), 403
        return jsonify({"order": db.fetch_order_full(conn, row["id"])})
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Customer Portal Endpoints
# ---------------------------------------------------------------------------

@app.route("/api/customer/dashboard")
@login_required
def customer_dashboard():
    u = request.user
    conn = db.get_conn()
    try:
        order_rows = conn.execute(
            "SELECT id FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY id DESC",
            (u["id"], u["email"]),
        ).fetchall()
        orders = [db.fetch_order_full(conn, r["id"]) for r in order_rows]

        custom_reqs = [
            dict(r) for r in conn.execute(
                "SELECT * FROM custom_requests WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY id DESC",
                (u["id"], u["email"]),
            ).fetchall()
        ]
        payments = [
            dict(r) for r in conn.execute(
                """SELECT p.*, o.order_number, o.invoice_number
                   FROM payments p
                   JOIN orders o ON o.id = p.order_id
                   WHERE p.user_id = ? OR LOWER(o.customer_email) = LOWER(?)
                   ORDER BY p.id DESC""",
                (u["id"], u["email"]),
            ).fetchall()
        ]
        reviews = [
            dict(r) for r in conn.execute(
                "SELECT * FROM reviews WHERE user_id = ? ORDER BY id DESC",
                (u["id"],),
            ).fetchall()
        ]
        return jsonify({
            "orders": orders,
            "custom_requests": custom_reqs,
            "payments": payments,
            "reviews": reviews,
        })
    finally:
        conn.close()


@app.route("/api/customer/reviews", methods=["POST"])
@login_required
def submit_customer_review():
    if request.content_type and "multipart/form-data" in request.content_type:
        form = request.form
        photo_file = request.files.get("photo")
    else:
        form = request.get_json(silent=True) or {}
        photo_file = None

    product_name = (form.get("product_name") or "").strip()
    product_id = form.get("product_id")
    order_id = form.get("order_id")
    rating = int(form.get("rating") or 5)
    quote_text = (form.get("quote") or "").strip()
    highlight_words = (form.get("highlight_words") or "").strip()

    if not product_name or not quote_text or not (1 <= rating <= 5):
        return jsonify({"error": "Please select a piece, rating (1–5), and share your review."}), 400

    try:
        photo_url = _save_upload(photo_file, "reviews") if photo_file else ""
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        cur = conn.execute(
            """INSERT INTO reviews (
                shop_id, user_id, product_id, order_id, customer_name, customer_avatar,
                product_name, rating, quote, highlight_words, photo_url,
                is_approved, is_featured, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)""",
            (
                shop["id"],
                request.user["id"],
                int(product_id) if product_id and str(product_id).isdigit() else None,
                int(order_id) if order_id and str(order_id).isdigit() else None,
                request.user["name"],
                request.user.get("avatar_url") or "",
                product_name,
                rating,
                quote_text,
                highlight_words,
                photo_url or "",
                db.utcnow(),
            ),
        )
        conn.commit()
        row = dict(conn.execute("SELECT * FROM reviews WHERE id = ?", (cur.lastrowid,)).fetchone())
        return jsonify({"review": row, "message": "Thank you. Your review has been submitted for studio verification."}), 201
    finally:
        conn.close()


@app.route("/api/customer/custom-requests/<int:req_id>/accept-quote", methods=["POST"])
@login_required
def accept_custom_quote(req_id: int):
    conn = db.get_conn()
    try:
        req_row = conn.execute("SELECT * FROM custom_requests WHERE id = ?", (req_id,)).fetchone()
        if not req_row:
            return jsonify({"error": "Custom request not found."}), 404
        u = request.user
        if req_row["user_id"] != u["id"] and (req_row["customer_email"] or "").lower() != u["email"].lower():
            return jsonify({"error": "Access denied."}), 403
        if not req_row["quoted_price"]:
            return jsonify({"error": "No quotation has been prepared yet."}), 400
        if req_row["converted_order_id"]:
            return jsonify({"order": db.fetch_order_full(conn, req_row["converted_order_id"])})

        shop = _get_default_shop(conn)
        subtotal = float(req_row["quoted_price"])
        tax_rate = float(shop.get("tax_rate", Config.TAX_RATE))
        tax_amount = round(subtotal * tax_rate, 2)
        total = round(subtotal + tax_amount, 2)
        order_no = _gen_order_number()
        now = db.utcnow()

        cur = conn.execute(
            """INSERT INTO orders (
                shop_id, order_number, invoice_number, user_id, customer_name,
                customer_email, customer_phone, shipping_address, notes,
                subtotal, tax_rate, tax_amount, shipping_fee, total_amount,
                status, payment_status, payment_method, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'Order Confirmed', 'pending', 'Custom Quotation', ?, ?)""",
            (
                shop["id"], order_no, f"INV-{order_no}", u["id"], req_row["customer_name"],
                req_row["customer_email"] or u["email"], req_row["phone"],
                u.get("address") or "To be confirmed with studio",
                f"Converted from custom request {req_row['reference_code']}",
                subtotal, tax_rate, tax_amount, total, now, now,
            ),
        )
        order_id = cur.lastrowid
        conn.execute(
            """INSERT INTO order_items (order_id, product_id, product_name, product_image, variant_summary, quantity, unit_price)
               VALUES (?, NULL, ?, ?, ?, 1, ?)""",
            (
                order_id,
                f"Custom {req_row['category_name']} ({req_row['reference_code']})",
                req_row["design_image_url"] or "",
                f"{req_row['dimensions'] or 'Custom size'} | {req_row['wood_preference'] or 'Studio hardwood'}",
                subtotal,
            ),
        )
        conn.execute(
            """INSERT INTO order_progress (order_id, stage, note, photo_url, created_by, created_at)
               VALUES (?, 'Order Confirmed', 'Custom quotation approved by client. Crafting schedule opened.', ?, ?, ?)""",
            (order_id, req_row["design_image_url"] or "", u["id"], now),
        )
        conn.execute(
            "UPDATE custom_requests SET status = 'Approved & Ordered', converted_order_id = ?, updated_at = ? WHERE id = ?",
            (order_id, now, req_id),
        )
        conn.commit()
        return jsonify({"order": db.fetch_order_full(conn, order_id)}), 201
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Seller Dashboard API (Full Store, Order, Custom Request, Review & Slide CRUD)
# ---------------------------------------------------------------------------

@app.route("/api/seller/overview")
@seller_required
def seller_overview():
    conn = db.get_conn()
    try:
        revenue = conn.execute("SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE payment_status = 'paid'").fetchone()["s"]
        pending_rev = conn.execute("SELECT COALESCE(SUM(total_amount), 0) AS s FROM orders WHERE payment_status != 'paid'").fetchone()["s"]
        order_count = conn.execute("SELECT COUNT(*) AS c FROM orders").fetchone()["c"]
        prod_count = conn.execute("SELECT COUNT(*) AS c FROM products").fetchone()["c"]
        custom_new = conn.execute("SELECT COUNT(*) AS c FROM custom_requests WHERE status IN ('New Inquiry', 'Quoted')").fetchone()["c"]
        review_pending = conn.execute("SELECT COUNT(*) AS c FROM reviews WHERE is_approved = 0").fetchone()["c"]
        customer_count = conn.execute("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'").fetchone()["c"]

        orders = [db.fetch_order_full(conn, r["id"]) for r in conn.execute("SELECT id FROM orders ORDER BY id DESC").fetchall()]
        custom_requests = [dict(r) for r in conn.execute("SELECT * FROM custom_requests ORDER BY id DESC").fetchall()]
        reviews = [dict(r) for r in conn.execute("SELECT * FROM reviews ORDER BY id DESC").fetchall()]
        slides = [dict(r) for r in conn.execute("SELECT * FROM featured_slides ORDER BY display_order ASC, id ASC").fetchall()]
        payments = [
            dict(r) for r in conn.execute(
                """SELECT p.*, o.order_number, o.invoice_number, o.customer_name
                   FROM payments p JOIN orders o ON o.id = p.order_id ORDER BY p.id DESC"""
            ).fetchall()
        ]
        contacts = [dict(r) for r in conn.execute("SELECT * FROM contact_messages ORDER BY id DESC LIMIT 50").fetchall()]
        shop = _get_default_shop(conn)

        return jsonify({
            "stats": {
                "revenue": round(float(revenue), 2),
                "pending_revenue": round(float(pending_rev), 2),
                "orders": order_count,
                "products": prod_count,
                "custom_requests_open": custom_new,
                "reviews_pending": review_pending,
                "customers": customer_count,
            },
            "orders": orders,
            "custom_requests": custom_requests,
            "reviews": reviews,
            "featured_slides": slides,
            "payments": payments,
            "contact_messages": contacts,
            "shop": shop,
            "order_stages": ORDER_STAGES,
        })
    finally:
        conn.close()


@app.route("/api/seller/upload", methods=["POST"])
@seller_required
def seller_upload_image():
    folder = (request.form.get("folder") or "products").strip()
    if folder not in ("products", "progress", "custom", "reviews"):
        folder = "products"
    f = request.files.get("image")
    try:
        url = _save_upload(f, folder)
        if not url:
            return jsonify({"error": "No image file provided."}), 400
        return jsonify({"url": url})
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


# Products CRUD
@app.route("/api/seller/products", methods=["POST"])
@seller_required
def seller_create_product():
    import json as _j
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    category_id = data.get("category_id")
    price = float(data.get("price") or 0)
    if not name or not category_id:
        return jsonify({"error": "Product name and category are required."}), 400

    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        base_slug = _slugify(data.get("slug") or name)
        slug = base_slug
        counter = 1
        while conn.execute("SELECT id FROM products WHERE slug = ?", (slug,)).fetchone():
            counter += 1
            slug = f"{base_slug}-{counter}"
        now = db.utcnow()
        cur = conn.execute(
            """INSERT INTO products (
                shop_id, category_id, subcategory_id, name, slug, sku,
                short_description, description, price, compare_at_price,
                materials, dimensions, lead_time, finish_options_json,
                upholstery_options_json, images_json, stock_qty,
                is_made_to_order, is_featured, is_active, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                shop["id"], int(category_id),
                int(data["subcategory_id"]) if data.get("subcategory_id") else None,
                name, slug, (data.get("sku") or f"VL-{secrets.randbelow(9000)+1000}").strip(),
                (data.get("short_description") or "").strip(),
                (data.get("description") or "").strip(),
                price,
                float(data["compare_at_price"]) if data.get("compare_at_price") else None,
                (data.get("materials") or "").strip(),
                (data.get("dimensions") or "").strip(),
                (data.get("lead_time") or "3–5 weeks").strip(),
                _j.dumps(data.get("finish_options") or []),
                _j.dumps(data.get("upholstery_options") or []),
                _j.dumps(data.get("images") or []),
                int(data.get("stock_qty", 5)),
                1 if data.get("is_made_to_order", True) else 0,
                1 if data.get("is_featured") else 0,
                1 if data.get("is_active", True) else 0,
                now, now,
            ),
        )
        conn.commit()
        row = conn.execute(
            """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                      s.name AS subcategory_name, s.slug AS subcategory_slug
               FROM products p JOIN categories c ON c.id = p.category_id
               LEFT JOIN subcategories s ON s.id = p.subcategory_id WHERE p.id = ?""",
            (cur.lastrowid,),
        ).fetchone()
        return jsonify({"product": db.row_to_product(row)}), 201
    finally:
        conn.close()


@app.route("/api/seller/products/<int:product_id>", methods=["PUT"])
@seller_required
def seller_update_product(product_id: int):
    import json as _j
    data = request.get_json(silent=True) or {}
    conn = db.get_conn()
    try:
        existing = conn.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Product not found."}), 404
        conn.execute(
            """UPDATE products SET
                category_id = ?, subcategory_id = ?, name = ?, sku = ?,
                short_description = ?, description = ?, price = ?, compare_at_price = ?,
                materials = ?, dimensions = ?, lead_time = ?, finish_options_json = ?,
                upholstery_options_json = ?, images_json = ?, stock_qty = ?,
                is_made_to_order = ?, is_featured = ?, is_active = ?, updated_at = ?
               WHERE id = ?""",
            (
                int(data.get("category_id", existing["category_id"])),
                int(data["subcategory_id"]) if data.get("subcategory_id") else None,
                (data.get("name") or existing["name"]).strip(),
                (data.get("sku") or existing["sku"]).strip(),
                (data.get("short_description") if "short_description" in data else existing["short_description"]).strip(),
                (data.get("description") if "description" in data else existing["description"]).strip(),
                float(data.get("price", existing["price"])),
                float(data["compare_at_price"]) if data.get("compare_at_price") else None,
                (data.get("materials") if "materials" in data else existing["materials"]).strip(),
                (data.get("dimensions") if "dimensions" in data else existing["dimensions"]).strip(),
                (data.get("lead_time") if "lead_time" in data else existing["lead_time"]).strip(),
                _j.dumps(data["finish_options"]) if "finish_options" in data else existing["finish_options_json"],
                _j.dumps(data["upholstery_options"]) if "upholstery_options" in data else existing["upholstery_options_json"],
                _j.dumps(data["images"]) if "images" in data else existing["images_json"],
                int(data.get("stock_qty", existing["stock_qty"])),
                1 if data.get("is_made_to_order", bool(existing["is_made_to_order"])) else 0,
                1 if data.get("is_featured", bool(existing["is_featured"])) else 0,
                1 if data.get("is_active", bool(existing["is_active"])) else 0,
                db.utcnow(),
                product_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            """SELECT p.*, c.name AS category_name, c.slug AS category_slug,
                      s.name AS subcategory_name, s.slug AS subcategory_slug
               FROM products p JOIN categories c ON c.id = p.category_id
               LEFT JOIN subcategories s ON s.id = p.subcategory_id WHERE p.id = ?""",
            (product_id,),
        ).fetchone()
        return jsonify({"product": db.row_to_product(row)})
    finally:
        conn.close()


@app.route("/api/seller/products/<int:product_id>", methods=["DELETE"])
@seller_required
def seller_delete_product(product_id: int):
    conn = db.get_conn()
    try:
        conn.execute("DELETE FROM products WHERE id = ?", (product_id,))
        conn.commit()
        return jsonify({"ok": True})
    finally:
        conn.close()


# Categories & Subcategories CRUD
@app.route("/api/seller/categories", methods=["POST"])
@seller_required
def seller_create_category():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    if not name:
        return jsonify({"error": "Category name is required."}), 400
    if "bag" in name.lower():
        return jsonify({"error": "Bag categories are not permitted in the Velora furniture catalog."}), 400
    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        slug = _slugify(data.get("slug") or name)
        cur = conn.execute(
            "INSERT INTO categories (shop_id, name, slug, description, image_url, display_order) VALUES (?, ?, ?, ?, ?, ?)",
            (shop["id"], name, slug, (data.get("description") or "").strip(), (data.get("image_url") or "/static/images/featured-sofa.png").strip(), int(data.get("display_order", 10))),
        )
        conn.commit()
        return jsonify({"category": dict(conn.execute("SELECT * FROM categories WHERE id = ?", (cur.lastrowid,)).fetchone())}), 201
    finally:
        conn.close()


@app.route("/api/seller/categories/<int:cat_id>", methods=["PUT", "DELETE"])
@seller_required
def seller_manage_category(cat_id: int):
    conn = db.get_conn()
    try:
        if request.method == "DELETE":
            conn.execute("DELETE FROM categories WHERE id = ?", (cat_id,))
            conn.commit()
            return jsonify({"ok": True})
        data = request.get_json(silent=True) or {}
        existing = conn.execute("SELECT * FROM categories WHERE id = ?", (cat_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Category not found."}), 404
        conn.execute(
            "UPDATE categories SET name = ?, description = ?, image_url = ?, display_order = ? WHERE id = ?",
            (
                (data.get("name") or existing["name"]).strip(),
                (data.get("description") if "description" in data else existing["description"]).strip(),
                (data.get("image_url") or existing["image_url"]).strip(),
                int(data.get("display_order", existing["display_order"])),
                cat_id,
            ),
        )
        conn.commit()
        return jsonify({"category": dict(conn.execute("SELECT * FROM categories WHERE id = ?", (cat_id,)).fetchone())})
    finally:
        conn.close()


@app.route("/api/seller/subcategories", methods=["POST"])
@seller_required
def seller_create_subcategory():
    data = request.get_json(silent=True) or {}
    cat_id = data.get("category_id")
    name = (data.get("name") or "").strip()
    if not cat_id or not name:
        return jsonify({"error": "Category and subcategory name are required."}), 400
    conn = db.get_conn()
    try:
        slug = _slugify(name)
        counter = 1
        base = slug
        while conn.execute("SELECT id FROM subcategories WHERE slug = ?", (slug,)).fetchone():
            counter += 1
            slug = f"{base}-{counter}"
        cur = conn.execute(
            "INSERT INTO subcategories (category_id, name, slug, display_order) VALUES (?, ?, ?, ?)",
            (int(cat_id), name, slug, int(data.get("display_order", 10))),
        )
        conn.commit()
        return jsonify({"subcategory": dict(conn.execute("SELECT * FROM subcategories WHERE id = ?", (cur.lastrowid,)).fetchone())}), 201
    finally:
        conn.close()


@app.route("/api/seller/subcategories/<int:sub_id>", methods=["DELETE"])
@seller_required
def seller_delete_subcategory(sub_id: int):
    conn = db.get_conn()
    try:
        conn.execute("DELETE FROM subcategories WHERE id = ?", (sub_id,))
        conn.commit()
        return jsonify({"ok": True})
    finally:
        conn.close()


# Orders Stage, Progress Photos & Payment Management
@app.route("/api/seller/orders/<int:order_id>/stage", methods=["POST"])
@seller_required
def seller_update_order_stage(order_id: int):
    if request.content_type and "multipart/form-data" in request.content_type:
        form = request.form
        photo_file = request.files.get("photo")
    else:
        form = request.get_json(silent=True) or {}
        photo_file = None

    stage = (form.get("stage") or "").strip()
    note = (form.get("note") or "").strip()
    payment_status = (form.get("payment_status") or "").strip()

    if not stage:
        return jsonify({"error": "Stage is required."}), 400

    try:
        photo_url = _save_upload(photo_file, "progress") if photo_file else (form.get("photo_url") or "")
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400

    conn = db.get_conn()
    try:
        order_row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        if not order_row:
            return jsonify({"error": "Order not found."}), 404
        now = db.utcnow()
        conn.execute(
            "UPDATE orders SET status = ?, updated_at = ? WHERE id = ?",
            (stage, now, order_id),
        )
        if payment_status in ("pending", "paid", "partial", "refunded"):
            conn.execute("UPDATE orders SET payment_status = ? WHERE id = ?", (payment_status, order_id))
            if payment_status == "paid" and order_row["payment_status"] != "paid":
                conn.execute(
                    """INSERT INTO payments (order_id, user_id, amount, currency, provider, method, transaction_ref, status, created_at)
                       VALUES (?, ?, ?, 'INR', 'seller_manual', 'Bank Transfer / Studio', ?, 'paid', ?)""",
                    (order_id, order_row["user_id"], order_row["total_amount"], f"STU-{secrets.token_hex(4).upper()}", now),
                )
        conn.execute(
            """INSERT INTO order_progress (order_id, stage, note, photo_url, created_by, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (order_id, stage, note or f"Order moved to stage: {stage}", photo_url or "", request.user["id"], now),
        )
        conn.commit()
        order = db.fetch_order_full(conn, order_id)
        integrations.send_email(
            order["customer_email"],
            f"Workshop Update – Order {order['order_number']} is now {stage}",
            f"Dear {order['customer_name']},\n\nYour Velora order ({order['order_number']}) has reached a new milestone: {stage}.\n{note}\n\nSign in to your Velora account to view manufacturing progress photographs.",
        )
        return jsonify({"order": order})
    finally:
        conn.close()


# Custom Request Quotations
@app.route("/api/seller/custom-requests/<int:req_id>", methods=["PUT"])
@seller_required
def seller_update_custom_request(req_id: int):
    data = request.get_json(silent=True) or {}
    conn = db.get_conn()
    try:
        existing = conn.execute("SELECT * FROM custom_requests WHERE id = ?", (req_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Custom request not found."}), 404
        quoted_price = float(data["quoted_price"]) if data.get("quoted_price") not in (None, "") else existing["quoted_price"]
        status = (data.get("status") or ("Quoted" if quoted_price else existing["status"])).strip()
        quoted_notes = (data.get("quoted_notes") if "quoted_notes" in data else existing["quoted_notes"]).strip()
        quoted_lead_time = (data.get("quoted_lead_time") if "quoted_lead_time" in data else existing["quoted_lead_time"]).strip()

        conn.execute(
            """UPDATE custom_requests SET status = ?, quoted_price = ?, quoted_notes = ?, quoted_lead_time = ?, updated_at = ?
               WHERE id = ?""",
            (status, quoted_price, quoted_notes, quoted_lead_time, db.utcnow(), req_id),
        )
        conn.commit()
        updated = dict(conn.execute("SELECT * FROM custom_requests WHERE id = ?", (req_id,)).fetchone())
        if updated.get("customer_email") and quoted_price:
            integrations.send_email(
                updated["customer_email"],
                f"Your Custom Furniture Quotation – {updated['reference_code']}",
                f"Dear {updated['customer_name']},\n\nWe have prepared a quotation for your custom {updated['category_name']} request.\nEstimated Price: INR {quoted_price:,.2f}\nLead Time: {quoted_lead_time or '4–6 weeks'}\nNotes: {quoted_notes}\n\nSign in to your Velora account to approve and begin crafting.",
            )
        return jsonify({"request": updated})
    finally:
        conn.close()


# Reviews Moderation
@app.route("/api/seller/reviews/<int:review_id>", methods=["PUT", "DELETE"])
@seller_required
def seller_manage_review(review_id: int):
    conn = db.get_conn()
    try:
        if request.method == "DELETE":
            conn.execute("DELETE FROM reviews WHERE id = ?", (review_id,))
            conn.commit()
            return jsonify({"ok": True})
        data = request.get_json(silent=True) or {}
        existing = conn.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Review not found."}), 404
        conn.execute(
            "UPDATE reviews SET is_approved = ?, is_featured = ?, highlight_words = ? WHERE id = ?",
            (
                1 if data.get("is_approved", bool(existing["is_approved"])) else 0,
                1 if data.get("is_featured", bool(existing["is_featured"])) else 0,
                (data.get("highlight_words") if "highlight_words" in data else existing["highlight_words"]).strip(),
                review_id,
            ),
        )
        conn.commit()
        return jsonify({"review": dict(conn.execute("SELECT * FROM reviews WHERE id = ?", (review_id,)).fetchone())})
    finally:
        conn.close()


# Featured Slides Management
@app.route("/api/seller/slides", methods=["POST"])
@seller_required
def seller_create_slide():
    data = request.get_json(silent=True) or {}
    if not data.get("title") or not data.get("image_url"):
        return jsonify({"error": "Slide title and image URL are required."}), 400
    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        cur = conn.execute(
            """INSERT INTO featured_slides (shop_id, product_id, eyebrow, heading, title, description, image_url, cta_label, cta_href, display_order, is_active)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                shop["id"],
                int(data["product_id"]) if data.get("product_id") else None,
                (data.get("eyebrow") or "VELORA COLLECTION").strip(),
                (data.get("heading") or "Designed for Living.").strip(),
                data["title"].strip(),
                (data.get("description") or "").strip(),
                data["image_url"].strip(),
                (data.get("cta_label") or "Explore Collection").strip(),
                (data.get("cta_href") or "#collections").strip(),
                int(data.get("display_order", 10)),
                1 if data.get("is_active", True) else 0,
            ),
        )
        conn.commit()
        return jsonify({"slide": dict(conn.execute("SELECT * FROM featured_slides WHERE id = ?", (cur.lastrowid,)).fetchone())}), 201
    finally:
        conn.close()


@app.route("/api/seller/slides/<int:slide_id>", methods=["PUT", "DELETE"])
@seller_required
def seller_manage_slide(slide_id: int):
    conn = db.get_conn()
    try:
        if request.method == "DELETE":
            conn.execute("DELETE FROM featured_slides WHERE id = ?", (slide_id,))
            conn.commit()
            return jsonify({"ok": True})
        data = request.get_json(silent=True) or {}
        existing = conn.execute("SELECT * FROM featured_slides WHERE id = ?", (slide_id,)).fetchone()
        if not existing:
            return jsonify({"error": "Slide not found."}), 404
        conn.execute(
            """UPDATE featured_slides SET
                eyebrow = ?, heading = ?, title = ?, description = ?, image_url = ?,
                cta_label = ?, cta_href = ?, display_order = ?, is_active = ?
               WHERE id = ?""",
            (
                (data.get("eyebrow") or existing["eyebrow"]).strip(),
                (data.get("heading") or existing["heading"]).strip(),
                (data.get("title") or existing["title"]).strip(),
                (data.get("description") if "description" in data else existing["description"]).strip(),
                (data.get("image_url") or existing["image_url"]).strip(),
                (data.get("cta_label") or existing["cta_label"]).strip(),
                (data.get("cta_href") or existing["cta_href"]).strip(),
                int(data.get("display_order", existing["display_order"])),
                1 if data.get("is_active", bool(existing["is_active"])) else 0,
                slide_id,
            ),
        )
        conn.commit()
        return jsonify({"slide": dict(conn.execute("SELECT * FROM featured_slides WHERE id = ?", (slide_id,)).fetchone())})
    finally:
        conn.close()


# Shop Settings
@app.route("/api/seller/shop", methods=["PUT"])
@seller_required
def seller_update_shop():
    data = request.get_json(silent=True) or {}
    conn = db.get_conn()
    try:
        shop = _get_default_shop(conn)
        conn.execute(
            """UPDATE shops SET name = ?, subtitle = ?, description = ?, email = ?, phone = ?,
               whatsapp_number = ?, instagram_url = ?, address = ?, hours = ?, tax_rate = ?
               WHERE id = ?""",
            (
                (data.get("name") or shop["name"]).strip(),
                (data.get("subtitle") or shop["subtitle"]).strip(),
                (data.get("description") if "description" in data else shop["description"]).strip(),
                (data.get("email") or shop["email"]).strip(),
                (data.get("phone") or shop["phone"]).strip(),
                (data.get("whatsapp_number") or shop["whatsapp_number"]).replace("+", "").replace(" ", "").strip(),
                (data.get("instagram_url") or shop["instagram_url"]).strip(),
                (data.get("address") or shop["address"]).strip(),
                (data.get("hours") or shop["hours"]).strip(),
                float(data.get("tax_rate", shop["tax_rate"])),
                shop["id"],
            ),
        )
        conn.commit()
        return jsonify({"shop": _get_default_shop(conn)})
    finally:
        conn.close()


if __name__ == "__main__":
    print(f"VELORA server starting on http://127.0.0.1:{Config.PORT}")
    print(f"Seller login: {Config.SELLER_EMAIL} / {Config.SELLER_PASSWORD}")
    app.run(host="127.0.0.1", port=Config.PORT, debug=Config.DEBUG)
