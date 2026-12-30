"""SQLite database layer for VELORA – Custom Furniture & Woodcraft.

Architecture is multi-shop marketplace ready: every catalog, order, custom
request, and featured slide record carries a `shop_id` referencing `shops`.
"""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from typing import Any, Dict, List, Optional

from werkzeug.security import generate_password_hash

from config import Config


def utcnow() -> str:
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"


def get_conn() -> sqlite3.Connection:
    Config.ensure_dirs()
    conn = sqlite3.connect(str(Config.DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS shops (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    subtitle TEXT NOT NULL DEFAULT 'Custom Furniture & Woodcraft',
    description TEXT,
    email TEXT,
    phone TEXT,
    whatsapp_number TEXT,
    instagram_url TEXT,
    address TEXT,
    hours TEXT,
    currency TEXT DEFAULT 'INR',
    currency_symbol TEXT DEFAULT '₹',
    tax_rate REAL DEFAULT 0.18,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER REFERENCES shops(id),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('customer', 'seller', 'admin')),
    avatar_url TEXT DEFAULT '',
    address TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    description TEXT DEFAULT '',
    image_url TEXT DEFAULT '',
    display_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS subcategories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    display_order INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    category_id INTEGER NOT NULL REFERENCES categories(id),
    subcategory_id INTEGER REFERENCES subcategories(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    sku TEXT DEFAULT '',
    short_description TEXT DEFAULT '',
    description TEXT DEFAULT '',
    price REAL NOT NULL DEFAULT 0,
    compare_at_price REAL,
    materials TEXT DEFAULT '',
    dimensions TEXT DEFAULT '',
    lead_time TEXT DEFAULT '3–5 weeks',
    finish_options_json TEXT DEFAULT '[]',
    upholstery_options_json TEXT DEFAULT '[]',
    images_json TEXT DEFAULT '[]',
    stock_qty INTEGER DEFAULT 5,
    is_made_to_order INTEGER DEFAULT 1,
    is_featured INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS featured_slides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    eyebrow TEXT DEFAULT 'VELORA COLLECTION',
    heading TEXT DEFAULT 'Designed for Living.',
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    cta_label TEXT DEFAULT 'Explore Collection',
    cta_href TEXT DEFAULT '#collections',
    display_order INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    order_number TEXT UNIQUE NOT NULL,
    invoice_number TEXT UNIQUE NOT NULL,
    user_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT DEFAULT '',
    shipping_address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    subtotal REAL NOT NULL DEFAULT 0,
    tax_rate REAL NOT NULL DEFAULT 0.18,
    tax_amount REAL NOT NULL DEFAULT 0,
    shipping_fee REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Order Confirmed',
    payment_status TEXT NOT NULL DEFAULT 'pending',
    payment_method TEXT DEFAULT '',
    payment_ref TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    product_name TEXT NOT NULL,
    product_image TEXT DEFAULT '',
    variant_summary TEXT DEFAULT '',
    quantity INTEGER NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS order_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    stage TEXT NOT NULL,
    note TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'INR',
    provider TEXT DEFAULT 'velora_studio_checkout',
    method TEXT DEFAULT 'UPI / Card',
    gateway_order_id TEXT DEFAULT '',
    transaction_ref TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'paid',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS custom_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    reference_code TEXT UNIQUE NOT NULL,
    user_id INTEGER REFERENCES users(id),
    customer_name TEXT NOT NULL,
    customer_email TEXT DEFAULT '',
    phone TEXT NOT NULL,
    category_name TEXT NOT NULL,
    dimensions TEXT DEFAULT '',
    wood_preference TEXT DEFAULT '',
    description TEXT NOT NULL,
    design_image_url TEXT DEFAULT '',
    whatsapp_link TEXT DEFAULT '',
    whatsapp_status TEXT DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'New Inquiry',
    quoted_price REAL,
    quoted_notes TEXT DEFAULT '',
    quoted_lead_time TEXT DEFAULT '',
    converted_order_id INTEGER REFERENCES orders(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    user_id INTEGER REFERENCES users(id),
    product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
    order_id INTEGER REFERENCES orders(id) ON DELETE SET NULL,
    customer_name TEXT NOT NULL,
    customer_avatar TEXT DEFAULT '',
    product_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    quote TEXT NOT NULL,
    highlight_words TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    is_approved INTEGER DEFAULT 0,
    is_featured INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shop_id INTEGER NOT NULL DEFAULT 1 REFERENCES shops(id),
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT DEFAULT '',
    subject TEXT DEFAULT '',
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def init_db() -> None:
    conn = get_conn()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
        _seed_defaults(conn)
    finally:
        conn.close()


def _seed_defaults(conn: sqlite3.Connection) -> None:
    now = utcnow()

    # 1. Default Shop (Velora Atelier)
    shop = conn.execute("SELECT id FROM shops WHERE slug = 'velora-atelier'").fetchone()
    if not shop:
        cur = conn.execute(
            """INSERT INTO shops (
                slug, name, subtitle, description, email, phone,
                whatsapp_number, instagram_url, address, hours,
                currency, currency_symbol, tax_rate, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                "velora-atelier",
                "VELORA",
                "Custom Furniture & Woodcraft",
                "Handcrafted bespoke furniture shaped in solid hardwood, natural stone, and timeless linen upholstery.",
                Config.SELLER_EMAIL,
                Config.SELLER_PHONE,
                Config.WHATSAPP_BUSINESS_NUMBER,
                "https://instagram.com/velora.woodcraft",
                "42 Artisan Timber Lane, Indiranagar, Bengaluru 560038",
                "Mon – Sat: 10:00 AM – 7:00 PM | Private Consultations by Appointment",
                Config.CURRENCY,
                Config.CURRENCY_SYMBOL,
                Config.TAX_RATE,
                now,
            ),
        )
        shop_id = cur.lastrowid
    else:
        shop_id = shop["id"]

    # 2. Default Seller Admin Account (no fake customer accounts or reviews!)
    existing_seller = conn.execute("SELECT id FROM users WHERE email = ?", (Config.SELLER_EMAIL.lower(),)).fetchone()
    if not existing_seller:
        conn.execute(
            """INSERT INTO users (shop_id, name, email, phone, password_hash, role, created_at)
               VALUES (?, ?, ?, ?, ?, 'seller', ?)""",
            (
                shop_id,
                Config.SELLER_NAME,
                Config.SELLER_EMAIL.lower(),
                Config.SELLER_PHONE,
                generate_password_hash(Config.SELLER_PASSWORD),
                now,
            ),
        )

    # 3. Exact 6 Categories & Subcategories (NO Bags anywhere!)
    existing_cats = conn.execute("SELECT COUNT(*) AS c FROM categories").fetchone()["c"]
    if existing_cats == 0:
        categories_data = [
            (
                "Living Room",
                "living-room",
                "Architectural sofas, sculptural tables, and warm walnut media pieces designed for calm gatherings.",
                "/static/images/featured-sofa.jpg",
                1,
                [
                    ("Sofas", "sofas"),
                    ("TV Units", "tv-units"),
                    ("Coffee Tables", "coffee-tables"),
                    ("Wooden Shelves", "wooden-shelves"),
                ],
            ),
            (
                "Bedroom",
                "bedroom",
                "Solid hardwood beds, fluted wardrobes, and serene bedside craftsmanship for restful living.",
                "/static/images/cat-bedroom.jpg",
                2,
                [
                    ("Beds", "beds"),
                    ("Wardrobes", "wardrobes"),
                    ("Dressing Tables", "dressing-tables"),
                    ("Bedside Tables", "bedside-tables"),
                ],
            ),
            (
                "Dining Room",
                "dining-room",
                "Heirloom solid walnut dining tables and curved timber chairs made for unhurried meals.",
                "/static/images/cat-dining.jpg",
                3,
                [
                    ("Dining Tables", "dining-tables"),
                    ("Dining Chairs", "dining-chairs"),
                ],
            ),
            (
                "Home Office",
                "home-office",
                "Quiet focus shaped in solid teak desks, upholstered chairs, and architectural bookshelves.",
                "/static/images/cat-office.jpg",
                4,
                [
                    ("Study Tables", "study-tables"),
                    ("Office Chairs", "office-chairs"),
                    ("Bookshelves", "bookshelves"),
                ],
            ),
            (
                "Wooden Accessories",
                "wooden-accessories",
                "Hand-turned clocks, sculpted timber vessels, and thoughtful objects finished in natural oils.",
                "/static/images/cat-accessories.jpg",
                5,
                [
                    ("Wooden Wall Clocks", "wooden-wall-clocks"),
                    ("Wooden Decorations", "wooden-decorations"),
                    ("Handcrafted Accessories", "handcrafted-accessories"),
                ],
            ),
            (
                "Custom Furniture",
                "custom-furniture",
                "One-of-a-kind pieces drafted to your exact dimensions, timber tone, and upholstery vision.",
                "/static/images/about-joinery.jpg",
                6,
                [
                    ("Custom Designs", "custom-designs"),
                    ("Custom Orders", "custom-orders"),
                ],
            ),
        ]
        for cname, cslug, cdesc, cimg, order, subs in categories_data:
            cur = conn.execute(
                """INSERT INTO categories (shop_id, name, slug, description, image_url, display_order)
                   VALUES (?, ?, ?, ?, ?, ?)""",
                (shop_id, cname, cslug, cdesc, cimg, order),
            )
            cat_id = cur.lastrowid
            for sidx, (sname, sslug) in enumerate(subs, start=1):
                conn.execute(
                    """INSERT INTO subcategories (category_id, name, slug, display_order)
                       VALUES (?, ?, ?, ?)""",
                    (cat_id, sname, sslug, sidx),
                )

    # 4. Seed Catalog Products across all 6 categories
    existing_prods = conn.execute("SELECT COUNT(*) AS c FROM products").fetchone()["c"]
    if existing_prods == 0:
        cat_map = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM categories").fetchall()}
        sub_map = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM subcategories").fetchall()}

        products_seed = [
            {
                "cat": "living-room", "sub": "sofas",
                "name": "The Signature Sofa", "slug": "the-signature-sofa", "sku": "VL-LR-001",
                "short": "Solid walnut timber cradle paired with deep oatmeal linen cushions.",
                "desc": "Hand-joined in seasoned solid walnut with traditional mortise-and-tenon corners, The Signature Sofa balances architectural poise with generous lounge depth. Dressed in removable, heavy-weave Belgian linen cushions softened with feather-down wraps.",
                "price": 124000, "compare": 142000,
                "materials": "Kiln-dried solid walnut, Belgian linen bouclé, natural oil finish",
                "dimensions": "240 W × 96 D × 76 H cm", "lead": "4–5 weeks",
                "finishes": ["Natural Walnut", "Smoked Oak", "Warm Teak"],
                "upholstery": ["Oatmeal Linen", "Ivory Bouclé", "Sand Cotton"],
                "images": ["/static/images/featured-sofa.jpg", "/static/images/about-joinery.jpg"],
                "featured": 1,
            },
            {
                "cat": "living-room", "sub": "tv-units",
                "name": "Kanso Slatted TV Unit", "slug": "kanso-slatted-tv-unit", "sku": "VL-LR-002",
                "short": "Hand-milled vertical timber slats with concealed cable routing.",
                "desc": "Crafted from solid teak and walnut veneer over marine-grade core timber, the Kanso TV Unit brings calm visual rhythm to modern living rooms. Features whisper-soft sliding slatted doors, brushed brass pulls, and breathable acoustic compartments.",
                "price": 68500, "compare": None,
                "materials": "Solid walnut slats, matte brass hardware, Rubio Monocoat oil",
                "dimensions": "210 W × 44 D × 50 H cm", "lead": "3–4 weeks",
                "finishes": ["Warm Walnut", "Honey Teak", "Natural Ash"],
                "upholstery": [],
                "images": ["/static/images/featured-tv.jpg"],
                "featured": 1,
            },
            {
                "cat": "living-room", "sub": "coffee-tables",
                "name": "Solis Travertine Coffee Table", "slug": "solis-travertine-coffee-table", "sku": "VL-LR-003",
                "short": "Honed natural travertine top resting on sculpted walnut plinth legs.",
                "desc": "A quiet sculptural anchor for the living space. The Solis Coffee Table pairs porous ivory travertine with hand-chamfered solid walnut legs shaped in our atelier for timeless balance.",
                "price": 46000, "compare": None,
                "materials": "Honed Italian travertine, solid walnut base",
                "dimensions": "135 W × 75 D × 36 H cm", "lead": "3 weeks",
                "finishes": ["Natural Walnut", "Light Oak"],
                "upholstery": [],
                "images": ["/static/images/prod-coffee-table.jpg"],
                "featured": 0,
            },
            {
                "cat": "living-room", "sub": "wooden-shelves",
                "name": "Sora Wall Display Shelf", "slug": "sora-wall-display-shelf", "sku": "VL-LR-004",
                "short": "Floating solid oak gallery shelf with eased rounded edges.",
                "desc": "Minimal architectural shelving designed to display ceramics, linen-bound books, and sculptural keepsakes. Crafted with hidden wall brackets for an airy floating silhouette.",
                "price": 24500, "compare": None,
                "materials": "Solid white oak, matte satin seal",
                "dimensions": "150 W × 26 D × 120 H cm", "lead": "2–3 weeks",
                "finishes": ["Natural Oak", "Walnut Stain"],
                "upholstery": [],
                "images": ["/static/images/prod-bookshelf.jpg"],
                "featured": 0,
            },
            {
                "cat": "bedroom", "sub": "beds",
                "name": "Premium Wooden Platform Bed", "slug": "premium-wooden-platform-bed", "sku": "VL-BD-001",
                "short": "Low-profile solid oak bed frame engineered for serene, creak-free rest.",
                "desc": "Built to endure generations, our Premium Wooden Bed combines solid white oak joinery with softly tapered legs and a gently angled headboard upholstered or finished in raw timber grain.",
                "price": 98000, "compare": 112000,
                "materials": "Solid white oak, reinforced hardwood slats, zero-VOC wax",
                "dimensions": "King: 196 W × 214 L × 96 H cm", "lead": "4–5 weeks",
                "finishes": ["Natural White Oak", "Rich Walnut", "Burma Teak"],
                "upholstery": ["Timber Headboard", "Linen Padded Headboard"],
                "images": ["/static/images/cat-bedroom.jpg"],
                "featured": 1,
            },
            {
                "cat": "bedroom", "sub": "wardrobes",
                "name": "Aurelia Fluted Wardrobe", "slug": "aurelia-fluted-wardrobe", "sku": "VL-BD-002",
                "short": "Floor-to-ceiling custom fluted oak wardrobe with slim brass handles.",
                "desc": "Tailored precisely to your bedroom wall height and storage habits. Featuring hand-fluted solid oak shutters, warm cedar-lined drawers, soft-close German hinges, and integrated sensor lighting options.",
                "price": 158000, "compare": None,
                "materials": "Fluted solid oak veneer, brass pulls, soft-close hardware",
                "dimensions": "200 W × 60 D × 240 H cm (Customisable)", "lead": "5–6 weeks",
                "finishes": ["Natural Oak", "Warm Walnut", "Bleached Ash"],
                "upholstery": [],
                "images": ["/static/images/featured-wardrobe.jpg"],
                "featured": 1,
            },
            {
                "cat": "bedroom", "sub": "dressing-tables",
                "name": "Lumina Oak Dressing Table", "slug": "lumina-oak-dressing-table", "sku": "VL-BD-003",
                "short": "Minimal oak vanity with arched brass mirror and bouclé stool.",
                "desc": "A calm morning ritual piece. Crafted with two velvet-lined jewellery drawers, softly rounded corners, and a companion walnut stool upholstered in tactile ivory bouclé.",
                "price": 54000, "compare": None,
                "materials": "Solid oak, antique brass mirror frame, ivory bouclé",
                "dimensions": "110 W × 46 D × 148 H cm", "lead": "3–4 weeks",
                "finishes": ["Natural Oak", "Warm Walnut"],
                "upholstery": ["Ivory Bouclé", "Oatmeal Linen"],
                "images": ["/static/images/prod-dressing-table.jpg"],
                "featured": 0,
            },
            {
                "cat": "bedroom", "sub": "bedside-tables",
                "name": "Nocturne Fluted Bedside Table", "slug": "nocturne-fluted-bedside-table", "sku": "VL-BD-004",
                "short": "Compact solid walnut nightstand with ribbed drawer facade.",
                "desc": "Subtle vertical fluting catches warm bedside lamplight beautifully. Built with soft-close timber runners and an open shelf for evening reads.",
                "price": 22500, "compare": None,
                "materials": "Solid walnut, solid brass knob",
                "dimensions": "48 W × 42 D × 52 H cm", "lead": "2–3 weeks",
                "finishes": ["Warm Walnut", "Natural Oak"],
                "upholstery": [],
                "images": ["/static/images/cat-bedroom.jpg"],
                "featured": 0,
            },
            {
                "cat": "dining-room", "sub": "dining-tables",
                "name": "Contemporary Dining Table", "slug": "contemporary-dining-table", "sku": "VL-DR-001",
                "short": "Refined 6–8 seater solid walnut dining table with chamfered edge.",
                "desc": "The gathering heart of the home. Selected from book-matched solid walnut planks, our Contemporary Dining Table celebrates natural cathedral grain beneath a durable, food-safe matte oil finish.",
                "price": 116000, "compare": 130000,
                "materials": "Solid seasoned walnut, hand-rubbed hardwax oil",
                "dimensions": "220 L × 100 W × 76 H cm", "lead": "4–5 weeks",
                "finishes": ["Natural Walnut", "Golden Teak", "White Oak"],
                "upholstery": [],
                "images": ["/static/images/cat-dining.jpg"],
                "featured": 1,
            },
            {
                "cat": "dining-room", "sub": "dining-chairs",
                "name": "Verve Curved Dining Chair", "slug": "verve-curved-dining-chair", "sku": "VL-DR-002",
                "short": "Steam-bent oak backrest embracing an ivory bouclé seat.",
                "desc": "Ergonomically sculpted for lingering conversations over dinner. Every curve is hand-sanded to feel silky against the palm while providing resilient lumbar support.",
                "price": 18500, "compare": None,
                "materials": "Solid oak frame, bouclé upholstered seat",
                "dimensions": "52 W × 54 D × 79 H cm", "lead": "2–3 weeks",
                "finishes": ["Natural Oak", "Walnut"],
                "upholstery": ["Cream Bouclé", "Warm Linen"],
                "images": ["/static/images/testimonial-armchair.jpg"],
                "featured": 0,
            },
            {
                "cat": "home-office", "sub": "study-tables",
                "name": "Atelier Teak Study Table", "slug": "atelier-teak-study-table", "sku": "VL-HO-001",
                "short": "Refined solid teak writing desk with dual slim drawers.",
                "desc": "Thoughtfully proportioned for calm, uncluttered workdays. Includes concealed cable channel, tapered legs, and dovetail-joined solid timber drawers.",
                "price": 56000, "compare": None,
                "materials": "Solid Burma teak, brass cable grommet",
                "dimensions": "150 W × 68 D × 75 H cm", "lead": "3–4 weeks",
                "finishes": ["Warm Teak", "Natural Walnut"],
                "upholstery": [],
                "images": ["/static/images/cat-office.jpg"],
                "featured": 0,
            },
            {
                "cat": "home-office", "sub": "office-chairs",
                "name": "Calma Sculpted Lounge & Study Chair", "slug": "calma-sculpted-study-chair", "sku": "VL-HO-002",
                "short": "Cognac leather and solid oak comfort tailored for long focus.",
                "desc": "A refined departure from plastic task chairs. Warm full-grain cognac upholstery softens over time atop a solid oak architectural frame.",
                "price": 42000, "compare": None,
                "materials": "Solid oak, full-grain cognac leather or linen",
                "dimensions": "68 W × 72 D × 78 H cm", "lead": "3–4 weeks",
                "finishes": ["Natural Oak", "Smoked Walnut"],
                "upholstery": ["Cognac Leather", "Oatmeal Linen"],
                "images": ["/static/images/testimonial-armchair.jpg"],
                "featured": 0,
            },
            {
                "cat": "home-office", "sub": "bookshelves",
                "name": "Arcadia Architectural Bookshelf", "slug": "arcadia-architectural-bookshelf", "sku": "VL-HO-003",
                "short": "Tall solid walnut & oak open-grid library shelving unit.",
                "desc": "Balanced vertical rhythm ideal for studies and living spaces alike. Generous shelf spans accommodate art monographs, framed photos, and handcrafted vessels.",
                "price": 62000, "compare": None,
                "materials": "Solid walnut & oak joinery",
                "dimensions": "120 W × 38 D × 210 H cm", "lead": "4 weeks",
                "finishes": ["Walnut & Oak", "All Walnut"],
                "upholstery": [],
                "images": ["/static/images/prod-bookshelf.jpg"],
                "featured": 0,
            },
            {
                "cat": "wooden-accessories", "sub": "wooden-wall-clocks",
                "name": "Meridian Walnut Wall Clock", "slug": "meridian-walnut-wall-clock", "sku": "VL-WA-001",
                "short": "Minimal lathe-turned solid walnut timepiece with brass hands.",
                "desc": "Quiet precision with zero tick noise. Hand-turned from a single piece of figured walnut with understated brushed brass hands and Japanese silent sweep movement.",
                "price": 8900, "compare": None,
                "materials": "Solid walnut, brushed brass, silent sweep movement",
                "dimensions": "36 cm diameter × 4 cm depth", "lead": "5–7 days",
                "finishes": ["Natural Walnut", "Golden Oak"],
                "upholstery": [],
                "images": ["/static/images/cat-accessories.jpg"],
                "featured": 0,
            },
            {
                "cat": "wooden-accessories", "sub": "wooden-decorations",
                "name": "Hand-Turned Timber Vessels (Set of 3)", "slug": "hand-turned-timber-vessels", "sku": "VL-WA-002",
                "short": "Organic sculptural bowls and candleholders in oiled oak.",
                "desc": "Each piece is individually turned on the workshop lathe so every grain line and organic silhouette remains completely unique.",
                "price": 11500, "compare": None,
                "materials": "Reclaimed oak & teak, food-safe beeswax oil",
                "dimensions": "Assorted 12–28 cm", "lead": "5–7 days",
                "finishes": ["Natural Oak", "Mixed Hardwoods"],
                "upholstery": [],
                "images": ["/static/images/cat-accessories.jpg"],
                "featured": 0,
            },
            {
                "cat": "custom-furniture", "sub": "custom-designs",
                "name": "Bespoke Joinery Commission", "slug": "bespoke-joinery-commission", "sku": "VL-CF-001",
                "short": "Start a made-to-measure furniture piece with our master woodworkers.",
                "desc": "Every room carries its own proportions and light. Submit your inspiration photo, dimensions, and preferred timber through our Custom Furniture Studio to receive a tailored quotation and progress updates straight from our workshop.",
                "price": 45000, "compare": None,
                "materials": "Client-selected solid hardwood, stone & upholstery",
                "dimensions": "Custom to specification", "lead": "4–8 weeks",
                "finishes": ["Walnut", "Burma Teak", "White Oak", "Ash"],
                "upholstery": ["Client Selection"],
                "images": ["/static/images/about-joinery.jpg", "/static/images/about-workshop.jpg"],
                "featured": 0,
            },
        ]

        for p in products_seed:
            conn.execute(
                """INSERT INTO products (
                    shop_id, category_id, subcategory_id, name, slug, sku,
                    short_description, description, price, compare_at_price,
                    materials, dimensions, lead_time, finish_options_json,
                    upholstery_options_json, images_json, stock_qty,
                    is_made_to_order, is_featured, is_active, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 1, ?, ?)""",
                (
                    shop_id,
                    cat_map[p["cat"]],
                    sub_map.get(p["sub"]),
                    p["name"],
                    p["slug"],
                    p["sku"],
                    p["short"],
                    p["desc"],
                    p["price"],
                    p["compare"],
                    p["materials"],
                    p["dimensions"],
                    p["lead"],
                    json.dumps(p["finishes"]),
                    json.dumps(p["upholstery"]),
                    json.dumps(p["images"]),
                    8,
                    p["featured"],
                    now,
                    now,
                ),
            )

    # 5. Seed Featured Slider Items (5 signature pieces)
    existing_slides = conn.execute("SELECT COUNT(*) AS c FROM featured_slides").fetchone()["c"]
    if existing_slides == 0:
        prod_map = {r["slug"]: r["id"] for r in conn.execute("SELECT id, slug FROM products").fetchall()}
        slides = [
            (
                prod_map.get("the-signature-sofa"),
                "VELORA COLLECTION", "Designed for Living.",
                "The Signature Sofa",
                "Comfort meets traditional joinery. A sculptural solid walnut frame cradling deep Belgian linen cushions crafted for warm, unhurried living.",
                "/static/images/featured-sofa.jpg",
                "Explore Collection",
                "the-signature-sofa",
                1,
            ),
            (
                prod_map.get("premium-wooden-platform-bed"),
                "BEDROOM SANCTUARY", "Designed for Living.",
                "Premium Wooden Bed",
                "Rest within calm architectural lines. Hand-finished solid white oak joinery designed for serene mornings and heirloom permanence.",
                "/static/images/cat-bedroom.jpg",
                "Explore Collection",
                "premium-wooden-platform-bed",
                2,
            ),
            (
                prod_map.get("contemporary-dining-table"),
                "GATHER & DINE", "Designed for Living.",
                "Contemporary Dining Table",
                "Book-matched walnut planks hand-rubbed in natural oil. Built to anchor meaningful conversations and generations of family gatherings.",
                "/static/images/cat-dining.jpg",
                "Explore Collection",
                "contemporary-dining-table",
                3,
            ),
            (
                prod_map.get("aurelia-fluted-wardrobe"),
                "TAILORED STORAGE", "Designed for Living.",
                "Custom Wardrobe",
                "Floor-to-ceiling fluted oak cabinetry crafted precisely to your room dimensions, paired with warm brushed brass hardware and quiet soft-close joinery.",
                "/static/images/featured-wardrobe.jpg",
                "Explore Collection",
                "aurelia-fluted-wardrobe",
                4,
            ),
            (
                prod_map.get("kanso-slatted-tv-unit"),
                "LIVING ARCHITECTURE", "Designed for Living.",
                "Wooden TV Unit",
                "Fine vertical timber slats conceal media essentials with calm rhythm, showcasing warm walnut grain and master-crafted sliding doors.",
                "/static/images/featured-tv.jpg",
                "Explore Collection",
                "kanso-slatted-tv-unit",
                5,
            ),
        ]
        for pid, eye, head, title, desc, img, cta, href_slug, order in slides:
            conn.execute(
                """INSERT INTO featured_slides (
                    shop_id, product_id, eyebrow, heading, title, description,
                    image_url, cta_label, cta_href, display_order, is_active
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)""",
                (shop_id, pid, eye, head, title, desc, img, cta, f"#product:{href_slug}", order),
            )

    conn.commit()


def row_to_product(row: sqlite3.Row) -> Dict[str, Any]:
    d = dict(row)
    for key, fallback in (
        ("finish_options_json", []),
        ("upholstery_options_json", []),
        ("images_json", []),
    ):
        try:
            d[key.replace("_json", "")] = json.loads(d.pop(key) or "[]")
        except Exception:
            d[key.replace("_json", "")] = fallback
    d["is_made_to_order"] = bool(d.get("is_made_to_order"))
    d["is_featured"] = bool(d.get("is_featured"))
    d["is_active"] = bool(d.get("is_active"))
    return d


def fetch_order_full(conn: sqlite3.Connection, order_id: int) -> Optional[Dict[str, Any]]:
    row = conn.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not row:
        return None
    order = dict(row)
    items = conn.execute("SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC", (order_id,)).fetchall()
    order["items"] = [dict(i) for i in items]
    progress = conn.execute("SELECT * FROM order_progress WHERE order_id = ? ORDER BY id DESC", (order_id,)).fetchall()
    order["progress"] = [dict(p) for p in progress]
    payments = conn.execute("SELECT * FROM payments WHERE order_id = ? ORDER BY id DESC", (order_id,)).fetchall()
    order["payments"] = [dict(p) for p in payments]
    return order
