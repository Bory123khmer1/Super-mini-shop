import React, {useMemo, useState} from 'react';
import {Archive, Copy, Download, Edit3, Plus, Search, Upload, WifiOff} from 'lucide-react';
import {EmptyState, SafeImage} from '../../components/common/UIPrimitives';
import {useTranslation} from '../../i18n';
import {readValidatedImageFile} from '../../lib/sanitize';
import {useApp} from '../../stores/AppContext';
import type {Product, ProductVariant, Shop} from '../../types';

export const OwnerProductsModule: React.FC<{shop: Shop}> = ({shop}) => {
  const {pick, formatDualPrice} = useTranslation();
  const {
    products,
    offlineDrafts,
    categories,
    orders,
    shopTypes,
    isOnline,
    saveProduct,
    archiveProduct,
    duplicateProduct,
    pushToast,
  } = useApp();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'draft' | 'archived'>('all');
  const [sortBy, setSortBy] = useState<'updated' | 'price_asc' | 'price_desc' | 'stock'>('updated');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<Product | null>(null);

  const shopType = useMemo(
    () => shopTypes.find((st) => st.slug === shop.shopTypeSlug) || shopTypes[0],
    [shopTypes, shop.shopTypeSlug],
  );
  const shopCategories = useMemo(
    () => categories.filter((c) => c.shopId === shop.id),
    [categories, shop.id],
  );

  const combinedProducts = useMemo(() => {
    const serverShopProducts = products.filter((p) => p.shopId === shop.id);
    const draftMap = new Map(offlineDrafts.filter((d) => d.shopId === shop.id).map((d) => [d.id, d]));
    const merged = serverShopProducts.map((p) => draftMap.get(p.id) || p);
    for (const d of draftMap.values()) {
      if (!serverShopProducts.some((p) => p.id === d.id)) {
        merged.unshift(d);
      }
    }
    return merged;
  }, [products, offlineDrafts, shop.id]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedProducts
      .filter((p) => (statusFilter === 'all' ? true : p.status === statusFilter))
      .filter(
        (p) =>
          !q ||
          p.name.en.toLowerCase().includes(q) ||
          p.name.km.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (sortBy === 'price_asc') return (a.salePrice ?? a.regularPrice) - (b.salePrice ?? b.regularPrice);
        if (sortBy === 'price_desc') return (b.salePrice ?? b.regularPrice) - (a.salePrice ?? a.regularPrice);
        if (sortBy === 'stock') return a.stock - b.stock;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [combinedProducts, search, statusFilter, sortBy]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const isReferencedInOrders = (productId: string) =>
    orders.some((o) => o.shopId === shop.id && o.items.some((i) => i.productId === productId));

  const openNewProduct = () => {
    const now = new Date().toISOString();
    setEditing({
      id: `prod-${Date.now()}`,
      shopId: shop.id,
      categoryId: shopCategories[0]?.id || '',
      name: {km: '', en: ''},
      description: {km: '', en: ''},
      sku: `${shop.logoText}-${Math.floor(100 + Math.random() * 899)}`,
      mainImage: '/src/assets/images/product_iced_latte_1796879852739.jpg',
      additionalImages: [],
      regularPrice: 5,
      stock: 10,
      lowStockThreshold: 5,
      status: isOnline ? 'active' : 'draft',
      featured: false,
      attributes: {},
      variants: [],
      version: 1,
      createdAt: now,
      updatedAt: now,
    });
  };

  const handleBulkArchive = async () => {
    for (const id of selectedIds) {
      await archiveProduct(id);
    }
    setSelectedIds([]);
  };

  const handleExportCsv = () => {
    const header = 'SKU,NameEN,NameKM,RegularPrice,SalePrice,Stock,Status\n';
    const rows = filtered
      .map(
        (p) =>
          `"${p.sku}","${p.name.en.replace(/"/g, '""')}","${p.name.km.replace(/"/g, '""')}",${p.regularPrice},${p.salePrice ?? ''},${p.stock},${p.status}`,
      )
      .join('\n');
    const blob = new Blob([header + rows], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${shop.slug}-products.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported products CSV.');
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      pushToast('error', 'CSV file must be smaller than 2MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || '');
      const lines = text.split(/\r?\n/).slice(1).filter(Boolean);
      let imported = 0;
      for (const line of lines.slice(0, 20)) {
        const cols = line.split(',').map((c) => c.replace(/^"|"$/g, '').trim());
        if (!cols[0] || !cols[1]) continue;
        const now = new Date().toISOString();
        await saveProduct({
          id: `prod-imp-${Date.now()}-${imported}`,
          shopId: shop.id,
          categoryId: shopCategories[0]?.id || '',
          sku: cols[0],
          name: {en: cols[1], km: cols[2] || cols[1]},
          description: {en: '', km: ''},
          mainImage: '',
          additionalImages: [],
          regularPrice: Math.max(0, Number(cols[3]) || 1),
          salePrice: cols[4] ? Number(cols[4]) : undefined,
          stock: Math.max(0, Number(cols[5]) || 0),
          lowStockThreshold: 5,
          status: 'draft',
          featured: false,
          attributes: {},
          variants: [],
          version: 1,
          createdAt: now,
          updatedAt: now,
        });
        imported += 1;
      }
      pushToast('success', `Imported ${imported} product draft(s) from CSV.`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#1e2547]">Products & Dynamic Attributes</h2>
          <p className="text-xs text-[#7880a0]">
            Shop Type: {pick(shopType.name)} · Supports multi-variants, CSV import/export, and offline IndexedDB drafts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="soft-btn-secondary inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0">
            <Upload className="h-3.5 w-3.5" /> Import CSV
            <input type="file" accept=".csv" onChange={handleImportCsv} className="hidden" />
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            className="soft-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openNewProduct}
            className="soft-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" /> Add Product
          </button>
        </div>
      </div>

      {shopType.regulatoryNote && (
        <div className="soft-card-sm bg-amber-50/90 px-4 py-3 text-xs font-medium text-amber-900">
          {pick(shopType.regulatoryNote)}
        </div>
      )}

      {/* Search, Filter, Sort, Bulk Controls */}
      <div className="soft-card-sm flex flex-wrap items-center justify-between gap-3 p-3.5">
        <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl bg-[#f4f6ff] px-3 py-2">
          <Search className="h-4 w-4 text-[#5b5fef]" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search Khmer/English name or SKU..."
            className="w-full bg-transparent text-sm text-[#1e2547] placeholder:text-[#8d95b5] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs font-semibold text-[#4b5378] focus:outline-none"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs font-semibold text-[#4b5378] focus:outline-none"
          >
            <option value="updated">Recently Updated</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="stock">Lowest Stock</option>
          </select>

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkArchive}
              className="rounded-full bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              Archive Selected ({selectedIds.length})
            </button>
          )}
        </div>
      </div>

      {/* Product Table */}
      {paged.length === 0 ? (
        <EmptyState
          title="No matching products"
          description="Create your first product with shop-specific attributes and variants, or adjust your search filter."
          actionLabel="Add Product"
          onAction={openNewProduct}
        />
      ) : (
        <div className="soft-card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eef0ff] bg-[#f7f8ff] text-xs font-bold text-[#7880a0]">
              <tr>
                <th className="p-3.5 w-8">
                  <input
                    type="checkbox"
                    checked={paged.length > 0 && paged.every((p) => selectedIds.includes(p.id))}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? paged.map((p) => p.id) : [])
                    }
                  />
                </th>
                <th className="p-3.5">Product</th>
                <th className="p-3.5">SKU</th>
                <th className="p-3.5 text-right">Price</th>
                <th className="p-3.5 text-right">Stock</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef0ff]">
              {paged.map((p) => {
                const dual = formatDualPrice(p.salePrice ?? p.regularPrice, shop.currency, shop.exchangeRate);
                const referenced = isReferencedInOrders(p.id);
                return (
                  <tr key={p.id} className="hover:bg-[#f7f8ff]/80 transition-colors">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id),
                          )
                        }
                      />
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-[#f4f6ff]">
                          <SafeImage src={p.mainImage} alt={pick(p.name)} fallbackLabel={p.sku} />
                        </div>
                        <div>
                          <div className="font-bold text-[#1e2547]">{pick(p.name)}</div>
                          <div className="text-xs text-[#7880a0]">
                            v{p.version} · {p.variants.length} variants
                            {p.isOfflineDraft && (
                              <span className="ml-1.5 inline-flex items-center gap-1 text-amber-700 font-semibold">
                                <WifiOff className="h-3 w-3" /> Local Draft
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-xs text-[#7880a0]">{p.sku}</td>
                    <td className="p-3.5 text-right tabular-nums">
                      <div className="font-bold text-[#1e2547]">{dual.primary}</div>
                      <div className="text-xs text-[#8d95b5]">{dual.secondary}</div>
                    </td>
                    <td className="p-3.5 text-right tabular-nums">
                      <span
                        className={`font-bold ${
                          p.stock === 0
                            ? 'text-rose-600'
                            : p.stock <= p.lowStockThreshold
                              ? 'text-amber-600'
                              : 'text-[#544ee8]'
                        }`}
                      >
                        {p.stock}
                      </span>
                    </td>
                    <td className="p-3.5 text-xs font-semibold capitalize text-[#4b5378]">
                      {p.status}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing(p)}
                          aria-label="Edit product"
                          className="soft-icon-tile p-2 hover:bg-[#e2e5ff]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => duplicateProduct(p.id)}
                          aria-label="Duplicate product"
                          className="soft-icon-tile p-2 hover:bg-[#e2e5ff]"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          title={referenced ? 'Archive (order history protected)' : 'Archive'}
                          aria-label="Archive product"
                          onClick={() => archiveProduct(p.id)}
                          className="rounded-xl bg-[#f4f6ff] p-2 text-[#7880a0] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Archive className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="flex items-center justify-between border-t border-[#eef0ff] px-4 py-3 text-xs text-[#7880a0]">
            <span className="tabular-nums">
              Showing {paged.length} of {filtered.length} products
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="soft-btn-secondary rounded-full px-3 py-1 font-semibold disabled:opacity-40"
              >
                Prev
              </button>
              <span className="tabular-nums font-semibold text-[#1e2547]">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="soft-btn-secondary rounded-full px-3 py-1 font-semibold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Editor Modal */}
      {editing && (
        <ProductEditorModal
          product={editing}
          shopType={shopType}
          categories={shopCategories}
          isOnline={isOnline}
          onClose={() => setEditing(null)}
          onSave={async (prod, asDraft) => {
            await saveProduct(prod, asDraft);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
};

const ProductEditorModal: React.FC<{
  product: Product;
  shopType: ReturnType<typeof useApp>['shopTypes'][number];
  categories: ReturnType<typeof useApp>['categories'];
  isOnline: boolean;
  onClose: () => void;
  onSave: (product: Product, forceDraft: boolean) => Promise<void>;
}> = ({product, shopType, categories, isOnline, onClose, onSave}) => {
  const {pick} = useTranslation();
  const [form, setForm] = useState<Product>(product);
  const [error, setError] = useState<string | null>(null);

  const addVariant = () => {
    const next: ProductVariant = {
      id: `var-${Date.now()}`,
      name: 'New Variant',
      sku: `${form.sku}-V${form.variants.length + 1}`,
      price: form.regularPrice,
      stock: 5,
      version: 1,
    };
    setForm((prev) => ({...prev, variants: [...prev.variants, next]}));
  };

  const handleSubmit = async (forceDraft: boolean) => {
    if (!form.name.en.trim() || !form.name.km.trim()) {
      setError('Both Khmer and English product names are required.');
      return;
    }
    if (form.regularPrice < 0 || (form.salePrice !== undefined && form.salePrice < 0)) {
      setError('Prices cannot be negative.');
      return;
    }
    const totalVariantStock =
      form.variants.length > 0 ? form.variants.reduce((s, v) => s + v.stock, 0) : form.stock;
    await onSave(
      {
        ...form,
        stock: totalVariantStock,
        status: forceDraft ? 'draft' : form.status,
      },
      forceDraft,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1e2547]/45 backdrop-blur-xs p-4">
      <div className="soft-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
        <div className="flex items-center justify-between border-b border-[#eef0ff] pb-3">
          <h3 className="text-base font-bold text-[#1e2547]">
            Product Editor · {pick(shopType.name)}
          </h3>
          <button type="button" onClick={onClose} className="soft-btn-secondary rounded-full px-3 py-1 text-xs font-semibold">
            Close
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Name (Khmer)</label>
              <input
                value={form.name.km}
                onChange={(e) => setForm({...form, name: {...form.name, km: e.target.value}})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Name (English)</label>
              <input
                value={form.name.en}
                onChange={(e) => setForm({...form, name: {...form.name, en: e.target.value}})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Category</label>
              <select
                value={form.categoryId}
                onChange={(e) => setForm({...form, categoryId: e.target.value})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pick(c.name)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">SKU</label>
              <input
                value={form.sku}
                onChange={(e) => setForm({...form, sku: e.target.value})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm font-mono text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({...form, status: e.target.value as Product['status']})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              >
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Regular Price (USD)</label>
              <input
                type="number"
                step="0.01"
                value={form.regularPrice}
                onChange={(e) => setForm({...form, regularPrice: Number(e.target.value)})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Sale Price (Optional)</label>
              <input
                type="number"
                step="0.01"
                value={form.salePrice ?? ''}
                onChange={(e) =>
                  setForm({...form, salePrice: e.target.value === '' ? undefined : Number(e.target.value)})
                }
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4b5378]">Base Stock</label>
              <input
                type="number"
                value={form.stock}
                onChange={(e) => setForm({...form, stock: Math.max(0, Number(e.target.value))})}
                className="mt-1 w-full rounded-xl bg-[#f4f6ff] px-3 py-2 text-sm tabular-nums text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4b5378]">Product Main Image (URL or Upload PNG/JPG/WebP)</label>
            <div className="mt-1 flex items-center gap-2">
              <input
                value={form.mainImage}
                onChange={(e) => setForm({...form, mainImage: e.target.value})}
                placeholder="/src/assets/images/..."
                className="flex-1 rounded-xl bg-[#f4f6ff] px-3 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
              />
              <label className="soft-btn-secondary inline-flex cursor-pointer items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold shrink-0">
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const res = await readValidatedImageFile(file);
                    if (!res.ok) {
                      setError(res.error);
                    } else {
                      setForm((prev) => ({...prev, mainImage: res.dataUrl}));
                      setError(null);
                    }
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Dynamic Attributes per Shop Type */}
          <div className="rounded-2xl bg-[#f4f6ff] p-4">
            <h4 className="text-xs font-bold text-[#1e2547]">
              Shop-Specific Attributes ({pick(shopType.name)})
            </h4>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {shopType.attributeSchema.map((field) => (
                <div key={field.key}>
                  <label className="block text-xs font-semibold text-[#4b5378]">
                    {pick(field.label)} {field.required && '*'}
                  </label>
                  {field.type === 'select' && field.options ? (
                    <select
                      value={String(form.attributes[field.key] || '')}
                      onChange={(e) =>
                        setForm({...form, attributes: {...form.attributes, [field.key]: e.target.value}})
                      }
                      className="mt-1 w-full rounded-xl bg-white px-2.5 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    >
                      <option value="">Select...</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === 'date' ? 'date' : field.type === 'number' ? 'number' : 'text'}
                      value={String(form.attributes[field.key] || '')}
                      placeholder={field.placeholder ? pick(field.placeholder) : ''}
                      onChange={(e) =>
                        setForm({...form, attributes: {...form.attributes, [field.key]: e.target.value}})
                      }
                      className="mt-1 w-full rounded-xl bg-white px-2.5 py-2 text-xs text-[#1e2547] focus:outline-none focus:ring-2 focus:ring-[#5b5fef]/30"
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Variants Matrix */}
          <div className="rounded-2xl bg-[#f7f8ff] p-4">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#1e2547]">Product Variants</h4>
              <button
                type="button"
                onClick={addVariant}
                className="soft-btn-secondary rounded-full px-3 py-1 text-xs font-semibold"
              >
                + Add Variant
              </button>
            </div>
            {form.variants.length > 0 && (
              <div className="mt-3 space-y-2">
                {form.variants.map((v, idx) => (
                  <div key={v.id} className="grid grid-cols-4 gap-2 items-center text-xs">
                    <input
                      value={v.name}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = {...v, name: e.target.value};
                        setForm({...form, variants: next});
                      }}
                      placeholder="Variant name"
                      className="rounded-xl bg-white px-2.5 py-1.5 text-[#1e2547]"
                    />
                    <input
                      value={v.sku}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = {...v, sku: e.target.value};
                        setForm({...form, variants: next});
                      }}
                      placeholder="SKU"
                      className="rounded-xl bg-white px-2.5 py-1.5 font-mono text-[#1e2547]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      value={v.price}
                      onChange={(e) => {
                        const next = [...form.variants];
                        next[idx] = {...v, price: Number(e.target.value)};
                        setForm({...form, variants: next});
                      }}
                      className="rounded-xl bg-white px-2.5 py-1.5 tabular-nums text-[#1e2547]"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        value={v.stock}
                        onChange={(e) => {
                          const next = [...form.variants];
                          next[idx] = {...v, stock: Math.max(0, Number(e.target.value))};
                          setForm({...form, variants: next});
                        }}
                        className="w-full rounded-xl bg-white px-2.5 py-1.5 tabular-nums text-[#1e2547]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm({...form, variants: form.variants.filter((x) => x.id !== v.id)})
                        }
                        className="text-rose-600 px-1 font-bold"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              id="featured-chk"
              type="checkbox"
              checked={form.featured}
              onChange={(e) => setForm({...form, featured: e.target.checked})}
            />
            <label htmlFor="featured-chk" className="text-xs font-semibold text-[#4b5378]">
              Featured on storefront home
            </label>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-[#eef0ff] pt-4">
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            className="soft-btn-secondary rounded-full px-4 py-2 text-xs font-semibold"
          >
            Save Offline Draft (IndexedDB)
          </button>
          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="soft-btn-primary rounded-full px-5 py-2 text-xs font-semibold"
          >
            {isOnline ? 'Save & Publish' : 'Queue Sync Change'}
          </button>
        </div>
      </div>
    </div>
  );
};
