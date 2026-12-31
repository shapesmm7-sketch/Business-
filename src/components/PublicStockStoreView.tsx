import React, { useEffect, useMemo, useState } from 'react';
import {
  ShoppingBag,
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  X,
  MessageCircle,
  Package,
  MapPin,
  Phone,
  Check,
  Copy,
  ArrowLeft,
  Truck,
  Store,
  AlertCircle,
  Maximize2,
} from 'lucide-react';
import { PublicStockProduct, PublicStockProductVariant, QRCodeHostedPage } from '../types';
import { formatCurrency } from '../utils/currencies';
import { TouchZoomLightbox, LightboxImageItem } from './TouchZoomLightbox';
import {
  buildPathDrilldownRows,
  buildPathTreeFromItems,
  itemMatchesCategoryPath,
  pathKey,
} from '../utils/categoryTree';

interface PublicStockStoreViewProps {
  page: QRCodeHostedPage;
  isMerchantPreview?: boolean;
  onExitPreview?: () => void;
}

interface CartItem {
  key: string;
  productId: string;
  variantId?: string;
  name: string;
  variantName?: string;
  unit?: string;
  originalUnitPrice?: number;
  offerPercent?: number;
  unitPrice: number;
  image?: string;
  quantity: number;
  maxQuantity?: number;
  allowNegativeStock?: boolean;
}

function normalizeWhatsAppDigits(raw?: string): string {
  return String(raw || '').replace(/[^0-9]/g, '');
}

function safeDisplayUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const s = raw.trim();
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s) || /^data:image\//i.test(s)) return s;
  if (s.startsWith('/')) {
    return `https://briivu.com${s}`;
  }
  return undefined;
}

function normalizeOfferPct(raw?: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(99, Math.round(n * 100) / 100);
}

function getDiscountedPrice(basePrice: number, offerPercent?: number): {
  originalPrice: number;
  finalPrice: number;
  offerPercent: number;
  hasOffer: boolean;
} {
  const original = Number.isFinite(Number(basePrice)) ? Math.max(0, Number(basePrice)) : 0;
  const pct = normalizeOfferPct(offerPercent);
  if (pct <= 0 || original <= 0) {
    return { originalPrice: original, finalPrice: original, offerPercent: 0, hasOffer: false };
  }
  const discounted = Math.max(0, Math.round(original * (1 - pct / 100)));
  return { originalPrice: original, finalPrice: discounted, offerPercent: pct, hasOffer: discounted < original };
}

