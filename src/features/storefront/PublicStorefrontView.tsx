import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MapPin,
  Minus,
  Phone,
  Plus,
  QrCode,
  Search,
  Send,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {QRCodeSVG} from 'qrcode.react';
import {GradientShopCard} from '../../components/common/SoftUIWidgets';
import {SyncBar} from '../../components/common/SyncBar';
import {EmptyState, LanguageToggle, SafeImage, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {buildAdminOrderMessage, buildAdminSendHref, buildOrderShareUrl} from '../../lib/orderLink';
import {readValidatedImageFile, sanitizeSafeHref, sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {Order, PaymentMethod, Product} from '../../types';

type StoreSubView = 'catalog' | 'checkout' | 'track' | 'order_share';

export const PublicStorefrontView: React.FC = () => {
  const {t, pick, formatDualPrice, formatDate} = useTranslation();
  const {
    shops,
    bootstrapLoading,
    activeStoreSlug,
    sharedOrderRef,
    setSharedOrderRef,
    sharedOrder,
    sharedOrderLoading,
    categories,
    products,
    banners,
    shippingMethods,
    deliveryZones,
    shopTypes,
    cart,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    cartConflictShopName,
    pendingCartAddition,
    confirmCartShopSwitch,
    dismissCartShopSwitch,
    validateCouponPublic,
    submitGuestOrder,
    uploadOrderReceipt,
    trackOrderPublic,
    isOnline,
    pushToast,
  } = useApp();

  const [subView, setSubView] = useState<StoreSubView>('catalog');
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [qtyToAdd, setQtyToAdd] = useState<number>(1);
  const [cartOpen, setCartOpen] = useState(false);

  // Checkout state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerTelegram, setCustomerTelegram] = useState('');
  const [province, setProvince] = useState('Phnom Penh');
  const [district, setDistrict] = useState('Chamkar Mon / BKK');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [shippingMethodId, setShippingMethodId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('qr');
  const [receiptData, setReceiptData] = useState<string>('');
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [qrZoomOpen, setQrZoomOpen] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => `chk-${crypto.randomUUID()}`);

  // Tracking state
  const [trackOrderNum, setTrackOrderNum] = useState('');
  const [trackVerifier, setTrackVerifier] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackResult, setTrackResult] = useState<Awaited<ReturnType<typeof trackOrderPublic>> | null>(null);

  const [closedShopInfo, setClosedShopInfo] = useState<{
    name: {km: string; en: string};
    disabledReason: string | null;
    status: string;
  } | null>(null);

  const shop = useMemo(() => {
    if (activeStoreSlug) {
      return shops.find((s) => s.slug === activeStoreSlug && s.status === 'active');
    }
    return shops.find((s) => s.status === 'active') || shops[0];
  }, [shops, activeStoreSlug]);

  useEffect(() => {
    if (!activeStoreSlug || shop) {
      setClosedShopInfo(null);
      return;
    }
    let active = true;
    void fetch(`/api/public/shops/${encodeURIComponent(activeStoreSlug)}/status`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {exists?: boolean; status?: string; disabledReason?: string | null; name?: {km: string; en: string}} | null) => {
        if (!active) return;
        if (data?.exists && data.status && data.status !== 'active' && data.name) {
          setClosedShopInfo({
            name: data.name,
            disabledReason: data.disabledReason || null,
            status: data.status,
          });
        } else {
          setClosedShopInfo(null);
        }
      })
      .catch(() => {
        if (active) setClosedShopInfo(null);
      });
    return () => {
      active = false;
    };
  }, [activeStoreSlug, shop]);

  // Switch to shared ordered-items page automatically when opened via #/shop/:slug/order/:orderNumber?token=...
  useEffect(() => {
    if (sharedOrderRef && (!shop || sharedOrderRef.shopSlug === shop.slug)) {
      setSubView('order_share');
    }
  }, [sharedOrderRef, shop]);

  // Ensure selected payment method is enabled for the active shop
  const isDirectEnabled = shop?.codEnabled ?? false;
  const isAdminLinkEnabled = shop ? shop.adminLinkEnabled !== false : false;
  const isQrEnabled = shop?.qrEnabled ?? false;
  const resolvedAdminLink =
    shop?.adminOrderLink?.trim() ||
    (shop?.telegramHandle ? `https://t.me/${shop.telegramHandle.replace(/^@/, '')}` : '');

  useEffect(() => {
    if (!shop) return;
    if (paymentMethod === 'qr' && !isQrEnabled) {
      if (isAdminLinkEnabled) setPaymentMethod('admin_link');
      else if (isDirectEnabled) setPaymentMethod('cod');
    } else if (paymentMethod === 'admin_link' && !isAdminLinkEnabled) {
      if (isQrEnabled) setPaymentMethod('qr');
      else if (isDirectEnabled) setPaymentMethod('cod');
    } else if (paymentMethod === 'cod' && !isDirectEnabled) {
      if (isQrEnabled) setPaymentMethod('qr');
      else if (isAdminLinkEnabled) setPaymentMethod('admin_link');
    }
  }, [shop, paymentMethod, isQrEnabled, isAdminLinkEnabled, isDirectEnabled]);

  const shopType = useMemo(
    () => (shop ? shopTypes.find((st) => st.slug === shop.shopTypeSlug) : undefined),
    [shopTypes, shop],
  );
  const shopCategories = useMemo(
    () => (shop ? categories.filter((c) => c.shopId === shop.id && c.active) : []),
    [categories, shop],
  );
  const shopProducts = useMemo(
    () => (shop ? products.filter((p) => p.shopId === shop.id && p.status === 'active') : []),
    [products, shop],
  );
  const shopBanners = useMemo(
    () => (shop ? banners.filter((b) => b.shopId === shop.id && b.active) : []),
    [banners, shop],
  );
  const shopShipMethods = useMemo(
    () => (shop ? shippingMethods.filter((m) => m.shopId === shop.id && m.active) : []),
    [shippingMethods, shop],
  );
  const shopZones = useMemo(
    () => (shop ? deliveryZones.filter((z) => z.shopId === shop.id && z.active) : []),
    [deliveryZones, shop],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shopProducts
      .filter((p) => (selectedCat === 'all' ? true : p.categoryId === selectedCat))
      .filter(
        (p) =>
          !q ||
          p.name.en.toLowerCase().includes(q) ||
          p.name.km.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q),
      );
  }, [shopProducts, selectedCat, search]);

  const featuredProducts = useMemo(
    () => shopProducts.filter((p) => p.featured).slice(0, 3),
    [shopProducts],
  );

  const shopCartItems = useMemo(
    () => (shop ? cart.filter((c) => c.shopId === shop.id) : []),
    [cart, shop],
  );
  const cartCount = shopCartItems.reduce((s, c) => s + c.quantity, 0);
  const cartSubtotal = shopCartItems.reduce((s, c) => s + c.unitPrice * c.quantity, 0);

  const selectedMethod =
    shopShipMethods.find((m) => m.id === shippingMethodId) || shopShipMethods[0];
  const matchedZone = shopZones.find((z) => z.district === district);
  const estimatedShipping =
    selectedMethod?.type === 'pickup' ? 0 : (matchedZone?.fee ?? selectedMethod?.baseFee ?? 0);

  useEffect(() => {
    const trimmed = couponCode.trim();
    if (!shop?.id || !trimmed || cartSubtotal <= 0) {
      setCouponDiscount(0);
      setCouponFeedback(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      void validateCouponPublic(shop.id, trimmed, cartSubtotal).then((res) => {
        if (!active) return;
        if (res.valid) {
          setCouponDiscount(res.discountAmount);
          setCouponFeedback(`Applied ${res.code || trimmed.toUpperCase()} (-$${res.discountAmount.toFixed(2)})`);
        } else {
          setCouponDiscount(0);
          setCouponFeedback(res.error || 'Coupon not eligible.');
        }
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [couponCode, cartSubtotal, shop?.id, validateCouponPublic]);

  const estimatedTotal = Math.max(0, cartSubtotal + estimatedShipping - couponDiscount);

  if (!shop) {
    if (bootstrapLoading) {
      return (
        <div className="min-h-screen bg-[#eceffd] flex items-center justify-center p-6">
          <div className="soft-card p-6 text-sm font-semibold text-[#4b5378]">
            Loading storefront catalog...
          </div>
        </div>
      );
    }
    if (closedShopInfo) {
      const isExpired = closedShopInfo.disabledReason === 'subscription_expired';
      return (
        <div className="min-h-screen bg-[#eceffd] flex flex-col">
          <div className="m-auto max-w-md px-6">
            <div className="soft-card p-7 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <Store className="h-6 w-6" />
              </div>
              <h1 className="text-lg font-bold text-[#1e2547]">{pick(closedShopInfo.name)}</h1>
              <p className="text-sm font-semibold text-amber-800">
                {isExpired
                  ? 'ហាងនេះត្រូវបានបិទបណ្តោះអាសន្ន · គម្រោងសេវាបានផុតកំណត់'
                  : 'ហាងនេះត្រូវបានផ្អាកដំណើរការបណ្តោះអាសន្ន'}
              </p>
              <p className="text-xs text-[#6c7496] leading-relaxed">
                {isExpired
                  ? 'This shop is temporarily closed because its subscription or 14-day free trial has ended. It will reopen automatically once renewed.'
                  : 'This storefront is temporarily unavailable.'}
              </p>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-[#eceffd] flex flex-col">
        <div className="m-auto max-w-md px-6">
          <EmptyState
            title="Storefront Not Found"
            description="This shop is not available or has not been published yet."
          />
        </div>
      </div>
    );
  }

  const safeQrImg = sanitizeSafeImageSrc(shop.paymentQrImageUrl);
  const safeReceiptPreview = sanitizeSafeImageSrc(receiptData);

  const openDetail = (p: Product) => {
    setDetailProduct(p);
    setSelectedVariantId(p.variants[0]?.id || '');
    setQtyToAdd(1);
  };

  const handleAddDetailToCart = async () => {
    if (!detailProduct) return;
    const variant = detailProduct.variants.find((v) => v.id === selectedVariantId);
    const maxStock = variant ? variant.stock : detailProduct.stock;
    if (maxStock <= 0) {
      pushToast('error', 'This item is currently out of stock.');
      return;
    }
    const unitPrice = variant
      ? variant.price
      : (detailProduct.salePrice ?? detailProduct.regularPrice);
    await addToCart({
      id: `${shop.id}:${detailProduct.id}:${variant?.id || 'base'}`,
      shopId: shop.id,
      productId: detailProduct.id,
      variantId: variant?.id,
      productName: detailProduct.name,
      variantName: variant?.name,
      sku: variant?.sku || detailProduct.sku,
      unitPrice,
      quantity: qtyToAdd,
      image: detailProduct.mainImage,
      maxStock,
    });
    setDetailProduct(null);
    setCartOpen(true);
  };

  const handleReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await readValidatedImageFile(file);
    if (!res.ok) {
      pushToast('error', res.error);
      return;
    }
    setReceiptFileName(file.name);
    setReceiptData(res.dataUrl);
  };

  const openOrderSharePage = (order: Order) => {
    setSharedOrderRef({
      shopSlug: shop.slug,
      orderNumber: order.orderNumber,
      token: order.trackingToken,
    });
    setSubView('order_share');
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingOrder) return;
    setCheckoutError(null);
    if (!customerName.trim() || !customerPhone.trim() || !deliveryAddress.trim()) {
      setCheckoutError('Please complete your name, phone number, and delivery address.');
      return;
    }
    if (paymentMethod === 'qr' && !receiptData) {
      setCheckoutError('Please upload your bank transfer / KHQR receipt image.');
      return;
    }
    setSubmittingOrder(true);
    try {
      const res = await submitGuestOrder({
        shopId: shop.id,
        customerName,
        customerPhone,
        customerTelegram: customerTelegram.trim() || undefined,
        deliveryAddress,
        province,
        district,
        notes,
        shippingMethodId: selectedMethod?.id || '',
        couponCode: couponCode.trim() || undefined,
        paymentMethod,
        receiptImageData: receiptData || undefined,
        idempotencyKey,
      });
      if (!res.ok) {
        setCheckoutError(res.error || 'Checkout failed.');
        return;
      }
      setConfirmedOrder(res.order || null);
      setIdempotencyKey(`chk-${crypto.randomUUID()}`);
      setReceiptData('');
      setReceiptFileName('');
      setCouponCode('');
      setCouponDiscount(0);
      setCouponFeedback(null);
      setCustomerTelegram('');
    } finally {
      setSubmittingOrder(false);
    }
  };

  if (shop.status !== 'active') {
    return (
      <div className="min-h-screen bg-[#eceffd] flex flex-col">
        <div className="m-auto max-w-md px-6">
          <EmptyState
            title="Storefront Temporarily Unavailable"
            description="This shop is currently offline. Please check back later."
          />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#eceffd] text-[#1e2547] flex flex-col">
      <SyncBar />

      {/* Floating Top Bar */}
      <header className="sticky top-0 z-30 bg-[#eceffd]/90 backdrop-blur-md px-4 sm:px-6 pt-3 pb-2">
        <div className="soft-card-sm mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 sm:px-5 py-2.5">
          <button
            type="button"
            onClick={() => setSubView('catalog')}
            className="text-base sm:text-lg font-bold tracking-tight text-[#1e2547] hover:text-[#544ee8] whitespace-nowrap shrink-0"
          >
            {pick(shop.name)}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-[#7880a0]">
            <button
              type="button"
              onClick={() => setSubView('catalog')}
              className={`hover:text-[#544ee8] whitespace-nowrap shrink-0 ${subView === 'catalog' ? 'text-[#544ee8]' : ''}`}
            >
              {t('store.catalog')}
            </button>
            <button
              type="button"
              onClick={() => setSubView('track')}
              className={`hover:text-[#544ee8] whitespace-nowrap shrink-0 ${subView === 'track' ? 'text-[#544ee8]' : ''}`}
            >
              {t('store.trackOrder')}
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="soft-btn-primary inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>{t('store.cart')}</span>
              <span className="tabular-nums">({cartCount})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Utility Sub-Bar */}
      <div className="px-4 sm:px-6 py-1.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-xs text-[#7880a0]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#4b5378]">
              {shopType ? pick(shopType.name) : shop.shopTypeSlug} · {shop.currency}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('track')}
              className="md:hidden soft-btn-secondary rounded-full px-3 py-1 text-xs font-semibold"
            >
              {t('store.trackOrder')}
            </button>
            <LanguageToggle />
          </div>
        </div>
      </div>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-8">
        {subView === 'catalog' && (
          <div className="space-y-8">
            {/* Hero Banner */}
            <section className="soft-card grid grid-cols-1 lg:grid-cols-12 overflow-hidden items-stretch">
              <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
                <p className="text-xs font-bold uppercase tracking-wide text-[#544ee8]">
                  {shopType ? pick(shopType.name) : ''} · {shop.address}
                </p>
                <h1 className="mt-2 text-2xl sm:text-4xl font-bold tracking-tight text-[#1e2547]">
                  {shopBanners[0] ? pick(shopBanners[0].title) : pick(shop.name)}
                </h1>
                <p className="mt-3 text-sm sm:text-base text-[#7880a0] leading-relaxed">
                  {shopBanners[0] ? pick(shopBanners[0].subtitle) : pick(shop.description)}
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-4 text-xs font-medium text-[#4b5378]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="soft-icon-tile p-1.5"><Phone className="h-3.5 w-3.5" /></span>
                    {shop.phone}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="soft-icon-tile p-1.5"><MapPin className="h-3.5 w-3.5" /></span>
                    {shop.telegramHandle}
                  </span>
                </div>
              </div>
              <div className="lg:col-span-6 aspect-video lg:aspect-auto lg:h-full bg-[#f4f6ff]">
                <SafeImage
                  src={shopBanners[0]?.imageUrl || shop.bannerUrl}
                  alt={pick(shop.name)}
                  className="w-full h-full object-cover"
                  fallbackLabel={pick(shop.name)}
                />
              </div>
            </section>

            {/* Search & Categories */}
            <section className="flex flex-wrap items-center justify-between gap-4">
              <div className="soft-card-sm flex flex-wrap items-center gap-1.5 p-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCat('all')}
                  className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    selectedCat === 'all'
                      ? 'soft-btn-primary'
                      : 'text-[#6c7496] hover:text-[#544ee8]'
                  }`}
                >
                  {t('store.allCategories')}
                </button>
                {shopCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                      selectedCat === cat.id
                        ? 'soft-btn-primary'
                        : 'text-[#6c7496] hover:text-[#544ee8]'
                    }`}
                  >
                    {pick(cat.name)}
                  </button>
                ))}
              </div>

              <div className="soft-card-sm flex w-full sm:w-72 items-center gap-2 px-3.5 py-2.5">
                <Search className="h-4 w-4 text-[#5b5fef]" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('store.searchPlaceholder')}
                  className="w-full bg-transparent text-sm text-[#1e2547] placeholder:text-[#8d95b5] focus:outline-none"
                />
              </div>
            </section>

            {/* Featured Strip (when unfiltered) */}
            {selectedCat === 'all' && !search.trim() && featuredProducts.length > 0 && (
              <section>
                <h2 className="text-base sm:text-lg font-bold text-[#1e2547] mb-3 sm:mb-4">{t('store.featured')}</h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                  {featuredProducts.map((p) => {
                    const price = p.salePrice ?? p.regularPrice;
                    const dual = formatDualPrice(price, shop.currency, shop.exchangeRate);
                    return (
                      <div
                        key={p.id}
                        className="soft-card group flex flex-col overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => openDetail(p)}
                          className="aspect-[4/3] w-full overflow-hidden bg-[#f4f6ff] text-left"
                        >
                          <SafeImage src={p.mainImage} alt={pick(p.name)} fallbackLabel={pick(p.name)} />
                        </button>
                        <div className="flex flex-1 flex-col justify-between p-3 sm:p-4">
                          <div>
                            <div className="text-[11px] sm:text-xs text-[#7880a0] truncate">
                              {p.sku} ·{' '}
                              <span className={p.stock > 0 ? 'font-semibold text-[#544ee8]' : 'font-semibold text-rose-600'}>
                                {p.stock > 0 ? t('store.inStock') : t('store.outOfStock')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDetail(p)}
                              className="mt-1 text-left text-sm sm:text-base font-bold text-[#1e2547] hover:text-[#544ee8] line-clamp-2"
                            >
                              {pick(p.name)}
                            </button>
                          </div>
                          <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-between gap-2 pt-2.5 sm:pt-3 border-t border-[#eef0ff]">
                            <div className="tabular-nums">
                              <span className="text-sm sm:text-base font-bold text-[#1e2547]">{dual.primary}</span>
                              <span className="hidden sm:inline ml-1.5 text-xs text-[#8d95b5]">{dual.secondary}</span>
                            </div>
                            <button
                              type="button"
                              disabled={p.stock <= 0}
                              onClick={() => openDetail(p)}
                              className="soft-btn-primary min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                            >
                              {t('store.addToCart')}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Full Product Catalog Grid */}
            <section>
              <h2 className="text-base sm:text-lg font-bold text-[#1e2547] mb-3 sm:mb-4">{t('store.catalog')}</h2>
              {filteredProducts.length === 0 ? (
                <EmptyState
                  title="No products matched your search"
                  description="Try clearing your search filter or choosing another category."
                />
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
                  {filteredProducts.map((p) => {
                    const price = p.salePrice ?? p.regularPrice;
                    const dual = formatDualPrice(price, shop.currency, shop.exchangeRate);
                    return (
                      <div
                        key={p.id}
                        className="soft-card flex flex-col overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => openDetail(p)}
                          className="aspect-[4/3] w-full overflow-hidden bg-[#f4f6ff]"
                        >
                          <SafeImage src={p.mainImage} alt={pick(p.name)} fallbackLabel={pick(p.name)} />
                        </button>
                        <div className="flex flex-1 flex-col justify-between p-3 sm:p-4">
                          <div>
                            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#7880a0] truncate">
                              <span>{p.sku}</span>
                              <span aria-hidden="true">·</span>
                              <span className={p.stock === 0 ? 'text-rose-600 font-semibold' : 'text-[#544ee8] font-semibold'}>
                                {p.stock === 0
                                  ? t('store.outOfStock')
                                  : p.stock <= p.lowStockThreshold
                                    ? t('store.lowStock')
                                    : t('store.inStock')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDetail(p)}
                              className="mt-1 text-left text-sm sm:text-base font-bold text-[#1e2547] hover:text-[#544ee8] line-clamp-2"
                            >
                              {pick(p.name)}
                            </button>
                            <p className="hidden sm:block mt-1 text-xs text-[#7880a0] line-clamp-2">{pick(p.description)}</p>
                          </div>
                          <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-between gap-2 pt-2.5 sm:pt-3 border-t border-[#eef0ff]">
                            <div className="tabular-nums">
                              <span className="text-sm font-bold text-[#1e2547]">{dual.primary}</span>
                              <span className="hidden sm:inline ml-1.5 text-xs text-[#8d95b5]">{dual.secondary}</span>
                            </div>
                            <button
                              type="button"
                              disabled={p.stock <= 0}
                              onClick={() => openDetail(p)}
                              className="soft-btn-secondary min-h-[36px] rounded-full px-3.5 py-1.5 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0"
                            >
                              Select
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Guest Checkout Flow */}
        {subView === 'checkout' && (
          <div className="mx-auto max-w-4xl">
            <button
              type="button"
              onClick={() => {
                setSubView('catalog');
                setConfirmedOrder(null);
              }}
              className="soft-btn-secondary mb-6 inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to {pick(shop.name)}
            </button>

            {confirmedOrder ? (() => {
              const orderShareUrl = buildOrderShareUrl(
                shop.slug,
                confirmedOrder.orderNumber,
                confirmedOrder.trackingToken,
              );
              const adminMsg = buildAdminOrderMessage(shop, confirmedOrder, orderShareUrl);
              const safeAdminSendHref = sanitizeSafeHref(buildAdminSendHref(resolvedAdminLink, adminMsg));
              return (
                <div className="soft-card p-6 sm:p-8 text-center space-y-5">
                  <div className="soft-icon-tile mx-auto flex h-12 w-12 items-center justify-center">
                    <CheckCircle2 className="h-7 w-7 text-[#544ee8]" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-bold text-[#1e2547]">{t('store.orderConfirmed')}</h2>
                    <p className="mt-1 text-sm text-[#7880a0]">
                      Order Number: <strong className="font-mono text-[#1e2547]">{confirmedOrder.orderNumber}</strong> · Token:{' '}
                      <strong className="font-mono text-[#544ee8]">{confirmedOrder.trackingToken}</strong>
                    </p>
                  </div>

                  <div className="inline-flex flex-wrap items-center justify-center gap-3 rounded-full bg-[#f4f6ff] px-4 py-2 text-xs text-[#4b5378]">
                    <span>
                      Method:{' '}
                      <strong className="text-[#1e2547]">
                        {confirmedOrder.paymentMethod === 'qr'
                          ? t('store.qrPay')
                          : confirmedOrder.paymentMethod === 'admin_link'
                            ? t('store.sendAdminLink')
                            : t('store.directBuy')}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>Status: <strong className="text-[#1e2547]">{confirmedOrder.status}</strong></span>
                    <span>·</span>
                    <span>Payment: <strong className="text-[#544ee8]">{confirmedOrder.paymentStatus}</strong></span>
                  </div>

                  {/* Shareable Order-Items Link Box */}
                  <div className="mx-auto max-w-xl rounded-2xl bg-[#f4f6ff] p-4 text-left space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e2547]">
                        <Link2 className="h-3.5 w-3.5 text-[#544ee8]" />
                        {t('store.orderedItemsTitle')} Link ({confirmedOrder.items.length} items)
                      </span>
                      <button
                        type="button"
                        onClick={() => openOrderSharePage(confirmedOrder)}
                        className="text-xs font-semibold text-[#544ee8] hover:underline"
                      >
                        {t('store.viewOrderItems')} →
                      </button>
                    </div>
                    <div className="rounded-xl bg-white px-3 py-2 font-mono text-[11px] text-[#544ee8] break-all">
                      {orderShareUrl}
                    </div>
                    <div className="divide-y divide-[#e4e7fa] rounded-xl bg-white px-3 text-xs">
                      {confirmedOrder.items.map((item) => (
                        <div key={item.id} className="flex items-center justify-between py-2">
                          <span className="font-medium text-[#1e2547]">
                            {pick(item.productName)} {item.variantName ? `(${item.variantName})` : ''} × {item.quantity}
                          </span>
                          <span className="font-bold tabular-nums text-[#1e2547]">${item.total.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <p className="text-xs text-[#7880a0] max-w-md mx-auto">
                    {confirmedOrder.paymentMethod === 'qr'
                      ? 'Your QR receipt has been submitted as Pending Verification. The shop owner will confirm it shortly.'
                      : confirmedOrder.paymentMethod === 'admin_link'
                        ? 'Your order items link is ready! Send this link directly to the shop Admin to confirm your order.'
                        : 'Direct purchase (COD) selected. Payment will be recorded upon delivery or at the shop.'}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    {resolvedAdminLink && safeAdminSendHref !== '#' && (
                      <a
                        href={safeAdminSendHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          navigator.clipboard?.writeText(adminMsg);
                          pushToast('success', 'Order items link copied & opening Admin link.');
                        }}
                        className="soft-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {t('store.openAdminLink')}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(orderShareUrl);
                        pushToast('success', 'Order items link copied.');
                      }}
                      className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {t('store.copyOrderLink')}
                    </button>
                    <button
                      type="button"
                      onClick={() => openOrderSharePage(confirmedOrder)}
                      className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      {t('store.viewOrderItems')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTrackOrderNum(confirmedOrder.orderNumber);
                        setTrackVerifier(confirmedOrder.trackingToken);
                        setSubView('track');
                      }}
                      className="soft-btn-secondary rounded-full px-4 py-2.5 text-xs font-semibold"
                    >
                      Track This Order
                    </button>
                  </div>
                </div>
              );
            })() : (
              <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-7">
                <div className="lg:col-span-7 space-y-6">
                  <div className="soft-card p-6 space-y-4">
                    <h2 className="text-base font-bold text-[#1e2547]">Guest Checkout Details</h2>
                    {checkoutError && (
                      <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                        {checkoutError}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Customer Name *</label>
                        <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} required className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Phone Number *</label>
                        <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} required placeholder="012 345 678" className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Telegram @username</label>
                        <input value={customerTelegram} onChange={(e) => setCustomerTelegram(e.target.value)} placeholder="@username (optional)" className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">Province *</label>
                        <input value={province} onChange={(e) => setProvince(e.target.value)} required className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#4b5378]">District *</label>
                        <input value={district} onChange={(e) => setDistrict(e.target.value)} required className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Delivery Address *</label>
                      <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} required className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Shipping Method</label>
                      <select
                        value={selectedMethod?.id || ''}
                        onChange={(e) => setShippingMethodId(e.target.value)}
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      >
                        {shopShipMethods.map((m) => (
                          <option key={m.id} value={m.id}>
                            {pick(m.name)} (${m.baseFee.toFixed(2)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4b5378]">Additional Notes</label>
                      <input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30" />
                    </div>
                  </div>

                  {/* Payment Method Selection */}
                  <div className="soft-card p-6 space-y-4">
                    <h2 className="text-base font-bold text-[#1e2547]">Payment Method</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {isDirectEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('cod')}
                          className={`rounded-2xl p-4 text-left text-xs transition-all ${
                            paymentMethod === 'cod' ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold text-[#1e2547]">
                            <Store className="h-4 w-4 text-[#544ee8] shrink-0" />
                            <span>{t('store.directBuy')}</span>
                          </div>
                          <div className="mt-1.5 text-[#7880a0] leading-relaxed">{t('store.directBuyDesc')}</div>
                        </button>
                      )}
                      {isAdminLinkEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('admin_link')}
                          className={`rounded-2xl p-4 text-left text-xs transition-all ${
                            paymentMethod === 'admin_link' ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold text-[#1e2547]">
                            <Send className="h-4 w-4 text-[#544ee8] shrink-0" />
                            <span>{t('store.sendAdminLink')}</span>
                          </div>
                          <div className="mt-1.5 text-[#7880a0] leading-relaxed">{t('store.sendAdminLinkDesc')}</div>
                        </button>
                      )}
                      {isQrEnabled && (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('qr')}
                          className={`rounded-2xl p-4 text-left text-xs transition-all ${
                            paymentMethod === 'qr' ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f7f8ff] hover:bg-[#eef0ff]/60'
                          }`}
                        >
                          <div className="flex items-center gap-2 font-bold text-[#1e2547]">
                            <QrCode className="h-4 w-4 text-[#544ee8] shrink-0" />
                            <span>{t('store.qrPay')}</span>
                          </div>
                          <div className="mt-1.5 text-[#7880a0] leading-relaxed">{shop.paymentQrBankName}</div>
                        </button>
                      )}
                    </div>

                    {paymentMethod === 'cod' && (
                      <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs text-[#4b5378] space-y-1.5">
                        <div className="font-bold text-[#1e2547]">{t('store.directBuy')}</div>
                        <p>{t('store.directBuyDesc')}</p>
                      </div>
                    )}

                    {paymentMethod === 'admin_link' && (
                      <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#1e2547]">{t('store.sendAdminLink')}</span>
                          <span className="rounded-full bg-[#eef0ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#544ee8]">
                            Auto Order Items Link
                          </span>
                        </div>
                        <p className="text-[#4b5378] leading-relaxed">
                          When you confirm this order, a dedicated <strong>Order Items Link</strong> showing all products in your order will be generated for you to send directly to Admin:
                        </p>
                        <div className="rounded-xl bg-white px-3 py-2 font-mono text-[11px] text-[#544ee8] break-all">
                          {resolvedAdminLink || 'Admin contact link not configured yet'}
                        </div>
                      </div>
                    )}

                    {paymentMethod === 'qr' && (
                      <div className="space-y-4 pt-1">
                        <GradientShopCard
                          title={shop.paymentQrBankName}
                          codeText={formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).primary}
                          holderName={shop.paymentQrAccountName}
                          rightLabel={shop.currency}
                          rightSubLabel={formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).secondary}
                        />

                        <div className="rounded-2xl bg-[#f4f6ff] p-4 space-y-4">
                          <div className="flex flex-col sm:flex-row items-center gap-4">
                            <button
                              type="button"
                              onClick={() => setQrZoomOpen(true)}
                              className="soft-card-sm bg-white p-2.5 hover:scale-[1.02] transition-transform"
                              title="Click to enlarge Admin QR image"
                            >
                              {safeQrImg ? (
                                <img
                                  src={safeQrImg}
                                  alt={t('store.adminQrImage')}
                                  className="h-44 w-40 rounded-xl object-contain"
                                />
                              ) : (
                                <QRCodeSVG value={shop.paymentQrPayload} size={144} bgColor="#FFFFFF" fgColor="#1E2547" />
                              )}
                            </button>
                            <div className="text-xs space-y-1.5 text-center sm:text-left">
                              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#eef0ff] px-2.5 py-0.5 text-[11px] font-bold text-[#544ee8]">
                                <QrCode className="h-3 w-3" /> {t('store.adminQrImage')}
                              </div>
                              <div className="font-bold text-sm text-[#1e2547]">{shop.paymentQrBankName}</div>
                              <div className="text-[#4b5378]">Account: {shop.paymentQrAccountName}</div>
                              <div className="font-bold text-[#544ee8] tabular-nums">
                                Amount: {formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).primary} ({formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).secondary})
                              </div>
                              {safeQrImg && (
                                <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setQrZoomOpen(true)}
                                    className="soft-btn-secondary rounded-full px-3 py-1 text-[11px] font-semibold"
                                  >
                                    Zoom QR
                                  </button>
                                  <a
                                    href={sanitizeSafeHref(safeQrImg)}
                                    download={`${shop.slug}-payment-qr.png`}
                                    className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold"
                                  >
                                    <Download className="h-3 w-3" /> Save QR
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#4b5378] mb-1.5">
                              {t('store.uploadReceipt')} *
                            </label>
                            {safeReceiptPreview ? (
                              <div className="rounded-2xl bg-white p-3.5 space-y-2.5 shadow-xs">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-[#1e2547] truncate">
                                    ✓ {receiptFileName || 'Receipt image uploaded'}
                                  </span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <label className="cursor-pointer font-semibold text-[#544ee8] hover:underline">
                                      Change
                                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void handleReceiptFile(e)} className="hidden" />
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReceiptData('');
                                        setReceiptFileName('');
                                      }}
                                      className="text-rose-600 hover:text-rose-700 font-semibold"
                                    >
                                      Remove
                                    </button>
                                  </div>
                                </div>
                                <img
                                  src={safeReceiptPreview}
                                  alt="Uploaded payment receipt"
                                  className="max-h-56 w-full rounded-xl object-contain bg-[#f4f6ff]"
                                />
                              </div>
                            ) : (
                              <label className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#c7cdf0] bg-white px-4 py-5 text-xs font-semibold text-[#544ee8] hover:border-[#5b5fef]">
                                <Upload className="h-5 w-5" />
                                <span>{t('store.uploadReceipt')}</span>
                                <span className="text-[11px] font-normal text-[#8d95b5]">PNG, JPG, WEBP up to 2 MB</span>
                                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void handleReceiptFile(e)} className="hidden" />
                              </label>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Order Summary Sidebar */}
                <div className="lg:col-span-5">
                  <div className="soft-card p-6 space-y-4">
                    <h2 className="text-base font-bold text-[#1e2547]">Order Summary</h2>
                    <div className="divide-y divide-[#eef0ff] text-xs">
                      {shopCartItems.map((item) => (
                        <div key={item.id} className="flex justify-between py-2.5">
                          <div>
                            <div className="font-semibold text-[#1e2547]">{pick(item.productName)}</div>
                            <div className="text-[#7880a0]">
                              {item.variantName || item.sku} × {item.quantity}
                            </div>
                          </div>
                          <span className="font-bold tabular-nums text-[#1e2547]">
                            ${(item.unitPrice * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-[#eef0ff]">
                      <label className="block text-xs font-semibold text-[#4b5378]">Coupon Code (try WELCOME10)</label>
                      <input
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                        placeholder="Enter coupon code"
                        className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs font-mono uppercase text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                      />
                      {couponFeedback && (
                        <div className={`mt-1 text-[11px] font-medium ${couponDiscount > 0 ? 'text-emerald-700' : 'text-[#7880a0]'}`}>
                          {couponFeedback}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 border-t border-[#eef0ff] pt-3 text-xs tabular-nums">
                      <div className="flex justify-between text-[#7880a0]">
                        <span>{t('store.subtotal')}</span>
                        <span>${cartSubtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-[#7880a0]">
                        <span>{t('store.shippingFee')}</span>
                        <span>${estimatedShipping.toFixed(2)}</span>
                      </div>
                      {couponDiscount > 0 ? (
                        <div className="flex justify-between font-semibold text-[#544ee8]">
                          <span>{t('store.discount')}</span>
                          <span>-${couponDiscount.toFixed(2)}</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between pt-2 border-t border-[#eef0ff] text-sm font-bold text-[#1e2547]">
                        <span>{t('store.grandTotal')}</span>
                        <span>
                          {formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).primary}
                        </span>
                      </div>
                      <div className="text-right text-[11px] text-[#8d95b5]">
                        {formatDualPrice(estimatedTotal, shop.currency, shop.exchangeRate).secondary}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={!isOnline || shopCartItems.length === 0 || submittingOrder}
                      className="soft-btn-primary w-full rounded-full py-3.5 text-xs font-bold uppercase tracking-wider disabled:opacity-40"
                    >
                      {!isOnline
                        ? t('common.offlineBlocked')
                        : submittingOrder
                          ? 'Placing Order...'
                          : t('store.placeOrder')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubView('catalog')}
                      className="soft-btn-secondary w-full rounded-full py-2.5 text-xs font-bold uppercase tracking-wider"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}

        {/* Shared Order-Items Link View (#/shop/:slug/order/:orderNumber?token=...) */}
        {subView === 'order_share' && (
          <div className="mx-auto max-w-2xl space-y-5">
            <button
              type="button"
              onClick={() => {
                window.location.hash = `#/shop/${encodeURIComponent(shop.slug)}`;
                setSharedOrderRef(null);
                setSubView('catalog');
              }}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to {pick(shop.name)}
            </button>

            {sharedOrderLoading && !sharedOrder ? (
              <div className="soft-card p-6 text-center text-sm font-semibold text-[#4b5378]">
                Loading verified order details...
              </div>
            ) : !sharedOrder ? (
              <EmptyState
                title="Order Link Not Found"
                description="Check the order number and verification token in your link, or track your order below."
                actionLabel={t('store.trackOrder')}
                onAction={() => setSubView('track')}
              />
            ) : (() => {
              const shareUrl = buildOrderShareUrl(
                shop.slug,
                sharedOrder.orderNumber,
                sharedOrder.trackingToken,
              );
              const adminMsg = buildAdminOrderMessage(shop, sharedOrder, shareUrl);
              const safeAdminHref = sanitizeSafeHref(buildAdminSendHref(resolvedAdminLink, adminMsg));
              const safeSharedReceipt = sanitizeSafeImageSrc(sharedOrder.receiptImageData);
              const dualTotal = formatDualPrice(sharedOrder.total, shop.currency, shop.exchangeRate);

              return (
                <div className="soft-card p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eef0ff] pb-4">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-[#544ee8]">
                        {pick(shop.name)}
                      </div>
                      <h2 className="mt-1 text-xl font-bold font-mono text-[#1e2547]">
                        {sharedOrder.orderNumber}
                      </h2>
                      <p className="text-xs text-[#7880a0]">
                        {formatDate(sharedOrder.createdAt)} · Token:{' '}
                        <span className="font-mono font-semibold text-[#544ee8]">{sharedOrder.trackingToken}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusLabel
                        tone={
                          sharedOrder.status === 'Delivered'
                            ? 'emerald'
                            : sharedOrder.status === 'Cancelled' || sharedOrder.status === 'Refunded'
                              ? 'red'
                              : 'amber'
                        }
                        label={sharedOrder.status}
                      />
                      <StatusLabel
                        tone={
                          sharedOrder.paymentStatus === 'Paid'
                            ? 'emerald'
                            : sharedOrder.paymentStatus === 'Rejected'
                              ? 'red'
                              : 'amber'
                        }
                        label={sharedOrder.paymentStatus}
                      />
                    </div>
                  </div>

                  {/* Ordered Items List */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#1e2547]">
                      {t('store.orderedItemsTitle')} ({sharedOrder.items.length})
                    </h3>
                    <div className="divide-y divide-[#eef0ff] rounded-2xl bg-[#f4f6ff] px-4">
                      {sharedOrder.items.map((item) => {
                        const matchedProduct = products.find((p) => p.id === item.productId);
                        const itemDual = formatDualPrice(item.total, shop.currency, shop.exchangeRate);
                        return (
                          <div key={item.id} className="flex items-center gap-3 py-3 text-xs">
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-white">
                              <SafeImage
                                src={matchedProduct?.mainImage}
                                alt={pick(item.productName)}
                                fallbackLabel={item.sku}
                              />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-bold text-[#1e2547] truncate">{pick(item.productName)}</div>
                              <div className="text-[#7880a0]">
                                {item.variantName || item.sku} · ${item.unitPrice.toFixed(2)} × {item.quantity}
                              </div>
                            </div>
                            <div className="text-right tabular-nums shrink-0">
                              <div className="font-bold text-[#1e2547]">{itemDual.primary}</div>
                              <div className="text-[11px] text-[#8d95b5]">{itemDual.secondary}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Totals & Customer Info */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-1">
                      <div className="font-bold text-[#1e2547] mb-1">Customer & Delivery</div>
                      <div className="font-semibold text-[#4b5378]">{sharedOrder.customerName}</div>
                      <div className="text-[#4b5378]">{sharedOrder.customerPhone}</div>
                      <div className="text-[#7880a0]">
                        {sharedOrder.deliveryAddress}, {sharedOrder.district}, {sharedOrder.province}
                      </div>
                      {sharedOrder.notes && (
                        <div className="pt-1 text-[#544ee8]">Note: {sharedOrder.notes}</div>
                      )}
                    </div>

                    <div className="rounded-2xl bg-[#f7f8ff] p-4 space-y-1.5 tabular-nums">
                      <div className="font-bold text-[#1e2547] mb-1">Order Summary</div>
                      <div className="flex justify-between text-[#7880a0]">
                        <span>Method</span>
                        <span className="font-semibold text-[#1e2547]">
                          {sharedOrder.paymentMethod === 'qr'
                            ? t('store.qrPay')
                            : sharedOrder.paymentMethod === 'admin_link'
                              ? t('store.sendAdminLink')
                              : t('store.directBuy')}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#7880a0]">
                        <span>{t('store.subtotal')}</span>
                        <span>${sharedOrder.subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-[#7880a0]">
                        <span>{t('store.shippingFee')}</span>
                        <span>${sharedOrder.shippingFee.toFixed(2)}</span>
                      </div>
                      {sharedOrder.discountAmount > 0 && (
                        <div className="flex justify-between text-[#544ee8] font-semibold">
                          <span>{t('store.discount')}</span>
                          <span>-${sharedOrder.discountAmount.toFixed(2)}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-[#e4e7fa] pt-2 text-sm font-bold text-[#1e2547]">
                        <span>{t('store.grandTotal')}</span>
                        <span>{dualTotal.primary}</span>
                      </div>
                      <div className="text-right text-[11px] text-[#8d95b5]">{dualTotal.secondary}</div>
                    </div>
                  </div>

                  {safeSharedReceipt && (
                    <div className="rounded-2xl bg-[#f4f6ff] p-4 text-xs space-y-2">
                      <div className="font-bold text-[#1e2547]">Uploaded Payment Receipt</div>
                      <img
                        src={safeSharedReceipt}
                        alt="Uploaded payment receipt"
                        className="max-h-60 rounded-xl bg-white object-contain"
                      />
                    </div>
                  )}

                  {sharedOrder.paymentStatus !== 'Paid' && (
                    <div
                      className={`rounded-2xl p-4 sm:p-5 space-y-4 ${
                        sharedOrderRef?.pay ? 'bg-[#eef0ff] ring-2 ring-[#5b5fef]' : 'bg-[#f4f6ff]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1e2547]">
                          <QrCode className="h-4 w-4 text-[#544ee8]" />
                          <span>Direct QR Payment & Receipt Upload</span>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#544ee8] tabular-nums">
                          {dualTotal.primary} ({dualTotal.secondary})
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <button
                          type="button"
                          onClick={() => setQrZoomOpen(true)}
                          className="soft-card-sm bg-white p-2.5 hover:scale-[1.02] transition-transform shrink-0"
                          title="Click to enlarge QR image"
                        >
                          {safeQrImg ? (
                            <img
                              src={safeQrImg}
                              alt={t('store.adminQrImage')}
                              className="h-36 w-32 rounded-xl object-contain"
                            />
                          ) : (
                            <QRCodeSVG value={shop.paymentQrPayload} size={128} bgColor="#FFFFFF" fgColor="#1E2547" />
                          )}
                        </button>
                        <div className="flex-1 text-xs space-y-2 text-center sm:text-left">
                          <div>
                            <div className="font-bold text-sm text-[#1e2547]">{shop.paymentQrBankName}</div>
                            <div className="text-[#4b5378]">Account: {shop.paymentQrAccountName}</div>
                          </div>
                          <p className="text-[#7880a0]">
                            Scan this KHQR to pay {dualTotal.primary} ({dualTotal.secondary}), then upload your bank transfer screenshot below for instant verification.
                          </p>
                          <label className="soft-btn-primary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold">
                            <Upload className="h-3.5 w-3.5" />
                            <span>{sharedOrder.receiptImageData ? 'Replace Payment Receipt' : t('store.uploadReceipt')}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const imgRes = await readValidatedImageFile(file);
                                if (!imgRes.ok) {
                                  pushToast('error', imgRes.error);
                                  return;
                                }
                                await uploadOrderReceipt(
                                  shop.slug,
                                  sharedOrder.orderNumber,
                                  sharedOrderRef?.token || sharedOrder.trackingToken,
                                  imgRes.dataUrl,
                                );
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {resolvedAdminLink && safeAdminHref !== '#' && (
                      <a
                        href={safeAdminHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          navigator.clipboard?.writeText(adminMsg);
                          pushToast('success', 'Order items link copied & opening Admin link.');
                        }}
                        className="soft-btn-primary inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {t('store.openAdminLink')}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(shareUrl);
                        pushToast('success', 'Order items link copied.');
                      }}
                      className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {t('store.copyOrderLink')}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Public Order Tracking */}
        {subView === 'track' && (
          <div className="mx-auto max-w-lg space-y-6">
            <button
              type="button"
              onClick={() => setSubView('catalog')}
              className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Storefront
            </button>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setTrackingLoading(true);
                try {
                  const result = await trackOrderPublic(shop.slug, trackOrderNum, trackVerifier);
                  setTrackResult(result);
                } finally {
                  setTrackingLoading(false);
                }
              }}
              className="soft-card p-6 space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold text-[#1e2547]">{t('store.trackOrder')}</h2>
                <p className="mt-1 text-xs text-[#7880a0]">
                  Verify with your Order Number and Phone Number or Tracking Token. Rate-limited for privacy protection.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Order Number</label>
                <input
                  value={trackOrderNum}
                  onChange={(e) => setTrackOrderNum(e.target.value)}
                  placeholder="e.g. BC-2026-1042"
                  required
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm font-mono text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4b5378]">Customer Phone or Tracking Token</label>
                <input
                  value={trackVerifier}
                  onChange={(e) => setTrackVerifier(e.target.value)}
                  placeholder="e.g. 012 345 678 or TRK-88291A"
                  required
                  className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                />
              </div>
              <button
                type="submit"
                disabled={trackingLoading}
                className="soft-btn-primary w-full rounded-full py-3 text-xs font-semibold disabled:opacity-50"
              >
                {trackingLoading ? 'Checking Server...' : 'Verify & Track Order'}
              </button>
            </form>

            {trackResult && (
              <div className="soft-card p-6">
                {!trackResult.ok || !trackResult.summary ? (
                  <p className="text-sm font-medium text-rose-600">{trackResult.error}</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
                      <span className="font-mono text-sm font-bold text-[#1e2547]">{trackResult.summary.orderNumber}</span>
                      <StatusLabel tone="emerald" label={trackResult.summary.status} />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-[#7880a0]">Shop</span>
                        <div className="font-semibold text-[#1e2547]">{pick(trackResult.summary.shopName)}</div>
                      </div>
                      <div>
                        <span className="text-[#7880a0]">Order Date</span>
                        <div className="font-semibold text-[#1e2547]">{formatDate(trackResult.summary.createdAt)}</div>
                      </div>
                      <div>
                        <span className="text-[#7880a0]">Payment Status</span>
                        <div className="font-semibold text-[#544ee8]">{trackResult.summary.paymentStatus}</div>
                      </div>
                      <div>
                        <span className="text-[#7880a0]">Total</span>
                        <div className="font-bold tabular-nums text-[#1e2547]">
                          {formatDualPrice(trackResult.summary.total, trackResult.summary.currency, trackResult.summary.exchangeRate).primary}
                        </div>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-[#eef0ff]">
                      <span className="text-[#7880a0]">Product Summary</span>
                      <div className="mt-0.5 font-semibold text-[#1e2547]">{trackResult.summary.itemsSummary}</div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Enlarged Admin Payment QR Modal */}
      {qrZoomOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/55 backdrop-blur-xs p-4">
          <div className="soft-card w-full max-w-sm p-6 text-center space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#1e2547]">{t('store.adminQrImage')}</span>
              <button type="button" onClick={() => setQrZoomOpen(false)} className="soft-icon-tile p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-2xl bg-[#f4f6ff] p-4 flex justify-center">
              {safeQrImg ? (
                <img src={safeQrImg} alt={t('store.adminQrImage')} className="max-h-80 w-full rounded-xl object-contain bg-white" />
              ) : (
                <QRCodeSVG value={shop.paymentQrPayload} size={220} bgColor="#FFFFFF" fgColor="#1E2547" />
              )}
            </div>
            <div className="text-xs text-[#4b5378]">
              <div className="font-bold text-[#1e2547]">{shop.paymentQrBankName}</div>
              <div>{shop.paymentQrAccountName}</div>
            </div>
          </div>
        </div>
      )}

      {/* Product Detail Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <div className="soft-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
              <span className="text-xs font-mono font-semibold text-[#544ee8]">{detailProduct.sku}</span>
              <button type="button" onClick={() => setDetailProduct(null)} className="soft-icon-tile p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="aspect-[4/3] overflow-hidden rounded-2xl bg-[#f4f6ff]">
                <SafeImage src={detailProduct.mainImage} alt={pick(detailProduct.name)} fallbackLabel={pick(detailProduct.name)} />
              </div>
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-[#1e2547]">{pick(detailProduct.name)}</h3>
                  <p className="mt-1 text-xs text-[#7880a0] leading-relaxed">{pick(detailProduct.description)}</p>
                </div>

                {/* Shop-Type Dynamic Attributes */}
                {Object.keys(detailProduct.attributes).length > 0 && (
                  <div className="rounded-2xl bg-[#f4f6ff] p-3.5 text-xs space-y-1.5">
                    {Object.entries(detailProduct.attributes).map(([k, v]) => (
                      <div key={k} className="flex justify-between">
                        <span className="text-[#7880a0] capitalize">{k}:</span>
                        <span className="font-semibold text-[#1e2547]">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                )}

                {detailProduct.variants.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-[#4b5378] mb-1.5">Variant</label>
                    <div className="flex flex-wrap gap-1.5">
                      {detailProduct.variants.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setSelectedVariantId(v.id)}
                          className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                            selectedVariantId === v.id
                              ? 'soft-btn-primary'
                              : 'bg-[#f4f6ff] text-[#4b5378]'
                          }`}
                        >
                          {v.name} · ${v.price.toFixed(2)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3 pt-2">
                  <div className="inline-flex items-center rounded-full bg-[#f4f6ff] px-1">
                    <button
                      type="button"
                      onClick={() => setQtyToAdd((q) => Math.max(1, q - 1))}
                      className="p-2 text-[#544ee8]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-3 text-xs font-bold tabular-nums text-[#1e2547]">{qtyToAdd}</span>
                    <button
                      type="button"
                      onClick={() => setQtyToAdd((q) => q + 1)}
                      className="p-2 text-[#544ee8]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddDetailToCart}
                    className="soft-btn-primary flex-1 rounded-full py-2.5 text-xs font-semibold"
                  >
                    {t('store.addToCart')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Slide-Over IndexedDB Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1e2547]/40 backdrop-blur-xs">
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl rounded-l-3xl">
            <div className="flex items-center justify-between border-b border-[#eef0ff] px-5 py-4">
              <h3 className="text-base font-bold text-[#1e2547]">
                {t('store.cart')} ({cartCount})
              </h3>
              <button type="button" onClick={() => setCartOpen(false)} className="soft-icon-tile p-1.5">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {shopCartItems.length === 0 ? (
                <p className="text-sm text-[#7880a0] text-center py-12">{t('store.emptyCart')}</p>
              ) : (
                shopCartItems.map((item) => (
                  <div key={item.id} className="flex items-center gap-3 border-b border-[#eef0ff] pb-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#f4f6ff]">
                      <SafeImage src={item.image} alt={pick(item.productName)} fallbackLabel={item.sku} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-[#1e2547] truncate">{pick(item.productName)}</div>
                      <div className="text-xs text-[#7880a0]">{item.variantName || item.sku}</div>
                      <div className="mt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                          className="soft-icon-tile p-1"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="text-xs font-bold tabular-nums text-[#1e2547]">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                          className="soft-icon-tile p-1"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold tabular-nums text-[#1e2547]">
                        ${(item.unitPrice * item.quantity).toFixed(2)}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="mt-1 text-[#8d95b5] hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {shopCartItems.length > 0 && (
              <div className="border-t border-[#eef0ff] p-5 space-y-3">
                <div className="flex items-center justify-between text-sm font-bold text-[#1e2547] tabular-nums">
                  <span>{t('store.subtotal')}</span>
                  <span>{formatDualPrice(cartSubtotal, shop.currency, shop.exchangeRate).primary}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setConfirmedOrder(null);
                    setSubView('checkout');
                  }}
                  className="soft-btn-primary flex w-full items-center justify-center gap-2 rounded-full py-3.5 text-xs font-bold uppercase tracking-wider"
                >
                  <Truck className="h-4 w-4" />
                  {t('store.checkout')}
                </button>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="soft-btn-secondary w-full rounded-full py-2.5 text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Single-Shop Cart Switch Confirmation Modal */}
      {pendingCartAddition && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <div className="soft-card w-full max-w-sm p-6">
            <h3 className="text-base font-bold text-[#1e2547]">One Shop Per Cart</h3>
            <p className="mt-2 text-xs text-[#7880a0] leading-relaxed">
              Your cart currently contains items from <strong className="text-[#1e2547]">{cartConflictShopName}</strong>. Start a new cart for <strong className="text-[#1e2547]">{pick(shop.name)}</strong>?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={dismissCartShopSwitch}
                className="soft-btn-secondary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Keep Existing
              </button>
              <button
                type="button"
                onClick={confirmCartShopSwitch}
                className="soft-btn-primary rounded-full px-4 py-2 text-xs font-semibold"
              >
                Switch Cart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Storefront Thumb Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md shadow-[0_-8px_24px_-8px_rgba(79,70,229,0.16)] md:hidden">
        <div className="grid grid-cols-3 items-center h-16">
          <button
            type="button"
            onClick={() => setSubView('catalog')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
              subView === 'catalog' ? 'text-[#544ee8] font-bold' : 'text-[#7880a0]'
            }`}
          >
            <Search className="h-5 w-5" />
            <span className="text-[10px]">{t('store.catalog')}</span>
          </button>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[#1e2547] font-bold"
          >
            <ShoppingBag className="h-5 w-5 text-[#544ee8]" />
            <span className="text-[10px] tabular-nums">
              {t('store.cart')} ({cartCount})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('track')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
              subView === 'track' ? 'text-[#544ee8] font-bold' : 'text-[#7880a0]'
            }`}
          >
            <Truck className="h-5 w-5" />
            <span className="text-[10px]">{t('store.trackOrder')}</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
