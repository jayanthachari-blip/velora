/* VELORA Seller Atelier Management Dashboard
 * Complete control over Products, Categories/Subcategories, Orders & Progress Photos,
 * Custom Furniture Quotations, Payments & Invoices, Reviews Moderation, Featured Slider & Shop Settings.
 */
window.VeloraSellerDashboard = function VeloraSellerDashboard({
  user,
  onClose,
  onLogout,
  onToast,
  onRefreshStorefront,
}) {
  const { useState, useEffect } = React;
  const I = window.VeloraIcons;
  const API = window.VeloraAPI;

  const [tab, setTab] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  // Product editor state
  const emptyProd = {
    id: null,
    name: "",
    sku: "",
    category_id: "",
    subcategory_id: "",
    price: "",
    compare_at_price: "",
    short_description: "",
    description: "",
    materials: "",
    dimensions: "",
    lead_time: "3–5 weeks",
    finish_options: "Natural Walnut, Smoked Oak",
    upholstery_options: "",
    images: [],
    is_featured: false,
    is_active: true,
    stock_qty: 5,
  };
  const [prodForm, setProdForm] = useState(null);

  // Category / subcategory forms
  const [newCat, setNewCat] = useState({ name: "", description: "", image_url: "/static/images/featured-sofa.jpg" });
  const [newSub, setNewSub] = useState({ category_id: "", name: "" });

  // Order stage updater
  const [stageOrder, setStageOrder] = useState(null);
  const [stageForm, setStageForm] = useState({ stage: "Hand Joinery & Craftsmanship", note: "", payment_status: "" });
  const [stagePhoto, setStagePhoto] = useState(null);

  // Custom quote editor
  const [quoteReq, setQuoteReq] = useState(null);
  const [quoteForm, setQuoteForm] = useState({ quoted_price: "", quoted_lead_time: "4–6 weeks", quoted_notes: "", status: "Quoted" });

  // Featured slide editor
  const [slideForm, setSlideForm] = useState(null);

  // Shop settings
  const [shopForm, setShopForm] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, pr, ct] = await Promise.all([
        API.request("/api/seller/overview"),
        API.request("/api/products?all=1"),
        API.request("/api/categories"),
      ]);
      setOverview(ov);
      setProducts(pr.products || []);
      setCategories(ct.categories || []);
      setShopForm(ov.shop);
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const sym = (overview && overview.shop && overview.shop.currency_symbol) || "₹";

  const uploadImage = async (file, folder = "products") => {
    const fd = new FormData();
    fd.append("image", file);
    fd.append("folder", folder);
    const res = await API.request("/api/seller/upload", { method: "POST", body: fd });
    return res.url;
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...prodForm,
        category_id: Number(prodForm.category_id),
        subcategory_id: prodForm.subcategory_id ? Number(prodForm.subcategory_id) : null,
        price: Number(prodForm.price),
        compare_at_price: prodForm.compare_at_price ? Number(prodForm.compare_at_price) : null,
        stock_qty: Number(prodForm.stock_qty || 0),
        finish_options: String(prodForm.finish_options || "").split(",").map((s) => s.trim()).filter(Boolean),
        upholstery_options: String(prodForm.upholstery_options || "").split(",").map((s) => s.trim()).filter(Boolean),
      };
      if (prodForm.id) {
        await API.request(`/api/seller/products/${prodForm.id}`, { method: "PUT", body: payload });
        onToast("Product updated.", "success");
      } else {
        await API.request("/api/seller/products", { method: "POST", body: payload });
        onToast("Product added to catalog.", "success");
      }
      setProdForm(null);
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!confirm("Delete this furniture product from the catalog?")) return;
    try {
      await API.request(`/api/seller/products/${id}`, { method: "DELETE" });
      onToast("Product deleted.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    try {
      await API.request("/api/seller/categories", { method: "POST", body: newCat });
      setNewCat({ name: "", description: "", image_url: "/static/images/featured-sofa.jpg" });
      onToast("Category added.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleAddSub = async (e) => {
    e.preventDefault();
    try {
      await API.request("/api/seller/subcategories", { method: "POST", body: newSub });
      setNewSub({ category_id: "", name: "" });
      onToast("Subcategory added.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleUpdateOrderStage = async (e) => {
    e.preventDefault();
    if (!stageOrder) return;
    try {
      const fd = new FormData();
      fd.append("stage", stageForm.stage);
      fd.append("note", stageForm.note);
      if (stageForm.payment_status) fd.append("payment_status", stageForm.payment_status);
      if (stagePhoto) fd.append("photo", stagePhoto);
      await API.request(`/api/seller/orders/${stageOrder.id}/stage`, { method: "POST", body: fd });
      onToast("Order stage & progress photograph updated.", "success");
      setStageOrder(null);
      setStagePhoto(null);
      await loadAll();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleSaveQuote = async (e) => {
    e.preventDefault();
    try {
      await API.request(`/api/seller/custom-requests/${quoteReq.id}`, { method: "PUT", body: quoteForm });
      onToast("Quotation saved and sent to client.", "success");
      setQuoteReq(null);
      await loadAll();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleReviewAction = async (id, patch) => {
    try {
      await API.request(`/api/seller/reviews/${id}`, { method: "PUT", body: patch });
      onToast("Review updated.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleReviewDelete = async (id) => {
    try {
      await API.request(`/api/seller/reviews/${id}`, { method: "DELETE" });
      onToast("Review deleted.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleSaveSlide = async (e) => {
    e.preventDefault();
    try {
      if (slideForm.id) {
        await API.request(`/api/seller/slides/${slideForm.id}`, { method: "PUT", body: slideForm });
      } else {
        await API.request("/api/seller/slides", { method: "POST", body: slideForm });
      }
      onToast("Featured showcase slide saved.", "success");
      setSlideForm(null);
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleSaveShop = async (e) => {
    e.preventDefault();
    try {
      await API.request("/api/seller/shop", { method: "PUT", body: shopForm });
      onToast("Shop settings saved.", "success");
      await loadAll();
      onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const navItems = [
    { id: "overview", label: "Overview" },
    { id: "products", label: `Products (${products.length})` },
    { id: "categories", label: "Categories" },
    { id: "orders", label: `Orders (${overview ? overview.orders.length : 0})` },
    { id: "custom", label: `Custom Requests` },
    { id: "payments", label: "Payments & Invoices" },
    { id: "reviews", label: "Reviews" },
    { id: "slides", label: "Featured Slider" },
    { id: "settings", label: "Shop Settings" },
  ];

  return (
    <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-2 sm:p-5">
      <div className="bg-ivory w-full max-w-7xl h-[93vh] rounded-2xl shadow-2xl border border-ink/10 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-6 py-4 bg-cream border-b border-ink/10 flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-wood font-semibold">Velora Seller Studio</p>
            <h2 className="font-editorial text-2xl sm:text-3xl text-ink">Workshop &amp; Catalog Management</h2>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-muted">{user.email}</span>
            <button onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted hover:text-wood px-3 py-2 rounded-full border border-ink/10 hover:bg-white transition">
              <I.Logout className="w-3.5 h-3.5" /> Sign out
            </button>
            <button onClick={onClose} aria-label="Close dashboard" className="w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center hover:bg-white transition">
              <I.X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 min-h-0 flex-col md:flex-row">
          {/* Sidebar */}
          <aside className="md:w-56 bg-cream/60 border-b md:border-b-0 md:border-r border-ink/10 p-3 flex md:flex-col gap-1 overflow-x-auto">
            {navItems.map((it) => (
              <button
                key={it.id}
                onClick={() => setTab(it.id)}
                className={`px-3.5 py-2.5 rounded-xl text-left text-xs uppercase tracking-[0.1em] font-medium whitespace-nowrap transition ${
                  tab === it.id ? "bg-ink text-ivory" : "text-muted hover:bg-linen hover:text-ink"
                }`}
              >
                {it.label}
              </button>
            ))}
          </aside>

          {/* Main Workspace */}
          <main className="flex-1 p-6 overflow-y-auto">
            {loading || !overview ? (
              <div className="py-20 text-center text-muted text-sm">Loading atelier workspace…</div>
            ) : (
              <>
                {/* OVERVIEW */}
                {tab === "overview" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { label: "Paid Revenue", value: API.formatPrice(overview.stats.revenue, sym) },
                        { label: "Active Orders", value: overview.stats.orders },
                        { label: "Catalog Pieces", value: overview.stats.products },
                        { label: "Open Custom Requests", value: overview.stats.custom_requests_open },
                      ].map((kpi) => (
                        <div key={kpi.label} className="bg-white rounded-2xl border border-ink/10 p-5">
                          <p className="text-[11px] uppercase tracking-[0.16em] text-muted">{kpi.label}</p>
                          <p className="font-editorial text-3xl text-ink mt-2">{kpi.value}</p>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                      <div className="bg-white rounded-2xl border border-ink/10 p-5">
                        <div className="flex items-center justify-between mb-4">
                          <h3 className="font-editorial text-xl text-ink">Recent Custom Inquiries</h3>
                          <button onClick={() => setTab("custom")} className="text-xs text-wood hover:underline">View all</button>
                        </div>
                        {overview.custom_requests.slice(0, 4).length === 0 ? (
                          <p className="text-sm text-muted">No custom furniture inquiries yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {overview.custom_requests.slice(0, 4).map((cr) => (
                              <div key={cr.id} className="flex items-center justify-between p-3 rounded-xl bg-cream/60">
                                <div>
                                  <p className="text-sm font-medium text-ink">{cr.customer_name} · {cr.category_name}</p>
                                  <p className="text-xs text-muted">{cr.reference_code} · {cr.status}</p>
                                </div>
                                {cr.whatsapp_link && (
                                  <a href={cr.whatsapp_link} target="_blank" rel="noreferrer" className="text-xs text-[#2D6A4F] hover:underline font-medium">WhatsApp</a>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="bg-white rounded-2xl border border-ink/10 p-5">
                        <h3 className="font-editorial text-xl text-ink mb-4">Recent Contact Messages</h3>
                        {overview.contact_messages.length === 0 ? (
                          <p className="text-sm text-muted">No studio contact messages yet.</p>
                        ) : (
                          <div className="space-y-3">
                            {overview.contact_messages.slice(0, 4).map((m) => (
                              <div key={m.id} className="p-3 rounded-xl bg-cream/60">
                                <div className="flex justify-between">
                                  <p className="text-sm font-medium text-ink">{m.name}</p>
                                  <span className="text-[11px] text-muted">{API.formatDate(m.created_at)}</span>
                                </div>
                                <p className="text-xs text-muted mt-1">{m.message}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* PRODUCTS CRUD */}
                {tab === "products" && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-editorial text-2xl text-ink">Furniture Catalog</h3>
                      <button
                        onClick={() => setProdForm({ ...emptyProd, category_id: categories[0] ? categories[0].id : "" })}
                        className="btn-velora-gold inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold"
                      >
                        <I.Plus className="w-4 h-4" /> Add Product
                      </button>
                    </div>

                    {prodForm && (
                      <form onSubmit={handleSaveProduct} className="bg-white rounded-2xl border border-accent/40 p-6 space-y-4">
                        <div className="flex justify-between items-center">
                          <h4 className="font-editorial text-xl text-ink">{prodForm.id ? "Edit Furniture Piece" : "New Furniture Piece"}</h4>
                          <button type="button" onClick={() => setProdForm(null)} className="text-muted hover:text-ink"><I.X className="w-4 h-4" /></button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div><label className="velora-label">Name *</label><input required className="velora-input" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} /></div>
                          <div><label className="velora-label">SKU</label><input className="velora-input" value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} /></div>
                          <div><label className="velora-label">Price ({sym}) *</label><input required type="number" className="velora-input" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} /></div>
                          <div>
                            <label className="velora-label">Category *</label>
                            <select required className="velora-input" value={prodForm.category_id} onChange={(e) => setProdForm({ ...prodForm, category_id: e.target.value, subcategory_id: "" })}>
                              <option value="">Select category</option>
                              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="velora-label">Subcategory</label>
                            <select className="velora-input" value={prodForm.subcategory_id || ""} onChange={(e) => setProdForm({ ...prodForm, subcategory_id: e.target.value })}>
                              <option value="">None</option>
                              {((categories.find((c) => String(c.id) === String(prodForm.category_id)) || {}).subcategories || []).map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </select>
                          </div>
                          <div><label className="velora-label">Dimensions</label><input className="velora-input" value={prodForm.dimensions} onChange={(e) => setProdForm({ ...prodForm, dimensions: e.target.value })} /></div>
                          <div><label className="velora-label">Materials</label><input className="velora-input" value={prodForm.materials} onChange={(e) => setProdForm({ ...prodForm, materials: e.target.value })} /></div>
                          <div><label className="velora-label">Lead Time</label><input className="velora-input" value={prodForm.lead_time} onChange={(e) => setProdForm({ ...prodForm, lead_time: e.target.value })} /></div>
                          <div><label className="velora-label">Finishes (comma-sep)</label><input className="velora-input" value={prodForm.finish_options} onChange={(e) => setProdForm({ ...prodForm, finish_options: e.target.value })} /></div>
                        </div>
                        <div><label className="velora-label">Short Description</label><input className="velora-input" value={prodForm.short_description} onChange={(e) => setProdForm({ ...prodForm, short_description: e.target.value })} /></div>
                        <div><label className="velora-label">Full Description</label><textarea rows={3} className="velora-input" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} /></div>
                        <div className="space-y-2">
                          <label className="velora-label">Product Photographs</label>
                          <div className="flex flex-wrap items-center gap-3">
                            {(prodForm.images || []).map((img, i) => (
                              <div key={i} className="relative">
                                <img src={img} className="w-20 h-20 object-cover rounded-lg border border-ink/10" />
                                <button
                                  type="button"
                                  onClick={() => setProdForm({ ...prodForm, images: prodForm.images.filter((_, idx) => idx !== i) })}
                                  className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-ink text-white flex items-center justify-center"
                                ><I.X className="w-3 h-3" /></button>
                              </div>
                            ))}
                            <label className="cursor-pointer px-4 py-2 rounded-full border border-ink/20 text-xs hover:bg-cream transition">
                              Upload Photo
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (e) => {
                                  if (!e.target.files[0]) return;
                                  try {
                                    const url = await uploadImage(e.target.files[0], "products");
                                    setProdForm((prev) => ({ ...prev, images: [...(prev.images || []), url] }));
                                    onToast("Photo uploaded.", "success");
                                  } catch (err) { onToast(err.message, "error"); }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 pt-2">
                          <label className="inline-flex items-center gap-2 text-xs text-ink"><input type="checkbox" checked={prodForm.is_featured} onChange={(e) => setProdForm({ ...prodForm, is_featured: e.target.checked })} /> Featured piece</label>
                          <label className="inline-flex items-center gap-2 text-xs text-ink"><input type="checkbox" checked={prodForm.is_active} onChange={(e) => setProdForm({ ...prodForm, is_active: e.target.checked })} /> Visible in store</label>
                        </div>
                        <div className="flex justify-end gap-3">
                          <button type="button" onClick={() => setProdForm(null)} className="btn-velora-outline px-5 py-2.5 rounded-full text-xs uppercase tracking-wider">Cancel</button>
                          <button className="btn-velora-dark px-6 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold">Save Product</button>
                        </div>
                      </form>
                    )}

                    <div className="bg-white rounded-2xl border border-ink/10 overflow-x-auto">
                      <table className="w-full text-sm text-left">
                        <thead className="bg-cream text-[11px] uppercase tracking-wider text-muted">
                          <tr>
                            <th className="px-4 py-3">Piece</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Price</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink/5">
                          {products.map((p) => (
                            <tr key={p.id}>
                              <td className="px-4 py-3 flex items-center gap-3">
                                <img src={(p.images && p.images[0]) || "/static/images/featured-sofa.jpg"} className="w-12 h-12 rounded-lg object-cover" />
                                <div>
                                  <p className="font-medium text-ink">{p.name}</p>
                                  <p className="text-xs text-muted">{p.sku}</p>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-muted text-xs">{p.category_name}{p.subcategory_name ? ` / ${p.subcategory_name}` : ""}</td>
                              <td className="px-4 py-3 font-medium text-ink">{API.formatPrice(p.price, sym)}</td>
                              <td className="px-4 py-3">
                                <span className={`text-[11px] px-2.5 py-0.5 rounded-full ${p.is_active ? "bg-[#E7EFE4] text-[#355A32]" : "bg-linen text-muted"}`}>
                                  {p.is_active ? "Active" : "Hidden"}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-right space-x-2">
                                <button
                                  onClick={() => setProdForm({
                                    ...p,
                                    finish_options: (p.finish_options || []).join(", "),
                                    upholstery_options: (p.upholstery_options || []).join(", "),
                                    compare_at_price: p.compare_at_price || "",
                                  })}
                                  className="text-xs text-wood hover:underline"
                                >Edit</button>
                                <button onClick={() => handleDeleteProduct(p.id)} className="text-xs text-red-700 hover:underline">Delete</button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* CATEGORIES */}
                {tab === "categories" && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <form onSubmit={handleAddCategory} className="bg-white rounded-2xl border border-ink/10 p-5 space-y-3">
                        <h4 className="font-editorial text-xl text-ink">Add Furniture Category</h4>
                        <input required className="velora-input" placeholder="Category Name" value={newCat.name} onChange={(e) => setNewCat({ ...newCat, name: e.target.value })} />
                        <input className="velora-input" placeholder="Short description" value={newCat.description} onChange={(e) => setNewCat({ ...newCat, description: e.target.value })} />
                        <button className="btn-velora-dark px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold">Create Category</button>
                      </form>
                      <form onSubmit={handleAddSub} className="bg-white rounded-2xl border border-ink/10 p-5 space-y-3">
                        <h4 className="font-editorial text-xl text-ink">Add Subcategory</h4>
                        <select required className="velora-input" value={newSub.category_id} onChange={(e) => setNewSub({ ...newSub, category_id: e.target.value })}>
                          <option value="">Select parent category</option>
                          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                        <input required className="velora-input" placeholder="Subcategory Name" value={newSub.name} onChange={(e) => setNewSub({ ...newSub, name: e.target.value })} />
                        <button className="btn-velora-dark px-5 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold">Create Subcategory</button>
                      </form>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {categories.map((c) => (
                        <div key={c.id} className="bg-white rounded-2xl border border-ink/10 p-4 space-y-3">
                          <img src={c.image_url} className="w-full h-32 object-cover rounded-xl" />
                          <h5 className="font-editorial text-xl text-ink">{c.name}</h5>
                          <div className="flex flex-wrap gap-1.5">
                            {(c.subcategories || []).map((s) => (
                              <span key={s.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-cream text-xs text-ink">
                                {s.name}
                                <button
                                  onClick={async () => {
                                    await API.request(`/api/seller/subcategories/${s.id}`, { method: "DELETE" });
                                    await loadAll();
                                    onRefreshStorefront();
                                  }}
                                  className="text-muted hover:text-red-700"
                                >×</button>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ORDERS & PROGRESS PHOTO UPLOAD */}
                {tab === "orders" && (
                  <div className="space-y-4">
                    <h3 className="font-editorial text-2xl text-ink">Customer Orders &amp; Workshop Stages</h3>
                    {stageOrder && (
                      <form onSubmit={handleUpdateOrderStage} className="bg-white rounded-2xl border border-accent/50 p-6 space-y-4">
                        <div className="flex justify-between items-center">
                          <h4 className="font-editorial text-xl text-ink">Update Progress — {stageOrder.order_number}</h4>
                          <button type="button" onClick={() => setStageOrder(null)}><I.X className="w-4 h-4" /></button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="velora-label">Order Stage</label>
                            <select className="velora-input" value={stageForm.stage} onChange={(e) => setStageForm({ ...stageForm, stage: e.target.value })}>
                              {(overview.order_stages || []).map((s) => <option key={s} value={s}>{s}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="velora-label">Payment Status</label>
                            <select className="velora-input" value={stageForm.payment_status} onChange={(e) => setStageForm({ ...stageForm, payment_status: e.target.value })}>
                              <option value="">Keep current ({stageOrder.payment_status})</option>
                              <option value="pending">Pending</option>
                              <option value="partial">Partial</option>
                              <option value="paid">Paid</option>
                              <option value="refunded">Refunded</option>
                            </select>
                          </div>
                        </div>
                        <div><label className="velora-label">Workshop Note for Client</label><textarea rows={2} className="velora-input" placeholder="e.g. Walnut legs hand-sanded and ready for natural oil finish." value={stageForm.note} onChange={(e) => setStageForm({ ...stageForm, note: e.target.value })} /></div>
                        <div><label className="velora-label">Upload Manufacturing Progress Photograph</label><input type="file" accept="image/*" onChange={(e) => setStagePhoto(e.target.files[0] || null)} className="text-xs" /></div>
                        <button className="btn-velora-gold px-6 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold">Publish Update</button>
                      </form>
                    )}

                    {overview.orders.length === 0 ? (
                      <p className="text-sm text-muted bg-white p-8 rounded-2xl border border-ink/10 text-center">No customer orders yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {overview.orders.map((ord) => (
                          <div key={ord.id} className="bg-white rounded-2xl border border-ink/10 p-5 flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <p className="font-medium text-ink">{ord.order_number} · <span className="text-wood">{ord.status}</span></p>
                              <p className="text-xs text-muted mt-0.5">{ord.customer_name} ({ord.customer_email}) · {API.formatPrice(ord.total_amount, sym)} · Payment: {ord.payment_status}</p>
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setStageOrder(ord); setStageForm({ stage: ord.status, note: "", payment_status: "" }); }}
                                className="btn-velora-dark px-4 py-2 rounded-full text-xs uppercase tracking-wider"
                              >Update Stage &amp; Photo</button>
                              <a href={`/api/orders/${ord.id}/invoice.pdf`} className="px-4 py-2 rounded-full border border-ink/15 text-xs uppercase tracking-wider hover:bg-cream">Invoice PDF</a>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* CUSTOM REQUESTS & QUOTATIONS */}
                {tab === "custom" && (
                  <div className="space-y-4">
                    <h3 className="font-editorial text-2xl text-ink">Custom Furniture Requests</h3>
                    {quoteReq && (
                      <form onSubmit={handleSaveQuote} className="bg-white rounded-2xl border border-accent/50 p-6 space-y-4">
                        <div className="flex justify-between"><h4 className="font-editorial text-xl">Prepare Quotation — {quoteReq.reference_code}</h4><button type="button" onClick={() => setQuoteReq(null)}><I.X className="w-4 h-4" /></button></div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div><label className="velora-label">Quoted Price ({sym}) *</label><input required type="number" className="velora-input" value={quoteForm.quoted_price} onChange={(e) => setQuoteForm({ ...quoteForm, quoted_price: e.target.value })} /></div>
                          <div><label className="velora-label">Lead Time</label><input className="velora-input" value={quoteForm.quoted_lead_time} onChange={(e) => setQuoteForm({ ...quoteForm, quoted_lead_time: e.target.value })} /></div>
                          <div>
                            <label className="velora-label">Status</label>
                            <select className="velora-input" value={quoteForm.status} onChange={(e) => setQuoteForm({ ...quoteForm, status: e.target.value })}>
                              <option>New Inquiry</option><option>Reviewing</option><option>Quoted</option><option>Approved &amp; Ordered</option><option>Archived</option>
                            </select>
                          </div>
                        </div>
                        <textarea rows={2} className="velora-input" placeholder="Timber specification, finish details, delivery notes…" value={quoteForm.quoted_notes} onChange={(e) => setQuoteForm({ ...quoteForm, quoted_notes: e.target.value })} />
                        <button className="btn-velora-gold px-6 py-2.5 rounded-full text-xs uppercase tracking-wider font-semibold">Send Quotation</button>
                      </form>
                    )}

                    {overview.custom_requests.length === 0 ? (
                      <p className="text-sm text-muted bg-white p-8 rounded-2xl border border-ink/10 text-center">No custom design submissions yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {overview.custom_requests.map((cr) => (
                          <div key={cr.id} className="bg-white rounded-2xl border border-ink/10 p-5 flex gap-4">
                            {cr.design_image_url ? (
                              <a href={cr.design_image_url} target="_blank" rel="noreferrer" className="shrink-0"><img src={cr.design_image_url} className="w-24 h-24 object-cover rounded-xl" /></a>
                            ) : (
                              <div className="w-24 h-24 bg-linen rounded-xl flex items-center justify-center text-wood shrink-0"><I.Image className="w-6 h-6" /></div>
                            )}
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-semibold uppercase tracking-wider text-wood">{cr.reference_code}</span>
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-cream">{cr.status}</span>
                              </div>
                              <p className="font-medium text-ink">{cr.customer_name} · {cr.phone}</p>
                              <p className="text-xs text-muted">{cr.category_name} · {cr.dimensions || "Custom size"}</p>
                              <p className="text-xs text-ink/80">{cr.description}</p>
                              <div className="flex flex-wrap gap-2 pt-2">
                                <button onClick={() => { setQuoteReq(cr); setQuoteForm({ quoted_price: cr.quoted_price || "", quoted_lead_time: cr.quoted_lead_time || "4–6 weeks", quoted_notes: cr.quoted_notes || "", status: "Quoted" }); }} className="btn-velora-dark px-3.5 py-1.5 rounded-full text-[11px] uppercase tracking-wider">Prepare Quote</button>
                                {cr.whatsapp_link && <a href={cr.whatsapp_link} target="_blank" rel="noreferrer" className="px-3.5 py-1.5 rounded-full border border-[#2D6A4F]/40 text-[#2D6A4F] text-[11px] uppercase tracking-wider">Open WhatsApp</a>}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* PAYMENTS */}
                {tab === "payments" && (
                  <div className="bg-white rounded-2xl border border-ink/10 overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-cream text-[11px] uppercase tracking-wider text-muted">
                        <tr>
                          <th className="px-5 py-3">Date</th>
                          <th className="px-5 py-3">Customer</th>
                          <th className="px-5 py-3">Order</th>
                          <th className="px-5 py-3">Reference</th>
                          <th className="px-5 py-3 text-right">Amount</th>
                          <th className="px-5 py-3 text-right">Invoice</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-ink/5">
                        {overview.payments.length === 0 ? (
                          <tr><td colSpan={6} className="p-8 text-center text-muted">No recorded payments yet.</td></tr>
                        ) : overview.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-5 py-3 text-muted">{API.formatDate(p.created_at)}</td>
                            <td className="px-5 py-3 text-ink">{p.customer_name}</td>
                            <td className="px-5 py-3 font-medium text-ink">{p.order_number}</td>
                            <td className="px-5 py-3 font-mono text-xs text-muted">{p.transaction_ref}</td>
                            <td className="px-5 py-3 text-right font-medium text-ink">{API.formatPrice(p.amount, sym)}</td>
                            <td className="px-5 py-3 text-right"><a href={`/api/orders/${p.order_id}/invoice.pdf`} className="text-xs text-wood hover:underline">PDF</a></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* REVIEWS MODERATION */}
                {tab === "reviews" && (
                  <div className="space-y-4">
                    <h3 className="font-editorial text-2xl text-ink">Verified Customer Reviews</h3>
                    {overview.reviews.length === 0 ? (
                      <p className="text-sm text-muted bg-white p-8 rounded-2xl border border-ink/10 text-center">No customer reviews submitted yet. Only real customer reviews appear on the homepage.</p>
                    ) : overview.reviews.map((rv) => (
                      <div key={rv.id} className="bg-white rounded-2xl border border-ink/10 p-5 flex flex-wrap justify-between gap-4">
                        <div className="max-w-2xl space-y-1">
                          <p className="font-medium text-ink">{rv.customer_name} — <span className="text-wood">{rv.product_name}</span> ({rv.rating}★)</p>
                          <p className="text-sm text-muted italic">"{rv.quote}"</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => handleReviewAction(rv.id, { is_approved: !rv.is_approved })} className="px-3.5 py-1.5 rounded-full border border-ink/20 text-xs">{rv.is_approved ? "Unpublish" : "Approve & Publish"}</button>
                          <button onClick={() => handleReviewAction(rv.id, { is_featured: !rv.is_featured })} className="px-3.5 py-1.5 rounded-full border border-accent/40 text-xs text-wood">{rv.is_featured ? "Featured" : "Feature"}</button>
                          <button onClick={() => handleReviewDelete(rv.id)} className="text-xs text-red-700 px-2">Delete</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* FEATURED SLIDER */}
                {tab === "slides" && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-editorial text-2xl text-ink">Homepage Featured Slider</h3>
                      <button onClick={() => setSlideForm({ eyebrow: "VELORA COLLECTION", heading: "Designed for Living.", title: "", description: "", image_url: "/static/images/featured-sofa.jpg", cta_label: "Explore Collection", cta_href: "#collections", display_order: overview.featured_slides.length + 1, is_active: true })} className="btn-velora-gold px-5 py-2 rounded-full text-xs uppercase tracking-wider font-semibold">Add Slide</button>
                    </div>
                    {slideForm && (
                      <form onSubmit={handleSaveSlide} className="bg-white rounded-2xl border border-accent/40 p-5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input required className="velora-input" placeholder="Furniture Title" value={slideForm.title} onChange={(e) => setSlideForm({ ...slideForm, title: e.target.value })} />
                          <input className="velora-input" placeholder="Eyebrow" value={slideForm.eyebrow} onChange={(e) => setSlideForm({ ...slideForm, eyebrow: e.target.value })} />
                          <input required className="velora-input" placeholder="Image URL" value={slideForm.image_url} onChange={(e) => setSlideForm({ ...slideForm, image_url: e.target.value })} />
                          <input type="number" className="velora-input" placeholder="Order" value={slideForm.display_order} onChange={(e) => setSlideForm({ ...slideForm, display_order: Number(e.target.value) })} />
                        </div>
                        <textarea rows={2} className="velora-input" placeholder="Matching description" value={slideForm.description} onChange={(e) => setSlideForm({ ...slideForm, description: e.target.value })} />
                        <div className="flex justify-end gap-2">
                          <button type="button" onClick={() => setSlideForm(null)} className="px-4 py-2 text-xs">Cancel</button>
                          <button className="btn-velora-dark px-5 py-2 rounded-full text-xs uppercase tracking-wider">Save Slide</button>
                        </div>
                      </form>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {overview.featured_slides.map((sl) => (
                        <div key={sl.id} className="bg-white rounded-2xl border border-ink/10 p-4 flex gap-4">
                          <img src={sl.image_url} className="w-24 h-28 object-cover rounded-xl shrink-0" />
                          <div className="flex-1 space-y-1">
                            <p className="text-[10px] uppercase tracking-widest text-wood font-semibold">{sl.eyebrow}</p>
                            <p className="font-editorial text-xl text-ink">{sl.title}</p>
                            <p className="text-xs text-muted line-clamp-2">{sl.description}</p>
                            <div className="flex gap-3 pt-2">
                              <button onClick={() => setSlideForm(sl)} className="text-xs text-wood hover:underline">Edit</button>
                              <button onClick={async () => { await API.request(`/api/seller/slides/${sl.id}`, { method: "DELETE" }); await loadAll(); onRefreshStorefront(); }} className="text-xs text-red-700 hover:underline">Delete</button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SHOP SETTINGS */}
                {tab === "settings" && shopForm && (
                  <form onSubmit={handleSaveShop} className="max-w-2xl bg-white rounded-2xl border border-ink/10 p-6 space-y-4">
                    <h3 className="font-editorial text-2xl text-ink">Shop &amp; Integration Settings</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div><label className="velora-label">Brand Name</label><input className="velora-input" value={shopForm.name} onChange={(e) => setShopForm({ ...shopForm, name: e.target.value })} /></div>
                      <div><label className="velora-label">Subtitle</label><input className="velora-input" value={shopForm.subtitle} onChange={(e) => setShopForm({ ...shopForm, subtitle: e.target.value })} /></div>
                      <div><label className="velora-label">Contact Email</label><input className="velora-input" value={shopForm.email} onChange={(e) => setShopForm({ ...shopForm, email: e.target.value })} /></div>
                      <div><label className="velora-label">Phone</label><input className="velora-input" value={shopForm.phone} onChange={(e) => setShopForm({ ...shopForm, phone: e.target.value })} /></div>
                      <div><label className="velora-label">WhatsApp Business Number</label><input className="velora-input" value={shopForm.whatsapp_number} onChange={(e) => setShopForm({ ...shopForm, whatsapp_number: e.target.value })} /></div>
                      <div><label className="velora-label">Instagram URL</label><input className="velora-input" value={shopForm.instagram_url} onChange={(e) => setShopForm({ ...shopForm, instagram_url: e.target.value })} /></div>
                    </div>
                    <div><label className="velora-label">Atelier Address</label><input className="velora-input" value={shopForm.address} onChange={(e) => setShopForm({ ...shopForm, address: e.target.value })} /></div>
                    <div><label className="velora-label">Opening Hours</label><input className="velora-input" value={shopForm.hours} onChange={(e) => setShopForm({ ...shopForm, hours: e.target.value })} /></div>
                    <button className="btn-velora-dark px-7 py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold">Save Settings</button>
                  </form>
                )}
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
