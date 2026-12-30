/* VELORA Customer Account Portal
 * Tabs: Orders & Manufacturing Progress | Custom Requests & Quotations | Payments & Invoices | My Reviews | Profile
 */
window.VeloraCustomerPortal = function VeloraCustomerPortal({
  user,
  shop,
  onClose,
  onLogout,
  onUserUpdated,
  onToast,
  onOpenPayment,
  onRefreshStorefront,
}) {
  const { useState, useEffect } = React;
  const I = window.VeloraIcons;
  const API = window.VeloraAPI;
  const sym = (shop && shop.currency_symbol) || "₹";

  const [tab, setTab] = useState("orders");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ orders: [], custom_requests: [], payments: [], reviews: [] });
  const [selectedOrderId, setSelectedOrderId] = useState(null);

  // Review form state
  const [reviewForm, setReviewForm] = useState({
    product_name: "",
    order_id: "",
    rating: 5,
    quote: "",
    highlight_words: "",
  });
  const [reviewPhoto, setReviewPhoto] = useState(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  // Profile state
  const [profile, setProfile] = useState({
    name: user.name || "",
    phone: user.phone || "",
    address: user.address || "",
  });

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await API.request("/api/customer/dashboard");
      setData(res);
      if (res.orders && res.orders.length && !selectedOrderId) {
        setSelectedOrderId(res.orders[0].id);
      }
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleAcceptQuote = async (reqId) => {
    try {
      const res = await API.request(`/api/customer/custom-requests/${reqId}/accept-quote`, {
        method: "POST",
      });
      onToast("Quotation accepted! Your order is ready for payment.", "success");
      await loadDashboard();
      setTab("orders");
      if (res.order) {
        setSelectedOrderId(res.order.id);
      }
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewForm.product_name.trim() || !reviewForm.quote.trim()) {
      onToast("Please enter the furniture piece and your experience.", "error");
      return;
    }
    setSubmittingReview(true);
    try {
      const fd = new FormData();
      fd.append("product_name", reviewForm.product_name);
      fd.append("order_id", reviewForm.order_id);
      fd.append("rating", String(reviewForm.rating));
      fd.append("quote", reviewForm.quote);
      fd.append("highlight_words", reviewForm.highlight_words);
      if (reviewPhoto) fd.append("photo", reviewPhoto);
      await API.request("/api/customer/reviews", { method: "POST", body: fd });
      onToast("Thank you! Your review has been submitted for verification.", "success");
      setReviewForm({ product_name: "", order_id: "", rating: 5, quote: "", highlight_words: "" });
      setReviewPhoto(null);
      await loadDashboard();
      if (onRefreshStorefront) onRefreshStorefront();
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      const res = await API.request("/api/auth/profile", { method: "PUT", body: profile });
      onUserUpdated(res.user);
      onToast("Profile updated.", "success");
    } catch (err) {
      onToast(err.message, "error");
    }
  };

  const activeOrder = data.orders.find((o) => o.id === selectedOrderId) || data.orders[0] || null;
  const tabs = [
    { id: "orders", label: `Orders (${data.orders.length})` },
    { id: "custom", label: `Custom Requests (${data.custom_requests.length})` },
    { id: "payments", label: `Payments & Invoices` },
    { id: "reviews", label: `Reviews` },
    { id: "profile", label: `Profile` },
  ];

  const statusPill = (status) => {
    const s = String(status || "").toLowerCase();
    if (s.includes("paid") || s.includes("delivered") || s.includes("approved")) {
      return "bg-[#E7EFE4] text-[#355A32]";
    }
    if (s.includes("quoted") || s.includes("ready") || s.includes("pending")) {
      return "bg-[#F3E9D7] text-[#79583D]";
    }
    return "bg-linen text-ink";
  };

  return (
    <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-2 sm:p-6">
      <div className="bg-ivory w-full max-w-6xl max-h-[92vh] rounded-2xl shadow-2xl border border-ink/10 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 bg-cream border-b border-ink/10 flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-wood font-semibold">Client Atelier Portal</p>
            <h2 className="font-editorial text-2xl sm:text-3xl text-ink mt-0.5">Welcome, {user.name}</h2>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={onLogout} className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted hover:text-wood px-3 py-2 rounded-full border border-ink/10 hover:bg-white transition">
              <I.Logout className="w-3.5 h-3.5" /> Sign out
            </button>
            <button onClick={onClose} aria-label="Close portal" className="w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center hover:bg-white transition">
              <I.X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-6 bg-cream/60 border-b border-ink/10 flex gap-2 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-4 py-3 text-xs uppercase tracking-[0.12em] font-medium whitespace-nowrap border-b-2 transition ${
                tab === t.id ? "border-wood text-ink" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1">
          {loading ? (
            <div className="py-20 text-center text-muted text-sm">Loading your atelier records…</div>
          ) : (
            <>
              {/* ORDERS & PROGRESS */}
              {tab === "orders" && (
                data.orders.length === 0 ? (
                  <div className="py-16 text-center max-w-md mx-auto">
                    <p className="font-editorial text-2xl text-ink">No orders placed yet</p>
                    <p className="text-sm text-muted mt-2">Explore our handcrafted collections or share a custom furniture idea to begin your first Velora commission.</p>
                    <button onClick={onClose} className="btn-velora-gold mt-6 px-7 py-3 rounded-full text-xs uppercase tracking-[0.16em] font-semibold">
                      Explore Collections
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-5 space-y-3">
                      {data.orders.map((ord) => (
                        <button
                          key={ord.id}
                          onClick={() => setSelectedOrderId(ord.id)}
                          className={`w-full text-left p-4 rounded-xl border transition ${
                            activeOrder && activeOrder.id === ord.id
                              ? "bg-white border-accent shadow-sm"
                              : "bg-cream/60 border-ink/10 hover:bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-ink text-sm">{ord.order_number}</p>
                              <p className="text-xs text-muted mt-0.5">{API.formatDate(ord.created_at)} · {ord.items.length} item(s)</p>
                            </div>
                            <span className={`text-[11px] px-2.5 py-1 rounded-full font-medium ${statusPill(ord.payment_status)}`}>
                              {ord.payment_status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between mt-3 pt-3 border-t border-ink/5">
                            <span className="text-xs text-wood font-medium">{ord.status}</span>
                            <span className="font-medium text-sm text-ink">{API.formatPrice(ord.total_amount, sym)}</span>
                          </div>
                        </button>
                      ))}
                    </div>

                    {activeOrder && (
                      <div className="lg:col-span-7 bg-white rounded-2xl border border-ink/10 p-6 space-y-6">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-ink/10 pb-4">
                          <div>
                            <p className="text-[11px] uppercase tracking-[0.2em] text-accent font-semibold">Order Details</p>
                            <h3 className="font-editorial text-2xl text-ink mt-1">{activeOrder.order_number}</h3>
                            <p className="text-xs text-muted mt-0.5">Invoice: {activeOrder.invoice_number} · Placed {API.formatDate(activeOrder.created_at)}</p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeOrder.payment_status !== "paid" && onOpenPayment && (
                              <button
                                onClick={() => onOpenPayment(activeOrder)}
                                className="btn-velora-gold px-4 py-2 rounded-full text-xs uppercase tracking-wider font-semibold"
                              >
                                Complete Payment
                              </button>
                            )}
                            <a
                              href={`/api/orders/${activeOrder.id}/invoice.pdf`}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-ink/15 text-xs uppercase tracking-wider hover:bg-cream transition"
                            >
                              <I.Download className="w-3.5 h-3.5" /> Invoice PDF
                            </a>
                          </div>
                        </div>

                        {/* Items */}
                        <div className="space-y-3">
                          {activeOrder.items.map((it) => (
                            <div key={it.id} className="flex items-center gap-4 p-3 rounded-xl bg-cream/50">
                              {it.product_image ? (
                                <img src={it.product_image} alt={it.product_name} className="w-16 h-16 object-cover rounded-lg" />
                              ) : (
                                <div className="w-16 h-16 rounded-lg bg-linen flex items-center justify-center text-wood"><I.Image className="w-5 h-5" /></div>
                              )}
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-sm text-ink truncate">{it.product_name}</p>
                                <p className="text-xs text-muted truncate">{it.variant_summary || "Handcrafted to order"}</p>
                                <p className="text-xs text-muted mt-0.5">Qty: {it.quantity}</p>
                              </div>
                              <p className="font-medium text-sm text-ink">{API.formatPrice(it.unit_price * it.quantity, sym)}</p>
                            </div>
                          ))}
                        </div>

                        {/* Totals */}
                        <div className="bg-cream/60 rounded-xl p-4 text-sm space-y-1.5">
                          <div className="flex justify-between text-muted"><span>Subtotal</span><span>{API.formatPrice(activeOrder.subtotal, sym)}</span></div>
                          <div className="flex justify-between text-muted"><span>GST ({Math.round((activeOrder.tax_rate || 0.18) * 100)}%)</span><span>{API.formatPrice(activeOrder.tax_amount, sym)}</span></div>
                          <div className="flex justify-between text-muted"><span>White-Glove Delivery</span><span>Complimentary</span></div>
                          <div className="flex justify-between font-semibold text-ink pt-2 border-t border-ink/10"><span>Total</span><span>{API.formatPrice(activeOrder.total_amount, sym)}</span></div>
                        </div>

                        {/* Manufacturing Progress Timeline & Photos */}
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.2em] text-wood font-semibold mb-4">Manufacturing Progress &amp; Studio Photographs</p>
                          <div className="space-y-4 border-l border-accent/40 pl-5 ml-1">
                            {(activeOrder.progress || []).map((pr) => (
                              <div key={pr.id} className="relative">
                                <span className="absolute -left-[25px] top-1.5 w-2.5 h-2.5 rounded-full bg-wood ring-4 ring-white" />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="font-medium text-sm text-ink">{pr.stage}</p>
                                  <span className="text-[11px] text-muted">{API.formatDate(pr.created_at)}</span>
                                </div>
                                {pr.note && <p className="text-xs text-muted mt-1 leading-relaxed">{pr.note}</p>}
                                {pr.photo_url && (
                                  <a href={pr.photo_url} target="_blank" rel="noreferrer" className="block mt-2.5 w-48 overflow-hidden rounded-xl border border-ink/10">
                                    <img src={pr.photo_url} alt={pr.stage} className="w-full h-32 object-cover hover:scale-105 transition duration-500" />
                                  </a>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              )}

              {/* CUSTOM REQUESTS */}
              {tab === "custom" && (
                data.custom_requests.length === 0 ? (
                  <div className="py-16 text-center max-w-md mx-auto">
                    <p className="font-editorial text-2xl text-ink">No custom requests yet</p>
                    <p className="text-sm text-muted mt-2">Share a photograph of your dream furniture from the Custom Furniture section to receive a tailored quotation.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {data.custom_requests.map((cr) => (
                      <div key={cr.id} className="bg-white rounded-2xl border border-ink/10 p-5 flex flex-col gap-4">
                        <div className="flex items-start gap-4">
                          {cr.design_image_url ? (
                            <img src={cr.design_image_url} alt={cr.category_name} className="w-24 h-24 rounded-xl object-cover shrink-0 border border-ink/10" />
                          ) : (
                            <div className="w-24 h-24 rounded-xl bg-linen flex items-center justify-center text-wood shrink-0"><I.Image className="w-6 h-6" /></div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] uppercase tracking-wider font-semibold text-wood">{cr.reference_code}</span>
                              <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-medium ${statusPill(cr.status)}`}>{cr.status}</span>
                            </div>
                            <h4 className="font-editorial text-xl text-ink mt-1">{cr.category_name}</h4>
                            <p className="text-xs text-muted mt-0.5">Dimensions: {cr.dimensions || "To be finalized"}</p>
                            <p className="text-xs text-muted mt-1 line-clamp-2">{cr.description}</p>
                          </div>
                        </div>

                        {cr.quoted_price ? (
                          <div className="bg-cream rounded-xl p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs uppercase tracking-wider text-muted font-medium">Atelier Quotation</span>
                              <span className="font-editorial text-2xl text-wood">{API.formatPrice(cr.quoted_price, sym)}</span>
                            </div>
                            {cr.quoted_lead_time && <p className="text-xs text-muted">Lead time: {cr.quoted_lead_time}</p>}
                            {cr.quoted_notes && <p className="text-xs text-ink/80">{cr.quoted_notes}</p>}
                            {!cr.converted_order_id ? (
                              <button onClick={() => handleAcceptQuote(cr.id)} className="btn-velora-dark w-full mt-2 py-2.5 rounded-full text-xs uppercase tracking-[0.14em] font-semibold">
                                Approve Quotation &amp; Start Order
                              </button>
                            ) : (
                              <p className="text-xs text-[#355A32] font-medium pt-1">Converted to active workshop order.</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-muted bg-cream/60 rounded-lg px-3 py-2">Our craftsmen are reviewing your design to prepare a tailored quotation.</p>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}

              {/* PAYMENTS & INVOICES */}
              {tab === "payments" && (
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden">
                    <div className="px-5 py-4 border-b border-ink/10 flex items-center justify-between">
                      <h3 className="font-editorial text-xl text-ink">Payment History</h3>
                      <span className="text-xs text-muted">{data.payments.length} transaction(s)</span>
                    </div>
                    {data.payments.length === 0 ? (
                      <p className="p-8 text-sm text-muted text-center">No completed payments recorded yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="bg-cream text-[11px] uppercase tracking-wider text-muted">
                            <tr>
                              <th className="px-5 py-3">Date</th>
                              <th className="px-5 py-3">Order / Invoice</th>
                              <th className="px-5 py-3">Reference</th>
                              <th className="px-5 py-3">Method</th>
                              <th className="px-5 py-3 text-right">Amount</th>
                              <th className="px-5 py-3 text-right">Invoice</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-ink/5">
                            {data.payments.map((pay) => (
                              <tr key={pay.id}>
                                <td className="px-5 py-3 text-muted">{API.formatDate(pay.created_at)}</td>
                                <td className="px-5 py-3 font-medium text-ink">{pay.order_number}</td>
                                <td className="px-5 py-3 text-xs text-muted font-mono">{pay.transaction_ref}</td>
                                <td className="px-5 py-3 text-muted">{pay.method}</td>
                                <td className="px-5 py-3 text-right font-medium text-ink">{API.formatPrice(pay.amount, sym)}</td>
                                <td className="px-5 py-3 text-right">
                                  <a href={`/api/orders/${pay.order_id}/invoice.pdf`} className="inline-flex items-center gap-1 text-xs text-wood hover:underline font-medium">
                                    <I.Download className="w-3.5 h-3.5" /> PDF
                                  </a>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* REVIEWS */}
              {tab === "reviews" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <form onSubmit={handleReviewSubmit} className="lg:col-span-6 bg-white rounded-2xl border border-ink/10 p-6 space-y-4">
                    <h3 className="font-editorial text-2xl text-ink">Share Your Experience</h3>
                    <p className="text-xs text-muted">Reviews appear in our homepage Testimonials showcase after studio verification. We only publish authentic client stories.</p>
                    <div>
                      <label className="velora-label">Purchased Furniture Piece *</label>
                      <input
                        type="text"
                        className="velora-input"
                        placeholder="e.g. The Signature Sofa"
                        value={reviewForm.product_name}
                        onChange={(e) => setReviewForm({ ...reviewForm, product_name: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label className="velora-label">Star Rating</label>
                      <div className="flex gap-1.5">
                        {[1, 2, 3, 4, 5].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setReviewForm({ ...reviewForm, rating: r })}
                            className={`p-1.5 transition ${r <= reviewForm.rating ? "text-wood" : "text-ink/20"}`}
                          >
                            <I.Star className="w-6 h-6" filled={r <= reviewForm.rating} />
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="velora-label">Your Review *</label>
                      <textarea
                        rows={4}
                        className="velora-input"
                        placeholder="Tell us about the wood craftsmanship, comfort, and how it feels in your home."
                        value={reviewForm.quote}
                        onChange={(e) => setReviewForm({ ...reviewForm, quote: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label className="velora-label">Room Photograph (Optional)</label>
                      <input type="file" accept="image/*" onChange={(e) => setReviewPhoto(e.target.files[0] || null)} className="text-xs text-muted" />
                    </div>
                    <button disabled={submittingReview} className="btn-velora-gold px-7 py-3 rounded-full text-xs uppercase tracking-[0.15em] font-semibold">
                      {submittingReview ? "Submitting…" : "Submit Verified Review"}
                    </button>
                  </form>

                  <div className="lg:col-span-6 space-y-3">
                    <h4 className="font-editorial text-xl text-ink">Your Submitted Reviews</h4>
                    {data.reviews.length === 0 ? (
                      <p className="text-sm text-muted bg-white p-6 rounded-2xl border border-ink/10">You haven't submitted a review yet.</p>
                    ) : (
                      data.reviews.map((rv) => (
                        <div key={rv.id} className="bg-white p-5 rounded-2xl border border-ink/10 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-sm text-ink">{rv.product_name}</span>
                            <span className={`text-[11px] px-2.5 py-0.5 rounded-full ${rv.is_approved ? "bg-[#E7EFE4] text-[#355A32]" : "bg-[#F3E9D7] text-[#79583D]"}`}>
                              {rv.is_approved ? "Published" : "Pending verification"}
                            </span>
                          </div>
                          <p className="text-sm text-muted italic">"{rv.quote}"</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* PROFILE */}
              {tab === "profile" && (
                <form onSubmit={handleProfileSave} className="max-w-lg bg-white rounded-2xl border border-ink/10 p-6 space-y-4">
                  <h3 className="font-editorial text-2xl text-ink">Personal Details</h3>
                  <div>
                    <label className="velora-label">Full Name</label>
                    <input className="velora-input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
                  </div>
                  <div>
                    <label className="velora-label">Email Address</label>
                    <input className="velora-input bg-cream/60" value={user.email} disabled />
                  </div>
                  <div>
                    <label className="velora-label">Contact Number</label>
                    <input className="velora-input" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
                  </div>
                  <div>
                    <label className="velora-label">Delivery Address</label>
                    <textarea rows={3} className="velora-input" value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} />
                  </div>
                  <button className="btn-velora-dark px-7 py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold">Save Changes</button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
