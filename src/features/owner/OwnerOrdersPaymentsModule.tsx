import React, {useEffect, useMemo, useState} from 'react';
import {CheckCircle2, Copy, Download, ExternalLink, Eye, Maximize2, Printer, QrCode, Search, Send, X, XCircle} from 'lucide-react';
import {EmptyState, StatusLabel} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {
  buildCustomerPaymentTelegramMessage,
  buildCustomerTelegramSendHref,
  buildOrderShareUrl,
} from '../../lib/orderLink';
import {sanitizeSafeHref, sanitizeSafeImageSrc} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {Order, OrderStatus, PaymentMethod, Shop} from '../../types';

function paymentMethodLabel(method: PaymentMethod): string {
  if (method === 'qr') return 'QR';
  if (method === 'admin_link') return 'ADMIN LINK';
  return 'DIRECT (COD)';
}

const NEXT_STATUS_OPTIONS: Record<OrderStatus, OrderStatus[]> = {
  Pending: ['Confirmed', 'Cancelled'],
  Confirmed: ['Processing', 'Cancelled'],
  Processing: ['Shipped', 'Cancelled'],
  Shipped: ['Delivered', 'Refunded'],
  Delivered: ['Refunded'],
  Cancelled: [],
  Refunded: [],
};

export const OwnerOrdersModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {formatDualPrice, formatDate, pick} = useTranslation();
  const {
    orders,
    transitionOrderStatus,
    markOrderTelegramSent,
    pushToast,
    setActiveStoreSlug,
    setSharedOrderRef,
    setWorkspace,
  } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [telegramInput, setTelegramInput] = useState('');

  const activeSelectedOrder = useMemo(
    () => (selectedOrder ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder : null),
    [orders, selectedOrder],
  );

  useEffect(() => {
    setTelegramInput(activeSelectedOrder?.customerTelegram || '');
  }, [activeSelectedOrder?.id, activeSelectedOrder?.customerTelegram]);

  const shopOrders = useMemo(
    () =>
      orders
        .filter((o) => o.shopId === shop.id)
        .filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter))
        .filter(
          (o) =>
            !search.trim() ||
            o.orderNumber.toLowerCase().includes(search.toLowerCase()) ||
            o.customerName.toLowerCase().includes(search.toLowerCase()) ||
            o.customerPhone.includes(search),
        ),
    [orders, shop.id, statusFilter, search],
  );

  const exportOrdersCsv = () => {
    const header = 'OrderNumber,Customer,Phone,Status,PaymentMethod,PaymentStatus,Total,CreatedAt\n';
    const rows = shopOrders
      .map(
        (o) =>
          `"${o.orderNumber}","${o.customerName}","${o.customerPhone}",${o.status},${o.paymentMethod},${o.paymentStatus},${o.total},${o.createdAt}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], {type: 'text/csv'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shop.slug}-orders.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Orders exported to CSV.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1e2547]">Orders & Fulfillment</h2>
          <p className="text-xs text-[#7880a0]">
            Immutable item price snapshots · Server-validated status transitions · Auto stock restore on cancel/refund
          </p>
        </div>
        <button
          type="button"
          onClick={exportOrdersCsv}
          className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
        >
          <Download className="h-3.5 w-3.5" /> Export Orders CSV
        </button>
      </div>

      <div className="soft-card-sm flex flex-wrap items-center gap-3 p-3.5">
        <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl bg-[#f4f6ff] px-3 py-2">
          <Search className="h-4 w-4 text-[#5b5fef]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer name, or phone..."
            className="w-full bg-transparent text-sm text-[#1e2547] placeholder:text-[#8d95b5] focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs font-semibold text-[#4b5378] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          {['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled', 'Refunded'].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {shopOrders.length === 0 ? (
        <EmptyState
          title="No orders found"
          description="Guest checkout orders placed in your public storefront will appear here."
        />
      ) : (
        <div className="soft-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eef0ff] bg-[#f7f8ff] text-xs font-bold text-[#7880a0]">
              <tr>
                <th className="p-3.5">Order #</th>
                <th className="p-3.5">Customer</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Payment</th>
                <th className="p-3.5 text-right">Total</th>
                <th className="p-3.5 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0ff]">
              {shopOrders.map((o) => {
                const dual = formatDualPrice(o.total, shop.currency, shop.exchangeRate);
                const nextOptions = NEXT_STATUS_OPTIONS[o.status] || [];
                return (
                  <tr key={o.id} className="hover:bg-[#f7f8ff]/80 transition-colors">
                    <td className="p-3.5 font-mono text-xs font-bold text-[#1e2547]">
                      {o.orderNumber}
                      <div className="font-sans font-normal text-[#8d95b5]">{formatDate(o.createdAt)}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-bold text-[#1e2547]">{o.customerName}</div>
                      <div className="text-xs text-[#7880a0]">{o.customerPhone} · {o.district}</div>
                    </td>
                    <td className="p-3.5">
                      <StatusLabel
                        tone={
                          o.status === 'Delivered'
                            ? 'emerald'
                            : o.status === 'Cancelled' || o.status === 'Refunded'
                              ? 'red'
                              : 'amber'
                        }
                        label={o.status}
                      />
                    </td>
                    <td className="p-3.5 text-xs font-medium text-[#4b5378]">
                      {paymentMethodLabel(o.paymentMethod)} · {o.paymentStatus}
                    </td>
                    <td className="p-3.5 text-right tabular-nums">
                      <div className="font-bold text-[#1e2547]">{dual.primary}</div>
                      <div className="text-xs text-[#8d95b5]">{dual.secondary}</div>
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-2">
                        {(() => {
                          const payUrl = buildOrderShareUrl(shop.slug, o.orderNumber, o.trackingToken, {pay: true});
                          const tgMsg = buildCustomerPaymentTelegramMessage(shop, o, payUrl);
                          const tgHref = sanitizeSafeHref(buildCustomerTelegramSendHref(o.customerTelegram, payUrl, tgMsg));
                          if (!tgHref) return null;
                          return (
                            <a
                              href={tgHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                navigator.clipboard?.writeText(tgMsg);
                                void markOrderTelegramSent(o.id);
                              }}
                              title="Send direct payment link & item summary via Telegram"
                              className="soft-btn-primary inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap"
                            >
                              <Send className="h-3 w-3" />
                              {o.telegramDispatchAt ? 'Resend TG' : 'Send Pay Link'}
                            </a>
                          );
                        })()}
                        {nextOptions.map((next) => (
                          <button
                            key={next}
                            type="button"
                            onClick={() => void transitionOrderStatus(o.id, next)}
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              next === 'Cancelled' || next === 'Refunded'
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'soft-btn-secondary'
                            }`}
                          >
                            → {next}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(o)}
                          className="soft-icon-tile p-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeSelectedOrder && (() => {
        const payUrl = buildOrderShareUrl(
          shop.slug,
          activeSelectedOrder.orderNumber,
          activeSelectedOrder.trackingToken,
          {pay: true},
        );
        const tgMessage = buildCustomerPaymentTelegramMessage(shop, activeSelectedOrder, payUrl);
        const tgHref = sanitizeSafeHref(
          buildCustomerTelegramSendHref(
            telegramInput || activeSelectedOrder.customerTelegram,
            payUrl,
            tgMessage,
          ),
        );
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
          <div className="soft-card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1e2547] font-mono">{activeSelectedOrder.orderNumber}</h3>
                <p className="text-xs text-[#7880a0]">Tracking Token: {activeSelectedOrder.trackingToken}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  <Printer className="h-3.5 w-3.5" /> Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="soft-btn-secondary rounded-full px-3.5 py-1.5 text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-bold text-[#1e2547]">Customer & Delivery</div>
                <p className="mt-1 text-[#4b5378]">{activeSelectedOrder.customerName}</p>
                <p className="text-[#4b5378]">{activeSelectedOrder.customerPhone}</p>
                <p className="text-[#7880a0]">
                  {activeSelectedOrder.deliveryAddress}, {activeSelectedOrder.district}, {activeSelectedOrder.province}
                </p>
              </div>
              <div>
                <div className="font-bold text-[#1e2547]">Payment & Shipping</div>
                <p className="mt-1 text-[#4b5378]">Method: {paymentMethodLabel(activeSelectedOrder.paymentMethod)}</p>
                <p className="text-[#544ee8] font-semibold">Payment: {activeSelectedOrder.paymentStatus}</p>
                <p className="text-[#7880a0]">Shipping: {activeSelectedOrder.shippingMethodName}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(payUrl);
                      pushToast('success', 'Direct payment link copied.');
                    }}
                    className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  >
                    <Copy className="h-3 w-3" /> Copy Payment Link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tokenQ = activeSelectedOrder.trackingToken
                        ? `?token=${encodeURIComponent(activeSelectedOrder.trackingToken)}&pay=1`
                        : '?pay=1';
                      window.location.hash = `#/shop/${encodeURIComponent(shop.slug)}/order/${encodeURIComponent(activeSelectedOrder.orderNumber)}${tokenQ}`;
                      setActiveStoreSlug(shop.slug);
                      setSharedOrderRef({
                        shopSlug: shop.slug,
                        orderNumber: activeSelectedOrder.orderNumber,
                        token: activeSelectedOrder.trackingToken,
                        pay: true,
                      });
                      setWorkspace('storefront');
                    }}
                    className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  >
                    <ExternalLink className="h-3 w-3" /> Open Pay Page
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#f4f6ff] divide-y divide-[#e4e7fa] text-xs overflow-hidden">
              {activeSelectedOrder.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3.5">
                  <div>
                    <div className="font-bold text-[#1e2547]">{pick(item.productName)}</div>
                    <div className="text-[#7880a0]">
                      {item.variantName || item.sku} × {item.quantity}
                    </div>
                  </div>
                  <div className="font-bold tabular-nums text-[#1e2547]">${item.total.toFixed(2)}</div>
                </div>
              ))}
              <div className="flex justify-between p-3.5 bg-[#eef0ff] font-bold text-[#1e2547]">
                <span>Grand Total (incl. shipping & discount)</span>
                <span className="tabular-nums">${activeSelectedOrder.total.toFixed(2)}</span>
              </div>
            </div>

            {/* Instant Customer Telegram Direct Payment Link & Item Summary */}
            <div className="rounded-2xl bg-[#eef0ff]/70 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#1e2547]">
                  <Send className="h-3.5 w-3.5 text-[#544ee8]" />
                  Instant Telegram Payment Link & Item Summary
                </span>
                {activeSelectedOrder.telegramDispatchAt && (
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#544ee8]">
                    Sent {formatDate(activeSelectedOrder.telegramDispatchAt)}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={telegramInput}
                  onChange={(e) => setTelegramInput(e.target.value)}
                  placeholder="Customer @telegram_username (blank = Telegram share picker)"
                  className="flex-1 rounded-xl bg-white px-3 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                />
                {tgHref && (
                  <a
                    href={tgHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      navigator.clipboard?.writeText(tgMessage);
                      void markOrderTelegramSent(activeSelectedOrder.id, telegramInput);
                    }}
                    className="soft-btn-primary inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap"
                  >
                    <Send className="h-3.5 w-3.5" /> Send via Telegram
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(tgMessage);
                    pushToast('success', 'Telegram summary & payment link copied.');
                  }}
                  className="soft-btn-secondary inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-semibold"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
              </div>

              <pre className="whitespace-pre-wrap rounded-xl bg-white p-3 font-sans text-[11px] leading-relaxed text-[#4b5378] max-h-40 overflow-y-auto">
                {tgMessage}
              </pre>
            </div>

            <div>
              <div className="text-xs font-bold text-[#1e2547] mb-2">Order Status Timeline</div>
              <div className="space-y-2 border-l-2 border-[#c7cdf0] pl-3 text-xs">
                {activeSelectedOrder.history.map((h) => (
                  <div key={h.id}>
                    <span className="font-bold text-[#1e2547]">{h.toStatus}</span>{' '}
                    <span className="text-[#8d95b5]">· {formatDate(h.createdAt)} · {h.changedBy}</span>
                    <p className="text-[#7880a0]">{h.note}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
};

export const OwnerPaymentsModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {orders, verifyOrderPayment, markOrderTelegramSent, pushToast} = useApp();
  const {formatDualPrice, formatDate, pick} = useTranslation();
  const [noteByOrder, setNoteByOrder] = useState<Record<string, string>>({});
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending Verification' | 'Paid' | 'Unpaid' | 'Rejected'>('all');
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const shopOrders = useMemo(() => {
    const priority = (s: Order['paymentStatus']) =>
      s === 'Pending Verification' ? 0 : s === 'Unpaid' ? 1 : s === 'Rejected' ? 2 : 3;
    return orders
      .filter((o) => o.shopId === shop.id)
      .sort((a, b) => priority(a.paymentStatus) - priority(b.paymentStatus));
  }, [orders, shop.id]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shopOrders
      .filter((o) => (statusFilter === 'all' ? true : o.paymentStatus === statusFilter))
      .filter(
        (o) =>
          !q ||
          o.orderNumber.toLowerCase().includes(q) ||
          o.customerName.toLowerCase().includes(q) ||
          o.customerPhone.toLowerCase().includes(q),
      );
  }, [shopOrders, statusFilter, search]);

  useEffect(() => {
    if (filteredOrders.length === 0) {
      setSelectedOrderId('');
      return;
    }
    if (!filteredOrders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(filteredOrders[0].id);
    }
  }, [filteredOrders, selectedOrderId]);

  const activeOrder = filteredOrders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;
  const pendingCount = shopOrders.filter((o) => o.paymentStatus === 'Pending Verification').length;

  const handleInstantApprove = async (order: Order) => {
    if (verifying) return;
    setVerifying(true);
    try {
      const decision =
        order.paymentMethod === 'cod' ? 'cod_collected' : 'approved';
      await verifyOrderPayment(order.id, decision, noteByOrder[order.id]);
      const nextPending = shopOrders.find(
        (o) => o.id !== order.id && o.paymentStatus === 'Pending Verification',
      );
      if (nextPending) {
        setSelectedOrderId(nextPending.id);
      }
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1e2547]">Payment & QR Receipt Verification</h2>
          <p className="text-xs text-[#7880a0]">
            Inspect uploaded customer QR receipts side-by-side with order totals and items for instant one-click approval.
          </p>
        </div>
        {pendingCount > 0 && (
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-800">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            <span className="tabular-nums">{pendingCount} Pending Verification</span>
          </div>
        )}
      </div>

      {/* Filter Tabs & Search */}
      <div className="soft-card-sm flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'Pending Verification', 'Paid', 'Unpaid', 'Rejected'] as const).map((tab) => {
            const count =
              tab === 'all'
                ? shopOrders.length
                : shopOrders.filter((o) => o.paymentStatus === tab).length;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  statusFilter === tab
                    ? 'soft-btn-primary'
                    : 'bg-[#f4f6ff] text-[#6c7496] hover:text-[#544ee8]'
                }`}
              >
                {tab === 'all' ? 'All' : tab} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-[#f4f6ff] px-3 py-2 w-full sm:w-64">
          <Search className="h-4 w-4 text-[#5b5fef]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer..."
            className="w-full bg-transparent text-xs text-[#1e2547] placeholder:text-[#8d95b5] focus:outline-none"
          />
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <EmptyState
          title="No matching payment records"
          description="Customer QR receipts, Admin-Link orders, and direct COD payments appear here."
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Queue List */}
          <div className="xl:col-span-4 space-y-2.5">
            {filteredOrders.map((o) => {
              const dual = formatDualPrice(o.total, shop.currency, shop.exchangeRate);
              const isSelected = activeOrder?.id === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedOrderId(o.id)}
                  className={`w-full text-left rounded-2xl p-4 transition-all ${
                    isSelected
                      ? 'soft-card ring-2 ring-[#5b5fef] bg-white'
                      : 'soft-card-sm bg-white/85 hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#1e2547]">{o.orderNumber}</span>
                        {o.receiptImageData && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#eef0ff] px-2 py-0.5 text-[10px] font-semibold text-[#544ee8]">
                            <QrCode className="h-2.5 w-2.5" /> Receipt
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-[#4b5378] truncate">
                        {o.customerName} · {o.customerPhone}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#8d95b5]">
                        {paymentMethodLabel(o.paymentMethod)} · {formatDate(o.createdAt)}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="text-sm font-bold text-[#1e2547]">{dual.primary}</div>
                      <div className="mt-1">
                        <StatusLabel
                          tone={
                            o.paymentStatus === 'Paid'
                              ? 'emerald'
                              : o.paymentStatus === 'Rejected'
                                ? 'red'
                                : 'amber'
                          }
                          label={o.paymentStatus}
                        />
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Side-by-Side Verification Panel */}
          {activeOrder && (() => {
            const dual = formatDualPrice(activeOrder.total, shop.currency, shop.exchangeRate);
            const shareUrl = buildOrderShareUrl(
              shop.slug,
              activeOrder.orderNumber,
              activeOrder.trackingToken,
              {pay: true},
            );
            const tgMsg = buildCustomerPaymentTelegramMessage(shop, activeOrder, shareUrl);
            const tgHref = sanitizeSafeHref(buildCustomerTelegramSendHref(activeOrder.customerTelegram, shareUrl, tgMsg));
            const safeReceiptSrc = sanitizeSafeImageSrc(activeOrder.receiptImageData);
            return (
              <div className="xl:col-span-8 soft-card p-5 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
                  {/* Left Side: Uploaded Receipt Image Preview */}
                  <div className="md:col-span-5 flex flex-col justify-between rounded-2xl bg-[#f4f6ff] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#1e2547]">
                        {activeOrder.receiptImageData ? 'Uploaded QR Receipt' : 'Payment Proof'}
                      </span>
                      {safeReceiptSrc && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(safeReceiptSrc)}
                            className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                            title="Zoom receipt"
                          >
                            <Maximize2 className="h-3 w-3" /> Zoom
                          </button>
                          <a
                            href={safeReceiptSrc}
                            download={`${activeOrder.orderNumber}-receipt.png`}
                            className="soft-btn-secondary inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                            title="Download receipt"
                          >
                            <Download className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>

                    <div className="flex-1 flex items-center justify-center rounded-xl bg-white p-3 min-h-[260px]">
                      {activeOrder.receiptImageData ? (
                        safeReceiptSrc ? (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(safeReceiptSrc)}
                            className="w-full flex items-center justify-center group"
                            title="Click to inspect full receipt"
                          >
                            <img
                              src={safeReceiptSrc}
                              alt={`Receipt for ${activeOrder.orderNumber}`}
                              className="max-h-[360px] w-full rounded-lg object-contain transition-transform group-hover:scale-[1.01]"
                            />
                          </button>
                        ) : (
                          <div className="text-center p-4 space-y-2">
                            <QrCode className="h-8 w-8 mx-auto text-[#544ee8]" />
                            <div className="text-xs font-mono font-semibold text-[#544ee8]">
                              KHQR Bank Transfer Proof Attached · Ref #{activeOrder.orderNumber}
                            </div>
                          </div>
                        )
                      ) : (
                        <div className="text-center p-4 space-y-2 text-xs text-[#7880a0]">
                          <QrCode className="h-8 w-8 mx-auto text-[#b4bce0]" />
                          <div className="font-semibold text-[#4b5378]">
                            {paymentMethodLabel(activeOrder.paymentMethod)}
                          </div>
                          <p>No receipt image required for this payment method.</p>
                        </div>
                      )}
                    </div>

                    {activeOrder.receiptUploadedAt && (
                      <div className="text-[11px] text-[#7880a0] text-center">
                        Uploaded: {formatDate(activeOrder.receiptUploadedAt)}
                      </div>
                    )}
                  </div>

                  {/* Right Side: Order Details + Instant One-Click Approval */}
                  <div className="md:col-span-7 flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      {/* Header & Status */}
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#eef0ff] pb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-mono text-base font-bold text-[#1e2547]">
                              {activeOrder.orderNumber}
                            </h3>
                            <StatusLabel
                              tone={
                                activeOrder.status === 'Delivered'
                                  ? 'emerald'
                                  : activeOrder.status === 'Cancelled' || activeOrder.status === 'Refunded'
                                    ? 'red'
                                    : 'amber'
                              }
                              label={activeOrder.status}
                            />
                          </div>
                          <p className="mt-0.5 text-xs text-[#7880a0]">
                            {paymentMethodLabel(activeOrder.paymentMethod)} · {formatDate(activeOrder.createdAt)}
                          </p>
                        </div>
                        <StatusLabel
                          tone={
                            activeOrder.paymentStatus === 'Paid'
                              ? 'emerald'
                              : activeOrder.paymentStatus === 'Rejected'
                                ? 'red'
                                : 'amber'
                          }
                          label={activeOrder.paymentStatus}
                        />
                      </div>

                      {/* Expected Amount Highlight */}
                      <div className="rounded-2xl bg-[#eef0ff] px-4 py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#544ee8]">
                            Expected Payment Total
                          </div>
                          <div className="text-xs text-[#4b5378]">
                            Subtotal ${activeOrder.subtotal.toFixed(2)} + Shipping ${activeOrder.shippingFee.toFixed(2)}
                            {activeOrder.discountAmount > 0 ? ` − Discount $${activeOrder.discountAmount.toFixed(2)}` : ''}
                          </div>
                        </div>
                        <div className="text-right tabular-nums">
                          <div className="text-lg font-bold text-[#1e2547]">{dual.primary}</div>
                          <div className="text-xs font-semibold text-[#544ee8]">{dual.secondary}</div>
                        </div>
                      </div>

                      {/* Customer & Delivery Details */}
                      <div className="rounded-2xl bg-[#f7f8ff] p-3.5 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#1e2547]">{activeOrder.customerName}</span>
                          <span className="font-mono font-semibold text-[#544ee8]">{activeOrder.customerPhone}</span>
                        </div>
                        <div className="text-[#7880a0]">
                          {activeOrder.deliveryAddress}, {activeOrder.district}, {activeOrder.province}
                        </div>
                        {activeOrder.notes && (
                          <div className="text-[#4b5378] italic">Note: {activeOrder.notes}</div>
                        )}
                      </div>

                      {/* Ordered Items Snapshot */}
                      <div className="rounded-2xl bg-[#f7f8ff] overflow-hidden text-xs">
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#eef0ff] font-bold text-[#1e2547]">
                          <span>Ordered Items ({activeOrder.items.length})</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(shareUrl);
                              pushToast('success', 'Order items link copied.');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#544ee8] hover:underline"
                          >
                            <Copy className="h-3 w-3" /> Copy Items Link
                          </button>
                        </div>
                        <div className="divide-y divide-[#eef0ff] max-h-40 overflow-y-auto px-3.5">
                          {activeOrder.items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between py-2 gap-2">
                              <div className="min-w-0">
                                <div className="font-semibold text-[#1e2547] truncate">
                                  {pick(item.productName)}
                                </div>
                                <div className="text-[11px] text-[#7880a0]">
                                  {item.variantName || item.sku} × {item.quantity}
                                </div>
                              </div>
                              <span className="font-bold tabular-nums text-[#1e2547] shrink-0">
                                ${item.total.toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Verification Audit or One-Click Action Bar */}
                    <div className="pt-3 border-t border-[#eef0ff] space-y-2.5">
                      {activeOrder.verifiedBy && (
                        <div className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#4b5378]">
                          Verified by <strong className="text-[#1e2547]">{activeOrder.verifiedBy}</strong>
                          {activeOrder.verifiedAt ? ` · ${formatDate(activeOrder.verifiedAt)}` : ''}
                          {activeOrder.verificationNote ? ` (${activeOrder.verificationNote})` : ''}
                        </div>
                      )}

                      {activeOrder.paymentStatus !== 'Paid' && (
                        <>
                          <input
                            value={noteByOrder[activeOrder.id] || ''}
                            onChange={(e) =>
                              setNoteByOrder({...noteByOrder, [activeOrder.id]: e.target.value})
                            }
                            placeholder="Optional bank reference / verification note..."
                            className="w-full rounded-xl bg-[#f4f6ff] px-3 py-2.5 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                          />
                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={verifying}
                              onClick={() => void handleInstantApprove(activeOrder)}
                              className="soft-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 px-4 text-xs font-bold disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              {verifying
                                ? 'Approving...'
                                : activeOrder.paymentMethod === 'qr'
                                  ? 'Approve Receipt & Confirm Order'
                                  : activeOrder.paymentMethod === 'admin_link'
                                    ? 'Confirm Admin-Link Paid'
                                    : 'Confirm Direct / COD Paid'}
                            </button>
                            {activeOrder.paymentMethod === 'qr' && activeOrder.paymentStatus !== 'Rejected' && (
                              <button
                                type="button"
                                disabled={verifying}
                                onClick={async () => {
                                  setVerifying(true);
                                  await verifyOrderPayment(
                                    activeOrder.id,
                                    'rejected',
                                    noteByOrder[activeOrder.id],
                                  );
                                  setVerifying(false);
                                }}
                                className="inline-flex items-center justify-center gap-1 rounded-full bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                              >
                                <XCircle className="h-4 w-4" /> Reject
                              </button>
                            )}
                            {tgHref && tgHref !== '#' && (
                              <a
                                href={tgHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => {
                                  navigator.clipboard?.writeText(tgMsg);
                                  void markOrderTelegramSent(activeOrder.id);
                                }}
                                className="soft-btn-secondary inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold"
                              >
                                <Send className="h-3.5 w-3.5" />
                                {activeOrder.telegramDispatchAt ? 'Resend Telegram Pay Link' : 'Send Direct Payment Link (Telegram)'}
                              </a>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {previewReceipt && (() => {
        const safeModalSrc = sanitizeSafeImageSrc(previewReceipt);
        if (!safeModalSrc) return null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/55 backdrop-blur-xs p-4">
            <div className="soft-card w-full max-w-lg p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#1e2547]">Uploaded Customer Receipt</span>
                <button type="button" onClick={() => setPreviewReceipt(null)} className="soft-icon-tile p-1.5">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <img src={safeModalSrc} alt="Full payment receipt" className="max-h-[75vh] w-full rounded-2xl bg-[#f4f6ff] object-contain" />
            </div>
          </div>
        );
      })()}
    </div>
  );
};
