/* VELORA – Custom Furniture & Woodcraft Main Storefront (React 18) */
(function () {
  const { useState, useEffect, useRef, useMemo } = React;
  const I = window.VeloraIcons;
  const API = window.VeloraAPI;

  /* Helper to highlight specific words inside testimonial quote in muted brown (#9E7D63) */
  function HighlightedQuote({ text, highlightWords }) {
    if (!highlightWords || !highlightWords.trim()) return text;
    const phrases = highlightWords.split(",").map((s) => s.trim()).filter(Boolean);
    if (!phrases.length) return text;
    const escaped = phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escaped.join("|")})`, "gi");
    const parts = String(text).split(re);
    return parts.map((part, idx) =>
      phrases.some((ph) => ph.toLowerCase() === part.toLowerCase()) ? (
        <span key={idx} className="text-[#9E7D63]">{part}</span>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    );
  }

  /* Subtle 6-petal asterisk motif matching Reference 3 */
  function BotanicalAsterisk({ className = "" }) {
    return (
      <svg viewBox="0 0 200 200" className={className} fill="currentColor" aria-hidden="true">
        <rect x="82" y="10" width="36" height="180" rx="4" />
        <rect x="82" y="10" width="36" height="180" rx="4" transform="rotate(60 100 100)" />
        <rect x="82" y="10" width="36" height="180" rx="4" transform="rotate(120 100 100)" />
      </svg>
    );
  }

  function App() {
    const [loading, setLoading] = useState(true);
    const [shop, setShop] = useState({
      name: "VELORA",
      subtitle: "Custom Furniture & Woodcraft",
      currency_symbol: "₹",
      tax_rate: 0.18,
      phone: "+91 98765 43210",
      email: "studio@velora.in",
      whatsapp_number: "919876543210",
      address: "42 Artisan Timber Lane, Indiranagar, Bengaluru 560038",
      hours: "Mon – Sat: 10:00 AM – 7:00 PM",
      instagram_url: "https://instagram.com/velora.woodcraft",
    });
    const [categories, setCategories] = useState([]);
    const [products, setProducts] = useState([]);
    const [slides, setSlides] = useState([]);
    const [reviews, setReviews] = useState([]);
    const [user, setUser] = useState(null);
    const [integrationsInfo, setIntegrationsInfo] = useState({});

    // UI state
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenu, setMobileMenu] = useState(false);
    const [expandedCatId, setExpandedCatId] = useState(null); // mobile tap-to-expand
    const [catalogOpen, setCatalogOpen] = useState(false);
    const [activeCatSlug, setActiveCatSlug] = useState("all");
    const [activeSubSlug, setActiveSubSlug] = useState("");
    const [searchQuery, setSearchQuery] = useState("");

    // Featured slider
    const [slideIdx, setSlideIdx] = useState(0);
    const [sliderPaused, setSliderPaused] = useState(false);

    // Testimonial slider
    const [reviewIdx, setReviewIdx] = useState(0);

    // Modals & Drawers
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [cartOpen, setCartOpen] = useState(false);
    const [cart, setCart] = useState(() => API.storage.getCart());
    const [checkoutStep, setCheckoutStep] = useState("cart"); // cart | shipping | payment | done
    const [activePaymentOrder, setActivePaymentOrder] = useState(null);
    const [authOpen, setAuthOpen] = useState(false);
    const [authMode, setAuthMode] = useState("login"); // login | register | seller
    const [customerPortalOpen, setCustomerPortalOpen] = useState(false);
    const [sellerPortalOpen, setSellerPortalOpen] = useState(false);
    const [trackerOpen, setTrackerOpen] = useState(false);
    const [legalModal, setLegalModal] = useState(null); // 'privacy' | 'terms'
    const [toast, setToast] = useState(null);

    const toastTimer = useRef(null);
    const showToast = (message, tone = "info") => {
      setToast({ message, tone });
      clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setToast(null), 4200);
    };

    const sym = shop.currency_symbol || "₹";

    const loadStorefront = async () => {
      try {
        const [boot, prods] = await Promise.all([
          API.request("/api/bootstrap"),
          API.request("/api/products"),
        ]);
        if (boot.shop) setShop(boot.shop);
        setCategories(boot.categories || []);
        setSlides(boot.featured_slides || []);
        setReviews(boot.reviews || []);
        setUser(boot.user || null);
        setIntegrationsInfo(boot.integrations || {});
        setProducts(prods.products || []);
      } catch (err) {
        showToast("Could not connect to Velora server. Please refresh.", "error");
      } finally {
        setLoading(false);
      }
    };

    useEffect(() => {
      loadStorefront();
    }, []);

    useEffect(() => {
      API.storage.setCart(cart);
    }, [cart]);

    useEffect(() => {
      const onScroll = () => setScrolled(window.scrollY > 48);
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }, []);

    // Featured slider auto-advance every 5.5 seconds
    useEffect(() => {
      if (slides.length <= 1 || sliderPaused) return;
      const t = setInterval(() => {
        setSlideIdx((prev) => (prev + 1) % slides.length);
      }, 5500);
      return () => clearInterval(t);
    }, [slides.length, sliderPaused]);

    const cartCount = useMemo(() => cart.reduce((acc, it) => acc + it.quantity, 0), [cart]);
    const cartSubtotal = useMemo(() => cart.reduce((acc, it) => acc + it.unit_price * it.quantity, 0), [cart]);
    const cartTax = Math.round(cartSubtotal * Number(shop.tax_rate || 0.18));
    const cartTotal = cartSubtotal + cartTax;

    const addToCart = (product, variantSummary = "", qty = 1) => {
      const key = `${product.id}::${variantSummary}`;
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.key === key);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
          return next;
        }
        return [
          ...prev,
          {
            key,
            product_id: product.id,
            name: product.name,
            unit_price: Number(product.price),
            image: (product.images && product.images[0]) || "/static/images/featured-sofa.jpg",
            variant_summary: variantSummary,
            quantity: qty,
          },
        ];
      });
      showToast(`${product.name} added to your cart.`, "success");
    };

    const updateCartQty = (key, delta) => {
      setCart((prev) =>
        prev
          .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
          .filter((i) => i.quantity > 0)
      );
    };

    const openCatalog = (catSlug = "all", subSlug = "") => {
      setActiveCatSlug(catSlug);
      setActiveSubSlug(subSlug);
      setCatalogOpen(true);
      const el = document.getElementById("catalog-showcase");
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    };

    const handleSlideExplore = (slide) => {
      if (slide.product_id) {
        const found = products.find((p) => p.id === slide.product_id);
        if (found) {
          setSelectedProduct(found);
          return;
        }
      }
      if (slide.cta_href && slide.cta_href.startsWith("#product:")) {
        const slug = slide.cta_href.replace("#product:", "");
        const found = products.find((p) => p.slug === slug);
        if (found) {
          setSelectedProduct(found);
          return;
        }
      }
      openCatalog("all");
    };

    const filteredProducts = useMemo(() => {
      return products.filter((p) => {
        if (activeCatSlug !== "all" && p.category_slug !== activeCatSlug) return false;
        if (activeSubSlug && p.subcategory_slug !== activeSubSlug) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            (p.short_description || "").toLowerCase().includes(q) ||
            (p.materials || "").toLowerCase().includes(q) ||
            (p.category_name || "").toLowerCase().includes(q)
          );
        }
        return true;
      });
    }, [products, activeCatSlug, activeSubSlug, searchQuery]);

    const handleLogout = async () => {
      await API.request("/api/auth/logout", { method: "POST" });
      setUser(null);
      setCustomerPortalOpen(false);
      setSellerPortalOpen(false);
      showToast("Signed out safely.", "info");
    };

    const handleOpenAccount = () => {
      if (!user) {
        setAuthMode("login");
        setAuthOpen(true);
      } else if (user.role === "seller" || user.role === "admin") {
        setSellerPortalOpen(true);
      } else {
        setCustomerPortalOpen(true);
      }
    };

    const activeSlide = slides[slideIdx] || null;
    const hasRealReviews = reviews.length > 0;
    const activeReview = hasRealReviews ? reviews[reviewIdx % reviews.length] : null;

    // Reference-3-inspired authentic editorial slides when no real customer reviews exist yet
    const authenticEmptySlides = [
      {
        quote: "Every Velora piece is crafted to earn its story in real homes. Once delivered, verified clients share their experience here.",
        highlights: "real homes, verified clients",
        label: "Verified Client Reviews",
        sub: "No fabricated quotes — awaiting first published home stories",
        image: "/static/images/testimonial-armchair.jpg",
      },
      {
        quote: "From solid walnut dining tables to tailored linen sofas, our atelier invites homeowners to review craftsmanship after delivery.",
        highlights: "solid walnut, tailored linen",
        label: "Share Your Experience",
        sub: "Sign in to submit a review with your room photograph",
        image: "/static/images/featured-sofa.jpg",
      },
      {
        quote: "Authentic feedback guides every joint we cut and every finish we hand-rub inside our workshop.",
        highlights: "Authentic feedback, hand-rub",
        label: "Velora Promise",
        sub: "Only genuine, verified customer voices are published",
        image: "/static/images/cat-dining.jpg",
      },
    ];
    const [emptyRevIdx, setEmptyRevIdx] = useState(0);
    const activeEmpty = authenticEmptySlides[emptyRevIdx % authenticEmptySlides.length];

    return (
      <div className="min-h-screen bg-cream text-ink">
        {/* ================= HEADER (Integrated over Hero, matches Ref 1) ================= */}
        <header
          className={`velora-header fixed top-0 inset-x-0 z-40 ${
            scrolled ? "scrolled py-3.5" : "py-6"
          }`}
        >
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 flex items-center justify-between gap-4">
            {/* Brand Wordmark */}
            <a href="#top" className="flex flex-col leading-none group">
              <span className="font-editorial text-2xl sm:text-[26px] tracking-[0.22em] text-ink font-normal">
                VELORA
              </span>
              <span className="text-[10px] tracking-[0.18em] uppercase text-ink/70 mt-1">
                Custom Furniture &amp; Woodcraft
              </span>
            </a>

            {/* Desktop Nav */}
            <nav className="hidden lg:flex items-center gap-8 text-[14px] font-medium text-ink/90">
              <a href="#collections" className="hover:text-wood transition">Collections</a>
              <a href="#custom" className="hover:text-wood transition">Custom Furniture</a>
              <a href="#about" className="hover:text-wood transition">About</a>
              <a href="#contact" className="hover:text-wood transition">Contact</a>
              <button onClick={handleOpenAccount} className="hover:text-wood transition inline-flex items-center gap-1.5">
                {user ? (
                  <>
                    <I.User className="w-4 h-4" />
                    <span>{user.role === "seller" ? "Seller Studio" : user.name.split(" ")[0]}</span>
                  </>
                ) : (
                  "Login"
                )}
              </button>
              <button
                onClick={() => { setCheckoutStep("cart"); setCartOpen(true); }}
                aria-label="Open shopping cart"
                className="relative p-1.5 text-ink hover:text-wood transition"
              >
                <I.Cart className="w-5 h-5" strokeWidth={1.6} />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1.5 min-w-[18px] h-[18px] rounded-full bg-wood text-white text-[10px] font-semibold flex items-center justify-center px-1">
                    {cartCount}
                  </span>
                )}
              </button>
            </nav>

            {/* Mobile Nav Trigger */}
            <div className="flex lg:hidden items-center gap-3">
              <button
                onClick={() => { setCheckoutStep("cart"); setCartOpen(true); }}
                aria-label="Open shopping cart"
                className="relative p-1.5 text-ink"
              >
                <I.Cart className="w-5 h-5" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] rounded-full bg-wood text-white text-[10px] font-semibold flex items-center justify-center">
                    {cartCount}
                  </span>
                )}
              </button>
              <button onClick={() => setMobileMenu(true)} aria-label="Open menu" className="p-1.5 text-ink">
                <I.Menu className="w-6 h-6" />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenu && (
          <div className="fixed inset-0 z-50 velora-modal-backdrop flex justify-end lg:hidden">
            <div className="bg-ivory w-80 max-w-[85vw] h-full p-6 flex flex-col justify-between shadow-2xl">
              <div>
                <div className="flex items-center justify-between border-b border-ink/10 pb-4">
                  <span className="font-editorial text-2xl tracking-[0.2em]">VELORA</span>
                  <button onClick={() => setMobileMenu(false)}><I.X className="w-5 h-5" /></button>
                </div>
                <div className="flex flex-col gap-5 mt-8 text-base font-medium">
                  <a href="#collections" onClick={() => setMobileMenu(false)}>Collections</a>
                  <a href="#featured" onClick={() => setMobileMenu(false)}>Featured Showcase</a>
                  <a href="#custom" onClick={() => setMobileMenu(false)}>Custom Furniture</a>
                  <a href="#testimonials" onClick={() => setMobileMenu(false)}>Testimonials</a>
                  <a href="#about" onClick={() => setMobileMenu(false)}>About Velora</a>
                  <a href="#contact" onClick={() => setMobileMenu(false)}>Contact</a>
                  <button onClick={() => { setMobileMenu(false); setTrackerOpen(true); }} className="text-left text-wood">Track Order</button>
                  <button onClick={() => { setMobileMenu(false); handleOpenAccount(); }} className="text-left">
                    {user ? `Account (${user.name})` : "Customer / Seller Login"}
                  </button>
                </div>
              </div>
              <p className="text-xs text-muted">Velora — Custom Furniture &amp; Woodcraft</p>
            </div>
          </div>
        )}

        {/* ================= SECTION 1: HERO (Faithfully recreates Reference 1) ================= */}
        <section id="top" className="relative w-full min-h-[92vh] lg:min-h-screen flex items-center overflow-hidden bg-cream">
          {/* Background architectural photograph */}
          <img
            src="/static/images/hero-living.jpg"
            alt="Sunlit luxury Velora living room featuring a curved cream bouclé sofa and arched window"
            className="absolute inset-0 w-full h-full object-cover object-center lg:object-[62%_center]"
          />
          {/* Subtle left scrim preserving window light while ensuring razor-sharp typography */}
          <div className="absolute inset-0 hero-left-scrim" />

          <div className="relative z-10 max-w-[1440px] w-full mx-auto px-6 md:px-12 pt-28 pb-24">
            <div className="max-w-xl">
              <h1 className="font-editorial text-[48px] sm:text-[62px] lg:text-[74px] leading-[1.03] tracking-[0.04em] font-normal text-ink uppercase">
                CRAFTING THE
                <br />
                ART OF LIVING
              </h1>
              <p className="mt-6 text-[15px] sm:text-[17px] leading-[1.65] text-ink/85 max-w-md font-normal">
                Discover handcrafted furniture, thoughtfully designed to transform your space into a place of comfort, elegance and timeless beauty.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <a
                  href="#collections"
                  className="btn-velora-gold inline-flex items-center justify-center rounded-full px-8 py-4 text-[12px] sm:text-[13px] tracking-[0.16em] uppercase font-semibold"
                >
                  Explore Collections
                </a>
              </div>
            </div>
          </div>

          {/* Scroll to Discover indicator */}
          <a
            href="#collections"
            className="absolute bottom-7 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2 text-xs tracking-[0.08em] text-white/95 drop-shadow-[0_1px_6px_rgba(41,39,31,0.55)] hover:opacity-100 transition"
          >
            <span>Scroll to Discover</span>
            <I.ArrowDown className="w-4 h-4 scroll-arrow" strokeWidth={1.6} />
          </a>
        </section>

        {/* ================= SECTION 2: COLLECTIONS / 6 CATEGORIES ================= */}
        <section id="collections" className="py-20 lg:py-28 bg-cream">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
              <div className="max-w-xl">
                <p className="text-[11px] uppercase tracking-[0.26em] text-wood font-semibold">Velora Collections</p>
                <h2 className="font-editorial text-4xl sm:text-5xl text-ink mt-3 leading-tight">
                  Explore Our Collections
                </h2>
                <p className="text-muted text-[15px] sm:text-base mt-3 leading-relaxed">
                  Thoughtfully crafted furniture for every corner of your home.
                </p>
              </div>
              <button
                onClick={() => openCatalog("all")}
                className="self-start md:self-auto inline-flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-ink font-semibold border-b border-ink/30 pb-1 hover:border-wood hover:text-wood transition"
              >
                View All Pieces <I.ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-7">
              {categories.map((cat) => {
                const isExpanded = expandedCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className="category-card group relative rounded-2xl overflow-hidden bg-linen shadow-editorial cursor-pointer"
                  >
                    <div
                      className="relative aspect-[4/5] w-full overflow-hidden"
                      onClick={() => {
                        if (window.innerWidth < 768) {
                          setExpandedCatId(isExpanded ? null : cat.id);
                        } else {
                          openCatalog(cat.slug);
                        }
                      }}
                    >
                      <img
                        src={cat.image_url}
                        alt={cat.name}
                        className="category-img w-full h-full object-cover"
                      />
                      {/* Gentle warm gradient at bottom so titles stay effortlessly legible */}
                      <div className="absolute inset-0 bg-gradient-to-t from-[#29271F]/72 via-[#29271F]/16 to-transparent" />

                      {/* Category title always visible at bottom */}
                      <div className="absolute inset-x-0 bottom-0 p-6 flex flex-col justify-end">
                        <div className="flex items-end justify-between gap-3">
                          <div>
                            <h3 className="font-editorial text-3xl text-white font-normal leading-none">
                              {cat.name}
                            </h3>
                            <p className="text-xs text-white/80 mt-2 max-w-xs hidden sm:block">
                              {(cat.subcategories || []).length} curated subcategories
                            </p>
                          </div>
                          <span className="md:hidden w-8 h-8 rounded-full bg-ivory/25 backdrop-blur-sm text-white flex items-center justify-center">
                            {isExpanded ? <I.ChevronUp className="w-4 h-4" /> : <I.ChevronDown className="w-4 h-4" />}
                          </span>
                        </div>

                        {/* Desktop Hover Subcategory Reveal */}
                        <div className="category-overlay-panel hidden md:block mt-4 pt-4 border-t border-white/25">
                          <div className="flex flex-wrap gap-2">
                            {(cat.subcategories || []).map((sub) => (
                              <button
                                key={sub.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openCatalog(cat.slug, sub.slug);
                                }}
                                className="px-3.5 py-1.5 rounded-full bg-ivory/92 text-ink text-xs font-medium hover:bg-goldbtn hover:text-white transition"
                              >
                                {sub.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Mobile tap-to-expand subcategories */}
                    {isExpanded && (
                      <div className="md:hidden bg-ivory px-5 py-4 border-t border-ink/10 space-y-3">
                        <p className="text-xs text-muted">{cat.description}</p>
                        <div className="flex flex-wrap gap-2">
                          {(cat.subcategories || []).map((sub) => (
                            <button
                              key={sub.id}
                              onClick={() => openCatalog(cat.slug, sub.slug)}
                              className="px-3.5 py-1.5 rounded-full bg-linen text-ink text-xs font-medium"
                            >
                              {sub.name}
                            </button>
                          ))}
                          <button
                            onClick={() => openCatalog(cat.slug)}
                            className="px-3.5 py-1.5 rounded-full bg-wood text-white text-xs font-medium"
                          >
                            Explore All
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ================= SECTION 3: INTERACTIVE CATALOG SHOWCASE ================= */}
        {catalogOpen && (
          <section id="catalog-showcase" className="py-16 bg-ivory border-y border-ink/8">
            <div className="max-w-[1440px] mx-auto px-6 md:px-12">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.22em] text-wood font-semibold">Shop Handcrafted Pieces</p>
                  <h2 className="font-editorial text-3xl sm:text-4xl text-ink mt-1">
                    {activeCatSlug === "all"
                      ? "All Velora Collections"
                      : (categories.find((c) => c.slug === activeCatSlug) || {}).name || "Collection"}
                  </h2>
                </div>
                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-72">
                    <I.Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search sofas, walnut, tables…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="velora-input pl-10 py-2.5 text-sm rounded-full"
                    />
                  </div>
                  <button
                    onClick={() => setCatalogOpen(false)}
                    className="p-2.5 rounded-full border border-ink/15 hover:bg-cream transition"
                    aria-label="Hide catalog"
                  >
                    <I.X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-wrap gap-2 mb-6">
                <button
                  onClick={() => { setActiveCatSlug("all"); setActiveSubSlug(""); }}
                  className={`px-4 py-2 rounded-full text-xs uppercase tracking-[0.1em] font-medium transition ${
                    activeCatSlug === "all" ? "bg-ink text-ivory" : "bg-cream text-muted hover:text-ink"
                  }`}
                >
                  All Pieces
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => { setActiveCatSlug(cat.slug); setActiveSubSlug(""); }}
                    className={`px-4 py-2 rounded-full text-xs uppercase tracking-[0.1em] font-medium transition ${
                      activeCatSlug === cat.slug ? "bg-ink text-ivory" : "bg-cream text-muted hover:text-ink"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Subcategory Pills */}
              {activeCatSlug !== "all" && (
                <div className="flex flex-wrap gap-2 mb-8">
                  <button
                    onClick={() => setActiveSubSlug("")}
                    className={`px-3.5 py-1.5 rounded-full text-xs border transition ${
                      !activeSubSlug ? "border-wood bg-wood/10 text-wood font-medium" : "border-ink/10 text-muted"
                    }`}
                  >
                    All
                  </button>
                  {((categories.find((c) => c.slug === activeCatSlug) || {}).subcategories || []).map((sub) => (
                    <button
                      key={sub.id}
                      onClick={() => setActiveSubSlug(sub.slug)}
                      className={`px-3.5 py-1.5 rounded-full text-xs border transition ${
                        activeSubSlug === sub.slug ? "border-wood bg-wood/10 text-wood font-medium" : "border-ink/10 text-muted"
                      }`}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Product Grid */}
              {filteredProducts.length === 0 ? (
                <div className="py-16 text-center text-muted">
                  No furniture pieces match this filter yet. Try clearing the search or explore another collection.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-7">
                  {filteredProducts.map((p) => (
                    <article
                      key={p.id}
                      className="group bg-cream/60 rounded-2xl overflow-hidden flex flex-col transition hover:shadow-editorial"
                    >
                      <button
                        onClick={() => setSelectedProduct(p)}
                        className="relative aspect-[4/5] overflow-hidden bg-linen text-left"
                      >
                        <img
                          src={(p.images && p.images[0]) || "/static/images/featured-sofa.jpg"}
                          alt={p.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-700"
                        />
                        {p.is_featured && (
                          <span className="absolute top-3.5 left-3.5 bg-ivory/92 text-wood text-[10px] uppercase tracking-[0.18em] font-semibold px-3 py-1 rounded-full">
                            Signature
                          </span>
                        )}
                      </button>
                      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-[0.14em] text-muted">{p.subcategory_name || p.category_name}</p>
                          <h3
                            onClick={() => setSelectedProduct(p)}
                            className="font-editorial text-2xl text-ink mt-1 cursor-pointer hover:text-wood transition"
                          >
                            {p.name}
                          </h3>
                          <p className="text-xs text-muted mt-1.5 line-clamp-2 leading-relaxed">{p.short_description}</p>
                        </div>
                        <div className="flex items-center justify-between pt-3 border-t border-ink/8">
                          <div>
                            <p className="font-medium text-ink">{API.formatPrice(p.price, sym)}</p>
                            {p.compare_at_price && (
                              <p className="text-[11px] text-muted line-through">{API.formatPrice(p.compare_at_price, sym)}</p>
                            )}
                          </div>
                          <button
                            onClick={() => setSelectedProduct(p)}
                            className="px-4 py-2 rounded-full border border-ink/20 text-[11px] uppercase tracking-[0.12em] font-medium hover:bg-ink hover:text-ivory transition"
                          >
                            View Piece
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* ================= SECTION 4: FEATURED SLIDER (Matches Ref 2 structure on warm linen!) ================= */}
        {activeSlide && (
          <section
            id="featured"
            className="py-20 lg:py-28 bg-linen"
            onMouseEnter={() => setSliderPaused(true)}
            onMouseLeave={() => setSliderPaused(false)}
          >
            <div className="max-w-[1360px] mx-auto px-6 md:px-12">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
                {/* Left large rounded photograph */}
                <div className="lg:col-span-6 relative">
                  <div className="aspect-[4/5] w-full max-w-[540px] mx-auto rounded-[28px] overflow-hidden shadow-editorial bg-sand">
                    <img
                      key={activeSlide.id}
                      src={activeSlide.image_url}
                      alt={activeSlide.title}
                      className="w-full h-full object-cover image-reveal"
                    />
                  </div>
                </div>

                {/* Right matching typography & controls */}
                <div className="lg:col-span-6 max-w-lg mx-auto lg:mx-0">
                  <div key={`txt-${activeSlide.id}`} className="fade-slide">
                    <p className="text-[12px] uppercase tracking-[0.26em] text-wood font-semibold">
                      {activeSlide.eyebrow || "VELORA COLLECTION"}
                    </p>
                    <h2 className="font-editorial text-4xl sm:text-5xl lg:text-[56px] text-ink leading-[1.08] mt-3">
                      {activeSlide.heading || "Designed for Living."}
                    </h2>
                    <h3 className="text-xl sm:text-2xl text-wood font-medium mt-5">
                      {activeSlide.title}
                    </h3>
                    <p className="text-[15px] sm:text-base text-ink/75 leading-[1.75] mt-4">
                      {activeSlide.description}
                    </p>
                    <button
                      onClick={() => handleSlideExplore(activeSlide)}
                      className="mt-8 inline-flex items-center gap-2.5 text-sm font-semibold text-ink hover:text-wood group transition"
                    >
                      <span className="border-b border-ink/40 pb-0.5 group-hover:border-wood">
                        {activeSlide.cta_label || "Explore Collection"}
                      </span>
                      <I.ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>

                  {/* Manual navigation arrows + dots */}
                  <div className="mt-12 pt-8 border-t border-ink/10 flex items-center justify-between gap-6">
                    <div className="flex items-center gap-2.5">
                      {slides.map((sl, i) => (
                        <button
                          key={sl.id}
                          onClick={() => setSlideIdx(i)}
                          aria-label={`View slide ${i + 1}: ${sl.title}`}
                          className={`h-2 rounded-full transition-all duration-300 ${
                            i === slideIdx ? "w-8 bg-wood" : "w-2 bg-ink/20 hover:bg-ink/40"
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setSlideIdx((slideIdx - 1 + slides.length) % slides.length)}
                        aria-label="Previous featured piece"
                        className="w-11 h-11 rounded-full border border-ink/20 flex items-center justify-center text-ink hover:bg-ink hover:text-ivory transition"
                      >
                        <I.ArrowLeft className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setSlideIdx((slideIdx + 1) % slides.length)}
                        aria-label="Next featured piece"
                        className="w-11 h-11 rounded-full border border-ink/20 flex items-center justify-center text-ink hover:bg-ink hover:text-ivory transition"
                      >
                        <I.ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ================= SECTION 5: TESTIMONIALS (Faithfully recreates Reference 3) ================= */}
        <section id="testimonials" className="py-24 lg:py-32 bg-ivory relative overflow-hidden">
          <div className="max-w-[1360px] mx-auto px-6 md:px-12 relative">
            {/* Centered Header */}
            <div className="text-center max-w-xl mx-auto mb-16 lg:mb-20">
              <p className="text-lg font-medium text-[#8C6E54]">Our Testimonials</p>
              <p className="text-sm sm:text-[15px] text-ink/75 mt-3">
                Discover the experiences of customers who have made Velora part of their homes.
              </p>
            </div>

            <div className="relative flex items-center">
              {/* Left floating arrow */}
              <button
                onClick={() =>
                  hasRealReviews
                    ? setReviewIdx((reviewIdx - 1 + reviews.length) % reviews.length)
                    : setEmptyRevIdx((emptyRevIdx - 1 + authenticEmptySlides.length) % authenticEmptySlides.length)
                }
                aria-label="Previous testimonial"
                className="hidden md:flex shrink-0 mr-6 lg:mr-10 w-10 h-10 items-center justify-center text-ink/35 hover:text-wood transition"
              >
                <I.ArrowLeft className="w-6 h-6" strokeWidth={2} />
              </button>

              {/* Main 2-column content */}
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
                {/* Left oversized typography + customer info */}
                <div className="lg:col-span-7 flex gap-4 sm:gap-6 items-start">
                  <span className="font-serif text-[72px] sm:text-[96px] leading-[0.72] text-[#C8BEB0] select-none shrink-0 mt-1">
                    “
                  </span>
                  <div className="flex-1">
                    {hasRealReviews && activeReview ? (
                      <div key={activeReview.id} className="fade-slide">
                        <blockquote className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.22] font-medium tracking-[-0.015em] text-ink">
                          <HighlightedQuote text={activeReview.quote} highlightWords={activeReview.highlight_words} />
                        </blockquote>
                        <div className="mt-10 flex items-center gap-4">
                          {activeReview.customer_avatar ? (
                            <img src={activeReview.customer_avatar} alt={activeReview.customer_name} className="w-16 h-16 rounded-xl object-cover border border-ink/10" />
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-[#D8D3CC] flex items-center justify-center font-editorial text-2xl text-ink">
                              {activeReview.customer_name.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-base text-ink">{activeReview.customer_name}</p>
                            <p className="text-xs text-muted mt-0.5">Verified Buyer · {activeReview.product_name}</p>
                            <div className="flex items-center gap-1 mt-1.5 text-[#A78B65]">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <I.Star key={n} className="w-3.5 h-3.5" filled={n <= activeReview.rating} />
                              ))}
                              <span className="text-xs font-semibold text-ink ml-1">{Number(activeReview.rating).toFixed(1)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div key={`empty-${emptyRevIdx}`} className="fade-slide">
                        <blockquote className="text-3xl sm:text-4xl lg:text-[40px] leading-[1.24] font-medium tracking-[-0.015em] text-ink">
                          <HighlightedQuote text={activeEmpty.quote} highlightWords={activeEmpty.highlights} />
                        </blockquote>
                        <div className="mt-10 flex flex-wrap items-center gap-4">
                          <div className="w-16 h-16 rounded-xl bg-[#CFCBC6]/80 flex items-center justify-center text-wood">
                            <I.Sparkles className="w-6 h-6" />
                          </div>
                          <div>
                            <p className="font-semibold text-base text-ink">{activeEmpty.label}</p>
                            <p className="text-xs text-muted mt-0.5">{activeEmpty.sub}</p>
                            <button
                              onClick={() => {
                                if (user) setCustomerPortalOpen(true);
                                else { setAuthMode("login"); setAuthOpen(true); }
                              }}
                              className="mt-2 inline-flex items-center gap-1.5 text-xs uppercase tracking-[0.14em] font-semibold text-wood hover:underline"
                            >
                              Write a Verified Review <I.ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right rounded furniture photograph with translucent asterisk motif */}
                <div className="lg:col-span-5 relative flex flex-col items-center">
                  {/* Soft botanical asterisk behind lower-left corner */}
                  <BotanicalAsterisk className="hidden sm:block absolute -left-10 -bottom-6 w-44 h-44 text-[#E6DDD1] pointer-events-none select-none z-0" />
                  <div className="relative z-10 w-full max-w-[380px] aspect-[4/5] rounded-2xl overflow-hidden border border-ink/15 shadow-editorial bg-cream">
                    <img
                      key={hasRealReviews && activeReview ? activeReview.id : emptyRevIdx}
                      src={
                        hasRealReviews && activeReview && activeReview.photo_url
                          ? activeReview.photo_url
                          : activeEmpty.image
                      }
                      alt="Handcrafted Velora furniture in a serene warm ivory interior"
                      className="w-full h-full object-cover image-reveal"
                    />
                  </div>
                  {/* Pagination dots centered below image (matches Reference 3) */}
                  <div className="relative z-10 flex items-center gap-2.5 mt-7">
                    {(hasRealReviews ? reviews : authenticEmptySlides).map((_, i) => {
                      const active = hasRealReviews ? i === reviewIdx : i === emptyRevIdx;
                      return (
                        <button
                          key={i}
                          onClick={() => (hasRealReviews ? setReviewIdx(i) : setEmptyRevIdx(i))}
                          aria-label={`View testimonial ${i + 1}`}
                          className={`w-2.5 h-2.5 rounded-full transition-colors ${
                            active ? "bg-[#9E7E63]" : "bg-[#EAE2D6]"
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Right floating arrow */}
              <button
                onClick={() =>
                  hasRealReviews
                    ? setReviewIdx((reviewIdx + 1) % reviews.length)
                    : setEmptyRevIdx((emptyRevIdx + 1) % authenticEmptySlides.length)
                }
                aria-label="Next testimonial"
                className="hidden md:flex shrink-0 ml-6 lg:ml-10 w-10 h-10 items-center justify-center text-ink/35 hover:text-wood transition"
              >
                <I.ArrowRight className="w-6 h-6" strokeWidth={2} />
              </button>
            </div>
          </div>
        </section>

        {/* ================= SECTION 6: CUSTOM FURNITURE REQUEST ================= */}
        <section id="custom" className="py-24 lg:py-28 bg-cream border-t border-ink/6">
          <div className="max-w-[1360px] mx-auto px-6 md:px-12">
            <CustomFurnitureForm
              categories={categories}
              user={user}
              shop={shop}
              onToast={showToast}
            />
          </div>
        </section>

        {/* ================= SECTION 7: ABOUT VELORA ================= */}
        <section id="about" className="py-24 lg:py-32 bg-linen/70">
          <div className="max-w-[1360px] mx-auto px-6 md:px-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-[11px] uppercase tracking-[0.26em] text-wood font-semibold">About Velora</p>
                <h2 className="font-editorial text-4xl sm:text-5xl text-ink leading-[1.1]">
                  Crafted by Hand. Built for Generations.
                </h2>
                <p className="text-[15px] sm:text-base text-ink/80 leading-[1.8]">
                  Inside the Velora workshop, every piece begins with responsibly seasoned solid hardwoods—walnut, white oak, and teak—chosen individually for grain warmth and structural integrity.
                </p>
                <p className="text-[15px] sm:text-base text-ink/75 leading-[1.8]">
                  Our master woodworkers blend traditional mortise-and-tenon joinery with calm contemporary proportions, hand-sanding every edge and finishing surfaces with plant-based natural oils so the timber ages gracefully beside you.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 pt-6 border-t border-ink/12">
                  {[
                    { title: "Solid Hardwood", sub: "Kiln-dried walnut, teak & white oak" },
                    { title: "Bespoke Sizing", sub: "Tailored to your exact room proportions" },
                    { title: "5-Year Warranty", sub: "Guaranteed structural woodcraft quality" },
                  ].map((item) => (
                    <div key={item.title}>
                      <p className="font-editorial text-xl text-ink">{item.title}</p>
                      <p className="text-xs text-muted mt-1 leading-relaxed">{item.sub}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-6 grid grid-cols-12 gap-4 items-end">
                <div className="col-span-7 rounded-2xl overflow-hidden shadow-editorial bg-cream aspect-[4/3]">
                  <img
                    src="/static/images/about-workshop.jpg"
                    alt="Sunlit Velora woodworking workshop with hand planes and walnut shavings"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="col-span-5 rounded-2xl overflow-hidden shadow-editorial bg-cream aspect-[3/4]">
                  <img
                    src="/static/images/about-joinery.jpg"
                    alt="Solid walnut mortise-and-tenon joinery with textured oatmeal bouclé upholstery"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================= SECTION 8: CONTACT & STUDIO ================= */}
        <section id="contact" className="py-24 bg-cream">
          <div className="max-w-[1360px] mx-auto px-6 md:px-12 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-6">
              <p className="text-[11px] uppercase tracking-[0.26em] text-wood font-semibold">Visit Our Atelier</p>
              <h2 className="font-editorial text-4xl sm:text-5xl text-ink leading-tight">
                Begin a Conversation
              </h2>
              <p className="text-sm sm:text-[15px] text-muted leading-relaxed">
                Speak with our furniture designers for material samples, interior dimensions, or a private workshop walkthrough.
              </p>
              <div className="space-y-4 pt-3 text-sm text-ink/85">
                <div className="flex items-start gap-3"><I.MapPin className="w-4 h-4 text-wood mt-1 shrink-0" /><span>{shop.address}</span></div>
                <div className="flex items-center gap-3"><I.Phone className="w-4 h-4 text-wood shrink-0" /><span>{shop.phone}</span></div>
                <div className="flex items-center gap-3"><I.Mail className="w-4 h-4 text-wood shrink-0" /><span>{shop.email}</span></div>
                <div className="flex items-start gap-3"><I.Clock className="w-4 h-4 text-wood mt-1 shrink-0" /><span>{shop.hours}</span></div>
              </div>
              <div className="flex flex-wrap gap-3 pt-4">
                <a
                  href={`https://wa.me/${shop.whatsapp_number || "919876543210"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#2D6A4F]/10 text-[#2D6A4F] text-xs uppercase tracking-[0.12em] font-semibold hover:bg-[#2D6A4F]/18 transition"
                >
                  <I.WhatsApp className="w-4 h-4" /> WhatsApp Studio
                </a>
                <a
                  href={shop.instagram_url || "https://instagram.com"}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-ink/15 text-ink text-xs uppercase tracking-[0.12em] font-semibold hover:bg-white transition"
                >
                  <I.Instagram className="w-4 h-4" /> Instagram
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <ContactForm onToast={showToast} />
            </div>
          </div>
        </section>

        {/* ================= FOOTER ================= */}
        <footer className="bg-linen border-t border-ink/10 pt-16 pb-10">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-14 border-b border-ink/10">
              <div className="lg:col-span-4 space-y-4">
                <div>
                  <span className="font-editorial text-3xl tracking-[0.22em] text-ink">VELORA</span>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-wood mt-1">Custom Furniture &amp; Woodcraft</p>
                </div>
                <p className="text-sm text-muted max-w-sm leading-relaxed">
                  Heirloom hardwood furniture shaped with quiet architecture, honest joinery, and warmth designed to live gracefully for decades.
                </p>
                <div className="flex gap-3 pt-1">
                  <a href={shop.instagram_url || "#"} target="_blank" rel="noreferrer" aria-label="Instagram" className="w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center text-ink hover:bg-ink hover:text-ivory transition"><I.Instagram className="w-4 h-4" /></a>
                  <a href={`https://wa.me/${shop.whatsapp_number || "919876543210"}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="w-9 h-9 rounded-full border border-ink/15 flex items-center justify-center text-ink hover:bg-ink hover:text-ivory transition"><I.WhatsApp className="w-4 h-4" /></a>
                </div>
              </div>

              <div className="lg:col-span-3">
                <p className="text-xs uppercase tracking-[0.18em] text-wood font-semibold mb-4">Furniture Categories</p>
                <ul className="space-y-2.5 text-sm text-ink/80">
                  {categories.map((cat) => (
                    <li key={cat.id}>
                      <button onClick={() => openCatalog(cat.slug)} className="hover:text-wood transition">{cat.name}</button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="lg:col-span-2">
                <p className="text-xs uppercase tracking-[0.18em] text-wood font-semibold mb-4">Customer Support</p>
                <ul className="space-y-2.5 text-sm text-ink/80">
                  <li><button onClick={() => setTrackerOpen(true)} className="hover:text-wood transition">Track Order</button></li>
                  <li><a href="#custom" className="hover:text-wood transition">Custom Orders</a></li>
                  <li><button onClick={handleOpenAccount} className="hover:text-wood transition">My Account</button></li>
                  <li><button onClick={() => { setAuthMode("seller"); setAuthOpen(true); }} className="hover:text-wood transition">Seller Studio</button></li>
                  <li><a href="#about" className="hover:text-wood transition">About Our Shop</a></li>
                </ul>
              </div>

              <div className="lg:col-span-3">
                <p className="text-xs uppercase tracking-[0.18em] text-wood font-semibold mb-4">Studio Information</p>
                <p className="text-sm text-ink/80 leading-relaxed">{shop.address}</p>
                <p className="text-sm text-ink/80 mt-2">{shop.phone}</p>
                <p className="text-sm text-ink/80">{shop.email}</p>
                <p className="text-xs text-muted mt-3">{shop.hours}</p>
              </div>
            </div>

            <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted">
              <p>© {new Date().getFullYear()} VELORA Custom Furniture &amp; Woodcraft. All rights reserved.</p>
              <div className="flex items-center gap-6">
                <button onClick={() => setLegalModal("privacy")} className="hover:text-ink transition">Privacy Policy</button>
                <button onClick={() => setLegalModal("terms")} className="hover:text-ink transition">Terms &amp; Conditions</button>
              </div>
            </div>
          </div>
        </footer>

        {/* ================= MODALS & DRAWERS ================= */}
        {selectedProduct && (
          <ProductModal
            product={selectedProduct}
            sym={sym}
            onClose={() => setSelectedProduct(null)}
            onAddToCart={(p, variant, qty) => {
              addToCart(p, variant, qty);
              setSelectedProduct(null);
              setCheckoutStep("cart");
              setCartOpen(true);
            }}
          />
        )}

        {cartOpen && (
          <CartCheckoutDrawer
            cart={cart}
            sym={sym}
            taxRate={Number(shop.tax_rate || 0.18)}
            subtotal={cartSubtotal}
            tax={cartTax}
            total={cartTotal}
            user={user}
            step={checkoutStep}
            setStep={setCheckoutStep}
            activeOrder={activePaymentOrder}
            setActiveOrder={setActivePaymentOrder}
            onUpdateQty={updateCartQty}
            onClearCart={() => setCart([])}
            onClose={() => setCartOpen(false)}
            onToast={showToast}
          />
        )}

        {authOpen && (
          <AuthModal
            mode={authMode}
            setMode={setAuthMode}
            onClose={() => setAuthOpen(false)}
            onSuccess={(u) => {
              setUser(u);
              setAuthOpen(false);
              showToast(`Welcome to Velora, ${u.name}.`, "success");
              if (u.role === "seller" || u.role === "admin") setSellerPortalOpen(true);
              else setCustomerPortalOpen(true);
            }}
            onToast={showToast}
          />
        )}

        {customerPortalOpen && user && (
          <window.VeloraCustomerPortal
            user={user}
            shop={shop}
            onClose={() => setCustomerPortalOpen(false)}
            onLogout={handleLogout}
            onUserUpdated={setUser}
            onToast={showToast}
            onRefreshStorefront={loadStorefront}
            onOpenPayment={(ord) => {
              setCustomerPortalOpen(false);
              setActivePaymentOrder(ord);
              setCheckoutStep("payment");
              setCartOpen(true);
            }}
          />
        )}

        {sellerPortalOpen && user && (
          <window.VeloraSellerDashboard
            user={user}
            onClose={() => setSellerPortalOpen(false)}
            onLogout={handleLogout}
            onToast={showToast}
            onRefreshStorefront={loadStorefront}
          />
        )}

        {trackerOpen && (
          <OrderTrackerModal sym={sym} onClose={() => setTrackerOpen(false)} onToast={showToast} />
        )}

        {legalModal && (
          <LegalModal type={legalModal} onClose={() => setLegalModal(null)} />
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-[70] toast-in">
            <div
              className={`px-5 py-3.5 rounded-xl shadow-lg border text-sm flex items-center gap-2.5 ${
                toast.tone === "error"
                  ? "bg-[#FDF2F0] border-red-200 text-red-900"
                  : toast.tone === "success"
                  ? "bg-[#F1F6EF] border-[#C7DEC2] text-[#2B4E29]"
                  : "bg-ivory border-ink/15 text-ink"
              }`}
            >
              <span>{toast.message}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---------------- Custom Furniture Form Component ---------------- */
  function CustomFurnitureForm({ categories, user, shop, onToast }) {
    const [form, setForm] = useState({
      customer_name: (user && user.name) || "",
      customer_email: (user && user.email) || "",
      phone: (user && user.phone) || "",
      category_name: "Living Room",
      dimensions: "",
      wood_preference: "Solid Walnut",
      description: "",
    });
    const [file, setFile] = useState(null);
    const [preview, setPreview] = useState("");
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState(null);

    const handleFile = (f) => {
      setFile(f || null);
      if (f) {
        const reader = new FileReader();
        reader.onload = (e) => setPreview(e.target.result);
        reader.readAsDataURL(f);
      } else {
        setPreview("");
      }
    };

    const handleSubmit = async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => fd.append(k, v));
        if (file) fd.append("design_image", file);
        const res = await API.request("/api/custom-requests", { method: "POST", body: fd });
        setResult(res);
        onToast("Custom request submitted to Velora craftsmen.", "success");
      } catch (err) {
        onToast(err.message, "error");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
        <div className="lg:col-span-5 space-y-6">
          <p className="text-[11px] uppercase tracking-[0.26em] text-wood font-semibold">Bespoke Commissions</p>
          <h2 className="font-editorial text-4xl sm:text-5xl text-ink leading-[1.1]">
            Your Vision. Our Craftsmanship.
          </h2>
          <p className="text-[15px] text-ink/78 leading-[1.8]">
            Have a unique furniture design in mind? Share your inspiration with us and let our craftsmen bring it to life—shaped in solid hardwood, tailored dimensions, and your preferred upholstery.
          </p>
          <div className="rounded-2xl overflow-hidden shadow-editorial aspect-[4/3] bg-linen">
            <img src="/static/images/about-joinery.jpg" alt="Velora custom walnut joinery" className="w-full h-full object-cover" />
          </div>
          <div className="flex items-start gap-3 text-xs text-muted bg-ivory p-4 rounded-xl border border-ink/8">
            <I.WhatsApp className="w-5 h-5 text-[#2D6A4F] shrink-0 mt-0.5" />
            <p>Uploaded design photographs are stored securely in your inquiry and routed directly to the Velora seller studio via our configured WhatsApp integration.</p>
          </div>
        </div>

        <div className="lg:col-span-7 bg-ivory rounded-[24px] p-7 sm:p-10 shadow-editorial border border-ink/8">
          {result ? (
            <div className="text-center py-8 space-y-5">
              <div className="w-14 h-14 rounded-full bg-[#E7EFE4] text-[#355A32] mx-auto flex items-center justify-center">
                <I.Check className="w-7 h-7" />
              </div>
              <h3 className="font-editorial text-3xl text-ink">Request Received</h3>
              <p className="text-sm text-muted max-w-md mx-auto">
                Reference <strong className="text-ink">{result.request.reference_code}</strong> has been logged with our workshop. Our craftsmen will review your dimensions and prepare a tailored quotation.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {result.whatsapp && result.whatsapp.whatsapp_link && (
                  <a
                    href={result.whatsapp.whatsapp_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#2D6A4F] text-white text-xs uppercase tracking-[0.14em] font-semibold hover:bg-[#23523D] transition"
                  >
                    <I.WhatsApp className="w-4 h-4" /> Send Photo on WhatsApp Now
                  </a>
                )}
                <button
                  onClick={() => { setResult(null); setFile(null); setPreview(""); setForm({ ...form, dimensions: "", description: "" }); }}
                  className="btn-velora-outline px-6 py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold"
                >
                  Submit Another
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Photo Dropzone */}
              <div>
                <label className="velora-label">Upload Design Photograph</label>
                <label className="cursor-pointer block border-2 border-dashed border-ink/18 hover:border-accent rounded-2xl p-6 text-center bg-cream/60 transition">
                  {preview ? (
                    <div className="flex items-center gap-4 text-left">
                      <img src={preview} alt="Design preview" className="w-24 h-24 rounded-xl object-cover border border-ink/10" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-ink truncate">{file && file.name}</p>
                        <p className="text-xs text-wood mt-1">Click to replace photograph</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 py-2">
                      <I.Upload className="w-7 h-7 text-wood mx-auto" />
                      <p className="text-sm font-medium text-ink">Drop your inspiration photo or click to browse</p>
                      <p className="text-xs text-muted">PNG, JPG, JPEG or WEBP · Sent to seller via WhatsApp</p>
                    </div>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFile(e.target.files[0])} />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="velora-label">Customer Name *</label>
                  <input required className="velora-input" placeholder="Your full name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
                </div>
                <div>
                  <label className="velora-label">Contact Number (WhatsApp) *</label>
                  <input required className="velora-input" placeholder="+91 98XXX XXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="velora-label">Email Address</label>
                  <input type="email" className="velora-input" placeholder="you@example.com" value={form.customer_email} onChange={(e) => setForm({ ...form, customer_email: e.target.value })} />
                </div>
                <div>
                  <label className="velora-label">Furniture Category *</label>
                  <select className="velora-input" value={form.category_name} onChange={(e) => setForm({ ...form, category_name: e.target.value })}>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="velora-label">Dimensions (L × W × H)</label>
                  <input className="velora-input" placeholder="e.g. 220 × 95 × 76 cm" value={form.dimensions} onChange={(e) => setForm({ ...form, dimensions: e.target.value })} />
                </div>
                <div>
                  <label className="velora-label">Preferred Wood / Finish</label>
                  <input className="velora-input" placeholder="Walnut, White Oak, Burma Teak…" value={form.wood_preference} onChange={(e) => setForm({ ...form, wood_preference: e.target.value })} />
                </div>
              </div>

              <div>
                <label className="velora-label">Description &amp; Requirements *</label>
                <textarea required rows={4} className="velora-input" placeholder="Describe upholstery preferences, storage compartments, room lighting, or desired delivery timeline…" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>

              <button disabled={busy} className="btn-velora-gold w-full sm:w-auto px-10 py-4 rounded-full text-xs uppercase tracking-[0.16em] font-semibold">
                {busy ? "Sending Request…" : "Submit Custom Request"}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- Contact Form ---------------- */
  function ContactForm({ onToast }) {
    const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "Furniture Inquiry", message: "" });
    const [sending, setSending] = useState(false);

    const submit = async (e) => {
      e.preventDefault();
      setSending(true);
      try {
        const res = await API.request("/api/contact", { method: "POST", body: form });
        onToast(res.message, "success");
        setForm({ name: "", email: "", phone: "", subject: "Furniture Inquiry", message: "" });
      } catch (err) {
        onToast(err.message, "error");
      } finally {
        setSending(false);
      }
    };

    return (
      <form onSubmit={submit} className="bg-ivory rounded-[24px] p-7 sm:p-10 shadow-editorial border border-ink/8 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className="velora-label">Name *</label><input required className="velora-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="velora-label">Email *</label><input required type="email" className="velora-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div><label className="velora-label">Phone</label><input className="velora-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div><label className="velora-label">Subject</label><input className="velora-input" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></div>
        </div>
        <div><label className="velora-label">Message *</label><textarea required rows={4} className="velora-input" placeholder="Tell us about your space or the piece you have in mind…" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
        <button disabled={sending} className="btn-velora-dark px-9 py-3.5 rounded-full text-xs uppercase tracking-[0.15em] font-semibold">
          {sending ? "Sending…" : "Send Message"}
        </button>
      </form>
    );
  }

  /* ---------------- Product Detail Modal ---------------- */
  function ProductModal({ product, sym, onClose, onAddToCart }) {
    const [imgIdx, setImgIdx] = useState(0);
    const [finish, setFinish] = useState((product.finish_options && product.finish_options[0]) || "");
    const [upholstery, setUpholstery] = useState((product.upholstery_options && product.upholstery_options[0]) || "");
    const [qty, setQty] = useState(1);
    const imgs = (product.images && product.images.length) ? product.images : ["/static/images/featured-sofa.jpg"];
    const variant = [finish, upholstery].filter(Boolean).join(" · ");

    return (
      <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-3 sm:p-6">
        <div className="bg-ivory w-full max-w-5xl max-h-[92vh] rounded-[24px] overflow-hidden shadow-2xl border border-ink/10 grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-6 bg-linen relative flex flex-col">
            <div className="flex-1 min-h-[280px] overflow-hidden">
              <img src={imgs[imgIdx]} alt={product.name} className="w-full h-full object-cover" />
            </div>
            {imgs.length > 1 && (
              <div className="flex gap-2 p-3 bg-cream/90">
                {imgs.map((u, i) => (
                  <button key={i} onClick={() => setImgIdx(i)} className={`w-14 h-14 rounded-lg overflow-hidden border-2 ${i === imgIdx ? "border-wood" : "border-transparent"}`}>
                    <img src={u} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="md:col-span-6 p-6 sm:p-8 overflow-y-auto max-h-[92vh] flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.2em] text-wood font-semibold">{product.category_name}{product.subcategory_name ? ` / ${product.subcategory_name}` : ""}</p>
                  <h3 className="font-editorial text-3xl sm:text-4xl text-ink mt-1">{product.name}</h3>
                </div>
                <button onClick={onClose} className="p-2 rounded-full border border-ink/15 hover:bg-cream"><I.X className="w-4 h-4" /></button>
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-medium text-ink">{API.formatPrice(product.price, sym)}</span>
                {product.compare_at_price && <span className="text-sm text-muted line-through">{API.formatPrice(product.compare_at_price, sym)}</span>}
              </div>
              <p className="text-sm text-ink/80 leading-relaxed">{product.description}</p>

              <div className="bg-cream rounded-xl p-4 space-y-1.5 text-xs text-ink/80">
                {product.materials && <p><strong>Materials:</strong> {product.materials}</p>}
                {product.dimensions && <p><strong>Dimensions:</strong> {product.dimensions}</p>}
                <p><strong>Craft Lead Time:</strong> {product.lead_time || "3–5 weeks"}</p>
              </div>

              {product.finish_options && product.finish_options.length > 0 && (
                <div>
                  <p className="velora-label">Timber Finish</p>
                  <div className="flex flex-wrap gap-2">
                    {product.finish_options.map((f) => (
                      <button key={f} onClick={() => setFinish(f)} className={`px-3.5 py-1.5 rounded-full text-xs border transition ${finish === f ? "border-wood bg-wood text-white" : "border-ink/15 text-ink hover:border-wood"}`}>{f}</button>
                    ))}
                  </div>
                </div>
              )}

              {product.upholstery_options && product.upholstery_options.length > 0 && (
                <div>
                  <p className="velora-label">Upholstery</p>
                  <div className="flex flex-wrap gap-2">
                    {product.upholstery_options.map((u) => (
                      <button key={u} onClick={() => setUpholstery(u)} className={`px-3.5 py-1.5 rounded-full text-xs border transition ${upholstery === u ? "border-wood bg-wood text-white" : "border-ink/15 text-ink hover:border-wood"}`}>{u}</button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-ink/10">
              <div className="inline-flex items-center border border-ink/20 rounded-full">
                <button onClick={() => setQty(Math.max(1, qty - 1))} className="px-3 py-2.5"><I.Minus className="w-3.5 h-3.5" /></button>
                <span className="w-8 text-center text-sm font-medium">{qty}</span>
                <button onClick={() => setQty(qty + 1)} className="px-3 py-2.5"><I.Plus className="w-3.5 h-3.5" /></button>
              </div>
              <button onClick={() => onAddToCart(product, variant, qty)} className="btn-velora-gold flex-1 py-3.5 rounded-full text-xs uppercase tracking-[0.15em] font-semibold">
                Add to Cart · {API.formatPrice(product.price * qty, sym)}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- Shopping Cart & Checkout Drawer ---------------- */
  function CartCheckoutDrawer({
    cart, sym, taxRate, subtotal, tax, total, user,
    step, setStep, activeOrder, setActiveOrder,
    onUpdateQty, onClearCart, onClose, onToast,
  }) {
    const [ship, setShip] = useState({
      customer_name: (user && user.name) || "",
      customer_email: (user && user.email) || "",
      customer_phone: (user && user.phone) || "",
      shipping_address: (user && user.address) || "",
      payment_method: "UPI / Card",
      notes: "",
    });
    const [gwInfo, setGwInfo] = useState(null);
    const [busy, setBusy] = useState(false);

    const createOrder = async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        const res = await API.request("/api/orders", {
          method: "POST",
          body: {
            ...ship,
            items: cart.map((i) => ({ product_id: i.product_id, quantity: i.quantity, variant_summary: i.variant_summary })),
          },
        });
        setActiveOrder(res.order);
        setGwInfo(res.payment_gateway);
        setStep("payment");
        onClearCart();
      } catch (err) {
        onToast(err.message, "error");
      } finally {
        setBusy(false);
      }
    };

    const confirmPayment = async () => {
      if (!activeOrder) return;
      setBusy(true);
      try {
        const res = await API.request(`/api/orders/${activeOrder.id}/confirm-payment`, {
          method: "POST",
          body: {
            payment_method: ship.payment_method,
            mode: (gwInfo && gwInfo.mode) || "sandbox",
            razorpay_order_id: (gwInfo && gwInfo.gateway_order_id) || "",
          },
        });
        setActiveOrder(res.order);
        setStep("done");
        onToast("Payment confirmed! Thank you for choosing Velora.", "success");
      } catch (err) {
        onToast(err.message, "error");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 velora-modal-backdrop flex justify-end">
        <div className="bg-ivory w-full max-w-md h-full shadow-2xl flex flex-col border-l border-ink/10">
          <div className="px-6 py-5 bg-cream border-b border-ink/10 flex items-center justify-between">
            <h3 className="font-editorial text-2xl text-ink">
              {step === "cart" && "Your Cart"}
              {step === "shipping" && "Delivery Details"}
              {step === "payment" && "Complete Payment"}
              {step === "done" && "Order Confirmed"}
            </h3>
            <button onClick={onClose}><I.X className="w-5 h-5" /></button>
          </div>

          <div className="p-6 flex-1 overflow-y-auto">
            {step === "cart" && (
              cart.length === 0 ? (
                <div className="py-20 text-center space-y-3">
                  <I.Cart className="w-8 h-8 text-muted mx-auto" />
                  <p className="font-editorial text-2xl text-ink">Your cart is empty</p>
                  <p className="text-xs text-muted">Explore handcrafted Velora pieces to begin.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.map((it) => (
                    <div key={it.key} className="flex gap-4 bg-white p-3.5 rounded-xl border border-ink/8">
                      <img src={it.image} alt={it.name} className="w-20 h-20 rounded-lg object-cover" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm text-ink truncate">{it.name}</p>
                        {it.variant_summary && <p className="text-xs text-muted mt-0.5 truncate">{it.variant_summary}</p>}
                        <p className="text-sm font-medium text-wood mt-1">{API.formatPrice(it.unit_price, sym)}</p>
                        <div className="inline-flex items-center gap-2 mt-2 border border-ink/15 rounded-full px-2 py-0.5">
                          <button onClick={() => onUpdateQty(it.key, -1)}><I.Minus className="w-3 h-3" /></button>
                          <span className="text-xs w-5 text-center">{it.quantity}</span>
                          <button onClick={() => onUpdateQty(it.key, 1)}><I.Plus className="w-3 h-3" /></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {step === "shipping" && (
              <form id="velora-checkout-form" onSubmit={createOrder} className="space-y-4">
                <div><label className="velora-label">Full Name *</label><input required className="velora-input" value={ship.customer_name} onChange={(e) => setShip({ ...ship, customer_name: e.target.value })} /></div>
                <div><label className="velora-label">Email *</label><input required type="email" className="velora-input" value={ship.customer_email} onChange={(e) => setShip({ ...ship, customer_email: e.target.value })} /></div>
                <div><label className="velora-label">Phone</label><input className="velora-input" value={ship.customer_phone} onChange={(e) => setShip({ ...ship, customer_phone: e.target.value })} /></div>
                <div><label className="velora-label">Delivery Address *</label><textarea required rows={3} className="velora-input" value={ship.shipping_address} onChange={(e) => setShip({ ...ship, shipping_address: e.target.value })} /></div>
                <div>
                  <label className="velora-label">Payment Method</label>
                  <select className="velora-input" value={ship.payment_method} onChange={(e) => setShip({ ...ship, payment_method: e.target.value })}>
                    <option>UPI / Card</option>
                    <option>Net Banking</option>
                    <option>Bank Transfer (RTGS/NEFT)</option>
                  </select>
                </div>
                <div><label className="velora-label">Delivery Notes</label><textarea rows={2} className="velora-input" value={ship.notes} onChange={(e) => setShip({ ...ship, notes: e.target.value })} /></div>
              </form>
            )}

            {step === "payment" && activeOrder && (
              <div className="space-y-5">
                <div className="bg-white rounded-2xl p-5 border border-ink/10 space-y-2">
                  <p className="text-[11px] uppercase tracking-widest text-wood font-semibold">Order Created</p>
                  <p className="font-editorial text-2xl text-ink">{activeOrder.order_number}</p>
                  <p className="text-sm text-muted">Amount due: <strong className="text-ink">{API.formatPrice(activeOrder.total_amount, sym)}</strong></p>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  {gwInfo && gwInfo.mode === "live"
                    ? "Secured by Razorpay live payment gateway."
                    : "Studio Checkout mode is active (configure Razorpay keys in .env for live gateway charging). Confirm below to record payment and generate your PDF invoice."}
                </p>
                <button disabled={busy} onClick={confirmPayment} className="btn-velora-gold w-full py-3.5 rounded-full text-xs uppercase tracking-[0.16em] font-semibold">
                  {busy ? "Processing…" : `Confirm Payment · ${API.formatPrice(activeOrder.total_amount, sym)}`}
                </button>
              </div>
            )}

            {step === "done" && activeOrder && (
              <div className="py-10 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#E7EFE4] text-[#355A32] mx-auto flex items-center justify-center"><I.Check className="w-7 h-7" /></div>
                <h4 className="font-editorial text-3xl text-ink">Thank You</h4>
                <p className="text-sm text-muted">Order <strong>{activeOrder.order_number}</strong> is confirmed and our woodworkers have been notified.</p>
                <div className="flex flex-col gap-3 pt-3">
                  {user && (
                    <a href={`/api/orders/${activeOrder.id}/invoice.pdf`} className="btn-velora-dark py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold inline-flex items-center justify-center gap-2">
                      <I.Download className="w-4 h-4" /> Download Invoice PDF
                    </a>
                  )}
                  <button onClick={onClose} className="btn-velora-outline py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold">Continue Exploring</button>
                </div>
              </div>
            )}
          </div>

          {step === "cart" && cart.length > 0 && (
            <div className="p-6 bg-cream border-t border-ink/10 space-y-3">
              <div className="flex justify-between text-xs text-muted"><span>Subtotal</span><span>{API.formatPrice(subtotal, sym)}</span></div>
              <div className="flex justify-between text-xs text-muted"><span>GST ({Math.round(taxRate * 100)}%)</span><span>{API.formatPrice(tax, sym)}</span></div>
              <div className="flex justify-between font-semibold text-ink pt-2 border-t border-ink/10"><span>Total</span><span>{API.formatPrice(total, sym)}</span></div>
              <button onClick={() => setStep("shipping")} className="btn-velora-gold w-full py-3.5 rounded-full text-xs uppercase tracking-[0.15em] font-semibold mt-2">
                Proceed to Checkout
              </button>
            </div>
          )}

          {step === "shipping" && (
            <div className="p-6 bg-cream border-t border-ink/10 flex gap-3">
              <button type="button" onClick={() => setStep("cart")} className="btn-velora-outline px-5 py-3 rounded-full text-xs uppercase tracking-wider">Back</button>
              <button form="velora-checkout-form" disabled={busy} className="btn-velora-gold flex-1 py-3 rounded-full text-xs uppercase tracking-[0.15em] font-semibold">
                {busy ? "Creating Order…" : `Place Order · ${API.formatPrice(total, sym)}`}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- Auth Modal (Customer Login / Register / Seller Login) ---------------- */
  function AuthModal({ mode, setMode, onClose, onSuccess, onToast }) {
    const [form, setForm] = useState({ name: "", email: "", phone: "", password: "", address: "" });
    const [busy, setBusy] = useState(false);

    const submit = async (e) => {
      e.preventDefault();
      setBusy(true);
      try {
        if (mode === "register") {
          const res = await API.request("/api/auth/register", { method: "POST", body: form });
          onSuccess(res.user);
        } else {
          const res = await API.request("/api/auth/login", {
            method: "POST",
            body: { email: form.email, password: form.password, portal: mode === "seller" ? "seller" : "" },
          });
          onSuccess(res.user);
        }
      } catch (err) {
        onToast(err.message, "error");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-4">
        <div className="bg-ivory w-full max-w-md rounded-2xl shadow-2xl border border-ink/10 overflow-hidden">
          <div className="px-6 py-5 bg-cream border-b border-ink/10 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-wood font-semibold">Velora Account</p>
              <h3 className="font-editorial text-2xl text-ink mt-0.5">
                {mode === "register" ? "Create Client Account" : mode === "seller" ? "Seller Studio Sign In" : "Client Sign In"}
              </h3>
            </div>
            <button onClick={onClose}><I.X className="w-5 h-5" /></button>
          </div>
          <div className="px-6 pt-4 flex gap-2">
            {[
              { id: "login", label: "Customer" },
              { id: "register", label: "Register" },
              { id: "seller", label: "Seller Studio" },
            ].map((t) => (
              <button key={t.id} onClick={() => setMode(t.id)} className={`flex-1 py-2 rounded-full text-xs uppercase tracking-wider font-medium transition ${mode === t.id ? "bg-ink text-ivory" : "bg-cream text-muted"}`}>
                {t.label}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="p-6 space-y-4">
            {mode === "register" && (
              <>
                <div><label className="velora-label">Full Name *</label><input required className="velora-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                <div><label className="velora-label">Phone</label><input className="velora-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
              </>
            )}
            <div><label className="velora-label">Email *</label><input required type="email" className="velora-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className="velora-label">Password *</label><input required type="password" className="velora-input" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            {mode === "seller" && (
              <p className="text-[11px] text-muted bg-cream rounded-lg p-3">
                Default local studio login: <strong>studio@velora.in</strong> / <strong>Velora@2026</strong> (configurable via <code>.env</code>).
              </p>
            )}
            <button disabled={busy} className="btn-velora-gold w-full py-3.5 rounded-full text-xs uppercase tracking-[0.15em] font-semibold">
              {busy ? "Please wait…" : mode === "register" ? "Create Account" : "Sign In"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  /* ---------------- Public Order Tracker Modal ---------------- */
  function OrderTrackerModal({ sym, onClose, onToast }) {
    const [orderNo, setOrderNo] = useState("");
    const [email, setEmail] = useState("");
    const [found, setFound] = useState(null);

    const lookup = async (e) => {
      e.preventDefault();
      try {
        const res = await API.request(`/api/orders/track/${encodeURIComponent(orderNo)}?email=${encodeURIComponent(email)}`);
        setFound(res.order);
      } catch (err) {
        onToast(err.message, "error");
      }
    };

    return (
      <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-4">
        <div className="bg-ivory w-full max-w-lg rounded-2xl shadow-2xl border border-ink/10 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-2xl text-ink">Track Your Order</h3>
            <button onClick={onClose}><I.X className="w-5 h-5" /></button>
          </div>
          <form onSubmit={lookup} className="space-y-3">
            <input required className="velora-input" placeholder="Order Number (e.g. VL-261229-1234)" value={orderNo} onChange={(e) => setOrderNo(e.target.value)} />
            <input required type="email" className="velora-input" placeholder="Email used for the order" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className="btn-velora-dark w-full py-3 rounded-full text-xs uppercase tracking-[0.14em] font-semibold">Check Progress</button>
          </form>
          {found && (
            <div className="bg-cream rounded-xl p-4 space-y-3">
              <div className="flex justify-between">
                <strong className="text-sm">{found.order_number}</strong>
                <span className="text-xs text-wood font-semibold">{found.status}</span>
              </div>
              <p className="text-xs text-muted">Total: {API.formatPrice(found.total_amount, sym)} · Payment: {found.payment_status}</p>
              <div className="space-y-2 border-l border-accent/40 pl-4">
                {(found.progress || []).map((pr) => (
                  <div key={pr.id}>
                    <p className="text-xs font-medium text-ink">{pr.stage}</p>
                    <p className="text-[11px] text-muted">{pr.note}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- Legal Modal ---------------- */
  function LegalModal({ type, onClose }) {
    return (
      <div className="fixed inset-0 z-50 velora-modal-backdrop flex items-center justify-center p-4">
        <div className="bg-ivory w-full max-w-xl rounded-2xl shadow-2xl border border-ink/10 p-7 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-editorial text-3xl text-ink">{type === "privacy" ? "Privacy Policy" : "Terms & Conditions"}</h3>
            <button onClick={onClose}><I.X className="w-5 h-5" /></button>
          </div>
          <p className="text-sm text-ink/80 leading-relaxed">
            {type === "privacy"
              ? "VELORA collects only the personal details required to fulfill your handcrafted furniture orders, respond to custom design inquiries via WhatsApp and email, generate tax invoices, and provide workshop progress updates. We never sell client information to third parties."
              : "All Velora solid wood furniture is crafted to order with natural timber variations unique to each plank. Estimated lead times are shared per piece and custom quotation. Every structural frame carries a 5-year woodcraft warranty against manufacturing defects."}
          </p>
          <button onClick={onClose} className="btn-velora-dark px-6 py-2.5 rounded-full text-xs uppercase tracking-wider">Close</button>
        </div>
      </div>
    );
  }

  const root = ReactDOM.createRoot(document.getElementById("root"));
  root.render(<App />);
})();
