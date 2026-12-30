# VELORA — Custom Furniture & Woodcraft

A full-stack, responsive luxury furniture e-commerce web application built with **React 18**, **Tailwind CSS**, **Python Flask**, **SQLite**, pure-Python **PDF 1.4 invoice generation**, **WhatsApp integration**, **SMTP email notifications**, and **Razorpay-ready payment orchestration**.

## Visual Identity & References
- **Warm Cream / Linen Palette**: Background `#F5F1E9`, secondary `#EAE3D7`, ivory `#FAF7F2`, ink `#29271F`, muted gold `#A78B65`, solid wood `#79583D`.
- **Homepage Hero**: Full-viewport sunlit architectural living room with integrated transparent navigation, left-aligned tracked serif headline (`CRAFTING THE ART OF LIVING`), muted-gold pill CTA, and `Scroll to Discover` indicator.
- **Featured Collection Slider**: Split showcase (`Designed for Living.`) on warm linen with auto-advance (5.5s), manual arrows, and pagination indicators.
- **Testimonials Showcase**: Warm ivory editorial layout with oversized quotation mark, muted-brown keyword highlights, client profile details, framed furniture photo, subtle 6-petal asterisk motif, arrows, and dots. **Zero fabricated reviews** — displays verified customer reviews submitted through the portal and approved by the seller.
- **6 Furniture Categories (no Bags)**: Living Room, Bedroom, Dining Room, Home Office, Wooden Accessories, Custom Furniture (desktop hover reveals subcategories; mobile tap expands subcategories).

## Project Structure
```
velora/
├── app.py              # Flask REST API, auth, uploads, static server
├── config.py           # Environment configuration
├── db.py               # Multi-shop-ready SQLite schema & idempotent seed
├── pdf_invoice.py      # Pure-Python PDF 1.4 luxury invoice generator
├── integrations.py     # WhatsApp Cloud API + wa.me handoff, SMTP, Razorpay
├── .env.example        # Production credentials template
├── start_velora.bat    # One-click Windows launcher
├── templates/
│   └── index.html      # App shell (React 18 + Tailwind CSS + Google Fonts)
└── static/
    ├── css/velora.css  # Luxury editorial design tokens & transitions
    ├── images/         # Bespoke luxury furniture photographs
    └── js/
        ├── api.js      # Fetch client & formatting helpers
        ├── icons.js    # Refined thin-stroke SVG icon set
        ├── app.js      # Public storefront, catalog, cart, checkout, auth
        ├── customer.js # Customer Portal (orders, progress photos, quotes, invoices, reviews)
        └── seller.js   # Seller Studio Dashboard (full CRUD & moderation)
```

## Quick Start
```powershell
cd velora
copy .env.example .env   # Optional: add WhatsApp, SMTP, or Razorpay credentials
python app.py
```
Open **http://127.0.0.1:5050** in your browser.

### Default Seller Studio Login
- **Email**: `studio@velora.in`
- **Password**: `Velora@2026`
- Override via `VELORA_SELLER_EMAIL` and `VELORA_SELLER_PASSWORD` in `.env`.

## Integrations
- **WhatsApp (Custom Design Photographs)**: Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, and `WHATSAPP_BUSINESS_NUMBER` in `.env` to dispatch uploaded design images directly through the Meta WhatsApp Cloud API. Without API tokens, Velora automatically generates a pre-filled `wa.me` direct handoff link with the request details and uploaded image URL.
- **Email Notifications**: Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `.env`.
- **Payments (Razorpay)**: Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env` for live Razorpay checkout and HMAC-SHA256 signature verification. Without keys, Studio Checkout mode lets you test end-to-end ordering, payment history, and PDF invoices locally.
- **PDF Invoices**: Available at `GET /api/orders/<id>/invoice.pdf` for authenticated customers and sellers.

## Multi-Shop Marketplace Readiness
The SQLite schema includes a root `shops` table with `shop_id` foreign keys across `categories`, `products`, `orders`, `custom_requests`, `featured_slides`, `reviews`, and `users`, allowing future multi-vendor expansion without schema rework.
