/* VELORA API Client & Formatting Utilities */
window.VeloraAPI = {
  async request(path, options = {}) {
    const opts = {
      credentials: "same-origin",
      headers: {},
      ...options,
    };
    if (opts.body && !(opts.body instanceof FormData) && typeof opts.body === "object") {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    const res = await fetch(path, opts);
    const contentType = res.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await res.json() : await res.text();
    if (!res.ok) {
      const msg = (payload && payload.error) || `Request failed (${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.payload = payload;
      throw err;
    }
    return payload;
  },

  formatPrice(amount, symbol = "₹") {
    const n = Number(amount || 0);
    return `${symbol}${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
  },

  formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  },

  storage: {
    getCart() {
      try {
        return JSON.parse(localStorage.getItem("velora_cart_v1") || "[]");
      } catch {
        return [];
      }
    },
    setCart(items) {
      try {
        localStorage.setItem("velora_cart_v1", JSON.stringify(items));
      } catch {}
    },
  },
};