function ProductThumb({
  src,
  alt,
  className = 'w-full h-full object-cover',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const cleanSrc = safeDisplayUrl(src);

  useEffect(() => {
    setFailed(false);
  }, [cleanSrc]);

  if (!cleanSrc || failed) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 dark:bg-slate-800/80 text-slate-400 dark:text-slate-500">
        <Package className="w-8 h-8 stroke-[1.5]" />
      </div>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function getStockStatus(quantity: number, allowNegativeStock?: boolean): {
  label: string;
  tone: string;
  inStock: boolean;
} {
  // Never expose numeric stock quantities on the public Cloudflare live page
  if (allowNegativeStock || quantity > 0) {
    return { label: 'Available', tone: 'text-emerald-700 dark:text-emerald-400', inStock: true };
  }
  return { label: 'Out of stock', tone: 'text-rose-600 dark:text-rose-400', inStock: false };
}

function getPriceSummary(product: PublicStockProduct, currency: string): {
  display: string;
  originalDisplay?: string;
  minPrice: number;
  offerPercent: number;
  hasOffer: boolean;
} {
  const prodPct = normalizeOfferPct(product.offerPercent);
  const mainInfo = getDiscountedPrice(Number(product.sellingPrice || 0), prodPct);
  const variants = Array.isArray(product.variants) ? product.variants : [];
  if (variants.length > 0) {
    const priced = [
      ...(mainInfo.finalPrice > 0 || mainInfo.originalPrice > 0 ? [mainInfo] : []),
      ...variants.map((v) => {
        const base = Number(v.sellingPrice ?? product.sellingPrice ?? 0);
        const pct = normalizeOfferPct(v.offerPercent ?? prodPct);
        return getDiscountedPrice(base, pct);
      }),
    ].filter((p) => Number.isFinite(p.finalPrice) && p.finalPrice >= 0);
    if (priced.length > 0) {
      const minObj = priced.reduce((best, cur) => (cur.finalPrice < best.finalPrice ? cur : best), priced[0]);
      const maxFinal = Math.max(...priced.map((p) => p.finalPrice));
      const anyOffer = priced.some((p) => p.hasOffer);
      const maxOfferPct = priced.reduce((m, p) => (p.offerPercent > m ? p.offerPercent : m), 0);
      const prefix = maxFinal > minObj.finalPrice ? 'From ' : '';
      return {
        display: `${prefix}${formatCurrency(minObj.finalPrice, currency)}`,
        originalDisplay: minObj.hasOffer ? `${prefix}${formatCurrency(minObj.originalPrice, currency)}` : undefined,
        minPrice: minObj.finalPrice,
        offerPercent: maxOfferPct,
        hasOffer: anyOffer,
      };
    }
  }
  return {
    display: formatCurrency(mainInfo.finalPrice, currency),
    originalDisplay: mainInfo.hasOffer ? formatCurrency(mainInfo.originalPrice, currency) : undefined,
    minPrice: mainInfo.finalPrice,
    offerPercent: mainInfo.offerPercent,
    hasOffer: mainInfo.hasOffer,
  };
}

export const PublicStockStoreView: React.FC<PublicStockStoreViewProps> = ({
  page,
  isMerchantPreview = false,
  onExitPreview,
}) => {
  const currency = page.currency || 'UGX';
  const storeName = (page.title || 'Online Stock Store').trim();
  const waDigits = useMemo(
    () => normalizeWhatsAppDigits(page.whatsapp || page.phone),
    [page.whatsapp, page.phone]
  );
  const cartStorageKey = useMemo(
    () => `briivu_stock_cart_${(page.userEmail || page.email || page.id || 'store').toLowerCase().replace(/[^a-z0-9@._-]/g, '_')}`,
    [page.userEmail, page.email, page.id]
  );

  const products = useMemo<PublicStockProduct[]>(() => {
    const raw = Array.isArray(page.stockItems) ? page.stockItems : [];
    return raw.filter(
      (item) =>
        item &&
        typeof item.name === 'string' &&
        item.name.trim().length > 0 &&
        item.showOnLivePage !== false
    );
  }, [page.stockItems]);

  const categoryTree = useMemo(
    () => buildPathTreeFromItems(products),
    [products]
  );

  const categories = useMemo<string[]>(() => {
    return ['All', ...categoryTree.roots.map((n) => n.name)];
  }, [categoryTree]);

  const [selectedCategoryPath, setSelectedCategoryPath] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'name-asc'>('featured');
  const [selectedProduct, setSelectedProduct] = useState<PublicStockProduct | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<PublicStockProductVariant | null>(null);
  const [activePreviewImage, setActivePreviewImage] = useState<string | null>(null);
  const [modalQty, setModalQty] = useState<number>(1);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [orderSubmittedRef, setOrderSubmittedRef] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string>('');
  const [lightboxImage, setLightboxImage] = useState<LightboxImageItem | null>(null);

  const [customerName, setCustomerName] = useState<string>('');
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [fulfillment, setFulfillment] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [orderNotes, setOrderNotes] = useState<string>('');

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(cartStorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart));
    } catch {}
  }, [cart, cartStorageKey]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? '' : prev));
    }, 2400);
  };

  useEffect(() => {
    if (selectedCategoryPath.length > 0 && !categoryTree.byKey.has(pathKey(selectedCategoryPath))) {
      setSelectedCategoryPath([]);
    }
  }, [categoryTree, selectedCategoryPath]);

  const drilldownRows = useMemo(
    () => buildPathDrilldownRows(selectedCategoryPath, categoryTree),
    [selectedCategoryPath, categoryTree]
  );

  const totalAllQty = useMemo(
    () => Math.round(products.reduce((sum, p) => sum + Math.max(0, Number(p.quantity || 0)), 0) * 100) / 100,
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (!itemMatchesCategoryPath(selectedCategoryPath, p)) return false;
      if (!q) return true;
      const inName = p.name.toLowerCase().includes(q);
      const inCat = (p.category || '').toLowerCase().includes(q);
      const inPath = (p.categoryPath || []).join(' ').toLowerCase().includes(q);
      const inDesc = (p.description || '').toLowerCase().includes(q);
      const inVariants = Array.isArray(p.variants) && p.variants.some((v) => v.name.toLowerCase().includes(q));
      return inName || inCat || inPath || inDesc || inVariants;
    });

    if (sortBy === 'price-asc') {
      list = [...list].sort((a, b) => getPriceSummary(a, currency).minPrice - getPriceSummary(b, currency).minPrice);
    } else if (sortBy === 'price-desc') {
      list = [...list].sort((a, b) => getPriceSummary(b, currency).minPrice - getPriceSummary(a, currency).minPrice);
    } else if (sortBy === 'name-asc') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [products, selectedCategoryPath, searchQuery, sortBy, currency]);

  const cartCount = useMemo(() => cart.reduce((sum, item) => sum + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0), [cart]);

  const getProductCartQty = (productId: string, variantId?: string): number => {
    const key = variantId ? `${productId}::${variantId}` : productId;
    return cart.find((c) => c.key === key)?.quantity || 0;
  };

  const getProductTotalInCart = (productId: string): number => {
    return cart
      .filter((c) => c.productId === productId)
      .reduce((sum, c) => sum + c.quantity, 0);
  };

  const addToCart = (
    product: PublicStockProduct,
    variant?: PublicStockProductVariant | null,
    qtyToAdd = 1
  ) => {
    const v = variant || null;
    const key = v ? `${product.id}::${v.id}` : product.id;
    const maxQty = v ? Number(v.quantity ?? 0) : Number(product.quantity ?? 0);
    const allowNeg = Boolean(v?.allowNegativeStock || product.allowNegativeStock);
    const baseUnitPrice = Number(v ? (v.sellingPrice ?? product.sellingPrice ?? 0) : (product.sellingPrice ?? 0));
    const appliedOfferPct = normalizeOfferPct(v?.offerPercent ?? product.offerPercent);
    const priceInfo = getDiscountedPrice(baseUnitPrice, appliedOfferPct);
    const unitPrice = priceInfo.finalPrice;

    if (!allowNeg && maxQty <= 0) {
      showToast('This item is currently out of stock.');
      return;
    }

    setOrderSubmittedRef(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        const nextQty = allowNeg ? existing.quantity + qtyToAdd : Math.min(maxQty, existing.quantity + qtyToAdd);
        return prev.map((c) =>
          c.key === key
            ? {
                ...c,
                quantity: nextQty,
                unitPrice,
                originalUnitPrice: priceInfo.hasOffer ? priceInfo.originalPrice : undefined,
                offerPercent: priceInfo.hasOffer ? priceInfo.offerPercent : undefined,
                maxQuantity: maxQty,
              }
            : c
        );
      }
      const initialQty = allowNeg ? qtyToAdd : Math.min(maxQty, Math.max(1, qtyToAdd));
      return [
        ...prev,
        {
          key,
          productId: product.id,
          variantId: v?.id,
          name: product.name,
          variantName: v?.name,
          unit: v?.unit || product.unit,
          originalUnitPrice: priceInfo.hasOffer ? priceInfo.originalPrice : undefined,
          offerPercent: priceInfo.hasOffer ? priceInfo.offerPercent : undefined,
          unitPrice,
          image: v?.image || product.image,
          quantity: initialQty,
          maxQuantity: maxQty,
          allowNegativeStock: allowNeg,
        },
      ];
    });
    showToast(`Added ${v ? `${product.name} (${v.name})` : product.name} to cart`);
  };

  const updateCartItemQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const next = item.quantity + delta;
          if (next <= 0) return null;
          if (!item.allowNegativeStock && typeof item.maxQuantity === 'number' && item.maxQuantity > 0 && next > item.maxQuantity) {
            showToast('Maximum available quantity reached.');
            return item;
          }
          return { ...item, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const removeCartItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const openProductModal = (product: PublicStockProduct) => {
    setSelectedProduct(product);
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const firstInStock = variants.find((v) => v.allowNegativeStock || Number(v.quantity || 0) > 0) || variants[0] || null;
    setSelectedVariant(firstInStock);
    setActivePreviewImage(product.image || variants.find((v) => v.image)?.image || null);
    setModalQty(1);
  };

  useEffect(() => {
    if (!selectedProduct) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightboxImage) {
        setSelectedProduct(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedProduct, lightboxImage]);

  const orderRefCode = useMemo(() => {
    if (orderSubmittedRef) return orderSubmittedRef;
    const seed = `${cart.map((c) => `${c.productId}:${c.quantity}`).join('|')}-${cartSubtotal}`;
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
    }
    return `ORD-${String(1000 + Math.abs(hash)).slice(0, 4)}`;
  }, [cart, cartSubtotal, orderSubmittedRef]);

  const buildOrderMessage = (refCode: string) => {
    const lines: string[] = [
      `Hello ${storeName}, I would like to place an online order.`,
      '',
      `Order Ref: ${refCode}`,
      `Customer: ${customerName.trim() || 'Not provided'}`,
      `Phone: ${customerPhone.trim() || 'Not provided'}`,
      `Fulfillment: ${fulfillment === 'delivery' ? 'Delivery' : 'Pickup'}`,
    ];
    if (fulfillment === 'delivery' && deliveryAddress.trim()) {
      lines.push(`Delivery Address: ${deliveryAddress.trim()}`);
    }
    lines.push('', 'Items:');
    cart.forEach((item, idx) => {
      const label = item.variantName ? `${item.name} (${item.variantName})` : item.name;
      const unitTxt = item.unit ? ` ${item.unit}` : '';
      const lineTotal = item.unitPrice * item.quantity;
      const offerTag = item.offerPercent ? ` (-${item.offerPercent}% offer)` : '';
      lines.push(
        `${idx + 1}. ${label} — ${item.quantity}${unitTxt} x ${formatCurrency(item.unitPrice, currency)}${offerTag} = ${formatCurrency(lineTotal, currency)}`
      );
    });
    lines.push('', `Subtotal: ${formatCurrency(cartSubtotal, currency)}`);
    if (orderNotes.trim()) {
      lines.push(`Note: ${orderNotes.trim()}`);
    }
    return lines.join('\n');
  };

  const isOrderFormValid =
    customerName.trim().length >= 2 &&
    customerPhone.trim().replace(/[^0-9]/g, '').length >= 6 &&
    (fulfillment === 'pickup' || deliveryAddress.trim().length >= 3);

  const whatsappOrderHref = useMemo(() => {
    if (!waDigits || cart.length === 0) return '';
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(buildOrderMessage(orderRefCode))}`;
  }, [waDigits, cart, orderRefCode, customerName, customerPhone, fulfillment, deliveryAddress, orderNotes, storeName, currency]);

  const handleCopyOrderSummary = async () => {
    const msg = buildOrderMessage(orderRefCode);
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(msg);
        setCopiedSummary(true);
        setTimeout(() => setCopiedSummary(false), 2000);
        showToast('Order summary copied!');
      }
    } catch {
      showToast('Could not copy order summary.');
    }
  };

  const handleStartNewOrder = () => {
    setCart([]);
    setOrderSubmittedRef(null);
    setOrderNotes('');
    setFormError('');
    setIsCartOpen(false);
  };

  const navCategories = useMemo(() => categories.slice(0, 5), [categories]);
  const logoSrc = safeDisplayUrl(page.logo);

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Merchant Preview Bar (only shown when previewing from QR setup) */}
      {isMerchantPreview && (
        <div className="bg-slate-900 dark:bg-slate-800 text-white text-xs px-4 py-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <span className="font-medium truncate">Previewing your live online stock store</span>
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 font-semibold text-emerald-300 hover:text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to QR Code</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Single-Row Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryPath([]);
              setSearchQuery('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 min-w-0 cursor-pointer text-left"
          >
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={storeName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#0E6A33] text-white flex items-center justify-center shrink-0">
                <Store className="w-4.5 h-4.5" />
              </div>
            )}
            <span className="font-bold text-sm sm:text-base tracking-tight truncate">{storeName}</span>
          </button>

          {/* Desktop concise category links */}
          {categories.length > 2 && (
            <nav className="hidden lg:flex items-center gap-5 shrink-0" aria-label="Product categories">
              {navCategories.map((cat) => {
                const active =
                  cat === 'All'
                    ? selectedCategoryPath.length === 0
                    : selectedCategoryPath[0]?.toLowerCase() === cat.toLowerCase();
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategoryPath(cat === 'All' ? [] : [cat])}
                    className={`text-sm font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                      active
                        ? 'text-[#0E6A33] dark:text-emerald-400 underline underline-offset-8 decoration-2'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Cart Button */}
          <button
            type="button"
            onClick={() => {
              setFormError('');
              setIsCartOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 h-10 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition active:scale-[0.98] cursor-pointer"
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Cart</span>
            <span className="tabular-nums opacity-90">({cartCount})</span>
          </button>
        </div>
      </header>

      {/* Store Header Band */}
      <section className="bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                {storeName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
                {page.tagline || 'Browse our available stock items, add to cart, and send your order straight to WhatsApp.'}
              </p>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 pt-1">
                <span className="font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                  {products.length} {products.length === 1 ? 'product' : 'products'}
                </span>
                {page.address && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>{page.address}</span>
                    </span>
                  </>
                )}
              </div>
            </div>

            {waDigits && (
              <a
                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hello ${storeName}, I have a question about your products.`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 transition"
              >
                <MessageCircle className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400" />
                <span>Chat on WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Main Catalog */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-28 sm:pb-12 space-y-6">
        {/* Search, Categories & Sort */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                aria-label="Search products"
                className="w-full h-10 pl-10 pr-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30 focus:border-[#0E6A33]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="stock-sort" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Sort
              </label>
              <select
                id="stock-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="name-asc">Name A–Z</option>
              </select>
            </div>
          </div>

          {drilldownRows.length > 0 && (
            <div className="space-y-1.5">
              {drilldownRows.map((row) => {
                const parentNode = row.parentPath.length > 0 ? categoryTree.byKey.get(pathKey(row.parentPath)) : null;
                const isExactParentActive =
                  row.parentPath.length === selectedCategoryPath.length &&
                  pathKey(row.parentPath) === pathKey(selectedCategoryPath);
                return (
                  <div
                    key={`stock-live-cat-${row.depth}-${row.parentPath.join('>') || 'root'}`}
                    className="flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0"
                  >
                    {row.depth === 0 ? (
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryPath([])}
                        className={`h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5 ${
                          selectedCategoryPath.length === 0
                            ? 'bg-[#0E6A33] text-white'
                            : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>All</span>
                        <span className={`px-1.5 rounded-full text-[10px] ${selectedCategoryPath.length === 0 ? 'bg-white/20 text-white' : 'bg-slate-200/80 dark:bg-slate-800'}`}>
                          {products.length} · {totalAllQty} qty
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedCategoryPath(row.parentPath)}
                        className={`h-8 px-3 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition cursor-pointer ${
                          isExactParentActive
                            ? 'bg-[#0B592B] text-white'
                            : 'bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        All {row.parentName} ({Math.round((parentNode?.totalQty || 0) * 100) / 100} qty)
                      </button>
                    )}
                    {row.nodes.map((node) => {
                      const active = row.activeKey === node.key;
                      const nodeQty = Math.round(node.totalQty * 100) / 100;
                      return (
                        <button
                          key={node.key}
                          type="button"
                          onClick={() => setSelectedCategoryPath(node.path)}
                          className={`h-8 px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-[#0E6A33] text-white'
                              : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span>{node.name}</span>
                          <span className={`px-1.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                            {node.itemCount} · {nodeQty} qty
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Grid */}
        {products.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 py-16 px-6 text-center space-y-2">
            <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">No products listed yet</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {storeName} is still adding stock items to this online catalog. Please check back shortly
              {waDigits ? ' or message them directly on WhatsApp.' : '.'}
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 py-14 px-6 text-center space-y-3">
            <Search className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              No products match your search or selected category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategoryPath([]);
              }}
              className="text-sm font-semibold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Show all products
            </button>
          </div>
        ) : products.length > 3 ? (
          <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-2.5 gap-y-5 sm:gap-x-4 sm:gap-y-6">
            {filteredProducts.map((product) => {
              const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
              const mainInStock = Boolean(product.allowNegativeStock || Number(product.quantity || 0) > 0);
              const anyVariantInStock =
                hasVariants && product.variants!.some((v) => v.allowNegativeStock || Number(v.quantity || 0) > 0);
              const stockInfo = getStockStatus(
                hasVariants ? (mainInStock || anyVariantInStock ? 1 : 0) : Number(product.quantity || 0),
                product.allowNegativeStock
              );
              const priceInfo = getPriceSummary(product, currency);
              const qtyInCart = hasVariants
                ? getProductTotalInCart(product.id)
                : getProductCartQty(product.id);
              const microLabel = !stockInfo.inStock
                ? 'Out of stock'
                : hasVariants
                  ? `${product.variants!.length + 1} options`
                  : product.unit
                    ? `Per ${product.unit}`
                    : product.category || 'Available';

              return (
                <article key={product.id} className="group flex flex-col min-w-0">
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="relative aspect-square w-full rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-800/80 cursor-pointer text-left"
                  >
                    <ProductThumb
                      src={product.image || product.variants?.[0]?.image}
                      alt={product.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    {priceInfo.hasOffer && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] sm:text-[10px] font-bold shadow-sm tabular-nums leading-none">
                        -{priceInfo.offerPercent}%
                      </span>
                    )}
                    {product.isSchoolBook && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[9px] sm:text-[10px] font-semibold leading-none">
                        Book
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="mt-1.5 text-left cursor-pointer"
                  >
                    <h2 className="text-[11px] sm:text-xs font-medium text-slate-800 dark:text-slate-100 line-clamp-2 leading-tight group-hover:text-[#0E6A33] dark:group-hover:text-emerald-400 transition-colors">
                      {product.name}
                    </h2>
                  </button>

                  <div className="mt-auto pt-1 flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() => openProductModal(product)}
                      className="min-w-0 text-left cursor-pointer leading-tight"
                    >
                      <div
                        className={`text-xs sm:text-sm font-bold tabular-nums truncate ${
                          priceInfo.hasOffer
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {priceInfo.display}
                      </div>
                      {priceInfo.hasOffer && priceInfo.originalDisplay && (
                        <div className="text-[9px] sm:text-[10px] text-slate-400 dark:text-slate-500 line-through tabular-nums truncate">
                          {priceInfo.originalDisplay}
                        </div>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={!stockInfo.inStock}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!stockInfo.inStock) return;
                        if (hasVariants) {
                          openProductModal(product);
                        } else {
                          addToCart(product, null, 1);
                        }
                      }}
                      aria-label={
                        !stockInfo.inStock
                          ? `${product.name} out of stock`
                          : hasVariants
                            ? `View options for ${product.name}`
                            : `Add ${product.name} to cart`
                      }
                      className={`relative w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition active:scale-95 ${
                        !stockInfo.inStock
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                          : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 cursor-pointer'
                      }`}
                    >
                      <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      {qtyInCart > 0 && (
                        <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0E6A33] text-white text-[9px] font-bold flex items-center justify-center tabular-nums leading-none shadow-sm">
                          {qtyInCart}
                        </span>
                      )}
                    </button>
                  </div>

                  <p
                    className={`mt-0.5 text-[10px] sm:text-[11px] truncate leading-tight ${
                      !stockInfo.inStock
                        ? 'text-rose-500 dark:text-rose-400 font-medium'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {microLabel}
                  </p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {filteredProducts.map((product) => {
              const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
              const mainInStock = Boolean(product.allowNegativeStock || Number(product.quantity || 0) > 0);
              const anyVariantInStock =
                hasVariants && product.variants!.some((v) => v.allowNegativeStock || Number(v.quantity || 0) > 0);
              const stockInfo = getStockStatus(
                hasVariants ? (mainInStock || anyVariantInStock ? 1 : 0) : Number(product.quantity || 0),
                product.allowNegativeStock
              );
              const priceInfo = getPriceSummary(product, currency);
              const mainPriceInfo = getDiscountedPrice(
                Number(product.sellingPrice || 0),
                normalizeOfferPct(product.offerPercent)
              );
              const qtyInCart = hasVariants
                ? getProductTotalInCart(product.id)
                : getProductCartQty(product.id);
              const mainLabel =
                product.sizes && product.sizes.length > 0
                  ? `Main (${product.sizes.join(', ')})`
                  : 'Main';
              const metaParts = [
                product.color ? product.color : '',
                product.sizes && product.sizes.length > 0 ? `Sizes: ${product.sizes.join(', ')}` : '',
              ].filter(Boolean);

              return (
                <article
                  key={product.id}
                  className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col transition hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700"
                >
                  <button
                    type="button"
                    onClick={() => openProductModal(product)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-800 cursor-pointer text-left"
                  >
                    <ProductThumb
                      src={product.image || product.variants?.[0]?.image}
                      alt={product.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    {priceInfo.hasOffer && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold shadow-sm tabular-nums">
                        -{priceInfo.offerPercent}% OFF
                      </span>
                    )}
                    {product.isSchoolBook && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-semibold">
                        Book
                      </span>
                    )}
                    {hasVariants && qtyInCart > 0 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-[#0E6A33] text-white text-[10px] font-bold shadow-sm tabular-nums">
                        {qtyInCart} in cart
                      </span>
                    )}
                  </button>

                  <div className="p-3 sm:p-4 flex flex-col flex-1 gap-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] leading-none">
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {product.category || 'General'}
                      </span>
                      <span className={`font-medium whitespace-nowrap shrink-0 ${stockInfo.tone}`}>
                        {stockInfo.label}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openProductModal(product)}
                      className="text-left cursor-pointer space-y-0.5"
                    >
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-[#0E6A33] dark:group-hover:text-emerald-400 transition-colors">
                        {product.name}
                      </h2>
                      {metaParts.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {metaParts.join(' · ')}
                        </p>
                      )}
                    </button>

                    <div className="mt-auto pt-1 space-y-2.5">
                      {hasVariants ? (
                        <div className="space-y-1.5">
                          {/* Main product price row */}
                          <button
                            type="button"
                            onClick={() => openProductModal(product)}
                            className="w-full flex items-center justify-between gap-2 text-left text-[11px] cursor-pointer"
                          >
                            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                              {mainLabel}
                            </span>
                            <span className="flex items-baseline gap-1 shrink-0">
                              {mainPriceInfo.hasOffer && (
                                <span className="text-[10px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                                  {formatCurrency(mainPriceInfo.originalPrice, currency)}
                                </span>
                              )}
                              <span
                                className={`font-bold tabular-nums ${
                                  mainPriceInfo.hasOffer
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-[#0E6A33] dark:text-emerald-400'
                                }`}
                              >
                                {formatCurrency(mainPriceInfo.finalPrice, currency)}
                              </span>
                            </span>
                          </button>

                          {/* Variant price rows (never show stock quantities) */}
                          <div className="space-y-1">
                            {product.variants!.slice(0, 3).map((v) => {
                              const vAvail = Boolean(v.allowNegativeStock || Number(v.quantity || 0) > 0);
                              const vPriceInfo = getDiscountedPrice(
                                Number(v.sellingPrice ?? product.sellingPrice ?? 0),
                                normalizeOfferPct(v.offerPercent ?? product.offerPercent)
                              );
                              return (
                                <button
                                  key={v.id}
                                  type="button"
                                  onClick={() => openProductModal(product)}
                                  className={`w-full flex items-center justify-between gap-2 px-2 py-1 rounded-md text-left text-[11px] transition cursor-pointer ${
                                    vAvail
                                      ? 'bg-slate-100/80 dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-slate-700 dark:text-slate-200'
                                      : 'bg-slate-100/50 dark:bg-slate-800/40 text-slate-400 line-through'
                                  }`}
                                >
                                  <span className="font-medium truncate">
                                    {v.name}
                                    {v.color ? ` · ${v.color}` : ''}
                                  </span>
                                  <span className="flex items-baseline gap-1 shrink-0">
                                    {vPriceInfo.hasOffer && (
                                      <span className="text-[10px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                                        {formatCurrency(vPriceInfo.originalPrice, currency)}
                                      </span>
                                    )}
                                    <span
                                      className={`font-bold tabular-nums ${
                                        vPriceInfo.hasOffer
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-[#0E6A33] dark:text-emerald-400'
                                      }`}
                                    >
                                      {formatCurrency(vPriceInfo.finalPrice, currency)}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                            {product.variants!.length > 3 && (
                              <button
                                type="button"
                                onClick={() => openProductModal(product)}
                                className="px-1 text-[10px] font-semibold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                +{product.variants!.length - 3} more variant{product.variants!.length - 3 === 1 ? '' : 's'}
                              </button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          {priceInfo.hasOffer && priceInfo.originalDisplay && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                              {priceInfo.originalDisplay}
                            </div>
                          )}
                          <div className="flex items-baseline justify-between gap-2">
                            <span className={`text-sm sm:text-base font-bold tabular-nums ${priceInfo.hasOffer ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`}>
                              {priceInfo.display}
                            </span>
                            {product.unit && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                / {product.unit}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {!stockInfo.inStock ? (
                        <button
                          type="button"
                          disabled
                          className="w-full h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-semibold cursor-not-allowed"
                        >
                          Out of stock
                        </button>
                      ) : hasVariants ? (
                        <button
                          type="button"
                          onClick={() => openProductModal(product)}
                          className="w-full h-9 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add to Cart</span>
                        </button>
                      ) : qtyInCart > 0 ? (
                        <div className="w-full h-9 rounded-lg border border-[#0E6A33] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 flex items-center justify-between overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateCartItemQty(product.id, -1)}
                            aria-label={`Remove one ${product.name}`}
                            className="w-9 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(product, null, 1)}
                            aria-label={`Add one more ${product.name}`}
                            className="w-9 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => addToCart(product, null, 1)}
                          className="w-full h-9 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add to Cart</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 py-6 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
            <span className="font-semibold text-slate-700 dark:text-slate-300">{storeName}</span>
            {page.phone && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  <span>{page.phone}</span>
                </span>
              </>
            )}
            {page.address && (
              <>
                <span>·</span>
                <span>{page.address}</span>
              </>
            )}
          </div>
          <span>Online orders sent directly to WhatsApp</span>
        </div>
      </footer>

      {/* Mobile Floating Cart Bar */}
      {cartCount > 0 && !isCartOpen && (
        <div className="fixed bottom-4 inset-x-4 sm:hidden z-30">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="w-full h-12 px-4 rounded-xl bg-[#0E6A33] text-white shadow-lg flex items-center justify-between text-sm font-semibold active:scale-[0.99] transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              <span className="tabular-nums">{cartCount} {cartCount === 1 ? 'item' : 'items'}</span>
            </span>
            <span className="tabular-nums">View cart · {formatCurrency(cartSubtotal, currency)}</span>
          </button>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-lg pointer-events-none whitespace-nowrap">
          {toastMsg}
        </div>
      )}

      {/* Top-of-page warning popup when required WhatsApp order details are missing */}
      {isCartOpen && formError && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] w-[calc(100%-2rem)] max-w-md px-4 py-3 rounded-xl bg-rose-600 text-white shadow-2xl border border-rose-500 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-white" />
          <div className="flex-1 min-w-0 text-sm font-semibold leading-snug">
            {formError}
          </div>
          <button
            type="button"
            onClick={() => setFormError('')}
            aria-label="Dismiss warning"
            className="p-0.5 -mr-1 text-white/80 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Full-Screen Product Detail View */}
      {selectedProduct && (() => {
        const variants = Array.isArray(selectedProduct.variants) ? selectedProduct.variants : [];
        const hasVariants = variants.length > 0;
        const mainPriceInfo = getDiscountedPrice(
          Number(selectedProduct.sellingPrice ?? 0),
          normalizeOfferPct(selectedProduct.offerPercent)
        );
        const summaryPriceInfo = getPriceSummary(selectedProduct, currency);
        const mainQty = Number(selectedProduct.quantity ?? 0);
        const mainAllowNeg = Boolean(selectedProduct.allowNegativeStock);
        const mainAvailable = Boolean(mainAllowNeg || mainQty > 0);
        const anyVariantInStock =
          hasVariants && variants.some((v) => v.allowNegativeStock || Number(v.quantity || 0) > 0);
        const overallStatus = getStockStatus(
          hasVariants ? (mainAvailable || anyVariantInStock ? 1 : 0) : mainQty,
          mainAllowNeg
        );
        const mainInCart = getProductCartQty(selectedProduct.id);
        const mainMeta = [
          selectedProduct.itemId ? `#${selectedProduct.itemId}` : '',
          selectedProduct.color || '',
          selectedProduct.sizes && selectedProduct.sizes.length > 0
            ? selectedProduct.sizes.join(', ')
            : '',
          selectedProduct.unit || '',
          !mainAvailable ? 'Out of stock' : '',
        ].filter(Boolean);

        // Deduplicated gallery items (main + variant photos)
        const galleryItems: Array<{ url: string; label: string; description?: string; badge?: string }> = [];
        const seenUrls = new Set<string>();
        const pushGallery = (rawUrl: string | undefined, label: string, description?: string, badge?: string) => {
          const clean = safeDisplayUrl(rawUrl);
          if (!clean || seenUrls.has(clean)) return;
          seenUrls.add(clean);
          galleryItems.push({ url: clean, label, description, badge });
        };
        pushGallery(
          selectedProduct.image,
          selectedProduct.name,
          selectedProduct.description,
          mainPriceInfo.hasOffer ? `-${mainPriceInfo.offerPercent}% OFF` : undefined
        );
        variants.forEach((v) => {
          const vPrice = getDiscountedPrice(
            Number(v.sellingPrice ?? selectedProduct.sellingPrice ?? 0),
            normalizeOfferPct(v.offerPercent ?? selectedProduct.offerPercent)
          );
          pushGallery(
            v.image,
            `${selectedProduct.name} (${v.name})`,
            v.description || selectedProduct.description,
            vPrice.hasOffer ? `-${vPrice.offerPercent}% OFF` : undefined
          );
        });

        const preferredCleanUrl = safeDisplayUrl(activePreviewImage || undefined);
        const activeGalleryItem =
          galleryItems.find((g) => g.url === preferredCleanUrl) || galleryItems[0] || null;

        const detailRows = [
          selectedProduct.category ? { label: 'Category', value: selectedProduct.category } : null,
          selectedProduct.unit ? { label: 'Unit', value: selectedProduct.unit } : null,
          selectedProduct.itemId ? { label: 'Item Code', value: `#${selectedProduct.itemId}` } : null,
          selectedProduct.color ? { label: 'Color', value: selectedProduct.color } : null,
          selectedProduct.sizes && selectedProduct.sizes.length > 0
            ? { label: 'Sizes', value: selectedProduct.sizes.join(', ') }
            : null,
          hasVariants ? { label: 'Options', value: `${variants.length + 1} options` } : null,
        ].filter((row): row is { label: string; value: string } => row !== null);

        const waProductHref = waDigits
          ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
              `Hello ${storeName}, I would like to ask about ${selectedProduct.name} (${
                hasVariants ? summaryPriceInfo.display : formatCurrency(mainPriceInfo.finalPrice, currency)
              }).`
            )}`
          : '';

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedProduct.name}
            className="fixed inset-0 z-50 bg-white dark:bg-slate-950 flex flex-col overflow-hidden"
          >
            {/* Sticky Full-Screen Top Bar */}
            <header className="h-14 sm:h-16 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  aria-label="Back to products"
                  className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0 cursor-pointer transition"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate leading-tight">
                    {selectedProduct.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate leading-tight">
                    {selectedProduct.category || storeName}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedProduct(null);
                  setFormError('');
                  setIsCartOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer tabular-nums"
              >
                <ShoppingCart className="w-4 h-4" />
                <span>({cartCount})</span>
              </button>
            </header>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto">
              <div className="max-w-6xl w-full mx-auto lg:grid lg:grid-cols-2 lg:gap-10 lg:p-8">
                {/* Hero Image & Gallery Thumbnails */}
                <div className="lg:sticky lg:top-8 lg:self-start space-y-3">
                  <div
                    onClick={() => {
                      if (activeGalleryItem) {
                        setLightboxImage({
                          url: activeGalleryItem.url,
                          title: activeGalleryItem.label,
                          description: activeGalleryItem.description,
                          category: selectedProduct.category,
                          badge: activeGalleryItem.badge,
                        });
                      }
                    }}
                    className={`relative w-full h-[45vh] min-h-[280px] max-h-[480px] lg:h-[64vh] lg:max-h-[600px] lg:rounded-2xl bg-slate-50 dark:bg-slate-900 border-b lg:border border-slate-200 dark:border-slate-800 flex items-center justify-center overflow-hidden ${
                      activeGalleryItem ? 'cursor-zoom-in' : ''
                    }`}
                  >
                    <ProductThumb
                      src={activeGalleryItem?.url}
                      alt={activeGalleryItem?.label || selectedProduct.name}
                      className="w-full h-full object-contain p-3 sm:p-5"
                    />
                    {(activeGalleryItem?.badge || summaryPriceInfo.hasOffer) && (
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-rose-600 text-white text-xs font-bold shadow tabular-nums">
                        {activeGalleryItem?.badge || `-${summaryPriceInfo.offerPercent}% OFF`}
                      </span>
                    )}
                    {selectedProduct.isSchoolBook && (
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-slate-900/85 text-white text-xs font-semibold">
                        Book
                      </span>
                    )}
                    {activeGalleryItem && (
                      <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-slate-900/75 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-xs shadow">
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Tap to zoom</span>
                      </span>
                    )}
                  </div>

                  {galleryItems.length > 1 && (
                    <div className="px-4 lg:px-0 flex items-center gap-2 overflow-x-auto pb-1">
                      {galleryItems.map((item) => {
                        const isActive = activeGalleryItem?.url === item.url;
                        return (
                          <button
                            key={item.url}
                            type="button"
                            onClick={() => setActivePreviewImage(item.url)}
                            aria-label={`View ${item.label}`}
                            className={`w-16 h-16 rounded-xl overflow-hidden shrink-0 border-2 bg-slate-50 dark:bg-slate-900 transition cursor-pointer ${
                              isActive
                                ? 'border-[#0E6A33] dark:border-emerald-400 ring-2 ring-[#0E6A33]/20'
                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                            }`}
                          >
                            <ProductThumb src={item.url} alt={item.label} className="w-full h-full object-cover" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Complete Product Details & Variants */}
                <div className="p-4 sm:p-6 lg:p-0 space-y-5 pb-10">
                  <div className="space-y-2">
                    <div className="flex items-center flex-wrap gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-medium">
                        {selectedProduct.category || 'General'}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700">·</span>
                      <span className={`font-semibold ${overallStatus.tone}`}>{overallStatus.label}</span>
                      {selectedProduct.isSchoolBook && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">School Book</span>
                        </>
                      )}
                    </div>

                    <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
                      {selectedProduct.name}
                    </h2>

                    <div className="flex items-baseline flex-wrap gap-x-2.5 gap-y-1 pt-1">
                      <span
                        className={`text-2xl sm:text-3xl font-bold tabular-nums ${
                          (hasVariants ? summaryPriceInfo.hasOffer : mainPriceInfo.hasOffer)
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-[#0E6A33] dark:text-emerald-400'
                        }`}
                      >
                        {hasVariants
                          ? summaryPriceInfo.display
                          : formatCurrency(mainPriceInfo.finalPrice, currency)}
                      </span>
                      {(hasVariants ? summaryPriceInfo.hasOffer && summaryPriceInfo.originalDisplay : mainPriceInfo.hasOffer) && (
                        <span className="text-sm sm:text-base text-slate-400 dark:text-slate-500 line-through tabular-nums">
                          {hasVariants
                            ? summaryPriceInfo.originalDisplay
                            : formatCurrency(mainPriceInfo.originalPrice, currency)}
                        </span>
                      )}
                      {!hasVariants && selectedProduct.unit && (
                        <span className="text-sm text-slate-500 dark:text-slate-400">/ {selectedProduct.unit}</span>
                      )}
                    </div>
                  </div>

                  {/* Product Metadata Grid */}
                  {detailRows.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                      {detailRows.map((row) => (
                        <div
                          key={row.label}
                          className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-3 py-2"
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            {row.label}
                          </p>
                          <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                            {row.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Full Product Description */}
                  {selectedProduct.description && (
                    <div className="space-y-1.5 pt-1">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Product Details
                      </h3>
                      <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {selectedProduct.description}
                      </p>
                    </div>
                  )}

                  {/* Main + Variant Options */}
                  {hasVariants && (
                    <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Choose Option
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {variants.length + 1} options
                        </span>
                      </div>

                      {/* MAIN Product Card */}
                      <div
                        className={`flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ${
                          !mainAvailable ? 'opacity-65' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const url = safeDisplayUrl(selectedProduct.image || variants[0]?.image);
                            if (url) {
                              setActivePreviewImage(url);
                              setLightboxImage({
                                url,
                                title: selectedProduct.name,
                                description: selectedProduct.description,
                                category: selectedProduct.category,
                                badge: mainPriceInfo.hasOffer ? `-${mainPriceInfo.offerPercent}% OFF` : undefined,
                              });
                            }
                          }}
                          title="Tap to zoom"
                          className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 cursor-zoom-in"
                        >
                          <ProductThumb
                            src={selectedProduct.image || variants[0]?.image}
                            alt={selectedProduct.name}
                          />
                        </button>

                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {selectedProduct.name}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-bold tracking-wide shrink-0">
                              MAIN
                            </span>
                          </div>
                          {mainMeta.length > 0 && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {mainMeta.join(' · ')}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="text-right leading-tight">
                            {mainPriceInfo.hasOffer && (
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                                {formatCurrency(mainPriceInfo.originalPrice, currency)}
                              </div>
                            )}
                            <div
                              className={`text-sm font-bold tabular-nums ${
                                mainPriceInfo.hasOffer
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-[#0E6A33] dark:text-emerald-400'
                              }`}
                            >
                              {formatCurrency(mainPriceInfo.finalPrice, currency)}
                            </div>
                          </div>

                          {!mainAvailable ? (
                            <span className="text-[11px] font-semibold text-rose-500">Out of stock</span>
                          ) : mainInCart > 0 ? (
                            <div className="h-8 rounded-lg border border-[#0E6A33] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 flex items-center overflow-hidden">
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(selectedProduct.id, -1)}
                                aria-label={`Remove one ${selectedProduct.name}`}
                                className="w-7 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                {mainInCart}
                              </span>
                              <button
                                type="button"
                                onClick={() => addToCart(selectedProduct, null, 1)}
                                aria-label={`Add one more ${selectedProduct.name}`}
                                className="w-7 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => addToCart(selectedProduct, null, 1)}
                              className="h-8 px-3 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* VARIANT Cards */}
                      {variants.map((variant) => {
                        const vAvailable = Boolean(
                          variant.allowNegativeStock || Number(variant.quantity || 0) > 0
                        );
                        const vPriceInfo = getDiscountedPrice(
                          Number(variant.sellingPrice ?? selectedProduct.sellingPrice ?? 0),
                          normalizeOfferPct(variant.offerPercent ?? selectedProduct.offerPercent)
                        );
                        const vInCart = getProductCartQty(selectedProduct.id, variant.id);
                        const vMeta = [
                          variant.itemId ? `#${variant.itemId}` : '',
                          variant.color || '',
                          variant.unit || '',
                          !vAvailable ? 'Out of stock' : '',
                        ].filter(Boolean);

                        return (
                          <div
                            key={variant.id}
                            className={`flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 ${
                              !vAvailable ? 'opacity-65' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                const url = safeDisplayUrl(variant.image || selectedProduct.image);
                                if (url) {
                                  setActivePreviewImage(url);
                                  setLightboxImage({
                                    url,
                                    title: `${selectedProduct.name} (${variant.name})`,
                                    description: variant.description || selectedProduct.description,
                                    category: selectedProduct.category,
                                    badge: vPriceInfo.hasOffer ? `-${vPriceInfo.offerPercent}% OFF` : undefined,
                                  });
                                }
                              }}
                              title="Tap to zoom"
                              className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 cursor-zoom-in"
                            >
                              <ProductThumb
                                src={variant.image || selectedProduct.image}
                                alt={variant.name}
                              />
                            </button>

                            <div className="flex-1 min-w-0 space-y-0.5">
                              <div className="flex items-center flex-wrap gap-1.5">
                                <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                  {variant.name}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[10px] font-bold tracking-wide shrink-0">
                                  VARIANT
                                </span>
                              </div>
                              {vMeta.length > 0 && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {vMeta.join(' · ')}
                                </p>
                              )}
                              {variant.description && (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line pt-0.5">
                                  {variant.description}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-col items-end gap-1.5 shrink-0">
                              <div className="text-right leading-tight">
                                {vPriceInfo.hasOffer && (
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500 line-through tabular-nums">
                                    {formatCurrency(vPriceInfo.originalPrice, currency)}
                                  </div>
                                )}
                                <div
                                  className={`text-sm font-bold tabular-nums ${
                                    vPriceInfo.hasOffer
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-[#0E6A33] dark:text-emerald-400'
                                  }`}
                                >
                                  {formatCurrency(vPriceInfo.finalPrice, currency)}
                                </div>
                              </div>

                              {!vAvailable ? (
                                <span className="text-[11px] font-semibold text-rose-500">Out of stock</span>
                              ) : vInCart > 0 ? (
                                <div className="h-8 rounded-lg border border-[#0E6A33] dark:border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 flex items-center overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => updateCartItemQty(`${selectedProduct.id}::${variant.id}`, -1)}
                                    aria-label={`Remove one ${variant.name}`}
                                    className="w-7 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                                  >
                                    <Minus className="w-3 h-3" />
                                  </button>
                                  <span className="px-2 text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                    {vInCart}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => addToCart(selectedProduct, variant, 1)}
                                    aria-label={`Add one more ${variant.name}`}
                                    className="w-7 h-full flex items-center justify-center text-[#0E6A33] dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer"
                                  >
                                    <Plus className="w-3 h-3" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => addToCart(selectedProduct, variant, 1)}
                                  className="h-8 px-3 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs font-bold inline-flex items-center gap-1 transition active:scale-[0.98] cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
              <div className="max-w-6xl mx-auto w-full flex items-center gap-2.5">
                {waProductHref && (
                  <a
                    href={waProductHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Ask on WhatsApp"
                    title="Ask on WhatsApp"
                    className="w-11 h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center shrink-0 transition"
                  >
                    <MessageCircle className="w-5 h-5" />
                  </a>
                )}

                {hasVariants ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(null)}
                      className="flex-1 h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 transition cursor-pointer"
                    >
                      Continue Shopping
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(null);
                        setFormError('');
                        setIsCartOpen(true);
                      }}
                      className="flex-1 h-11 px-3 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer tabular-nums"
                    >
                      <ShoppingCart className="w-4 h-4 shrink-0" />
                      <span>Go to Cart ({cartCount})</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="h-11 rounded-xl border border-slate-300 dark:border-slate-700 flex items-center shrink-0 bg-white dark:bg-slate-900">
                      <button
                        type="button"
                        onClick={() => setModalQty((q) => Math.max(1, q - 1))}
                        aria-label="Decrease quantity"
                        className="w-10 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-l-xl cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="w-9 text-center text-sm font-bold tabular-nums">{modalQty}</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!mainAllowNeg && mainQty > 0 && modalQty >= mainQty) {
                            showToast('Maximum available quantity reached.');
                            return;
                          }
                          setModalQty((q) => q + 1);
                        }}
                        aria-label="Increase quantity"
                        className="w-10 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-r-xl cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!mainAvailable}
                      onClick={() => {
                        addToCart(selectedProduct, null, modalQty);
                        setSelectedProduct(null);
                      }}
                      className="flex-1 h-11 px-4 rounded-xl bg-[#0E6A33] hover:bg-[#0B592B] disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 text-white text-sm font-semibold transition cursor-pointer disabled:cursor-not-allowed tabular-nums"
                    >
                      {mainAvailable
                        ? `Add to Cart · ${formatCurrency(mainPriceInfo.finalPrice * modalQty, currency)}`
                        : 'Out of stock'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Slide-over Cart & WhatsApp Order Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-[2px]"
          onClick={() => setIsCartOpen(false)}
        >
          <aside
            className="w-full max-w-md h-full bg-white dark:bg-slate-900 shadow-2xl flex flex-col border-l border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="px-5 h-16 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Your Cart <span className="text-slate-500 font-medium tabular-nums">({cartCount})</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCartOpen(false)}
                aria-label="Close cart"
                className="w-9 h-9 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {orderSubmittedRef ? (
                <div className="py-8 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 dark:bg-emerald-950 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <Check className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Order ready on WhatsApp</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Reference <span className="font-semibold text-slate-900 dark:text-white tabular-nums">{orderSubmittedRef}</span>. Please tap Send in WhatsApp to confirm your order with {storeName}.
                    </p>
                  </div>
                  <div className="space-y-2 pt-2">
                    {whatsappOrderHref && (
                      <a
                        href={whatsappOrderHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-11 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Send Again on WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleCopyOrderSummary}
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedSummary ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedSummary ? 'Copied Summary' : 'Copy Order Summary'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartNewOrder}
                      className="w-full h-10 rounded-lg text-sm font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      Start New Order
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">Your cart is empty.</p>
                  <button
                    type="button"
                    onClick={() => setIsCartOpen(false)}
                    className="text-sm font-semibold text-[#0E6A33] dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Browse products
                  </button>
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                    {cart.map((item) => (
                      <li key={item.key} className="py-3.5 first:pt-0 flex gap-3">
                        <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700">
                          <ProductThumb src={item.image} alt={item.name} />
                        </div>
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.name}</p>
                              {item.variantName && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.variantName}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => removeCartItem(item.key)}
                              aria-label={`Remove ${item.name}`}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center">
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(item.key, -1)}
                                aria-label="Decrease quantity"
                                className="w-7 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="px-2 text-xs font-bold tabular-nums">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updateCartItemQty(item.key, 1)}
                                aria-label="Increase quantity"
                                className="w-7 h-full flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatCurrency(item.unitPrice * item.quantity, currency)}
                            </span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>

                  {/* Order Details Form */}
                  <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Your order details</h3>

                    <div className="space-y-1">
                      <label htmlFor="order-name" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Full name *
                      </label>
                      <input
                        id="order-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          setFormError('');
                        }}
                        placeholder="e.g. Sarah Namukasa"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30 focus:border-[#0E6A33]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label htmlFor="order-phone" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Phone number *
                      </label>
                      <input
                        id="order-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => {
                          setCustomerPhone(e.target.value);
                          setFormError('');
                        }}
                        placeholder="e.g. 0772 123 456"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30 focus:border-[#0E6A33]"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Fulfillment</span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setFulfillment('delivery')}
                          className={`h-10 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            fulfillment === 'delivery'
                              ? 'border-[#0E6A33] bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Delivery</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFulfillment('pickup');
                            setFormError('');
                          }}
                          className={`h-10 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            fulfillment === 'pickup'
                              ? 'border-[#0E6A33] bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Store className="w-3.5 h-3.5" />
                          <span>Pickup</span>
                        </button>
                      </div>
                    </div>

                    {fulfillment === 'delivery' && (
                      <div className="space-y-1">
                        <label htmlFor="order-address" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                          Delivery address / landmark *
                        </label>
                        <input
                          id="order-address"
                          type="text"
                          value={deliveryAddress}
                          onChange={(e) => {
                            setDeliveryAddress(e.target.value);
                            setFormError('');
                          }}
                          placeholder="Area, street, or building"
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30 focus:border-[#0E6A33]"
                        />
                      </div>
                    )}

                    <div className="space-y-1">
                      <label htmlFor="order-note" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                        Order note (optional)
                      </label>
                      <textarea
                        id="order-note"
                        rows={2}
                        value={orderNotes}
                        onChange={(e) => setOrderNotes(e.target.value)}
                        placeholder="Preferred color, delivery time, or extra instructions"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E6A33]/30 focus:border-[#0E6A33] resize-none"
                      />
                    </div>

                    {!waDigits && (
                      <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-start gap-2 text-xs text-amber-800 dark:text-amber-200">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          This store has not added a WhatsApp number yet. Copy your order summary below and share it with them directly.
                        </span>
                      </div>
                    )}

                    {formError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300">
                        {formError}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Drawer Footer */}
            {cart.length > 0 && !orderSubmittedRef && (
              <div className="p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 space-y-3 shrink-0">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600 dark:text-slate-400">Subtotal</span>
                  <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(cartSubtotal, currency)}
                  </span>
                </div>

                {waDigits ? (
                  isOrderFormValid ? (
                    <a
                      href={whatsappOrderHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        setOrderSubmittedRef(orderRefCode);
                      }}
                      className="w-full h-11 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.99]"
                    >
                      <MessageCircle className="w-4.5 h-4.5" />
                      <span>Send Order on WhatsApp</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        let msg = '';
                        let targetId = '';
                        if (customerName.trim().length < 2) {
                          msg = 'Please enter your full name.';
                          targetId = 'order-name';
                        } else if (customerPhone.trim().replace(/[^0-9]/g, '').length < 6) {
                          msg = 'Please enter a valid phone number.';
                          targetId = 'order-phone';
                        } else {
                          msg = 'Please enter your delivery address or switch to Pickup.';
                          targetId = 'order-address';
                        }
                        setFormError(msg);
                        const el = document.getElementById(targetId);
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          window.setTimeout(() => {
                            try {
                              (el as HTMLInputElement).focus();
                            } catch {}
                          }, 200);
                        }
                      }}
                      className="w-full h-11 rounded-lg bg-[#0E6A33] hover:bg-[#0B592B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <MessageCircle className="w-4.5 h-4.5" />
                      <span>Send Order on WhatsApp</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={handleCopyOrderSummary}
                    className="w-full h-11 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    {copiedSummary ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedSummary ? 'Order Summary Copied' : 'Copy Order Summary'}</span>
                  </button>
                )}

                <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
                  Orders go directly to {storeName}&apos;s WhatsApp. No online card payment required.
                </p>
              </div>
            )}
          </aside>
        </div>
      )}

      {lightboxImage && (
        <TouchZoomLightbox
          image={lightboxImage}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  );
};
