"""Pure-Python standards-compliant PDF 1.4 luxury invoice generator for VELORA.

No external binary or C library dependencies required. Generates crisp,
print-ready vector A4 invoices with brand header, itemized breakdown,
GST calculation, payment record, and atelier footer.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List


def _pdf_escape(text: Any) -> str:
    s = str(text if text is not None else "")
    # Map common non-Latin-1 symbols cleanly for standard Type1 Helvetica/Times fonts
    replacements = {
        "₹": "INR ",
        "—": "-",
        "–": "-",
        "“": '"',
        "”": '"',
        "’": "'",
        "‘": "'",
        "•": "*",
        "×": "x",
        "\u00a0": " ",
    }
    for src, dst in replacements.items():
        s = s.replace(src, dst)
    s = s.encode("latin-1", "replace").decode("latin-1")
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _money(amount: float, currency: str = "INR") -> str:
    return f"{currency} {float(amount or 0):,.2f}"


class _PDFPageBuilder:
    WIDTH = 595.28   # A4 portrait width (pt)
    HEIGHT = 841.89  # A4 portrait height (pt)

    def __init__(self) -> None:
        self.ops: List[str] = []

    def rect(self, x: float, y: float, w: float, h: float, fill_rgb=None, stroke_rgb=None, line_w: float = 0.75) -> None:
        if fill_rgb is not None:
            r, g, b = fill_rgb
            self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} rg")
        if stroke_rgb is not None:
            r, g, b = stroke_rgb
            self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} RG {line_w:.2f} w")
        mode = "B" if (fill_rgb and stroke_rgb) else ("f" if fill_rgb else "S")
        self.ops.append(f"{x:.2f} {y:.2f} {w:.2f} {h:.2f} re {mode}")

    def line(self, x1: float, y1: float, x2: float, y2: float, stroke_rgb=(0.82, 0.77, 0.69), line_w: float = 0.75) -> None:
        r, g, b = stroke_rgb
        self.ops.append(f"{r:.3f} {g:.3f} {b:.3f} RG {line_w:.2f} w {x1:.2f} {y1:.2f} m {x2:.2f} {y2:.2f} l S")

    def text(self, x: float, y: float, s: str, font: str = "F1", size: float = 10, rgb=(0.16, 0.15, 0.12), align: str = "left") -> None:
        esc = _pdf_escape(s)
        # Approximate text width for right/center alignment (clean for A4 layout)
        if align in ("right", "center"):
            factor = 0.50 if font in ("F1", "F2") else 0.48
            if font in ("F2", "F4"):
                factor += 0.04
            width_est = len(str(s)) * size * factor
            if align == "right":
                x -= width_est
            elif align == "center":
                x -= width_est / 2.0
        r, g, b = rgb
        self.ops.append(
            f"BT /{font} {size:.2f} Tf {r:.3f} {g:.3f} {b:.3f} rg 1 0 0 1 {x:.2f} {y:.2f} Tm ({esc}) Tj ET"
        )

    def wrap_text(self, x: float, y: float, s: str, max_chars: int = 52, line_h: float = 13, font: str = "F1", size: float = 9.5, rgb=(0.16, 0.15, 0.12)) -> float:
        words = str(s or "").split()
        lines: List[str] = []
        current = ""
        for word in words:
            candidate = f"{current} {word}".strip()
            if len(candidate) <= max_chars:
                current = candidate
            else:
                if current:
                    lines.append(current)
                current = word
        if current:
            lines.append(current)
        if not lines:
            lines = [""]
        for ln in lines:
            self.text(x, y, ln, font=font, size=size, rgb=rgb)
            y -= line_h
        return y

    def stream_bytes(self) -> bytes:
        return "\n".join(self.ops).encode("latin-1", "replace")


def generate_invoice_pdf(order: Dict[str, Any], shop: Dict[str, Any], currency: str = "INR") -> bytes:
    """Build and return valid PDF bytes for an order invoice."""
    p = _PDFPageBuilder()

    # Palette matching VELORA brand tokens
    cream = (0.961, 0.945, 0.914)      # #F5F1E9
    linen = (0.918, 0.890, 0.843)      # #EAE3D7
    ink = (0.161, 0.153, 0.122)        # #29271F
    muted = (0.420, 0.392, 0.341)      # #6B6457
    gold = (0.655, 0.545, 0.396)       # #A78B65
    wood = (0.475, 0.345, 0.239)       # #79583D
    white = (1.0, 1.0, 1.0)
    border = (0.835, 0.796, 0.725)

    # Full cream top header band
    p.rect(0, 710, p.WIDTH, 131.89, fill_rgb=cream)
    p.line(0, 710, p.WIDTH, 710, stroke_rgb=gold, line_w=1.5)

    # Brand mark
    p.text(46, 782, "V E L O R A", font="F4", size=24, rgb=ink)
    p.text(46, 763, "CUSTOM FURNITURE & WOODCRAFT", font="F1", size=8.5, rgb=wood)
    p.text(46, 738, shop.get("address", "Design Atelier & Workshop, Bengaluru, India"), font="F1", size=8.5, rgb=muted)
    p.text(46, 725, f"{shop.get('email', 'studio@velora.in')}  |  {shop.get('phone', '+91 98765 43210')}", font="F1", size=8.5, rgb=muted)

    # Invoice label & meta (right)
    inv_no = order.get("invoice_number") or f"INV-{order.get('order_number', 'VL')}"
    created_at = str(order.get("created_at") or datetime.utcnow().isoformat())[:10]
    p.text(549, 786, "TAX INVOICE", font="F2", size=14, rgb=wood, align="right")
    p.text(549, 767, f"Invoice No: {inv_no}", font="F1", size=9, rgb=ink, align="right")
    p.text(549, 753, f"Order No: {order.get('order_number', '')}", font="F1", size=9, rgb=muted, align="right")
    p.text(549, 739, f"Date: {created_at}", font="F1", size=9, rgb=muted, align="right")
    p.text(549, 725, f"Payment Status: {str(order.get('payment_status', 'pending')).upper()}", font="F2", size=8.5, rgb=wood, align="right")

    # Bill To & Shipping cards
    p.rect(46, 594, 244, 92, fill_rgb=white, stroke_rgb=border, line_w=0.6)
    p.rect(305, 594, 244, 92, fill_rgb=white, stroke_rgb=border, line_w=0.6)

    p.text(60, 668, "BILLED TO", font="F2", size=7.8, rgb=gold)
    p.text(60, 650, order.get("customer_name", "Valued Client"), font="F2", size=11, rgb=ink)
    p.text(60, 634, order.get("customer_email", ""), font="F1", size=8.8, rgb=muted)
    p.text(60, 620, order.get("customer_phone", ""), font="F1", size=8.8, rgb=muted)

    p.text(319, 668, "DELIVERY & ORDER DETAILS", font="F2", size=7.8, rgb=gold)
    addr = order.get("shipping_address") or "Atelier pickup / Address confirmed via studio"
    p.wrap_text(319, 650, addr, max_chars=38, line_h=12.5, font="F1", size=8.8, rgb=ink)
    p.text(319, 610, f"Stage: {order.get('status', 'Confirmed')}", font="F2", size=8.5, rgb=wood)

    # Line items table header
    y = 556
    p.rect(46, y, 503, 26, fill_rgb=linen, stroke_rgb=border, line_w=0.6)
    p.text(58, y + 9, "ITEM & SPECIFICATION", font="F2", size=8, rgb=ink)
    p.text(350, y + 9, "QTY", font="F2", size=8, rgb=ink, align="right")
    p.text(440, y + 9, "UNIT PRICE", font="F2", size=8, rgb=ink, align="right")
    p.text(537, y + 9, "AMOUNT", font="F2", size=8, rgb=ink, align="right")

    y -= 6
    items = order.get("items") or []
    for idx, item in enumerate(items[:14]):
        row_h = 34
        y_top = y
        if idx % 2 == 1:
            p.rect(46, y_top - row_h + 6, 503, row_h, fill_rgb=(0.985, 0.978, 0.965))
        title = str(item.get("product_name") or item.get("name") or "Custom Furniture Piece")[:48]
        spec = str(item.get("variant_summary") or item.get("options") or "Handcrafted in solid wood")[:62]
        qty = int(item.get("quantity", 1))
        unit_price = float(item.get("unit_price", 0))
        line_total = unit_price * qty

        p.text(58, y_top - 10, title, font="F2", size=9.2, rgb=ink)
        p.text(58, y_top - 22, spec, font="F1", size=7.8, rgb=muted)
        p.text(350, y_top - 14, str(qty), font="F1", size=9, rgb=ink, align="right")
        p.text(440, y_top - 14, _money(unit_price, currency), font="F1", size=8.8, rgb=muted, align="right")
        p.text(537, y_top - 14, _money(line_total, currency), font="F2", size=9, rgb=ink, align="right")
        p.line(46, y_top - row_h + 6, 549, y_top - row_h + 6, stroke_rgb=border, line_w=0.45)
        y -= row_h

    # Totals box
    y = max(y - 18, 178)
    subtotal = float(order.get("subtotal") or 0)
    tax_amount = float(order.get("tax_amount") or 0)
    shipping = float(order.get("shipping_fee") or 0)
    total = float(order.get("total_amount") or (subtotal + tax_amount + shipping))

    p.rect(318, y - 92, 231, 102, fill_rgb=cream, stroke_rgb=border, line_w=0.6)
    p.text(334, y - 10, "Subtotal", font="F1", size=9, rgb=muted)
    p.text(535, y - 10, _money(subtotal, currency), font="F1", size=9, rgb=ink, align="right")

    p.text(334, y - 28, f"GST ({int(round(float(order.get('tax_rate', 0.18)) * 100))}%)", font="F1", size=9, rgb=muted)
    p.text(535, y - 28, _money(tax_amount, currency), font="F1", size=9, rgb=ink, align="right")

    p.text(334, y - 46, "White-Glove Delivery", font="F1", size=9, rgb=muted)
    p.text(535, y - 46, "Complimentary" if shipping == 0 else _money(shipping, currency), font="F1", size=9, rgb=ink, align="right")

    p.line(334, y - 60, 535, y - 60, stroke_rgb=gold, line_w=1.0)
    p.text(334, y - 78, "TOTAL DUE", font="F2", size=10.5, rgb=wood)
    p.text(535, y - 78, _money(total, currency), font="F2", size=11, rgb=ink, align="right")

    # Payment & craftsmanship notes on left
    p.text(46, y - 10, "PAYMENT & GUARANTEE", font="F2", size=8, rgb=gold)
    p.text(46, y - 26, f"Method: {order.get('payment_method', 'Studio Checkout')}", font="F1", size=8.5, rgb=ink)
    if order.get("payment_ref"):
        p.text(46, y - 40, f"Reference: {order.get('payment_ref')}", font="F1", size=8.5, rgb=muted)
    p.wrap_text(
        46, y - 60,
        "Every Velora piece is made to order using sustainably sourced seasoned hardwood. "
        "Care instructions and a 5-year structural woodcraft warranty accompany delivery.",
        max_chars=44, line_h=12, font="F1", size=8.0, rgb=muted
    )

    # Bottom footer band
    p.line(46, 68, 549, 68, stroke_rgb=border, line_w=0.6)
    p.text(p.WIDTH / 2, 50, "Thank you for inviting Velora craftsmanship into your home.", font="F3", size=10, rgb=wood, align="center")
    p.text(p.WIDTH / 2, 34, "This is a computer-generated invoice issued by Velora Custom Furniture & Woodcraft.", font="F1", size=7.8, rgb=muted, align="center")

    content = p.stream_bytes()

    # Assemble PDF 1.4 objects
    objects: List[bytes] = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        (
            b"3 0 obj << /Type /Page /Parent 2 0 R "
            b"/MediaBox [0 0 595.28 841.89] "
            b"/Resources << /Font << "
            b"/F1 4 0 R /F2 5 0 R /F3 6 0 R /F4 7 0 R "
            b">> >> /Contents 8 0 R >> endobj\n"
        ),
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj\n",
        b"6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >> endobj\n",
        b"7 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >> endobj\n",
        f"8 0 obj << /Length {len(content)} >> stream\n".encode("ascii") + content + b"\nendstream endobj\n",
    ]

    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))

    pdf.extend(
        (
            f"trailer << /Size {len(offsets)} /Root 1 0 R >>\n"
            f"startxref\n{xref_pos}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)
