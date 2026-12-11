// server/apiApp.ts
import "dotenv/config";
import crypto2 from "node:crypto";
import dns from "node:dns";
import express from "express";

// server/store.ts
import crypto from "node:crypto";

// server/initialData.ts
function buildKhqrSvgDataUrl(bankLabel, accountName, merchantTag) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="360" viewBox="0 0 320 360">
    <rect width="320" height="360" rx="24" fill="#ffffff"/>
    <rect width="320" height="62" rx="24" fill="#E1232E"/>
    <rect y="40" width="320" height="22" fill="#E1232E"/>
    <text x="160" y="38" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="22" font-weight="bold">KHQR</text>
    <text x="28" y="92" fill="#1e2547" font-family="Arial, sans-serif" font-size="14" font-weight="bold">${accountName}</text>
    <text x="28" y="112" fill="#6b7280" font-family="Arial, sans-serif" font-size="11">${bankLabel}</text>
    <line x1="24" y1="126" x2="296" y2="126" stroke="#e5e7eb" stroke-dasharray="5 5"/>
    <rect x="65" y="142" width="190" height="190" rx="12" fill="#ffffff" stroke="#eef0ff" stroke-width="2"/>
    <g fill="#111827">
      <rect x="82" y="159" width="44" height="44" rx="6"/>
      <rect x="90" y="167" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="97" y="174" width="14" height="14" rx="2"/>
      <rect x="194" y="159" width="44" height="44" rx="6"/>
      <rect x="202" y="167" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="209" y="174" width="14" height="14" rx="2"/>
      <rect x="82" y="271" width="44" height="44" rx="6"/>
      <rect x="90" y="279" width="28" height="28" rx="3" fill="#ffffff"/>
      <rect x="97" y="286" width="14" height="14" rx="2"/>
      <rect x="138" y="162" width="10" height="10"/><rect x="154" y="162" width="10" height="10"/><rect x="172" y="162" width="10" height="10"/>
      <rect x="138" y="178" width="20" height="10"/><rect x="166" y="178" width="16" height="10"/>
      <rect x="138" y="194" width="10" height="10"/><rect x="154" y="194" width="12" height="10"/><rect x="174" y="194" width="10" height="10"/>
      <rect x="84" y="216" width="12" height="12"/><rect x="104" y="216" width="18" height="12"/><rect x="136" y="216" width="12" height="12"/>
      <rect x="184" y="216" width="14" height="12"/><rect x="206" y="216" width="12" height="12"/><rect x="226" y="216" width="12" height="12"/>
      <rect x="84" y="236" width="18" height="12"/><rect x="112" y="236" width="12" height="12"/><rect x="136" y="236" width="10" height="10"/>
      <rect x="176" y="236" width="12" height="12"/><rect x="196" y="236" width="20" height="12"/><rect x="224" y="236" width="14" height="12"/>
      <rect x="138" y="256" width="12" height="12"/><rect x="158" y="256" width="12" height="12"/><rect x="178" y="256" width="18" height="12"/><rect x="206" y="256" width="16" height="12"/>
      <rect x="138" y="276" width="12" height="12"/><rect x="160" y="276" width="22" height="12"/><rect x="192" y="276" width="12" height="12"/><rect x="214" y="276" width="22" height="12"/>
      <rect x="138" y="298" width="20" height="12"/><rect x="166" y="298" width="14" height="12"/><rect x="190" y="298" width="16" height="12"/><rect x="218" y="298" width="18" height="12"/>
    </g>
    <circle cx="160" cy="237" r="17" fill="#544ee8"/>
    <text x="160" y="242" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="11" font-weight="bold">${merchantTag}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
var INITIAL_SHOP_TYPES = [
  {
    id: "st-coffee",
    slug: "coffee",
    name: { km: "\u17A0\u17B6\u1784\u1780\u17B6\u17A0\u17D2\u179C\u17C1 \u1793\u17B7\u1784\u1797\u17C1\u179F\u1787\u17D2\u1787\u17C8", en: "Coffee & Beverages" },
    description: {
      km: "\u1780\u17C6\u178E\u178F\u17CB\u1791\u17C6\u17A0\u17C6 \u1780\u1798\u17D2\u179A\u17B7\u178F\u179F\u17D2\u1780\u179A \u1782\u17D2\u179A\u17BF\u1784\u1794\u1793\u17D2\u1790\u17C2\u1798 \u1793\u17B7\u1784\u179F\u17B8\u178F\u17BB\u178E\u17D2\u17A0\u1797\u17B6\u1796",
      en: "Configure drink size, sugar level, toppings, and temperature"
    },
    active: true,
    attributeSchema: [
      { key: "size", label: { km: "\u1791\u17C6\u17A0\u17C6", en: "Size" }, type: "select", options: ["Small", "Medium", "Large"], required: true },
      { key: "sugarLevel", label: { km: "\u1780\u1798\u17D2\u179A\u17B7\u178F\u179F\u17D2\u1780\u179A", en: "Sugar Level" }, type: "select", options: ["0%", "25%", "50%", "75%", "100%"] },
      { key: "toppings", label: { km: "\u1782\u17D2\u179A\u17BF\u1784\u1794\u1793\u17D2\u1790\u17C2\u1798", en: "Toppings" }, type: "text", placeholder: { km: "\u17A7. \u1782\u17BB\u1787\u1781\u17D2\u1798\u17C5, \u1780\u17D2\u179A\u17C2\u1798\u1788\u17B8\u179F", en: "e.g. Boba, Cheese Foam" } },
      { key: "temperature", label: { km: "\u179F\u17B8\u178F\u17BB\u178E\u17D2\u17A0\u1797\u17B6\u1796", en: "Temperature" }, type: "select", options: ["Iced", "Hot", "Blended"], required: true }
    ]
  },
  {
    id: "st-clothing",
    slug: "clothing",
    name: { km: "\u17A0\u17B6\u1784\u179F\u1798\u17D2\u179B\u17C0\u1780\u1794\u17C6\u1796\u17B6\u1780\u17CB", en: "Clothing & Apparel" },
    description: {
      km: "\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u1791\u17C6\u17A0\u17C6 \u1796\u178E\u17CC \u179F\u17B6\u1785\u17CB\u1780\u17D2\u179A\u178E\u17B6\u178F\u17CB \u1793\u17B7\u1784\u1794\u17D2\u179A\u1797\u17C1\u1791\u1798\u17C9\u17BC\u178A",
      en: "Manage apparel sizes, colors, fabrics, and collections"
    },
    active: true,
    attributeSchema: [
      { key: "size", label: { km: "\u1791\u17C6\u17A0\u17C6", en: "Size" }, type: "select", options: ["XS", "S", "M", "L", "XL", "XXL"], required: true },
      { key: "color", label: { km: "\u1796\u178E\u17CC", en: "Color" }, type: "text", required: true },
      { key: "material", label: { km: "\u179F\u17B6\u1785\u17CB\u1780\u17D2\u179A\u178E\u17B6\u178F\u17CB", en: "Material" }, type: "text", placeholder: { km: "\u17A7. \u1780\u1794\u17D2\u1794\u17B6\u179F \u17E1\u17E0\u17E0%", en: "e.g. 100% Organic Linen" } },
      { key: "collection", label: { km: "\u1780\u17D2\u179A\u17BB\u1798\u1798\u17C9\u17BC\u178A", en: "Gender / Collection" }, type: "select", options: ["Unisex", "Women", "Men", "Kids"] }
    ]
  },
  {
    id: "st-shoes",
    slug: "shoes",
    name: { km: "\u17A0\u17B6\u1784\u179F\u17D2\u1794\u17C2\u1780\u1787\u17BE\u1784", en: "Shoes & Footwear" },
    description: {
      km: "\u1780\u17C6\u178E\u178F\u17CB\u179B\u17C1\u1781\u179F\u17D2\u1794\u17C2\u1780\u1787\u17BE\u1784 \u1796\u178E\u17CC \u1798\u17C9\u17B6\u1780 \u1793\u17B7\u1784\u179C\u178F\u17D2\u1790\u17BB\u1792\u17B6\u178F\u17BB\u178A\u17BE\u1798",
      en: "Track EU/US shoe sizes, colors, brands, and materials"
    },
    active: true,
    attributeSchema: [
      { key: "shoeSize", label: { km: "\u179B\u17C1\u1781\u179F\u17D2\u1794\u17C2\u1780\u1787\u17BE\u1784", en: "Shoe Size" }, type: "select", options: ["EU 36", "EU 37", "EU 38", "EU 39", "EU 40", "EU 41", "EU 42", "EU 43", "EU 44"], required: true },
      { key: "color", label: { km: "\u1796\u178E\u17CC", en: "Color" }, type: "text", required: true },
      { key: "brand", label: { km: "\u1798\u17C9\u17B6\u1780", en: "Brand" }, type: "text" },
      { key: "material", label: { km: "\u179C\u178F\u17D2\u1790\u17BB\u1792\u17B6\u178F\u17BB\u178A\u17BE\u1798", en: "Material" }, type: "text" }
    ]
  },
  {
    id: "st-cosmetics",
    slug: "cosmetics",
    name: { km: "\u1782\u17D2\u179A\u17BF\u1784\u179F\u1798\u17D2\u17A2\u17B6\u1784", en: "Cosmetics & Skincare" },
    description: {
      km: "\u1798\u17C9\u17B6\u1780 \u1785\u17C6\u178E\u17BB\u17C7 \u1794\u17D2\u179A\u1797\u17C1\u1791\u179F\u17D2\u1794\u17C2\u1780 \u1793\u17B7\u1784\u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB",
      en: "Brand, volume, skin type suitability, and expiry date tracking"
    },
    active: true,
    attributeSchema: [
      { key: "brand", label: { km: "\u1798\u17C9\u17B6\u1780", en: "Brand" }, type: "text", required: true },
      { key: "volume", label: { km: "\u1785\u17C6\u178E\u17BB\u17C7", en: "Volume" }, type: "text", placeholder: { km: "\u17A7. 30ml", en: "e.g. 30ml" } },
      { key: "skinType", label: { km: "\u1794\u17D2\u179A\u1797\u17C1\u1791\u179F\u17D2\u1794\u17C2\u1780", en: "Skin Type" }, type: "select", options: ["All Skin", "Dry", "Oily", "Sensitive", "Combination"] },
      { key: "expiryDate", label: { km: "\u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB", en: "Expiry Date" }, type: "date", required: true }
    ]
  },
  {
    id: "st-grocery",
    slug: "grocery",
    name: { km: "\u1782\u17D2\u179A\u17BF\u1784\u1791\u17C1\u179F \u1793\u17B7\u1784\u1798\u17D2\u17A0\u17BC\u1794\u17A2\u17B6\u17A0\u17B6\u179A", en: "Grocery & Fresh Food" },
    description: {
      km: "\u1791\u1798\u17D2\u1784\u1793\u17CB \u17AF\u1780\u178F\u17B6 \u1794\u17D2\u179A\u1797\u1796\u1795\u179B\u17B7\u178F \u1793\u17B7\u1784\u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB",
      en: "Weight, unit, country of origin, and freshness expiry dates"
    },
    active: true,
    attributeSchema: [
      { key: "weight", label: { km: "\u1791\u1798\u17D2\u1784\u1793\u17CB", en: "Weight" }, type: "number", required: true },
      { key: "unit", label: { km: "\u17AF\u1780\u178F\u17B6", en: "Unit" }, type: "select", options: ["g", "kg", "ml", "L", "pack", "box"], required: true },
      { key: "origin", label: { km: "\u1794\u17D2\u179A\u1797\u1796\u1795\u179B\u17B7\u178F", en: "Origin" }, type: "text" },
      { key: "expiryDate", label: { km: "\u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB", en: "Expiry Date" }, type: "date" }
    ]
  },
  {
    id: "st-electronics",
    slug: "electronics",
    name: { km: "\u1782\u17D2\u179A\u17BF\u1784\u17A2\u17C1\u17A1\u17B7\u1785\u178F\u17D2\u179A\u17BC\u1793\u17B7\u1780", en: "Electronics & Gadgets" },
    description: {
      km: "\u1798\u17C9\u17BC\u178A\u17C2\u179B \u1798\u17C9\u17B6\u1780 \u1780\u17B6\u179A\u1792\u17B6\u1793\u17B6 \u1793\u17B7\u1784\u179B\u17C1\u1781\u179F\u17CA\u17C1\u179A\u17B8",
      en: "Model specifications, brand, warranty period, and serial numbers"
    },
    active: true,
    attributeSchema: [
      { key: "model", label: { km: "\u1798\u17C9\u17BC\u178A\u17C2\u179B", en: "Model" }, type: "text", required: true },
      { key: "brand", label: { km: "\u1798\u17C9\u17B6\u1780", en: "Brand" }, type: "text", required: true },
      { key: "warranty", label: { km: "\u1780\u17B6\u179A\u1792\u17B6\u1793\u17B6", en: "Warranty" }, type: "select", options: ["No Warranty", "3 Months", "6 Months", "12 Months", "24 Months"] },
      { key: "serialNumber", label: { km: "\u179B\u17C1\u1781\u179F\u17CA\u17C1\u179A\u17B8", en: "Serial Number" }, type: "text" }
    ]
  },
  {
    id: "st-jewelry",
    slug: "jewelry",
    name: { km: "\u1782\u17D2\u179A\u17BF\u1784\u17A2\u179B\u1784\u17D2\u1780\u17B6\u179A", en: "Jewelry & Accessories" },
    description: {
      km: "\u179F\u1798\u17D2\u1797\u17B6\u179A\u17C8 \u1791\u1798\u17D2\u1784\u1793\u17CB \u1798\u17C9\u17BC\u178A\u179A\u1785\u1793\u17B6 \u1793\u17B7\u1784\u1791\u17C6\u17A0\u17C6",
      en: "Precious metal/material, carat/weight, design style, and sizing"
    },
    active: true,
    attributeSchema: [
      { key: "material", label: { km: "\u179F\u1798\u17D2\u1797\u17B6\u179A\u17C8", en: "Material" }, type: "select", options: ["925 Sterling Silver", "18K Gold", "24K Gold", "Stainless Steel", "Natural Stone"], required: true },
      { key: "weight", label: { km: "\u1791\u1798\u17D2\u1784\u1793\u17CB", en: "Weight" }, type: "text" },
      { key: "design", label: { km: "\u1798\u17C9\u17BC\u178A\u179A\u1785\u1793\u17B6", en: "Design" }, type: "text" },
      { key: "size", label: { km: "\u1791\u17C6\u17A0\u17C6", en: "Size" }, type: "text" }
    ]
  },
  {
    id: "st-pharmacy",
    slug: "pharmacy",
    name: { km: "\u17B1\u179F\u1790\u179F\u17D2\u1790\u17B6\u1793 \u1793\u17B7\u1784\u179F\u17BB\u1781\u1797\u17B6\u1796", en: "Pharmacy & Wellness" },
    description: {
      km: "\u1780\u17D2\u179A\u17BB\u1798\u17A0\u17CA\u17BB\u1793\u1795\u179B\u17B7\u178F \u179B\u17C1\u1781\u17A1\u17BC\u178F\u17B7\u17CD \u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB \u1793\u17B7\u1784\u179B\u17C1\u1781\u1785\u17BB\u17C7\u1794\u1789\u17D2\u1787\u17B8",
      en: "Manufacturer, batch number, expiry date, and registration info"
    },
    regulatoryNote: {
      km: "\u179F\u1798\u17D2\u1782\u17B6\u179B\u17CB\u17D6 \u179C\u17C1\u1791\u17B7\u1780\u17B6\u1793\u17C1\u17C7\u179F\u1798\u17D2\u179A\u17B6\u1794\u17CB\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u179F\u17D2\u178F\u17BB\u1780 \u1793\u17B7\u1784\u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u1794\u17C9\u17BB\u178E\u17D2\u178E\u17C4\u17C7 \u1798\u17B7\u1793\u1787\u17C6\u1793\u17BD\u179F\u1794\u1791\u1794\u17D2\u1794\u1789\u17D2\u1789\u178F\u17D2\u178F\u17B7\u17B1\u179F\u1790\u179F\u17D2\u1790\u17B6\u1793 \u17AC\u1780\u17B6\u179A\u1794\u17D2\u179A\u17B9\u1780\u17D2\u179F\u17B6\u179C\u17C1\u1787\u17D2\u1787\u179F\u17B6\u179F\u17D2\u178F\u17D2\u179A\u17A1\u17BE\u1799\u17D4",
      en: "Regulatory notice: This inventory & order tool does not replace licensed pharmacy compliance, regulatory filings, or professional medical consultation."
    },
    active: true,
    attributeSchema: [
      { key: "manufacturer", label: { km: "\u1780\u17D2\u179A\u17BB\u1798\u17A0\u17CA\u17BB\u1793\u1795\u179B\u17B7\u178F", en: "Manufacturer" }, type: "text", required: true },
      { key: "batchNumber", label: { km: "\u179B\u17C1\u1781\u17A1\u17BC\u178F\u17B7\u17CD (Batch)", en: "Batch Number" }, type: "text", required: true },
      { key: "expiryDate", label: { km: "\u1790\u17D2\u1784\u17C3\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB", en: "Expiry Date" }, type: "date", required: true },
      { key: "registrationInfo", label: { km: "\u179B\u17C1\u1781\u1785\u17BB\u17C7\u1794\u1789\u17D2\u1787\u17B8\u1795\u179B\u17B7\u178F\u1795\u179B", en: "Product Registration Info" }, type: "text", required: true }
    ]
  },
  {
    id: "st-home",
    slug: "home_supplies",
    name: { km: "\u179F\u1798\u17D2\u1797\u17B6\u179A\u17C8\u1794\u17D2\u179A\u17BE\u1794\u17D2\u179A\u17B6\u179F\u17CB\u1780\u17D2\u1793\u17BB\u1784\u1795\u17D2\u1791\u17C7", en: "Home Supplies" },
    description: {
      km: "\u179C\u17B7\u1798\u17B6\u178F\u17D2\u179A \u179F\u1798\u17D2\u1797\u17B6\u179A\u17C8 \u1796\u178E\u17CC \u1793\u17B7\u1784\u1791\u1798\u17D2\u1784\u1793\u17CB",
      en: "Dimensions, material, color, and item weight"
    },
    active: true,
    attributeSchema: [
      { key: "dimensions", label: { km: "\u179C\u17B7\u1798\u17B6\u178F\u17D2\u179A (L x W x H)", en: "Dimensions" }, type: "text" },
      { key: "material", label: { km: "\u179F\u1798\u17D2\u1797\u17B6\u179A\u17C8", en: "Material" }, type: "text", required: true },
      { key: "color", label: { km: "\u1796\u178E\u17CC", en: "Color" }, type: "text" },
      { key: "weight", label: { km: "\u1791\u1798\u17D2\u1784\u1793\u17CB", en: "Weight" }, type: "text" }
    ]
  }
];
var INITIAL_PROFILES = [];
var INITIAL_PLANS = [
  {
    id: "plan-free",
    code: "free",
    name: { km: "\u179F\u17B6\u1780\u179B\u17D2\u1794\u1784\u17A5\u178F\u1782\u17B7\u178F\u1790\u17D2\u179B\u17C3 \u17E1\u17E4 \u1790\u17D2\u1784\u17C3", en: "14-Day Free Trial" },
    priceMonthly: 0,
    productLimit: 25,
    offlineSyncEnabled: true,
    customBannersLimit: 1,
    description: {
      km: "\u1794\u17D2\u179A\u17BE\u1794\u17D2\u179A\u17B6\u179F\u17CB\u178A\u17C4\u1799\u17A5\u178F\u1782\u17B7\u178F\u1790\u17D2\u179B\u17C3 \u17E1\u17E4 \u1790\u17D2\u1784\u17C3\u179F\u1798\u17D2\u179A\u17B6\u1794\u17CB\u1782\u178E\u1793\u17B8\u17A0\u17B6\u1784\u1790\u17D2\u1798\u17B8 \u2014 \u17A0\u17B6\u1784\u1793\u17B9\u1784\u1794\u17B7\u1791\u178A\u17C4\u1799\u179F\u17D2\u179C\u17D0\u1799\u1794\u17D2\u179A\u179C\u178F\u17D2\u178F\u17B7\u1796\u17C1\u179B\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB",
      en: "Free 14-day trial for new shop accounts \u2014 storefront auto-closes when trial ends"
    },
    active: true
  },
  {
    id: "plan-pro",
    code: "pro",
    name: { km: "\u17A2\u17B6\u1787\u17B8\u179C\u1780\u1798\u17D2\u1798\u1781\u17D2\u1793\u17B6\u178F\u178F\u17BC\u1785 (Pro)", en: "Pro Merchant" },
    priceMonthly: 5,
    productLimit: 250,
    offlineSyncEnabled: true,
    customBannersLimit: 5,
    description: { km: "\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u179F\u17D2\u178F\u17BB\u1780\u1780\u1798\u17D2\u179A\u17B7\u178F\u1781\u17D2\u1796\u179F\u17CB \u1782\u17BC\u1794\u17C9\u17BB\u1784 \u1793\u17B7\u1784\u1780\u17B6\u179A\u1787\u17BC\u1793\u178A\u17C6\u178E\u17B9\u1784 Telegram", en: "Full inventory ledger, coupons, and Telegram alerts" },
    active: true
  },
  {
    id: "plan-business",
    code: "business",
    name: { km: "\u179F\u17A0\u1782\u17D2\u179A\u17B6\u179F (Business)", en: "Business Scale" },
    priceMonthly: 10,
    productLimit: 2e3,
    offlineSyncEnabled: true,
    customBannersLimit: 15,
    description: { km: "\u1782\u17D2\u1798\u17B6\u1793\u178A\u17C2\u1793\u1780\u17C6\u178E\u178F\u17CB\u179A\u1794\u17B6\u1799\u1780\u17B6\u179A\u178E\u17CD \u1793\u17B7\u1784\u1787\u17C6\u1793\u17BD\u1799\u17A2\u17B6\u1791\u17B7\u1797\u17B6\u1796", en: "High-volume catalog, export reports, and priority support" },
    active: true
  }
];
var INITIAL_SHOPS = [];
var INITIAL_CATEGORIES = [];
var INITIAL_PRODUCTS = [];
var INITIAL_SHIPPING_METHODS = [];
var INITIAL_DELIVERY_ZONES = [];
var INITIAL_COUPONS = [];
var INITIAL_BANNERS = [];
var INITIAL_CUSTOMERS = [];
var INITIAL_ORDERS = [];
var INITIAL_STOCK_MOVEMENTS = [];
var INITIAL_SUBSCRIPTIONS = [];
var INITIAL_PLATFORM_PAYMENTS = [];
var INITIAL_NOTIFICATIONS = [];
var INITIAL_TICKETS = [];
var INITIAL_ADMIN_LOGS = [];
var INITIAL_SYSTEM_SETTINGS = {
  botUsername: "@SuperMiniShopBot",
  defaultExchangeRate: 4100,
  rateLimitPerMin: 20,
  freeTrialDays: 14,
  platformQrBankName: "ABA Bank / Bakong KHQR",
  platformQrAccountName: "SUPER MINI SHOP PLATFORM",
  platformQrAccountNumber: "000 123 456",
  platformQrImageUrl: buildKhqrSvgDataUrl("ABA / Bakong KHQR", "SUPER MINI SHOP", "SMS"),
  superAdminTelegramChatId: "",
  superAdminTelegramHandle: "@SuperMiniShopBot"
};

// server/supabaseStore.ts
import { createClient } from "@supabase/supabase-js";
var STATE_COLLECTION_KEYS = [
  "systemSettings",
  "adminBootstrap",
  "ownerCredentials",
  "shopTypes",
  "plans",
  "profiles",
  "shops",
  "categories",
  "products",
  "stockMovements",
  "customers",
  "shippingMethods",
  "deliveryZones",
  "coupons",
  "banners",
  "orders",
  "subscriptions",
  "platformPayments",
  "notifications",
  "tickets",
  "adminLogs"
];
var STATE_TABLE = "sms_state_collections";
var AUDIT_TABLE = "sms_admin_audit_logs";
var RELATIONAL_TABLE_MAP = {
  systemSettings: "sms_system_settings",
  adminBootstrap: "sms_auth_credentials",
  ownerCredentials: "sms_auth_credentials",
  shopTypes: "sms_shop_types",
  plans: "sms_plans",
  profiles: "sms_profiles",
  shops: "sms_shops",
  categories: "sms_categories",
  products: "sms_products",
  stockMovements: "sms_stock_movements",
  customers: "sms_customers",
  shippingMethods: "sms_shipping_methods",
  deliveryZones: "sms_delivery_zones",
  coupons: "sms_coupons",
  banners: "sms_banners",
  orders: "sms_orders",
  subscriptions: "sms_subscriptions",
  platformPayments: "sms_platform_payments",
  notifications: "sms_notifications",
  tickets: "sms_support_tickets"
};
var adminClient;
var relationalTablesActive = false;
var warnedMissing007 = false;
function isMissingTableError(error) {
  if (!error || typeof error !== "object") return false;
  const code = String(error.code || "");
  return code === "42P01" || code === "PGRST205";
}
function cleanEnvVal(raw) {
  let val = (raw || "").replace(/[\r\n]+/g, "").trim();
  if (val.length >= 2 && (val.startsWith('"') && val.endsWith('"') || val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }
  if (/^Bearer\s+/i.test(val)) {
    val = val.replace(/^Bearer\s+/i, "").trim();
  }
  return val;
}
function detectInvalidServiceKeyReason(key) {
  if (!key) return "SUPABASE_SERVICE_ROLE_KEY is missing.";
  if (/^(your_|placeholder|example|replace_)/i.test(key)) {
    return "SUPABASE_SERVICE_ROLE_KEY is still set to a placeholder value.";
  }
  if (key.startsWith("sb_publishable_")) {
    return "SUPABASE_SERVICE_ROLE_KEY is using a publishable key instead of a service_role / sb_secret_ key.";
  }
  const parts = key.split(".");
  if (parts.length === 3 && key.startsWith("eyJ")) {
    try {
      const payloadJson = Buffer.from(parts[1], "base64url").toString("utf8");
      const parsed = JSON.parse(payloadJson);
      if (parsed.role === "anon") {
        return 'SUPABASE_SERVICE_ROLE_KEY is currently an "anon" JWT key. Replace it with your Supabase "service_role" (or "sb_secret_...") key.';
      }
    } catch {
    }
  }
  return null;
}
function formatSupabaseConnectionError(error) {
  const msg = String(error?.message || "Supabase connection failed.");
  if (/invalid api key/i.test(msg)) {
    return 'Supabase rejected SUPABASE_SERVICE_ROLE_KEY ("Invalid API key"). Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY belong to the same project, use the secret/service_role key (not anon), and have no quotes or line breaks.';
  }
  if (/fetch failed/i.test(msg)) {
    const details = typeof error?.details === "string" && error.details ? ` (${error.details.slice(0, 140)})` : "";
    return `Unable to reach Supabase over HTTPS${details}. Verify SUPABASE_URL, network/DNS connectivity, and SSL certificates.`;
  }
  return msg;
}
function resolveValidatedSupabaseUrl() {
  const raw = cleanEnvVal(process.env.SUPABASE_URL) || cleanEnvVal(process.env.VITE_SUPABASE_URL);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") {
      return parsed.origin;
    }
    if (parsed.protocol === "http:" && (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")) {
      return parsed.origin;
    }
    console.warn("Supabase URL must use https:// (or http://localhost for local CLI).");
    return null;
  } catch {
    console.warn("Invalid SUPABASE_URL / VITE_SUPABASE_URL format.");
    return null;
  }
}
function isSupabaseConfigured() {
  const key = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return Boolean(resolveValidatedSupabaseUrl() && key && !detectInvalidServiceKeyReason(key));
}
function getSupabaseKeyMisconfiguration() {
  const url = resolveValidatedSupabaseUrl();
  if (!url) {
    return "SUPABASE_URL is missing or invalid (must be https://<project-ref>.supabase.co).";
  }
  const key = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return detectInvalidServiceKeyReason(key);
}
function isRelationalTablesActive() {
  return relationalTablesActive;
}
function getSupabaseAdminClient() {
  if (adminClient) {
    return adminClient;
  }
  const supabaseUrl = resolveValidatedSupabaseUrl();
  const serviceRoleKey = cleanEnvVal(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!supabaseUrl || !serviceRoleKey || detectInvalidServiceKeyReason(serviceRoleKey)) {
    return null;
  }
  adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false
    }
  });
  return adminClient;
}
function buildStateRows(state, keys) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  return keys.map((key) => ({
    collection_key: key,
    payload: state[key] ?? null,
    updated_at: now
  }));
}
async function upsertRowsChunked(client, table, rows, onConflict = "id") {
  const chunkSize = 100;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const { error } = await client.from(table).upsert(chunk, { onConflict });
    if (error) {
      if (isMissingTableError(error)) {
        return { ok: false, missingTable: true, error: error.message };
      }
      return { ok: false, error: error.message };
    }
  }
  return { ok: true };
}
async function reconcileTableRows(client, table, rows, options = {}) {
  if (rows.length > 0) {
    const up = await upsertRowsChunked(client, table, rows);
    if (!up.ok) return up;
  }
  if (options.deleteStale !== false) {
    const { data: existing, error: selErr } = await client.from(table).select("id");
    if (selErr) {
      if (isMissingTableError(selErr)) {
        return { ok: false, missingTable: true, error: selErr.message };
      }
      return { ok: false, error: selErr.message };
    }
    const keepIds = new Set(rows.map((r) => String(r.id)));
    const staleIds = (existing || []).map((r) => String(r.id || "")).filter((id) => {
      if (!id || keepIds.has(id)) return false;
      if (options.stalePrefix && !id.startsWith(options.stalePrefix)) return false;
      return true;
    });
    if (staleIds.length > 0) {
      for (let i = 0; i < staleIds.length; i += 100) {
        const slice = staleIds.slice(i, i + 100);
        const { error: delErr } = await client.from(table).delete().in("id", slice);
        if (delErr) {
          return { ok: false, error: delErr.message };
        }
      }
    }
  }
  return { ok: true };
}
function buildRelationalRowsForKey(state, key) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  switch (key) {
    case "systemSettings":
      return {
        table: RELATIONAL_TABLE_MAP.systemSettings,
        deleteStale: false,
        rows: [
          {
            id: "global",
            bot_username: state.systemSettings.botUsername || "@SuperMiniShopBot",
            default_exchange_rate: state.systemSettings.defaultExchangeRate || 4100,
            rate_limit_per_min: state.systemSettings.rateLimitPerMin || 20,
            free_trial_days: state.systemSettings.freeTrialDays || 14,
            platform_qr_bank_name: state.systemSettings.platformQrBankName || null,
            platform_qr_account_name: state.systemSettings.platformQrAccountName || null,
            platform_qr_account_number: state.systemSettings.platformQrAccountNumber || null,
            platform_qr_image_url: state.systemSettings.platformQrImageUrl || null,
            super_admin_telegram_chat_id: state.systemSettings.superAdminTelegramChatId || null,
            super_admin_telegram_handle: state.systemSettings.superAdminTelegramHandle || null,
            raw_payload: state.systemSettings,
            updated_at: now
          }
        ]
      };
    case "adminBootstrap": {
      const rows = [];
      if (state.adminBootstrap) {
        rows.push({
          id: "admin_bootstrap:global",
          kind: "admin_bootstrap",
          salt_hex: state.adminBootstrap.saltHex,
          hash_hex: state.adminBootstrap.hashHex,
          claimed_by: state.adminBootstrap.claimedBy,
          claimed_at: state.adminBootstrap.claimedAt,
          updated_at: state.adminBootstrap.updatedAt || now
        });
      }
      return {
        table: RELATIONAL_TABLE_MAP.adminBootstrap,
        deleteStale: true,
        stalePrefix: "admin_bootstrap:",
        rows
      };
    }
    case "ownerCredentials": {
      const rows = Object.entries(state.ownerCredentials || {}).map(([profileId, cred]) => ({
        id: `owner:${profileId}`,
        kind: "owner_password",
        salt_hex: cred.saltHex,
        hash_hex: cred.hashHex,
        claimed_by: profileId,
        claimed_at: cred.updatedAt || now,
        updated_at: cred.updatedAt || now
      }));
      return {
        table: RELATIONAL_TABLE_MAP.ownerCredentials,
        deleteStale: true,
        stalePrefix: "owner:",
        rows
      };
    }
    case "shopTypes":
      return {
        table: RELATIONAL_TABLE_MAP.shopTypes,
        deleteStale: true,
        rows: state.shopTypes.map((st) => ({
          id: st.id,
          slug: st.slug,
          name_km: st.name.km,
          name_en: st.name.en,
          description_km: st.description.km || "",
          description_en: st.description.en || "",
          attribute_schema: st.attributeSchema || [],
          regulatory_note: st.regulatoryNote || null,
          active: st.active !== false,
          updated_at: now
        }))
      };
    case "plans":
      return {
        table: RELATIONAL_TABLE_MAP.plans,
        deleteStale: true,
        rows: state.plans.map((pl) => ({
          id: pl.id,
          code: pl.code,
          name_km: pl.name.km,
          name_en: pl.name.en,
          price_monthly: pl.priceMonthly,
          product_limit: pl.productLimit,
          offline_sync_enabled: pl.offlineSyncEnabled,
          custom_banners_limit: pl.customBannersLimit,
          description_km: pl.description.km || "",
          description_en: pl.description.en || "",
          active: pl.active !== false,
          updated_at: now
        }))
      };
    case "profiles":
      return {
        table: RELATIONAL_TABLE_MAP.profiles,
        deleteStale: true,
        rows: state.profiles.map((p) => ({
          id: p.id,
          telegram_user_id: p.telegramUserId,
          username: p.username,
          first_name: p.firstName,
          last_name: p.lastName || null,
          phone: p.phone || null,
          role: p.role,
          created_at: p.createdAt || now,
          updated_at: now
        }))
      };
    case "shops":
      return {
        table: RELATIONAL_TABLE_MAP.shops,
        deleteStale: true,
        rows: state.shops.map((s) => ({
          id: s.id,
          owner_id: s.ownerId,
          shop_type_slug: s.shopTypeSlug,
          slug: s.slug,
          name_km: s.name.km,
          name_en: s.name.en,
          description_km: s.description.km || "",
          description_en: s.description.en || "",
          logo_text: s.logoText || "SM",
          logo_url: s.logoUrl || null,
          banner_url: s.bannerUrl || null,
          default_language: s.defaultLanguage || "km",
          currency: s.currency || "USD",
          exchange_rate: s.exchangeRate || 4100,
          status: s.status || "active",
          disabled_reason: s.disabledReason || null,
          phone: s.phone || "",
          telegram_handle: s.telegramHandle || "",
          address: s.address || "",
          payment_qr_account_name: s.paymentQrAccountName || "",
          payment_qr_bank_name: s.paymentQrBankName || "",
          payment_qr_payload: s.paymentQrPayload || "",
          payment_qr_image_url: s.paymentQrImageUrl || null,
          admin_order_link: s.adminOrderLink || null,
          auto_send_telegram_order_summary: s.autoSendTelegramOrderSummary !== false,
          cod_enabled: s.codEnabled !== false,
          admin_link_enabled: s.adminLinkEnabled !== false,
          qr_enabled: s.qrEnabled !== false,
          subscription_id: s.subscriptionId || "",
          created_at: s.createdAt || now,
          updated_at: now
        }))
      };
    case "categories":
      return {
        table: RELATIONAL_TABLE_MAP.categories,
        deleteStale: true,
        rows: state.categories.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          name_km: c.name.km,
          name_en: c.name.en,
          sort_order: c.sortOrder || 0,
          active: c.active !== false,
          updated_at: now
        }))
      };
    case "products":
      return {
        table: RELATIONAL_TABLE_MAP.products,
        deleteStale: true,
        rows: state.products.map((p) => ({
          id: p.id,
          shop_id: p.shopId,
          category_id: p.categoryId || "",
          name_km: p.name.km,
          name_en: p.name.en,
          description_km: p.description.km || "",
          description_en: p.description.en || "",
          sku: p.sku || "",
          main_image: p.mainImage || "",
          additional_images: p.additionalImages || [],
          regular_price: p.regularPrice,
          sale_price: p.salePrice ?? null,
          stock: p.stock || 0,
          low_stock_threshold: p.lowStockThreshold ?? 5,
          status: p.status || "active",
          featured: Boolean(p.featured),
          attributes: p.attributes || {},
          variants: p.variants || [],
          version: p.version || 1,
          is_offline_draft: Boolean(p.isOfflineDraft),
          deleted_at: p.deletedAt || null,
          created_at: p.createdAt || now,
          updated_at: p.updatedAt || now
        }))
      };
    case "stockMovements":
      return {
        table: RELATIONAL_TABLE_MAP.stockMovements,
        deleteStale: true,
        rows: state.stockMovements.map((m) => ({
          id: m.id,
          shop_id: m.shopId,
          product_id: m.productId,
          product_name: m.productName || "",
          variant_id: m.variantId || null,
          variant_name: m.variantName || null,
          movement_type: m.movementType,
          quantity: m.quantity,
          reference: m.reference || "",
          created_by: m.createdBy || "",
          created_at: m.createdAt || now
        }))
      };
    case "customers":
      return {
        table: RELATIONAL_TABLE_MAP.customers,
        deleteStale: true,
        rows: state.customers.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          name: c.name,
          phone: c.phone,
          province: c.province || "",
          district: c.district || "",
          address: c.address || "",
          orders_count: c.ordersCount || 0,
          total_spent: c.totalSpent || 0,
          last_order_at: c.lastOrderAt || now
        }))
      };
    case "shippingMethods":
      return {
        table: RELATIONAL_TABLE_MAP.shippingMethods,
        deleteStale: true,
        rows: state.shippingMethods.map((m) => ({
          id: m.id,
          shop_id: m.shopId,
          type: m.type,
          name_km: m.name.km,
          name_en: m.name.en,
          base_fee: m.baseFee || 0,
          notes: m.notes || "",
          active: m.active !== false
        }))
      };
    case "deliveryZones":
      return {
        table: RELATIONAL_TABLE_MAP.deliveryZones,
        deleteStale: true,
        rows: state.deliveryZones.map((z) => ({
          id: z.id,
          shop_id: z.shopId,
          province: z.province,
          district: z.district,
          fee: z.fee || 0,
          estimated_time: z.estimatedTime || "",
          active: z.active !== false
        }))
      };
    case "coupons":
      return {
        table: RELATIONAL_TABLE_MAP.coupons,
        deleteStale: true,
        rows: state.coupons.map((c) => ({
          id: c.id,
          shop_id: c.shopId,
          code: c.code,
          discount_type: c.discountType,
          discount_value: c.discountValue,
          min_order_amount: c.minOrderAmount || 0,
          max_uses: c.maxUses || 100,
          used_count: c.usedCount || 0,
          expires_at: c.expiresAt || now,
          active: c.active !== false
        }))
      };
    case "banners":
      return {
        table: RELATIONAL_TABLE_MAP.banners,
        deleteStale: true,
        rows: state.banners.map((b) => ({
          id: b.id,
          shop_id: b.shopId,
          title_km: b.title.km,
          title_en: b.title.en,
          subtitle_km: b.subtitle.km || "",
          subtitle_en: b.subtitle.en || "",
          image_url: b.imageUrl || "",
          cta_label_km: b.ctaLabel.km || "",
          cta_label_en: b.ctaLabel.en || "",
          active: b.active !== false,
          sort_order: b.sortOrder || 0
        }))
      };
    case "orders":
      return {
        table: RELATIONAL_TABLE_MAP.orders,
        deleteStale: true,
        rows: state.orders.map((o) => ({
          id: o.id,
          shop_id: o.shopId,
          order_number: o.orderNumber,
          tracking_token: o.trackingToken,
          customer_name: o.customerName,
          customer_phone: o.customerPhone,
          customer_telegram: o.customerTelegram || null,
          delivery_address: o.deliveryAddress || "",
          province: o.province || "",
          district: o.district || "",
          notes: o.notes || null,
          shipping_method_id: o.shippingMethodId || "",
          shipping_method_name: o.shippingMethodName || "",
          coupon_code: o.couponCode || null,
          subtotal: o.subtotal,
          shipping_fee: o.shippingFee || 0,
          discount_amount: o.discountAmount || 0,
          total: o.total,
          status: o.status,
          payment_method: o.paymentMethod,
          payment_status: o.paymentStatus,
          receipt_image_data: o.receiptImageData || null,
          receipt_uploaded_at: o.receiptUploadedAt || null,
          telegram_dispatch_at: o.telegramDispatchAt || null,
          verified_by: o.verifiedBy || null,
          verified_at: o.verifiedAt || null,
          verification_note: o.verificationNote || null,
          idempotency_key: o.idempotencyKey || "",
          items: o.items || [],
          history: o.history || [],
          created_at: o.createdAt || now,
          updated_at: o.updatedAt || now
        }))
      };
    case "subscriptions":
      return {
        table: RELATIONAL_TABLE_MAP.subscriptions,
        deleteStale: true,
        rows: state.subscriptions.map((sub) => ({
          id: sub.id,
          shop_id: sub.shopId,
          plan_id: sub.planId,
          status: sub.status,
          is_trial: Boolean(sub.isTrial),
          starts_at: sub.startsAt || now,
          ends_at: sub.endsAt || now
        }))
      };
    case "platformPayments":
      return {
        table: RELATIONAL_TABLE_MAP.platformPayments,
        deleteStale: true,
        rows: state.platformPayments.map((pp) => ({
          id: pp.id,
          shop_id: pp.shopId,
          shop_name: pp.shopName || "",
          subscription_id: pp.subscriptionId || "",
          plan_id: pp.planId || null,
          plan_name: pp.planName || "",
          amount: pp.amount,
          status: pp.status,
          receipt_preview: pp.receiptPreview || null,
          submitted_at: pp.submittedAt || now,
          reviewed_by: pp.reviewedBy || null,
          reviewed_at: pp.reviewedAt || null,
          note: pp.note || null,
          telegram_notified: Boolean(pp.telegramNotified)
        }))
      };
    case "notifications":
      return {
        table: RELATIONAL_TABLE_MAP.notifications,
        deleteStale: true,
        rows: state.notifications.map((n) => ({
          id: n.id,
          shop_id: n.shopId || null,
          channel: n.channel || "in_app",
          type: n.type,
          title_km: n.title.km,
          title_en: n.title.en,
          message_km: n.message.km,
          message_en: n.message.en,
          read: Boolean(n.read),
          event_key: n.eventKey || "",
          order_id: n.orderId || null,
          action_url: n.actionUrl || null,
          action_payload: n.actionPayload || null,
          created_at: n.createdAt || now
        }))
      };
    case "tickets":
      return {
        table: RELATIONAL_TABLE_MAP.tickets,
        deleteStale: true,
        rows: state.tickets.map((t) => ({
          id: t.id,
          shop_id: t.shopId,
          shop_name: t.shopName || "",
          subject: t.subject,
          message: t.message,
          status: t.status || "open",
          reply: t.reply || null,
          created_at: t.createdAt || now
        }))
      };
    case "adminLogs":
      return null;
  }
}
async function syncRelationalTablesToSupabase(state, keys = STATE_COLLECTION_KEYS) {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { ok: false, tablesSynced: 0, missing007: false, error: "Supabase credentials are not configured." };
  }
  let tablesSynced = 0;
  for (const key of keys) {
    if (key === "adminLogs") {
      if (state.adminLogs.length > 0) {
        const auditRes = await seedAuditLogsToSupabase(client, state.adminLogs);
        if (auditRes.ok) tablesSynced++;
      }
      continue;
    }
    const mapped = buildRelationalRowsForKey(state, key);
    if (!mapped) continue;
    const res = await reconcileTableRows(client, mapped.table, mapped.rows, {
      deleteStale: mapped.deleteStale,
      stalePrefix: mapped.stalePrefix
    });
    if (!res.ok) {
      if (res.missingTable) {
        relationalTablesActive = false;
        if (!warnedMissing007) {
          warnedMissing007 = true;
          console.warn(
            `Supabase relational table "${mapped.table}" was not found. Run supabase/migrations/007_relational_sync_tables.sql in Supabase SQL Editor to store every entity in dedicated tables.`
          );
        }
        return { ok: false, tablesSynced, missing007: true, error: res.error };
      }
      console.warn(`Supabase relational sync warning (${mapped.table}):`, res.error);
      return { ok: false, tablesSynced, missing007: false, error: res.error };
    }
    tablesSynced++;
  }
  relationalTablesActive = true;
  return { ok: true, tablesSynced, missing007: false };
}
async function hydrateFromSupabase(defaults) {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      connected: false,
      state: null,
      error: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server."
    };
  }
  try {
    const { data, error } = await client.from(STATE_TABLE).select("collection_key, payload");
    if (error) {
      const missing006 = isMissingTableError(error);
      const msg = missing006 ? "Table sms_state_collections is missing. Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor." : formatSupabaseConnectionError(error);
      if (missing006) {
        console.warn(
          "Supabase credentials detected, but table sms_state_collections was not found (local storage is disabled). Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor."
        );
      } else {
        console.error("Supabase hydration failed (local storage is disabled):", msg);
      }
      return { connected: false, state: null, error: msg, missing006 };
    }
    const rows = Array.isArray(data) ? data : [];
    if (rows.length === 0) {
      const seedRows = buildStateRows(defaults, STATE_COLLECTION_KEYS);
      const { error: seedError } = await client.from(STATE_TABLE).upsert(seedRows, { onConflict: "collection_key" });
      if (seedError) {
        console.error("Failed to seed initial collections into Supabase:", seedError.message);
        return { connected: false, state: null, error: seedError.message };
      }
      if (defaults.adminLogs.length > 0) {
        await seedAuditLogsToSupabase(client, defaults.adminLogs);
      }
      await syncRelationalTablesToSupabase(defaults, STATE_COLLECTION_KEYS);
      return { connected: true, state: defaults };
    }
    const byKey = /* @__PURE__ */ new Map();
    for (const row of rows) {
      if (typeof row.collection_key === "string") {
        byKey.set(row.collection_key, row.payload);
      }
    }
    const merged = {
      ...defaults,
      systemSettings: byKey.has("systemSettings") && byKey.get("systemSettings") && typeof byKey.get("systemSettings") === "object" ? {
        ...defaults.systemSettings,
        ...byKey.get("systemSettings")
      } : defaults.systemSettings,
      adminBootstrap: byKey.has("adminBootstrap") ? byKey.get("adminBootstrap") : defaults.adminBootstrap,
      ownerCredentials: byKey.has("ownerCredentials") && byKey.get("ownerCredentials") && typeof byKey.get("ownerCredentials") === "object" ? byKey.get("ownerCredentials") : defaults.ownerCredentials,
      shopTypes: Array.isArray(byKey.get("shopTypes")) ? byKey.get("shopTypes") : defaults.shopTypes,
      plans: Array.isArray(byKey.get("plans")) ? byKey.get("plans") : defaults.plans,
      profiles: Array.isArray(byKey.get("profiles")) ? byKey.get("profiles") : defaults.profiles,
      shops: Array.isArray(byKey.get("shops")) ? byKey.get("shops") : defaults.shops,
      categories: Array.isArray(byKey.get("categories")) ? byKey.get("categories") : defaults.categories,
      products: Array.isArray(byKey.get("products")) ? byKey.get("products") : defaults.products,
      stockMovements: Array.isArray(byKey.get("stockMovements")) ? byKey.get("stockMovements") : defaults.stockMovements,
      customers: Array.isArray(byKey.get("customers")) ? byKey.get("customers") : defaults.customers,
      shippingMethods: Array.isArray(byKey.get("shippingMethods")) ? byKey.get("shippingMethods") : defaults.shippingMethods,
      deliveryZones: Array.isArray(byKey.get("deliveryZones")) ? byKey.get("deliveryZones") : defaults.deliveryZones,
      coupons: Array.isArray(byKey.get("coupons")) ? byKey.get("coupons") : defaults.coupons,
      banners: Array.isArray(byKey.get("banners")) ? byKey.get("banners") : defaults.banners,
      orders: Array.isArray(byKey.get("orders")) ? byKey.get("orders") : defaults.orders,
      subscriptions: Array.isArray(byKey.get("subscriptions")) ? byKey.get("subscriptions") : defaults.subscriptions,
      platformPayments: Array.isArray(byKey.get("platformPayments")) ? byKey.get("platformPayments") : defaults.platformPayments,
      notifications: Array.isArray(byKey.get("notifications")) ? byKey.get("notifications") : defaults.notifications,
      tickets: Array.isArray(byKey.get("tickets")) ? byKey.get("tickets") : defaults.tickets,
      adminLogs: Array.isArray(byKey.get("adminLogs")) ? byKey.get("adminLogs") : defaults.adminLogs
    };
    const missingKeys = STATE_COLLECTION_KEYS.filter((k) => !byKey.has(k));
    if (missingKeys.length > 0) {
      await client.from(STATE_TABLE).upsert(buildStateRows(merged, missingKeys), { onConflict: "collection_key" });
    }
    if (!relationalTablesActive) {
      await syncRelationalTablesToSupabase(merged, STATE_COLLECTION_KEYS);
    }
    return { connected: true, state: merged };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Unknown error";
    const msg = /fetch failed/i.test(rawMsg) ? formatSupabaseConnectionError({ message: rawMsg }) : rawMsg;
    console.error("Unexpected error hydrating from Supabase (local storage is disabled):", msg);
    return { connected: false, state: null, error: msg };
  }
}
async function persistStateToSupabase(state, keys = STATE_COLLECTION_KEYS) {
  const client = getSupabaseAdminClient();
  if (!client) return false;
  const rows = buildStateRows(state, keys);
  const { error } = await client.from(STATE_TABLE).upsert(rows, { onConflict: "collection_key" });
  if (error) {
    console.error("Supabase persist failed:", error.message);
    return false;
  }
  await syncRelationalTablesToSupabase(state, keys);
  return true;
}
async function forceFullSyncToSupabase(state) {
  const client = getSupabaseAdminClient();
  if (!client) {
    return {
      ok: false,
      collectionsSynced: 0,
      relationalTablesSynced: 0,
      error: "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server."
    };
  }
  const rows = buildStateRows(state, STATE_COLLECTION_KEYS);
  const { error } = await client.from(STATE_TABLE).upsert(rows, { onConflict: "collection_key" });
  if (error) {
    return {
      ok: false,
      collectionsSynced: 0,
      relationalTablesSynced: 0,
      missing006: isMissingTableError(error),
      error: isMissingTableError(error) ? "Table sms_state_collections is missing. Run supabase/migrations/006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor." : formatSupabaseConnectionError(error)
    };
  }
  const relRes = await syncRelationalTablesToSupabase(state, STATE_COLLECTION_KEYS);
  return {
    ok: true,
    collectionsSynced: rows.length,
    relationalTablesSynced: relRes.tablesSynced,
    missing007: relRes.missing007,
    error: relRes.missing007 ? "Collections saved to sms_state_collections, but 007 relational tables are not created yet." : relRes.error
  };
}
function getStateRecordCounts(state) {
  return {
    profiles: state.profiles.length,
    shops: state.shops.length,
    shopTypes: state.shopTypes.length,
    plans: state.plans.length,
    categories: state.categories.length,
    products: state.products.length,
    stockMovements: state.stockMovements.length,
    customers: state.customers.length,
    shippingMethods: state.shippingMethods.length,
    deliveryZones: state.deliveryZones.length,
    coupons: state.coupons.length,
    banners: state.banners.length,
    orders: state.orders.length,
    subscriptions: state.subscriptions.length,
    platformPayments: state.platformPayments.length,
    notifications: state.notifications.length,
    tickets: state.tickets.length,
    adminLogs: state.adminLogs.length
  };
}
async function seedAuditLogsToSupabase(client, logs) {
  const rows = logs.map((entry) => ({
    id: entry.id,
    actor_name: entry.actorName,
    action: entry.action,
    target_type: entry.targetType,
    target_id: entry.targetId,
    details: entry.details || "",
    severity: entry.severity || "info",
    source: entry.source || "server",
    created_at: entry.createdAt
  }));
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const { error } = await client.from(AUDIT_TABLE).upsert(chunk, { onConflict: "id", ignoreDuplicates: true });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("Could not mirror audit logs to sms_admin_audit_logs:", error.message);
      }
      return { ok: false };
    }
  }
  return { ok: true };
}
async function appendAuditLogToSupabase(entry) {
  const client = getSupabaseAdminClient();
  if (!client) return;
  const { error } = await client.from(AUDIT_TABLE).upsert(
    {
      id: entry.id,
      actor_name: entry.actorName,
      action: entry.action,
      target_type: entry.targetType,
      target_id: entry.targetId,
      details: entry.details || "",
      severity: entry.severity || "info",
      source: entry.source || "server",
      created_at: entry.createdAt
    },
    { onConflict: "id", ignoreDuplicates: true }
  );
  if (error && !isMissingTableError(error)) {
    console.warn("Could not append immutable audit log to Supabase:", error.message);
  }
}
var TELEGRAM_DELIVERY_TABLE = "sms_telegram_delivery_logs";
async function claimTelegramDelivery(params) {
  const client = getSupabaseAdminClient();
  if (!client) {
    return { claimed: true, tableAvailable: false };
  }
  const { error } = await client.from(TELEGRAM_DELIVERY_TABLE).insert({
    event_key: params.eventKey,
    shop_id: params.shopId,
    order_id: params.orderId || null,
    telegram_user_id: params.telegramUserId,
    event_type: params.eventType || "new_order",
    status: "queued"
  });
  if (!error) {
    return { claimed: true, tableAvailable: true };
  }
  if (isMissingTableError(error)) {
    return { claimed: true, tableAvailable: false };
  }
  const code = String(error.code || "");
  if (code === "23505") {
    return { claimed: false, tableAvailable: true };
  }
  console.warn("Could not claim Telegram delivery log:", error.message);
  return { claimed: true, tableAvailable: false };
}
async function updateTelegramDeliveryStatus(eventKey, status, errorMessage) {
  const client = getSupabaseAdminClient();
  if (!client) return;
  const { error } = await client.from(TELEGRAM_DELIVERY_TABLE).update({
    status,
    error_message: errorMessage ? errorMessage.slice(0, 500) : null,
    sent_at: status === "sent" ? (/* @__PURE__ */ new Date()).toISOString() : null
  }).eq("event_key", eventKey);
  if (error && !isMissingTableError(error)) {
    console.warn("Could not update Telegram delivery status:", error.message);
  }
}

// server/store.ts
var VALID_ORDER_TRANSITIONS = {
  Pending: ["Confirmed", "Cancelled"],
  Confirmed: ["Processing", "Cancelled"],
  Processing: ["Shipped", "Cancelled"],
  Shipped: ["Delivered", "Refunded"],
  Delivered: ["Refunded"],
  Cancelled: [],
  Refunded: []
};
var SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i;
var SAFE_SVG_DATA_IMAGE_RE = /^data:image\/svg\+xml(;utf8,|;base64,)/i;
var SAFE_ASSET_PATH_RE = /^\/(src\/)?assets\/[a-z0-9/_\-.]+$/i;
var MAX_IMAGE_CHARS = 32e5;
function sanitizeImageValue(raw, options = {}) {
  if (typeof raw !== "string") return void 0;
  const val = raw.trim();
  if (!val) return void 0;
  if (val.length > MAX_IMAGE_CHARS) return void 0;
  if (options.allowAssetPath !== false && SAFE_ASSET_PATH_RE.test(val)) return val;
  if (SAFE_RASTER_DATA_IMAGE_RE.test(val)) return val;
  if (options.allowExistingSvg && SAFE_SVG_DATA_IMAGE_RE.test(val)) return val;
  if (/^https?:\/\//i.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.toString();
      }
    } catch {
      return void 0;
    }
  }
  return void 0;
}
function sanitizeExternalUrl(raw) {
  if (typeof raw !== "string") return void 0;
  const trimmed = raw.trim();
  if (!trimmed) return void 0;
  if (trimmed.startsWith("@")) {
    const cleanHandle = trimmed.slice(1).replace(/[^a-zA-Z0-9_]/g, "");
    return cleanHandle ? `https://t.me/${cleanHandle}` : void 0;
  }
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(normalized);
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.toString();
    }
  } catch {
    return void 0;
  }
  return void 0;
}
function slugify(input) {
  return input.toLowerCase().trim().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}
function hashSecretScrypt(secret, saltHex) {
  const salt = saltHex || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 64);
  return { saltHex: salt, hashHex: derived.toString("hex") };
}
function safeEqualStrings(a, b) {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
function safeEqualHex(aHex, bHex) {
  const bufA = Buffer.from(aHex, "hex");
  const bufB = Buffer.from(bHex, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}
function buildCustomerPaymentMessage(shop, order, paymentUrl) {
  const khrTotal = Math.round(order.total * shop.exchangeRate).toLocaleString("en-US");
  const itemsText = order.items.map(
    (item) => `\u2022 ${item.productName.km || item.productName.en}${item.variantName ? ` (${item.variantName})` : ""} \xD7 ${item.quantity} = $${item.total.toFixed(2)}`
  ).join("\n");
  return [
    `\u{1F6CD}\uFE0F ${shop.name.km} (${shop.name.en})`,
    `\u{1F9FE} Order: ${order.orderNumber}`,
    `\u{1F464} \u179F\u17BD\u179F\u17D2\u178F\u17B8 ${order.customerName}! \u1793\u17C1\u17C7\u1787\u17B6\u1794\u1789\u17D2\u1787\u17B8\u1791\u17C6\u1793\u17B7\u1789 \u1793\u17B7\u1784\u178F\u17C6\u178E\u1797\u17D2\u1787\u17B6\u1794\u17CB\u1791\u17BC\u1791\u17B6\u178F\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u17D6`,
    ``,
    `\u{1F4E6} Item Summary:`,
    itemsText,
    `\u{1F69A} Shipping: $${order.shippingFee.toFixed(2)}`,
    order.discountAmount > 0 ? `\u{1F39F}\uFE0F Discount: -$${order.discountAmount.toFixed(2)}` : "",
    `\u{1F4B0} Total: $${order.total.toFixed(2)} (${khrTotal} \u17DB)`,
    `\u{1F3E6} QR: ${shop.paymentQrBankName} (${shop.paymentQrAccountName})`,
    ``,
    `\u{1F4B3} Direct Payment & Receipt Upload Link:`,
    paymentUrl
  ].filter(Boolean).join("\n");
}
function createInitialState() {
  return {
    version: 1,
    systemSettings: structuredClone(INITIAL_SYSTEM_SETTINGS),
    adminBootstrap: null,
    ownerCredentials: {},
    shopTypes: structuredClone(INITIAL_SHOP_TYPES),
    plans: structuredClone(INITIAL_PLANS),
    profiles: structuredClone(INITIAL_PROFILES),
    shops: structuredClone(INITIAL_SHOPS),
    categories: structuredClone(INITIAL_CATEGORIES),
    products: structuredClone(INITIAL_PRODUCTS),
    stockMovements: structuredClone(INITIAL_STOCK_MOVEMENTS),
    customers: structuredClone(INITIAL_CUSTOMERS),
    shippingMethods: structuredClone(INITIAL_SHIPPING_METHODS),
    deliveryZones: structuredClone(INITIAL_DELIVERY_ZONES),
    coupons: structuredClone(INITIAL_COUPONS),
    banners: structuredClone(INITIAL_BANNERS),
    orders: structuredClone(INITIAL_ORDERS),
    subscriptions: structuredClone(INITIAL_SUBSCRIPTIONS),
    platformPayments: structuredClone(INITIAL_PLATFORM_PAYMENTS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    tickets: structuredClone(INITIAL_TICKETS),
    adminLogs: structuredClone(INITIAL_ADMIN_LOGS)
  };
}
var db = createInitialState();
var supabaseBackendActive = false;
var dbInitialized = false;
var lastSupabaseSyncAt = 0;
var lastSupabaseAttemptAt = 0;
var lastSupabaseError = null;
var activeHydrationPromise = null;
var persistChain = Promise.resolve();
function isSupabaseBackendActive() {
  return supabaseBackendActive;
}
function applyUpgradeDefaults(defaults) {
  if (!db.systemSettings.freeTrialDays) {
    db.systemSettings.freeTrialDays = 14;
  }
  if (!db.systemSettings.platformQrImageUrl) {
    db.systemSettings.platformQrImageUrl = defaults.systemSettings.platformQrImageUrl;
  }
  if (!db.systemSettings.platformQrBankName) {
    db.systemSettings.platformQrBankName = defaults.systemSettings.platformQrBankName;
  }
  if (!db.systemSettings.platformQrAccountName) {
    db.systemSettings.platformQrAccountName = defaults.systemSettings.platformQrAccountName;
  }
}
async function initDatabase() {
  if (activeHydrationPromise) {
    return activeHydrationPromise;
  }
  activeHydrationPromise = (async () => {
    const defaults = createInitialState();
    lastSupabaseAttemptAt = Date.now();
    const result = await hydrateFromSupabase(defaults);
    if (result.connected && result.state) {
      Object.assign(db, result.state);
      supabaseBackendActive = true;
      lastSupabaseError = null;
      lastSupabaseSyncAt = Date.now();
      if (!dbInitialized) {
        console.log("SUPER MINI SHOP connected to Supabase PostgreSQL backend (Supabase-only mode).");
      }
    } else {
      if (!dbInitialized) {
        Object.assign(db, defaults);
      }
      supabaseBackendActive = false;
      lastSupabaseError = result.error || getSupabaseKeyMisconfiguration() || (isSupabaseConfigured() ? "Could not connect to Supabase PostgreSQL." : "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server.");
    }
    applyUpgradeDefaults(defaults);
    dbInitialized = true;
    if (supabaseBackendActive && enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
  })().finally(() => {
    activeHydrationPromise = null;
  });
  return activeHydrationPromise;
}
function getStorageDiagnostics() {
  return {
    storage: "supabase",
    supabaseConfigured: isSupabaseConfigured(),
    supabaseConnected: supabaseBackendActive,
    relationalTablesActive: isRelationalTablesActive(),
    lastSupabaseSyncAt: lastSupabaseSyncAt ? new Date(lastSupabaseSyncAt).toISOString() : null,
    lastError: lastSupabaseError,
    counts: getStateRecordCounts(db)
  };
}
async function syncAllDataToSupabase() {
  await persistChain;
  const result = await forceFullSyncToSupabase(db);
  if (result.ok) {
    supabaseBackendActive = true;
    lastSupabaseError = null;
    lastSupabaseSyncAt = Date.now();
  } else {
    lastSupabaseError = result.error || "Could not sync data to Supabase.";
  }
  return {
    ...result,
    ...getStorageDiagnostics()
  };
}
async function syncDatabaseFromSupabaseIfNeeded(force = false) {
  if (!dbInitialized) {
    await initDatabase();
    return;
  }
  if (!supabaseBackendActive) {
    if (isSupabaseConfigured() && (force || Date.now() - lastSupabaseAttemptAt >= 5e3)) {
      await initDatabase();
    }
    return;
  }
  const staleMs = force ? 0 : 1500;
  if (!force && Date.now() - lastSupabaseSyncAt < staleMs) {
    return;
  }
  await persistChain;
  await initDatabase();
}
function sanitizePublicSystemSettings(settings) {
  return {
    botUsername: settings.botUsername,
    defaultExchangeRate: settings.defaultExchangeRate,
    rateLimitPerMin: settings.rateLimitPerMin,
    freeTrialDays: settings.freeTrialDays || 14,
    platformQrBankName: settings.platformQrBankName || "ABA Bank / Bakong KHQR",
    platformQrAccountName: settings.platformQrAccountName || "SUPER MINI SHOP PLATFORM",
    platformQrAccountNumber: settings.platformQrAccountNumber || "",
    platformQrImageUrl: sanitizeImageValue(settings.platformQrImageUrl, {
      allowAssetPath: true,
      allowExistingSvg: true
    }),
    superAdminTelegramHandle: settings.superAdminTelegramHandle || settings.botUsername
  };
}
function enforceSubscriptionExpiries() {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let changed = false;
  for (const sub of db.subscriptions) {
    const endsMs = new Date(sub.endsAt).getTime();
    if (!Number.isFinite(endsMs)) continue;
    if (endsMs <= nowMs) {
      const shop = db.shops.find((s) => s.id === sub.shopId);
      if (sub.status === "active") {
        sub.status = "expired";
        changed = true;
      }
      if (shop && shop.status === "active") {
        shop.status = "disabled";
        shop.disabledReason = "subscription_expired";
        changed = true;
        const eventKey = `sub_expired:${sub.id}:${sub.endsAt}`;
        if (!db.notifications.some((n) => n.eventKey === eventKey)) {
          db.notifications.unshift({
            id: `notif-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            shopId: shop.id,
            channel: "in_app",
            type: "subscription_expiring",
            title: {
              km: "\u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6\u1794\u17B6\u1793\u1795\u17BB\u178F\u1780\u17C6\u178E\u178F\u17CB \xB7 \u17A0\u17B6\u1784\u178F\u17D2\u179A\u17BC\u179C\u1794\u17B6\u1793\u1794\u17B7\u1791\u178A\u17C4\u1799\u179F\u17D2\u179C\u17D0\u1799\u1794\u17D2\u179A\u179C\u178F\u17D2\u178F\u17B7",
              en: "Subscription Expired \xB7 Shop Auto-Closed"
            },
            message: {
              km: "\u179F\u17BC\u1798\u179F\u17D2\u1780\u17C1\u1793 QR \u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB \u1793\u17B7\u1784\u1795\u17D2\u1791\u17BB\u1780\u17A1\u17BE\u1784\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A\u1793\u17C5\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6 \u178A\u17BE\u1798\u17D2\u1794\u17B8\u1794\u17BE\u1780\u178A\u17C6\u178E\u17BE\u179A\u1780\u17B6\u179A\u17A0\u17B6\u1784\u17A1\u17BE\u1784\u179C\u17B7\u1789\u17D4",
              en: "Scan the platform QR and upload your payment receipt in Subscription to reopen your shop."
            },
            read: false,
            eventKey,
            createdAt: nowIso
          });
        }
        appendAdminAudit({
          actorName: "System Scheduler",
          action: "SHOP_AUTO_CLOSED_EXPIRED",
          targetType: "shop",
          targetId: shop.id,
          details: `Auto-closed shop "${shop.name.en}" (/${shop.slug}) because ${sub.isTrial ? "14-day free trial" : "subscription"} ended at ${sub.endsAt}`,
          severity: "warning"
        });
      }
    }
  }
  return changed;
}
function persistDb(changedKeys) {
  let succeeded = false;
  persistChain = persistChain.then(async () => {
    if (!isSupabaseConfigured()) {
      lastSupabaseError = "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not configured on the server.";
      console.warn("Supabase persist skipped: server Supabase credentials are not configured.");
      succeeded = false;
      return;
    }
    const keysToWrite = supabaseBackendActive ? changedKeys : void 0;
    const ok = await persistStateToSupabase(db, keysToWrite);
    if (ok) {
      supabaseBackendActive = true;
      lastSupabaseError = null;
      lastSupabaseSyncAt = Date.now();
      succeeded = true;
      return;
    }
    lastSupabaseError = "Failed to persist state to Supabase PostgreSQL.";
    console.warn("Supabase persist failed (local storage is disabled).");
    succeeded = false;
  });
  return persistChain.then(() => succeeded);
}
function appendAdminAudit(entry) {
  const log = {
    ...entry,
    id: `srv-log-${crypto.randomUUID()}`,
    source: "server",
    createdAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.adminLogs.unshift(log);
  if (db.adminLogs.length > 2e3) {
    db.adminLogs.length = 2e3;
  }
  if (supabaseBackendActive) {
    persistChain = persistChain.then(async () => {
      await appendAuditLogToSupabase(log);
    });
  }
  void persistDb(["adminLogs"]);
  return log;
}
var SHOP_TYPE_DEFAULT_BANNERS = {
  coffee: "/src/assets/images/shop_banner_coffee_1796879853773.jpg",
  clothing: "/src/assets/images/product_linen_shirt_1796879855323.jpg",
  shoes: "/src/assets/images/product_linen_shirt_1796879855323.jpg",
  cosmetics: "/src/assets/images/product_skincare_serum_1796879852812.jpg",
  grocery: "/src/assets/images/product_matcha_oat_1796879852986.jpg",
  electronics: "/src/assets/images/shop_banner_coffee_1796879853773.jpg",
  jewelry: "/src/assets/images/product_skincare_serum_1796879852812.jpg",
  pharmacy: "/src/assets/images/product_skincare_serum_1796879852812.jpg",
  home_supplies: "/src/assets/images/product_coffee_beans_1796879855640.jpg"
};
function createAutoShopRecord(params) {
  const cleanUserBase = params.profile.username;
  const baseSlug = cleanUserBase.replace(/_/g, "-").replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || `shop-${params.profile.telegramUserId.slice(-4)}`;
  let uniqueSlug = baseSlug;
  let suffix = 2;
  while (db.shops.some((s) => s.slug === uniqueSlug)) {
    uniqueSlug = `${baseSlug}-${suffix++}`;
  }
  const resolvedShopType = db.shopTypes.find((st) => st.slug === params.shopTypeSlug && st.active) || db.shopTypes.find((st) => st.active) || db.shopTypes[0];
  const resolvedSlug = resolvedShopType?.slug || "coffee";
  const shopId = `shop-${Date.now()}`;
  const subId = `sub-${Date.now()}`;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const displayNameEn = `${params.profile.firstName}'s ${resolvedShopType ? resolvedShopType.name.en : "Shop"}`;
  const displayNameKm = `${resolvedShopType ? resolvedShopType.name.km : "\u17A0\u17B6\u1784"} \xB7 ${params.profile.firstName}`;
  const logoLetters = `${params.profile.firstName.slice(0, 1)}${(params.profile.lastName || params.profile.firstName.slice(1)).slice(0, 1)}`.toUpperCase() || "SM";
  const newShop = {
    id: shopId,
    ownerId: params.profile.id,
    shopTypeSlug: resolvedSlug,
    slug: uniqueSlug,
    name: { km: displayNameKm, en: displayNameEn },
    description: resolvedShopType ? {
      km: `${resolvedShopType.description.km} \u2014 \u1780\u17C2\u1794\u17D2\u179A\u17C2\u1796\u17D0\u178F\u17CC\u1798\u17B6\u1793\u17A0\u17B6\u1784 \u1793\u17B7\u1784\u1791\u17C6\u1793\u17B7\u1789\u1793\u17C5\u1795\u17D2\u1791\u17B6\u17C6\u1784 Admin`,
      en: `${resolvedShopType.description.en} \u2014 Customize branding, products, and QR anytime in Shop Admin.`
    } : {
      km: "\u17A0\u17B6\u1784\u17A2\u1793\u17A1\u17B6\u1789\u1794\u1784\u17D2\u1780\u17BE\u178F\u178A\u17C4\u1799\u179F\u17D2\u179C\u17D0\u1799\u1794\u17D2\u179A\u179C\u178F\u17D2\u178F\u17B7 \u2014 \u1780\u17C2\u1794\u17D2\u179A\u17C2\u1796\u17D0\u178F\u17CC\u1798\u17B6\u1793\u1793\u17C5\u1795\u17D2\u1791\u17B6\u17C6\u1784 Admin \u1782\u17D2\u179A\u1794\u17CB\u1796\u17C1\u179B",
      en: "Auto-created Telegram shop \u2014 customize your branding, products, and QR anytime in Shop Admin."
    },
    logoText: logoLetters,
    bannerUrl: SHOP_TYPE_DEFAULT_BANNERS[resolvedSlug] || "/src/assets/images/shop_banner_coffee_1796879853773.jpg",
    defaultLanguage: "km",
    currency: "USD",
    exchangeRate: db.systemSettings.defaultExchangeRate || 4100,
    status: "active",
    phone: params.profile.phone || "012 000 000",
    telegramHandle: `@${params.profile.username}`,
    adminOrderLink: `https://t.me/${params.profile.username}`,
    address: "Phnom Penh, Cambodia",
    paymentQrAccountName: `${params.profile.firstName} ${params.profile.lastName || ""}`.trim().toUpperCase(),
    paymentQrBankName: "ABA / Bakong KHQR",
    paymentQrPayload: `KHQR:${uniqueSlug}:${params.profile.telegramUserId}`,
    paymentQrImageUrl: buildKhqrSvgDataUrl(
      "ABA / Bakong KHQR",
      `${params.profile.firstName} ${params.profile.lastName || ""}`.trim().toUpperCase(),
      logoLetters
    ),
    codEnabled: true,
    adminLinkEnabled: true,
    qrEnabled: true,
    autoSendTelegramOrderSummary: true,
    subscriptionId: subId,
    createdAt: now
  };
  const trialDays = Math.max(1, Number(db.systemSettings.freeTrialDays) || 14);
  const newSub = {
    id: subId,
    shopId,
    planId: "plan-free",
    status: "active",
    isTrial: true,
    startsAt: now,
    endsAt: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1e3).toISOString()
  };
  db.shops.push(newShop);
  db.subscriptions.push(newSub);
  db.shippingMethods.push(
    {
      id: `ship-pickup-${shopId}`,
      shopId,
      type: "pickup",
      name: { km: "\u1798\u1780\u1791\u1791\u17BD\u179B\u1793\u17C5\u17A0\u17B6\u1784\u1795\u17D2\u1791\u17B6\u179B\u17CB", en: "In-Store Pickup" },
      baseFee: 0,
      notes: "Pickup at shop counter",
      active: true
    },
    {
      id: `ship-local-${shopId}`,
      shopId,
      type: "local_delivery",
      name: { km: "\u178A\u17B9\u1780\u1787\u1789\u17D2\u1787\u17BC\u1793\u1780\u17D2\u1793\u17BB\u1784\u1780\u17D2\u179A\u17BB\u1784", en: "Local Delivery" },
      baseFee: 1.5,
      notes: "Same-day local rider",
      active: true
    }
  );
  db.categories.push({
    id: `cat-auto-${shopId}`,
    shopId,
    name: resolvedShopType ? { km: resolvedShopType.name.km, en: resolvedShopType.name.en } : { km: "\u1791\u17C6\u1793\u17B7\u1789\u1791\u17BC\u1791\u17C5", en: "General Items" },
    sortOrder: 1,
    active: true
  });
  return { shop: newShop, subscription: newSub };
}

// server/apiApp.ts
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
}
function cleanServerEnv(raw) {
  let val = (raw || "").replace(/[\r\n]+/g, "").trim();
  if (val.length >= 2 && (val.startsWith('"') && val.endsWith('"') || val.startsWith("'") && val.endsWith("'"))) {
    val = val.slice(1, -1).trim();
  }
  return val;
}
var IS_VERCEL = process.env.VERCEL === "1";
var ADMIN_TOKEN_TTL_MS = 1e3 * 60 * 60 * 4;
var OWNER_TOKEN_TTL_MS = 1e3 * 60 * 60 * 24;
var ADMIN_COOKIE_MAX_AGE_SEC = 60 * 60 * 4;
var OWNER_COOKIE_MAX_AGE_SEC = 60 * 60 * 24;
var OWNER_SESSION_COOKIE = "sms_owner_session";
var ADMIN_SESSION_COOKIE = "sms_admin_session";
var AUTH_RATE_WINDOW_MS = 1e3 * 60 * 5;
var MAX_AUTH_FAILURES = 5;
function resolveSessionSigningKey() {
  const explicit = process.env.SESSION_SIGNING_SECRET?.trim();
  if (explicit) return explicit;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) {
    return crypto2.createHmac("sha256", "sms-session-key-v1").update(serviceKey).digest("hex");
  }
  return crypto2.randomBytes(32).toString("hex");
}
var SESSION_SIGNING_KEY = resolveSessionSigningKey();
var revokedTokenIds = /* @__PURE__ */ new Map();
var failedAttemptTracker = /* @__PURE__ */ new Map();
var trackingAttemptTracker = /* @__PURE__ */ new Map();
function revokeTokenId(jti, expMs) {
  if (!jti) return;
  const now = Date.now();
  for (const [key, exp] of revokedTokenIds.entries()) {
    if (exp <= now) revokedTokenIds.delete(key);
  }
  revokedTokenIds.set(jti, expMs && expMs > now ? expMs : now + OWNER_TOKEN_TTL_MS);
}
function appendSetCookie(res, cookieLine) {
  const existing = res.getHeader("Set-Cookie");
  if (!existing) {
    res.setHeader("Set-Cookie", cookieLine);
  } else if (Array.isArray(existing)) {
    res.setHeader("Set-Cookie", [...existing, cookieLine]);
  } else {
    res.setHeader("Set-Cookie", [String(existing), cookieLine]);
  }
}
function setSessionCookie(res, name, token, maxAgeSec) {
  const line = `${name}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`;
  appendSetCookie(res, line);
}
function clearSessionCookie(res, name) {
  const line = `${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=None; Partitioned`;
  appendSetCookie(res, line);
}
function parseRequestCookies(req) {
  const raw = req.headers.cookie;
  if (!raw || typeof raw !== "string") return {};
  const cookies = {};
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}
function getEnvBootstrapKey() {
  return (process.env.ADMIN_BOOTSTRAP_KEY || "").trim();
}
function getClientIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.trim()) {
    return fwd.split(",")[0].trim();
  }
  return req.ip || "unknown";
}
function isAuthRateLimited(ip) {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  failedAttemptTracker.set(ip, recent);
  return recent.length >= MAX_AUTH_FAILURES;
}
function recordAuthFailure(ip) {
  const now = Date.now();
  const recent = (failedAttemptTracker.get(ip) || []).filter((ts) => now - ts < AUTH_RATE_WINDOW_MS);
  recent.push(now);
  failedAttemptTracker.set(ip, recent);
}
function clearAuthFailures(ip) {
  failedAttemptTracker.delete(ip);
}
function isPublicTrackRateLimited(ip) {
  const now = Date.now();
  const limit = Math.max(5, Math.min(120, db.systemSettings.rateLimitPerMin || 20));
  const recent = (trackingAttemptTracker.get(ip) || []).filter((ts) => now - ts < 6e4);
  if (recent.length >= limit) {
    trackingAttemptTracker.set(ip, recent);
    return true;
  }
  recent.push(now);
  trackingAttemptTracker.set(ip, recent);
  return false;
}
function signSessionToken(payload) {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", SESSION_SIGNING_KEY).update(body).digest("base64url");
  return `${body}.${sig}`;
}
function verifySessionToken(token, expectedRole) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", SESSION_SIGNING_KEY).update(body).digest("base64url");
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (decoded.role !== expectedRole || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    if (revokedTokenIds.has(decoded.jti)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}
function extractBearer(req) {
  const auth = req.headers.authorization || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}
function extractAuthCandidate(req, role) {
  const cookieName = role === "super_admin" ? ADMIN_SESSION_COOKIE : OWNER_SESSION_COOKIE;
  const bearer = extractBearer(req);
  if (bearer) {
    return { token: bearer, viaCookie: false, cookieName };
  }
  const cookies = parseRequestCookies(req);
  const cookieToken = cookies[cookieName];
  if (cookieToken && cookieToken.trim()) {
    return { token: cookieToken.trim(), viaCookie: true, cookieName };
  }
  return { token: null, viaCookie: false, cookieName };
}
function isTrustedCookieMutationRequest(req) {
  const method = req.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  const rawHost = typeof req.headers["x-forwarded-host"] === "string" && req.headers["x-forwarded-host"].split(",")[0].trim() || req.headers.host || "";
  const originHeader = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (originHeader) {
    if (!rawHost) return false;
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === rawHost.toLowerCase();
    } catch {
      return false;
    }
  }
  const xRequestedWith = req.headers["x-requested-with"];
  if (typeof xRequestedWith === "string" && xRequestedWith.trim().length > 0) {
    return true;
  }
  const refererHeader = typeof req.headers.referer === "string" ? req.headers.referer.trim() : "";
  if (refererHeader && rawHost) {
    try {
      const refHost = new URL(refererHeader).host.toLowerCase();
      return refHost === rawHost.toLowerCase();
    } catch {
      return false;
    }
  }
  return false;
}
function requireSuperAdminBearer(req, res, next) {
  const { token, viaCookie, cookieName } = extractAuthCandidate(req, "super_admin");
  if (!token) {
    res.status(401).json({ error: "Super Admin verification required." });
    return;
  }
  if (viaCookie && !isTrustedCookieMutationRequest(req)) {
    res.status(403).json({ error: "Invalid request origin for cookie-authenticated mutation." });
    return;
  }
  const verified = verifySessionToken(token, "super_admin");
  if (!verified) {
    if (viaCookie) clearSessionCookie(res, cookieName);
    res.status(403).json({ error: "Invalid or expired Super Admin session." });
    return;
  }
  req.adminSession = verified;
  next();
}
function requireShopOwnerBearer(req, res, next) {
  const { token, viaCookie, cookieName } = extractAuthCandidate(req, "shop_owner");
  if (!token) {
    res.status(401).json({ error: "Shop Owner authentication required." });
    return;
  }
  if (viaCookie && !isTrustedCookieMutationRequest(req)) {
    res.status(403).json({ error: "Invalid request origin for cookie-authenticated mutation." });
    return;
  }
  const verified = verifySessionToken(token, "shop_owner");
  if (!verified || !verified.shopId) {
    if (viaCookie) clearSessionCookie(res, cookieName);
    res.status(403).json({ error: "Invalid or expired Shop Owner session." });
    return;
  }
  req.ownerSession = verified;
  next();
}
function verifyTelegramWebAppInitData(initData, botToken) {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get("hash");
    if (!hash) return { ok: false, error: "Missing Telegram WebApp hash." };
    const authDate = Number(params.get("auth_date") || 0);
    if (!authDate || Math.abs(Date.now() / 1e3 - authDate) > 86400) {
      return { ok: false, error: "Telegram WebApp authentication expired." };
    }
    const entries = [];
    for (const [k, v] of params.entries()) {
      if (k !== "hash") entries.push(`${k}=${v}`);
    }
    entries.sort();
    const dataCheckString = entries.join("\n");
    const secretKey = crypto2.createHmac("sha256", "WebAppData").update(botToken).digest();
    const computedHash = crypto2.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");
    if (!safeEqualHex(computedHash, hash)) {
      return { ok: false, error: "Invalid Telegram WebApp signature." };
    }
    const userRaw = params.get("user");
    if (!userRaw) return { ok: false, error: "Missing Telegram user payload." };
    const userObj = JSON.parse(userRaw);
    if (!userObj.id) return { ok: false, error: "Missing Telegram user ID." };
    return {
      ok: true,
      user: {
        id: String(userObj.id),
        username: userObj.username,
        firstName: userObj.first_name || "Merchant",
        lastName: userObj.last_name
      }
    };
  } catch {
    return { ok: false, error: "Malformed Telegram WebApp initData." };
  }
}
function sanitizePublicShop(shop) {
  return {
    ...shop,
    bannerUrl: sanitizeImageValue(shop.bannerUrl, { allowAssetPath: true, allowExistingSvg: true }),
    paymentQrImageUrl: sanitizeImageValue(shop.paymentQrImageUrl, {
      allowAssetPath: true,
      allowExistingSvg: true
    }),
    adminOrderLink: sanitizeExternalUrl(shop.adminOrderLink)
  };
}
function generateRecoveryPasscode() {
  const bytes = crypto2.randomBytes(6).toString("hex").toUpperCase();
  return `SMS-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}-${bytes.slice(8, 12)}`;
}
function isValidTelegramChatId(value) {
  return typeof value === "string" && /^-?\d{5,20}$/.test(value.trim());
}
function resolvePublicAppOrigin(req) {
  const configured = (process.env.VITE_APP_URL || "").trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
    }
  }
  return `${req.protocol}://${req.get("host") || "localhost:3000"}`;
}
function sanitizeTelegramTextLine(raw, maxLen = 140) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}
async function fetchTelegramApi(url, init) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(4500)
      });
    } catch (err) {
      lastErr = err;
      if (attempt === 0) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }
  throw lastErr;
}
async function callTelegramBotMethod(botToken, method, payload) {
  try {
    const res = await fetchTelegramApi(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/${method}`,
      payload ? {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      } : { method: "GET" }
    );
    const parsed = await res.json().catch(() => null);
    if (!res.ok || !parsed?.ok) {
      return {
        ok: false,
        description: parsed?.description,
        error: parsed?.description || `Telegram API HTTP ${res.status}`
      };
    }
    return { ok: true, result: parsed.result };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Unknown error";
    const causeCode = err && typeof err === "object" && "cause" in err && err.cause && typeof err.cause === "object" ? String(err.cause.code || "") : "";
    return {
      ok: false,
      error: /fetch failed/i.test(rawMsg) ? `Cannot reach api.telegram.org${causeCode ? ` (${causeCode})` : ""}. Check network/DNS or outbound HTTPS.` : rawMsg
    };
  }
}
async function sendTelegramBotAlertDetailed(params) {
  const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
  const chatId = params.chatId.trim();
  if (!botToken) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN is not configured." };
  }
  if (!isValidTelegramChatId(chatId)) {
    return { ok: false, error: "Invalid Telegram chat ID." };
  }
  try {
    const imgMatch = params.photoDataUrl?.match(/^data:image\/(png|jpeg|jpg|webp);base64,([a-z0-9+/=\s]+)$/i);
    if (imgMatch) {
      const ext = imgMatch[1].toLowerCase() === "jpeg" ? "jpg" : imgMatch[1].toLowerCase();
      const mime = `image/${ext === "jpg" ? "jpeg" : ext}`;
      const buffer = Buffer.from(imgMatch[2].replace(/\s+/g, ""), "base64");
      const form = new FormData();
      form.append("chat_id", chatId);
      form.append("caption", params.text.slice(0, 1e3));
      form.append("photo", new Blob([buffer], { type: mime }), `receipt.${ext}`);
      if (params.replyMarkup) {
        form.append("reply_markup", JSON.stringify(params.replyMarkup));
      }
      const photoRes = await fetchTelegramApi(
        `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendPhoto`,
        {
          method: "POST",
          body: form
        }
      );
      if (photoRes.ok) {
        return { ok: true };
      }
    }
    const payload = {
      chat_id: chatId,
      text: params.text.slice(0, 4e3),
      disable_web_page_preview: true
    };
    if (params.replyMarkup) {
      payload.reply_markup = params.replyMarkup;
    }
    const msgRes = await fetchTelegramApi(
      `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }
    );
    if (!msgRes.ok) {
      const bodyText = await msgRes.text().catch(() => "");
      return { ok: false, error: `Telegram API HTTP ${msgRes.status}${bodyText ? `: ${bodyText.slice(0, 120)}` : ""}` };
    }
    return { ok: true };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "Unknown error";
    const causeCode = err && typeof err === "object" && "cause" in err && err.cause && typeof err.cause === "object" ? String(err.cause.code || "") : "";
    const msg = /fetch failed/i.test(rawMsg) ? `Cannot reach api.telegram.org${causeCode ? ` (${causeCode})` : ""}. Check network/DNS or server outbound HTTPS.` : rawMsg;
    console.warn("Telegram Bot notification failed:", msg);
    return { ok: false, error: msg };
  }
}
async function sendTelegramBotAlert(params) {
  const result = await sendTelegramBotAlertDetailed(params);
  return result.ok;
}
function buildOwnerOrderTelegramMessage(params) {
  const { shop, order, ownerAdminUrl, isReceiptUpload } = params;
  const khrTotal = Math.round(order.total * (shop.exchangeRate || 4100)).toLocaleString("en-US");
  const maxItems = 15;
  const itemLines = order.items.slice(0, maxItems).map((item) => {
    const name = sanitizeTelegramTextLine(item.productName.km || item.productName.en, 80);
    const variant = item.variantName ? ` (${sanitizeTelegramTextLine(item.variantName, 40)})` : "";
    return `\u2022 ${name}${variant} \xD7 ${item.quantity} = $${item.total.toFixed(2)}`;
  });
  if (order.items.length > maxItems) {
    itemLines.push(`\u2022 ... +${order.items.length - maxItems} more item(s)`);
  }
  const methodLabel = order.paymentMethod === "qr" ? "KHQR / Bank QR" : order.paymentMethod === "admin_link" ? "Telegram Admin Link" : "Cash on Delivery (COD)";
  const cleanCustomer = sanitizeTelegramTextLine(order.customerName, 100);
  const cleanPhone = sanitizeTelegramTextLine(order.customerPhone, 40);
  const cleanTg = sanitizeTelegramTextLine(order.customerTelegram, 60);
  const cleanAddress = sanitizeTelegramTextLine(
    [order.deliveryAddress, order.district, order.province].filter(Boolean).join(", "),
    220
  );
  const cleanNotes = sanitizeTelegramTextLine(order.notes, 180);
  const text = [
    isReceiptUpload ? `\u{1F9FE} \u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A QR \u1790\u17D2\u1798\u17B8 \xB7 New QR Receipt` : `\u{1F6D2} \u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u1790\u17D2\u1798\u17B8 \xB7 New Customer Order`,
    `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`,
    `\u{1F3EA} ${sanitizeTelegramTextLine(shop.name.km, 80)} (${sanitizeTelegramTextLine(shop.name.en, 80)})`,
    `\u{1F4E6} Order: ${order.orderNumber}`,
    `\u{1F464} Customer: ${cleanCustomer}`,
    `\u{1F4DE} Phone: ${cleanPhone}`,
    cleanTg ? `\u{1F4AC} Telegram: ${cleanTg}` : "",
    `\u{1F4CD} Address: ${cleanAddress}`,
    ``,
    `\u{1F6CD}\uFE0F Items:`,
    ...itemLines,
    `\u{1F69A} Shipping (${sanitizeTelegramTextLine(order.shippingMethodName, 60)}): $${order.shippingFee.toFixed(2)}`,
    order.discountAmount > 0 ? `\u{1F39F}\uFE0F Discount: -$${order.discountAmount.toFixed(2)}` : "",
    `\u{1F4B0} Total: $${order.total.toFixed(2)} (${khrTotal} \u17DB)`,
    `\u{1F4B3} Payment: ${methodLabel} \xB7 ${order.paymentStatus}`,
    cleanNotes ? `\u{1F4DD} Note: ${cleanNotes}` : "",
    `\u{1F449} Manage Orders: ${ownerAdminUrl}`
  ].filter(Boolean).join("\n");
  const replyMarkup = ownerAdminUrl.startsWith("https://") ? {
    inline_keyboard: [
      [{ text: "\u{1F4E6} Open Shop Admin / \u1794\u17BE\u1780\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784", url: ownerAdminUrl }]
    ]
  } : void 0;
  return { text, replyMarkup };
}
async function prepareOwnerOrderTelegramClaim(params) {
  const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
  if (!botToken || params.shop.autoSendTelegramOrderSummary === false) {
    return null;
  }
  const ownerProfile = db.profiles.find((p) => p.id === params.shop.ownerId);
  const chatId = ownerProfile?.telegramUserId?.trim();
  if (!isValidTelegramChatId(chatId)) {
    return null;
  }
  const claim = await claimTelegramDelivery({
    eventKey: params.eventKey,
    shopId: params.shop.id,
    orderId: params.orderId,
    telegramUserId: chatId,
    eventType: params.eventType
  });
  if (!claim.claimed) {
    return null;
  }
  return { chatId };
}
async function dispatchOwnerOrderTelegramNotification(params) {
  const origin = resolvePublicAppOrigin(params.req);
  const ownerAdminUrl = `${origin}/#/owner`;
  const { text, replyMarkup } = buildOwnerOrderTelegramMessage({
    shop: params.shop,
    order: params.order,
    ownerAdminUrl,
    isReceiptUpload: params.isReceiptUpload
  });
  const result = await sendTelegramBotAlertDetailed({
    chatId: params.chatId,
    text,
    photoDataUrl: params.order.receiptImageData,
    replyMarkup
  });
  await updateTelegramDeliveryStatus(
    params.eventKey,
    result.ok ? "sent" : "failed",
    result.error
  );
  return result.ok;
}
function createApiApp() {
  const app2 = express();
  app2.set("trust proxy", 1);
  app2.disable("x-powered-by");
  const jsonParser = express.json({ limit: IS_VERCEL ? "4.5mb" : "6mb" });
  app2.use((req, res, next) => {
    if (req.body !== void 0 && req.body !== null && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });
  app2.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  const ALLOW_WRITE_WITHOUT_SUPABASE = /* @__PURE__ */ new Set([
    "/public/coupons/validate",
    "/public/orders/track",
    "/telegram/webhook",
    "/owner/auth/login",
    "/owner/auth/logout",
    "/admin/bootstrap/claim",
    "/admin/auth/verify",
    "/admin/auth/logout",
    "/admin/storage/sync-supabase"
  ]);
  app2.use("/api", async (req, res, next) => {
    res.setHeader("Cache-Control", "no-store, max-age=0");
    try {
      const isWrite = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
      await syncDatabaseFromSupabaseIfNeeded(isWrite);
      if (isWrite && !ALLOW_WRITE_WITHOUT_SUPABASE.has(req.path) && !isSupabaseBackendActive()) {
        const diag = getStorageDiagnostics();
        res.status(503).json({
          error: diag.supabaseConfigured ? diag.lastError || "Supabase PostgreSQL tables are not ready. Run migrations 006_app_backend_store.sql and 007_relational_sync_tables.sql in Supabase SQL Editor." : "Supabase database is required (local storage is disabled). Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY on the server."
        });
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  });
  app2.get("/api/health", (_req, res) => {
    const diag = getStorageDiagnostics();
    res.json({
      ok: true,
      storage: "supabase",
      supabaseConfigured: diag.supabaseConfigured,
      supabaseConnected: diag.supabaseConnected,
      relationalTablesActive: diag.relationalTablesActive,
      runtime: IS_VERCEL ? "vercel" : "node"
    });
  });
  app2.get("/api/auth/session", (req, res) => {
    const ownerCand = extractAuthCandidate(req, "shop_owner");
    const ownerSession = ownerCand.token ? verifySessionToken(ownerCand.token, "shop_owner") : null;
    const ownerProfile = ownerSession ? db.profiles.find((p) => p.id === ownerSession.sub) : void 0;
    const ownerShop = ownerSession && ownerProfile ? db.shops.find((s) => s.id === ownerSession.shopId && s.ownerId === ownerProfile.id) : void 0;
    if (ownerCand.viaCookie && (!ownerSession || !ownerProfile || !ownerShop)) {
      clearSessionCookie(res, OWNER_SESSION_COOKIE);
    }
    const adminCand = extractAuthCandidate(req, "super_admin");
    const adminSession = adminCand.token ? verifySessionToken(adminCand.token, "super_admin") : null;
    if (adminCand.viaCookie && !adminSession) {
      clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    }
    res.json({
      ok: true,
      owner: ownerSession && ownerProfile && ownerShop ? {
        authenticated: true,
        expiresAt: new Date(ownerSession.exp).toISOString(),
        shopId: ownerShop.id,
        shopSlug: ownerShop.slug
      } : { authenticated: false },
      admin: adminSession ? {
        authenticated: true,
        expiresAt: new Date(adminSession.exp).toISOString(),
        actorName: adminSession.actorName
      } : { authenticated: false }
    });
  });
  app2.get("/api/public/shops/:slug/status", async (req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const shop = db.shops.find((s) => s.slug.toLowerCase() === slug);
    if (!shop) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      status: shop.status,
      disabledReason: shop.disabledReason || null,
      name: shop.name
    });
  });
  app2.get("/api/public/bootstrap", async (_req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
    const activeShops = db.shops.filter((s) => s.status === "active").map(sanitizePublicShop);
    const activeShopIds = new Set(activeShops.map((s) => s.id));
    res.json({
      shopTypes: db.shopTypes.filter((st) => st.active),
      plans: db.plans.filter((pl) => pl.active),
      shops: activeShops,
      categories: db.categories.filter((c) => c.active && activeShopIds.has(c.shopId)),
      products: db.products.filter((p) => p.status === "active" && activeShopIds.has(p.shopId)),
      shippingMethods: db.shippingMethods.filter((m) => m.active && activeShopIds.has(m.shopId)),
      deliveryZones: db.deliveryZones.filter((z) => z.active && activeShopIds.has(z.shopId)),
      banners: db.banners.filter((b) => b.active && activeShopIds.has(b.shopId)),
      systemSettings: sanitizePublicSystemSettings(db.systemSettings)
    });
  });
  app2.post("/api/public/coupons/validate", (req, res) => {
    const shopId = typeof req.body?.shopId === "string" ? req.body.shopId.trim() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
    const subtotal = Number(req.body?.subtotal || 0);
    if (!shopId || !code) {
      res.status(400).json({ valid: false, discountAmount: 0, error: "Shop ID and coupon code are required." });
      return;
    }
    const coupon = db.coupons.find((c) => c.shopId === shopId && c.code === code && c.active);
    if (!coupon) {
      res.json({ valid: false, discountAmount: 0, error: `Coupon "${code}" is invalid or inactive.` });
      return;
    }
    if (coupon.usedCount >= coupon.maxUses) {
      res.json({ valid: false, discountAmount: 0, error: `Coupon "${code}" usage limit reached.` });
      return;
    }
    if (new Date(coupon.expiresAt).getTime() < Date.now()) {
      res.json({ valid: false, discountAmount: 0, error: `Coupon "${code}" has expired.` });
      return;
    }
    if (subtotal < coupon.minOrderAmount) {
      res.json({
        valid: false,
        discountAmount: 0,
        error: `Minimum order for "${code}" is $${coupon.minOrderAmount.toFixed(2)}.`
      });
      return;
    }
    const discountAmount = coupon.discountType === "percentage" ? Number((subtotal * coupon.discountValue / 100).toFixed(2)) : Math.min(subtotal, coupon.discountValue);
    res.json({ valid: true, discountAmount, code: coupon.code });
  });
  app2.post("/api/public/orders", async (req, res) => {
    const body = req.body || {};
    const shopId = typeof body.shopId === "string" ? body.shopId.trim() : "";
    const idempotencyKey = typeof body.idempotencyKey === "string" ? body.idempotencyKey.trim().slice(0, 120) : "";
    const customerName = typeof body.customerName === "string" ? body.customerName.trim().slice(0, 120) : "";
    const customerPhone = typeof body.customerPhone === "string" ? body.customerPhone.trim().slice(0, 40) : "";
    const customerTelegram = typeof body.customerTelegram === "string" ? body.customerTelegram.trim().slice(0, 80) : void 0;
    const deliveryAddress = typeof body.deliveryAddress === "string" ? body.deliveryAddress.trim().slice(0, 300) : "";
    const province = typeof body.province === "string" ? body.province.trim().slice(0, 80) : "";
    const district = typeof body.district === "string" ? body.district.trim().slice(0, 80) : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 300) : void 0;
    const shippingMethodId = typeof body.shippingMethodId === "string" ? body.shippingMethodId.trim() : "";
    const couponCode = typeof body.couponCode === "string" ? body.couponCode.trim().toUpperCase() : "";
    const paymentMethod = body.paymentMethod === "cod" || body.paymentMethod === "admin_link" || body.paymentMethod === "qr" ? body.paymentMethod : null;
    const rawItems = Array.isArray(body.items) ? body.items : [];
    if (!shopId || !idempotencyKey || !customerName || !customerPhone || !deliveryAddress || !paymentMethod) {
      res.status(400).json({ error: "Missing required order fields." });
      return;
    }
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({ error: "Order must contain between 1 and 50 line items." });
      return;
    }
    const existingOrder = db.orders.find((o) => o.idempotencyKey === idempotencyKey);
    if (existingOrder) {
      res.json({ ok: true, order: existingOrder });
      return;
    }
    if (enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
    const shop = db.shops.find((s) => s.id === shopId && s.status === "active");
    if (!shop) {
      res.status(404).json({ error: "This shop is currently closed or unavailable." });
      return;
    }
    if (paymentMethod === "cod" && !shop.codEnabled) {
      res.status(400).json({ error: "Direct/COD payment is disabled for this shop." });
      return;
    }
    if (paymentMethod === "admin_link" && shop.adminLinkEnabled === false) {
      res.status(400).json({ error: "Send Link to Admin is disabled for this shop." });
      return;
    }
    if (paymentMethod === "qr" && !shop.qrEnabled) {
      res.status(400).json({ error: "QR payment is disabled for this shop." });
      return;
    }
    const receiptImageData = body.receiptImageData ? sanitizeImageValue(body.receiptImageData, { allowAssetPath: false, allowExistingSvg: false }) : void 0;
    if (body.receiptImageData && !receiptImageData) {
      res.status(400).json({ error: "Receipt must be a valid PNG, JPG, or WebP image (max 2MB)." });
      return;
    }
    const orderItems = [];
    const deductions = [];
    let subtotal = 0;
    for (const raw of rawItems) {
      const productId = typeof raw?.productId === "string" ? raw.productId.trim() : "";
      const variantId = typeof raw?.variantId === "string" ? raw.variantId.trim() : void 0;
      const quantity = Number.isInteger(raw?.quantity) ? Number(raw.quantity) : 0;
      if (!productId || quantity < 1 || quantity > 999) {
        res.status(400).json({ error: "Invalid order item quantity." });
        return;
      }
      const serverProduct = db.products.find(
        (p) => p.id === productId && p.shopId === shop.id && p.status === "active"
      );
      if (!serverProduct) {
        res.status(400).json({ error: "One or more products are no longer available." });
        return;
      }
      const serverVariant = variantId ? serverProduct.variants.find((v) => v.id === variantId) : void 0;
      if (variantId && !serverVariant) {
        res.status(400).json({ error: `Variant for ${serverProduct.name.en} was not found.` });
        return;
      }
      const availableStock = serverVariant ? serverVariant.stock : serverProduct.stock;
      if (quantity > availableStock) {
        res.status(409).json({
          error: `Insufficient stock for ${serverProduct.name.en} (only ${availableStock} left).`
        });
        return;
      }
      const unitPrice = serverVariant ? serverVariant.price : serverProduct.salePrice ?? serverProduct.regularPrice;
      const lineTotal = Number((unitPrice * quantity).toFixed(2));
      subtotal += lineTotal;
      orderItems.push({
        id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: serverProduct.id,
        variantId: serverVariant?.id,
        productName: serverProduct.name,
        variantName: serverVariant?.name,
        sku: serverVariant?.sku || serverProduct.sku,
        unitPrice,
        quantity,
        discount: 0,
        total: lineTotal
      });
      deductions.push({ productId: serverProduct.id, variantId: serverVariant?.id, quantity });
    }
    const shipMethod = db.shippingMethods.find(
      (m) => m.id === shippingMethodId && m.shopId === shop.id && m.active
    );
    const zoneMatch = db.deliveryZones.find(
      (z) => z.shopId === shop.id && z.district === district && z.active
    );
    const shippingFee = shipMethod?.type === "pickup" ? 0 : zoneMatch?.fee ?? shipMethod?.baseFee ?? 0;
    let discountAmount = 0;
    let appliedCoupon;
    if (couponCode) {
      appliedCoupon = db.coupons.find(
        (c) => c.shopId === shop.id && c.code === couponCode && c.active
      );
      if (!appliedCoupon) {
        res.status(400).json({ error: `Coupon "${couponCode}" is invalid or inactive.` });
        return;
      }
      if (appliedCoupon.usedCount >= appliedCoupon.maxUses) {
        res.status(400).json({ error: `Coupon "${couponCode}" usage limit reached.` });
        return;
      }
      if (new Date(appliedCoupon.expiresAt).getTime() < Date.now()) {
        res.status(400).json({ error: `Coupon "${couponCode}" has expired.` });
        return;
      }
      if (subtotal < appliedCoupon.minOrderAmount) {
        res.status(400).json({
          error: `Minimum order for "${couponCode}" is $${appliedCoupon.minOrderAmount.toFixed(2)}.`
        });
        return;
      }
      discountAmount = appliedCoupon.discountType === "percentage" ? Number((subtotal * appliedCoupon.discountValue / 100).toFixed(2)) : Math.min(subtotal, appliedCoupon.discountValue);
    }
    const total = Number(Math.max(0, subtotal + shippingFee - discountAmount).toFixed(2));
    const prefix = (shop.logoText || "ORD").toUpperCase();
    const orderNumber = `${prefix}-${(/* @__PURE__ */ new Date()).getFullYear()}-${crypto2.randomInt(1e3, 9999)}`;
    const trackingToken = `TRK-${crypto2.randomBytes(3).toString("hex").toUpperCase()}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    for (const d of deductions) {
      const prod = db.products.find((p) => p.id === d.productId);
      if (!prod) continue;
      if (d.variantId) {
        prod.variants = prod.variants.map(
          (v) => v.id === d.variantId ? { ...v, stock: v.stock - d.quantity } : v
        );
        prod.stock = prod.variants.reduce((sum, v) => sum + v.stock, 0);
      } else {
        prod.stock = prod.stock - d.quantity;
      }
      prod.updatedAt = now;
      const movement = {
        id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        shopId: shop.id,
        productId: prod.id,
        productName: prod.name.en,
        variantId: d.variantId,
        variantName: prod.variants.find((v) => v.id === d.variantId)?.name,
        movementType: "order_deduction",
        quantity: -d.quantity,
        reference: orderNumber,
        createdBy: "Guest Checkout",
        createdAt: now
      };
      db.stockMovements.unshift(movement);
    }
    if (appliedCoupon) {
      appliedCoupon.usedCount += 1;
    }
    const paymentStatus = paymentMethod === "qr" && receiptImageData ? "Pending Verification" : "Unpaid";
    const newOrder = {
      id: `ord-${Date.now()}-${crypto2.randomBytes(2).toString("hex")}`,
      shopId: shop.id,
      orderNumber,
      trackingToken,
      customerName,
      customerPhone,
      customerTelegram: customerTelegram || void 0,
      deliveryAddress,
      province: province || "Phnom Penh",
      district: district || "Phnom Penh",
      notes,
      shippingMethodId: shipMethod?.id || shippingMethodId,
      shippingMethodName: shipMethod?.name.en || "Delivery",
      couponCode: appliedCoupon?.code,
      subtotal: Number(subtotal.toFixed(2)),
      shippingFee,
      discountAmount,
      total,
      status: "Pending",
      paymentMethod,
      paymentStatus,
      receiptImageData,
      receiptUploadedAt: receiptImageData ? now : void 0,
      idempotencyKey,
      items: orderItems,
      history: [
        {
          id: `h-${Date.now()}`,
          fromStatus: "Created",
          toStatus: "Pending",
          changedBy: "Guest Checkout",
          note: paymentMethod === "qr" ? receiptImageData ? "Order placed with QR receipt pending owner verification" : "Order placed with QR payment awaiting receipt upload" : paymentMethod === "admin_link" ? "Order created with shareable items link for Admin confirmation" : "Direct purchase (COD) order placed (Unpaid)",
          createdAt: now
        }
      ],
      createdAt: now,
      updatedAt: now
    };
    db.orders.unshift(newOrder);
    const existingCust = db.customers.find(
      (c) => c.shopId === shop.id && c.phone === customerPhone
    );
    if (existingCust) {
      existingCust.ordersCount += 1;
      existingCust.totalSpent = Number((existingCust.totalSpent + total).toFixed(2));
      existingCust.lastOrderAt = now;
    } else {
      db.customers.unshift({
        id: `cust-${Date.now()}`,
        shopId: shop.id,
        name: customerName,
        phone: customerPhone,
        province: province || "Phnom Penh",
        district: district || "Phnom Penh",
        address: deliveryAddress,
        ordersCount: 1,
        totalSpent: total,
        lastOrderAt: now
      });
    }
    const originHeader = `${req.protocol}://${req.get("host") || "localhost:3000"}`;
    const paymentLinkUrl = `${originHeader}/#/shop/${encodeURIComponent(shop.slug)}/order/${encodeURIComponent(newOrder.orderNumber)}?token=${encodeURIComponent(newOrder.trackingToken)}&pay=1`;
    const telegramMessage = buildCustomerPaymentMessage(shop, newOrder, paymentLinkUrl);
    const cleanCustomerTg = (customerTelegram || "").trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "").replace(/[^a-zA-Z0-9_]/g, "");
    const telegramHref = cleanCustomerTg ? `https://t.me/${encodeURIComponent(cleanCustomerTg)}?text=${encodeURIComponent(telegramMessage)}` : `https://t.me/share/url?url=${encodeURIComponent(paymentLinkUrl)}&text=${encodeURIComponent(telegramMessage)}`;
    db.notifications.unshift({
      id: `notif-${Date.now()}`,
      shopId: shop.id,
      channel: "in_app",
      type: receiptImageData ? "receipt_uploaded" : "new_order",
      title: {
        km: receiptImageData ? `\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A\u1790\u17D2\u1798\u17B8 \xB7 ${orderNumber}` : `\u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u1790\u17D2\u1798\u17B8 \xB7 ${orderNumber}`,
        en: receiptImageData ? `New QR Receipt \xB7 ${orderNumber}` : `New Order \xB7 ${orderNumber}`
      },
      message: {
        km: `${customerName} \u1794\u17B6\u1793\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u179F\u179A\u17BB\u1794 $${total.toFixed(2)}`,
        en: `${customerName} placed an order totaling $${total.toFixed(2)}`
      },
      read: false,
      eventKey: `new_order:${newOrder.id}`,
      orderId: newOrder.id,
      createdAt: now
    });
    if (shop.autoSendTelegramOrderSummary !== false) {
      db.notifications.unshift({
        id: `notif-tg-${Date.now()}`,
        shopId: shop.id,
        channel: "telegram",
        type: "new_order",
        title: {
          km: `\u1795\u17D2\u1789\u17BE Link \u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u178F\u17B6\u1798 Telegram \xB7 ${orderNumber}`,
          en: `Send Telegram Payment Link \xB7 ${orderNumber}`
        },
        message: {
          km: `\u1794\u1789\u17D2\u1787\u17B8\u1791\u17C6\u1793\u17B7\u1789 \u1793\u17B7\u1784 Link \u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u1795\u17D2\u1791\u17B6\u179B\u17CB\u179F\u1798\u17D2\u179A\u17B6\u1794\u17CB ${customerName} \u179A\u17BD\u1785\u179A\u17B6\u179B\u17CB`,
          en: `Direct payment link & item summary ready for ${customerName}`
        },
        read: false,
        eventKey: `tg_dispatch:${newOrder.id}`,
        orderId: newOrder.id,
        actionUrl: telegramHref,
        actionPayload: telegramMessage,
        createdAt: now
      });
    }
    const ownerOrderEventKey = `tg_owner_new_order:${newOrder.id}`;
    const ownerTelegramClaim = await prepareOwnerOrderTelegramClaim({
      shop,
      orderId: newOrder.id,
      eventKey: ownerOrderEventKey,
      eventType: receiptImageData ? "new_order_with_receipt" : "new_order"
    });
    await persistDb();
    const ownerTelegramNotified = ownerTelegramClaim ? await dispatchOwnerOrderTelegramNotification({
      req,
      shop,
      order: newOrder,
      chatId: ownerTelegramClaim.chatId,
      eventKey: ownerOrderEventKey,
      isReceiptUpload: false
    }) : false;
    res.status(201).json({ ok: true, order: newOrder, ownerTelegramNotified });
  });
  app2.post("/api/public/orders/track", (req, res) => {
    const ip = getClientIp(req);
    if (isPublicTrackRateLimited(ip)) {
      res.status(429).json({
        ok: false,
        error: "Rate limit exceeded. Please wait a moment before tracking again."
      });
      return;
    }
    const shopSlug = typeof req.body?.shopSlug === "string" ? req.body.shopSlug.trim() : "";
    const orderNumber = typeof req.body?.orderNumber === "string" ? req.body.orderNumber.trim() : "";
    const phoneOrToken = typeof req.body?.phoneOrToken === "string" ? req.body.phoneOrToken.trim() : "";
    const shop = db.shops.find((s) => s.slug === shopSlug);
    if (!shop) {
      res.status(404).json({ ok: false, error: "Shop not found." });
      return;
    }
    const cleanPhone = phoneOrToken.replace(/\s+/g, "");
    const match = db.orders.find(
      (o) => o.shopId === shop.id && o.orderNumber.toLowerCase() === orderNumber.toLowerCase() && (safeEqualStrings(o.customerPhone.replace(/\s+/g, ""), cleanPhone) || safeEqualStrings(o.trackingToken.toLowerCase(), phoneOrToken.toLowerCase()))
    );
    if (!match) {
      res.status(404).json({
        ok: false,
        error: "No matching order found. Check order number and phone or tracking token."
      });
      return;
    }
    res.json({
      ok: true,
      summary: {
        orderNumber: match.orderNumber,
        shopName: shop.name,
        status: match.status,
        paymentStatus: match.paymentStatus,
        createdAt: match.createdAt,
        itemsSummary: match.items.map((i) => `${i.quantity}x ${i.productName.en}`).join(", "),
        total: match.total,
        currency: shop.currency,
        exchangeRate: shop.exchangeRate
      }
    });
  });
  app2.get("/api/public/orders/by-token", (req, res) => {
    const ip = getClientIp(req);
    if (isPublicTrackRateLimited(ip)) {
      res.status(429).json({ error: "Too many requests. Please wait a moment." });
      return;
    }
    const shopSlug = typeof req.query.shopSlug === "string" ? req.query.shopSlug.trim() : "";
    const orderNumber = typeof req.query.orderNumber === "string" ? req.query.orderNumber.trim() : "";
    const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
    const shop = db.shops.find((s) => s.slug === shopSlug && s.status === "active");
    if (!shop) {
      res.status(404).json({ error: "Shop not found." });
      return;
    }
    if (!orderNumber || !token) {
      res.status(400).json({ error: "Order number and verification token are required." });
      return;
    }
    const match = db.orders.find(
      (o) => o.shopId === shop.id && o.orderNumber.toLowerCase() === orderNumber.toLowerCase() && safeEqualStrings(o.trackingToken.toLowerCase(), token.toLowerCase())
    );
    if (!match) {
      res.status(404).json({ error: "Invalid order number or token." });
      return;
    }
    res.json({
      ok: true,
      order: {
        ...match,
        receiptImageData: sanitizeImageValue(match.receiptImageData, {
          allowAssetPath: false,
          allowExistingSvg: true
        })
      },
      shop: sanitizePublicShop(shop)
    });
  });
  app2.post("/api/public/orders/upload-receipt", async (req, res) => {
    const shopSlug = typeof req.body?.shopSlug === "string" ? req.body.shopSlug.trim() : "";
    const orderNumber = typeof req.body?.orderNumber === "string" ? req.body.orderNumber.trim() : "";
    const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
    const receiptImageData = sanitizeImageValue(req.body?.receiptImageData, {
      allowAssetPath: false,
      allowExistingSvg: false
    });
    if (!shopSlug || !orderNumber || !token) {
      res.status(400).json({ error: "Order reference and tracking token are required." });
      return;
    }
    if (!receiptImageData) {
      res.status(400).json({ error: "Receipt must be a valid PNG, JPG, or WebP image (max 2MB)." });
      return;
    }
    const shop = db.shops.find((s) => s.slug === shopSlug && s.status === "active");
    if (!shop) {
      res.status(404).json({ error: "Shop not found." });
      return;
    }
    const order = db.orders.find(
      (o) => o.shopId === shop.id && o.orderNumber.toLowerCase() === orderNumber.toLowerCase() && safeEqualStrings(o.trackingToken.toLowerCase(), token.toLowerCase())
    );
    if (!order) {
      res.status(404).json({ error: "Invalid order number or verification token." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    order.paymentMethod = "qr";
    order.paymentStatus = "Pending Verification";
    order.receiptImageData = receiptImageData;
    order.receiptUploadedAt = now;
    order.updatedAt = now;
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: order.status,
      changedBy: "Customer Payment Link",
      note: "Customer uploaded QR payment receipt via direct payment link",
      createdAt: now
    });
    db.notifications.unshift({
      id: `notif-rcp-${Date.now()}`,
      shopId: shop.id,
      channel: "in_app",
      type: "receipt_uploaded",
      title: {
        km: `\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A QR \u1790\u17D2\u1798\u17B8 \xB7 ${order.orderNumber}`,
        en: `Receipt Uploaded \xB7 ${order.orderNumber}`
      },
      message: {
        km: `${order.customerName} \u1794\u17B6\u1793\u1795\u17D2\u1791\u17BB\u1780\u17A1\u17BE\u1784\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A\u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u17D4`,
        en: `${order.customerName} uploaded a QR payment receipt.`
      },
      read: false,
      eventKey: `receipt:${order.id}:${Date.now()}`,
      orderId: order.id,
      createdAt: now
    });
    const receiptEventKey = `tg_owner_receipt:${order.id}:${now}`;
    const ownerReceiptClaim = await prepareOwnerOrderTelegramClaim({
      shop,
      orderId: order.id,
      eventKey: receiptEventKey,
      eventType: "receipt_uploaded"
    });
    await persistDb();
    const ownerTelegramNotified = ownerReceiptClaim ? await dispatchOwnerOrderTelegramNotification({
      req,
      shop,
      order,
      chatId: ownerReceiptClaim.chatId,
      eventKey: receiptEventKey,
      isReceiptUpload: true
    }) : false;
    res.json({ ok: true, order, ownerTelegramNotified });
  });
  app2.post("/api/owner/auth/telegram-webapp", async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(503).json({
        code: "TELEGRAM_BOT_TOKEN_MISSING",
        error: "Telegram Mini App signature verification requires TELEGRAM_BOT_TOKEN on server."
      });
      return;
    }
    const initData = typeof req.body?.initData === "string" ? req.body.initData : "";
    const checkOnly = req.body?.checkOnly === true;
    const verified = verifyTelegramWebAppInitData(initData, botToken);
    if (!verified.ok) {
      res.status(401).json({ error: verified.error });
      return;
    }
    const existingProfile = db.profiles.find((p) => p.telegramUserId === verified.user.id);
    const existingShop = existingProfile ? db.shops.find((s) => s.ownerId === existingProfile.id) : void 0;
    if (checkOnly && (!existingProfile || !existingShop)) {
      res.json({
        ok: true,
        alreadyBound: false,
        user: verified.user
      });
      return;
    }
    let profile = existingProfile;
    if (!profile) {
      const cleanUser = (verified.user.username || `tg_${verified.user.id}`).replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase() || `tg_${verified.user.id.slice(-6)}`;
      profile = {
        id: `prof-${Date.now()}`,
        telegramUserId: verified.user.id,
        username: cleanUser,
        firstName: verified.user.firstName,
        lastName: verified.user.lastName,
        role: "shop_owner",
        createdAt: (/* @__PURE__ */ new Date()).toISOString()
      };
      db.profiles.push(profile);
    }
    let shop = db.shops.find((s) => s.ownerId === profile.id);
    let isNewShop = false;
    if (!shop) {
      const shopTypeSlug = typeof req.body?.shopTypeSlug === "string" && db.shopTypes.some((st) => st.slug === req.body.shopTypeSlug && st.active) ? req.body.shopTypeSlug : "coffee";
      const created = createAutoShopRecord({ profile, shopTypeSlug });
      shop = created.shop;
      isNewShop = true;
    }
    await persistDb();
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ""}`.trim(),
      role: "shop_owner",
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);
    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop),
      user: verified.user,
      isNewShop,
      alreadyBound: !isNewShop
    });
  });
  app2.post("/api/owner/auth/auto-create-shop", async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({ error: "Too many attempts. Wait 5 minutes before trying again." });
      return;
    }
    const body = req.body || {};
    const tgId = typeof body.telegramUserId === "string" ? body.telegramUserId.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) : "";
    const rawUsername = typeof body.username === "string" ? body.username.trim() : "";
    const cleanUserBase = rawUsername.replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase();
    if (!tgId || !cleanUserBase) {
      res.status(400).json({
        error: "Both Telegram User ID and Telegram @username are required for one-time bot setup."
      });
      return;
    }
    const firstName = typeof body.firstName === "string" && body.firstName.trim() ? body.firstName.trim().slice(0, 60) : cleanUserBase;
    const lastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 60) : "";
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 30) : "";
    const suppliedPasscode = typeof body.passcode === "string" ? body.passcode.trim() : "";
    if (suppliedPasscode && (suppliedPasscode.length < 6 || suppliedPasscode.length > 128)) {
      res.status(400).json({ error: "Access passcode must be between 6 and 128 characters." });
      return;
    }
    const existingByTg = db.profiles.find(
      (p) => p.telegramUserId === tgId || p.username.toLowerCase() === cleanUserBase
    );
    if (existingByTg) {
      res.status(409).json({
        error: `Telegram ID / @${existingByTg.username} can only be used once to create a shop. Sign in via Shop Owner Admin with @${existingByTg.username} and your passcode.`
      });
      return;
    }
    const generatedCode = suppliedPasscode ? void 0 : generateRecoveryPasscode();
    const secretToHash = suppliedPasscode || generatedCode;
    const { saltHex, hashHex } = hashSecretScrypt(secretToHash);
    const profile = {
      id: `prof-${Date.now()}-${crypto2.randomBytes(2).toString("hex")}`,
      telegramUserId: tgId,
      username: cleanUserBase,
      firstName,
      lastName: lastName || void 0,
      phone,
      role: "shop_owner",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.profiles.push(profile);
    db.ownerCredentials[profile.id] = {
      saltHex,
      hashHex,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    const shopTypeSlug = typeof body.shopTypeSlug === "string" && db.shopTypes.some((st) => st.slug === body.shopTypeSlug) ? body.shopTypeSlug : "coffee";
    const { shop } = createAutoShopRecord({ profile, shopTypeSlug });
    await persistDb();
    clearAuthFailures(ip);
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ""}`.trim(),
      role: "shop_owner",
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);
    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop),
      recoveryCode: generatedCode,
      isNewShop: true
    });
  });
  app2.post("/api/owner/auth/create-shop-wizard", async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({ error: "Too many attempts. Wait 5 minutes before trying again." });
      return;
    }
    const body = req.body || {};
    const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";
    if (passcode.length < 6 || passcode.length > 128) {
      res.status(400).json({ error: "Please choose an access passcode (6\u2013128 characters)." });
      return;
    }
    const rawUsername = typeof body.username === "string" ? body.username.trim() : "";
    const firstName = typeof body.firstName === "string" ? body.firstName.trim().slice(0, 60) : "";
    const lastName = typeof body.lastName === "string" ? body.lastName.trim().slice(0, 60) : "";
    const tgId = typeof body.telegramUserId === "string" ? body.telegramUserId.trim().slice(0, 40) : "";
    const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 30) : "";
    const shopInput = body.shop || {};
    const cleanSlug = slugify(typeof shopInput.slug === "string" ? shopInput.slug : "");
    if (!firstName || !rawUsername || !tgId || !cleanSlug) {
      res.status(400).json({ error: "Telegram account info and unique shop slug are required." });
      return;
    }
    const cleanUsername = rawUsername.replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase();
    if (db.profiles.some((p) => p.telegramUserId === tgId || p.username.toLowerCase() === cleanUsername)) {
      res.status(409).json({ error: "That Telegram user or username is already registered." });
      return;
    }
    if (db.shops.some((s) => s.slug === cleanSlug)) {
      res.status(409).json({ error: `Slug "${cleanSlug}" is already taken.` });
      return;
    }
    const { saltHex, hashHex } = hashSecretScrypt(passcode);
    const profile = {
      id: `prof-${Date.now()}-${crypto2.randomBytes(2).toString("hex")}`,
      telegramUserId: tgId,
      username: cleanUsername,
      firstName,
      lastName: lastName || void 0,
      phone,
      role: "shop_owner",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.profiles.push(profile);
    db.ownerCredentials[profile.id] = { saltHex, hashHex, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
    const shopId = `shop-${Date.now()}`;
    const subId = `sub-${Date.now()}`;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const newShop = {
      id: shopId,
      ownerId: profile.id,
      shopTypeSlug: db.shopTypes.some((st) => st.slug === shopInput.shopTypeSlug) ? shopInput.shopTypeSlug : "coffee",
      slug: cleanSlug,
      name: {
        km: String(shopInput.name?.km || `${firstName}'s Shop`).slice(0, 120),
        en: String(shopInput.name?.en || `${firstName}'s Shop`).slice(0, 120)
      },
      description: {
        km: String(shopInput.description?.km || "").slice(0, 400),
        en: String(shopInput.description?.en || "").slice(0, 400)
      },
      logoText: String(shopInput.logoText || "SM").slice(0, 3).toUpperCase(),
      bannerUrl: sanitizeImageValue(shopInput.bannerUrl, { allowAssetPath: true, allowExistingSvg: false }),
      defaultLanguage: shopInput.defaultLanguage === "en" ? "en" : "km",
      currency: shopInput.currency === "KHR" ? "KHR" : "USD",
      exchangeRate: Math.max(100, Number(shopInput.exchangeRate) || 4100),
      status: "active",
      phone: String(shopInput.phone || phone || "").slice(0, 30),
      telegramHandle: String(shopInput.telegramHandle || `@${cleanUsername}`).slice(0, 60),
      address: String(shopInput.address || "").slice(0, 200),
      paymentQrAccountName: String(shopInput.paymentQrAccountName || firstName.toUpperCase()).slice(0, 80),
      paymentQrBankName: String(shopInput.paymentQrBankName || "ABA / Bakong KHQR").slice(0, 80),
      paymentQrPayload: `KHQR:${cleanSlug}:${phone || tgId}`,
      paymentQrImageUrl: sanitizeImageValue(shopInput.paymentQrImageUrl, {
        allowAssetPath: true,
        allowExistingSvg: false
      }),
      adminOrderLink: sanitizeExternalUrl(shopInput.adminOrderLink) || `https://t.me/${cleanUsername}`,
      codEnabled: shopInput.codEnabled !== false,
      adminLinkEnabled: shopInput.adminLinkEnabled !== false,
      qrEnabled: shopInput.qrEnabled !== false,
      autoSendTelegramOrderSummary: shopInput.autoSendTelegramOrderSummary !== false,
      subscriptionId: subId,
      createdAt: now
    };
    const trialDays = Math.max(1, Number(db.systemSettings.freeTrialDays) || 14);
    db.shops.push(newShop);
    db.subscriptions.push({
      id: subId,
      shopId,
      planId: "plan-free",
      status: "active",
      isTrial: true,
      startsAt: now,
      endsAt: new Date(Date.now() + trialDays * 24 * 60 * 60 * 1e3).toISOString()
    });
    db.shippingMethods.push(
      {
        id: `ship-pickup-${shopId}`,
        shopId,
        type: "pickup",
        name: { km: "\u1798\u1780\u1791\u1791\u17BD\u179B\u1793\u17C5\u17A0\u17B6\u1784\u1795\u17D2\u1791\u17B6\u179B\u17CB", en: "In-Store Pickup" },
        baseFee: 0,
        notes: "Pickup at shop counter",
        active: true
      },
      {
        id: `ship-local-${shopId}`,
        shopId,
        type: "local_delivery",
        name: { km: "\u178A\u17B9\u1780\u1787\u1789\u17D2\u1787\u17BC\u1793\u1780\u17D2\u1793\u17BB\u1784\u1780\u17D2\u179A\u17BB\u1784", en: "Local Delivery" },
        baseFee: 1.5,
        notes: "Same-day local rider",
        active: true
      }
    );
    db.categories.push({
      id: `cat-auto-${shopId}`,
      shopId,
      name: { km: "\u1791\u17C6\u1793\u17B7\u1789\u1791\u17BC\u1791\u17C5", en: "General Items" },
      sortOrder: 1,
      active: true
    });
    await persistDb();
    clearAuthFailures(ip);
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ""}`.trim(),
      role: "shop_owner",
      shopId: newShop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);
    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(newShop)
    });
  });
  app2.post("/api/owner/auth/login", (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({ error: "Too many failed login attempts. Wait 5 minutes and try again." });
      return;
    }
    const usernameRaw = typeof req.body?.username === "string" ? req.body.username.trim().replace(/^@/, "") : "";
    const passcode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    if (!usernameRaw || !passcode) {
      res.status(400).json({ error: "Username and passcode are required." });
      return;
    }
    const profile = db.profiles.find(
      (p) => p.role === "shop_owner" && (p.username.toLowerCase() === usernameRaw.toLowerCase() || p.telegramUserId === usernameRaw)
    );
    const cred = profile ? db.ownerCredentials[profile.id] : void 0;
    const shop = profile ? db.shops.find((s) => s.ownerId === profile.id) : void 0;
    if (!profile || !shop || !cred) {
      recordAuthFailure(ip);
      res.status(401).json({
        error: "Invalid merchant username or passcode."
      });
      return;
    }
    const candidate = hashSecretScrypt(passcode, cred.saltHex);
    if (!safeEqualHex(candidate.hashHex, cred.hashHex)) {
      recordAuthFailure(ip);
      res.status(401).json({ error: "Invalid merchant username or passcode." });
      return;
    }
    clearAuthFailures(ip);
    const expiresAt = Date.now() + OWNER_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: profile.id,
      actorName: `${profile.firstName} ${profile.lastName || ""}`.trim(),
      role: "shop_owner",
      shopId: shop.id,
      telegramUserId: profile.telegramUserId,
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    setSessionCookie(res, OWNER_SESSION_COOKIE, token, OWNER_COOKIE_MAX_AGE_SEC);
    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      profile,
      shop: sanitizePublicShop(shop)
    });
  });
  app2.post("/api/owner/auth/change-password", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const currentPasscode = typeof req.body?.currentPasscode === "string" ? req.body.currentPasscode.trim() : "";
    const newPasscode = typeof req.body?.newPasscode === "string" ? req.body.newPasscode.trim() : "";
    if (newPasscode.length < 6 || newPasscode.length > 128) {
      res.status(400).json({ error: "New passcode must be between 6 and 128 characters." });
      return;
    }
    const existingCred = db.ownerCredentials[session.sub];
    if (existingCred) {
      if (!currentPasscode) {
        res.status(400).json({ error: "Current passcode is required." });
        return;
      }
      const check = hashSecretScrypt(currentPasscode, existingCred.saltHex);
      if (!safeEqualHex(check.hashHex, existingCred.hashHex)) {
        res.status(401).json({ error: "Current passcode is incorrect." });
        return;
      }
    }
    const { saltHex, hashHex } = hashSecretScrypt(newPasscode);
    db.ownerCredentials[session.sub] = {
      saltHex,
      hashHex,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await persistDb();
    res.json({ ok: true });
  });
  app2.post("/api/owner/auth/logout", (req, res) => {
    const { token, viaCookie } = extractAuthCandidate(req, "shop_owner");
    if (viaCookie && !isTrustedCookieMutationRequest(req)) {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
    const session = token ? verifySessionToken(token, "shop_owner") : null;
    if (session?.jti) {
      revokeTokenId(session.jti, session.exp);
    }
    clearSessionCookie(res, OWNER_SESSION_COOKIE);
    res.json({ ok: true });
  });
  app2.get("/api/owner/workspace", requireShopOwnerBearer, async (req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
    const session = req.ownerSession;
    const profile = db.profiles.find((p) => p.id === session.sub);
    const shop = db.shops.find((s) => s.id === session.shopId && s.ownerId === session.sub);
    if (!profile || !shop) {
      res.status(404).json({ error: "Owner shop not found." });
      return;
    }
    res.json({
      profile,
      shop: sanitizePublicShop(shop),
      categories: db.categories.filter((c) => c.shopId === shop.id),
      products: db.products.filter((p) => p.shopId === shop.id),
      stockMovements: db.stockMovements.filter((m) => m.shopId === shop.id),
      customers: db.customers.filter((c) => c.shopId === shop.id),
      shippingMethods: db.shippingMethods.filter((m) => m.shopId === shop.id),
      deliveryZones: db.deliveryZones.filter((z) => z.shopId === shop.id),
      coupons: db.coupons.filter((c) => c.shopId === shop.id),
      banners: db.banners.filter((b) => b.shopId === shop.id),
      orders: db.orders.filter((o) => o.shopId === shop.id),
      notifications: db.notifications.filter((n) => n.shopId === shop.id),
      subscription: db.subscriptions.find((s) => s.shopId === shop.id) || null,
      platformPayments: db.platformPayments.filter((p) => p.shopId === shop.id),
      tickets: db.tickets.filter((t) => t.shopId === shop.id)
    });
  });
  app2.patch("/api/owner/shop", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const shop = db.shops.find((s) => s.id === session.shopId && s.ownerId === session.sub);
    if (!shop) {
      res.status(404).json({ error: "Shop not found." });
      return;
    }
    const patch = req.body || {};
    if (typeof patch.slug === "string") {
      const normalized = slugify(patch.slug);
      if (!normalized) {
        res.status(400).json({ error: "Slug cannot be empty." });
        return;
      }
      if (db.shops.some((s) => s.id !== shop.id && s.slug === normalized)) {
        res.status(409).json({ error: "That shop slug is already in use." });
        return;
      }
      shop.slug = normalized;
    }
    if (typeof patch.shopTypeSlug === "string" && db.shopTypes.some((st) => st.slug === patch.shopTypeSlug)) {
      shop.shopTypeSlug = patch.shopTypeSlug;
    }
    if (patch.name && typeof patch.name === "object") {
      shop.name = {
        km: String(patch.name.km ?? shop.name.km).trim().slice(0, 120),
        en: String(patch.name.en ?? shop.name.en).trim().slice(0, 120)
      };
    }
    if (patch.description && typeof patch.description === "object") {
      shop.description = {
        km: String(patch.description.km ?? shop.description.km).trim().slice(0, 400),
        en: String(patch.description.en ?? shop.description.en).trim().slice(0, 400)
      };
    }
    if (typeof patch.logoText === "string") {
      shop.logoText = patch.logoText.trim().slice(0, 3).toUpperCase() || shop.logoText;
    }
    if ("bannerUrl" in patch) {
      shop.bannerUrl = patch.bannerUrl ? sanitizeImageValue(patch.bannerUrl, { allowAssetPath: true, allowExistingSvg: false }) : void 0;
    }
    if (patch.defaultLanguage === "km" || patch.defaultLanguage === "en") {
      shop.defaultLanguage = patch.defaultLanguage;
    }
    if (patch.currency === "USD" || patch.currency === "KHR") {
      shop.currency = patch.currency;
    }
    if (typeof patch.exchangeRate === "number" && patch.exchangeRate > 0) {
      shop.exchangeRate = patch.exchangeRate;
    }
    if (typeof patch.phone === "string") shop.phone = patch.phone.trim().slice(0, 40);
    if (typeof patch.telegramHandle === "string") shop.telegramHandle = patch.telegramHandle.trim().slice(0, 60);
    if (typeof patch.address === "string") shop.address = patch.address.trim().slice(0, 200);
    if (typeof patch.paymentQrBankName === "string") shop.paymentQrBankName = patch.paymentQrBankName.trim().slice(0, 80);
    if (typeof patch.paymentQrAccountName === "string") shop.paymentQrAccountName = patch.paymentQrAccountName.trim().slice(0, 80);
    if ("paymentQrImageUrl" in patch) {
      shop.paymentQrImageUrl = patch.paymentQrImageUrl ? sanitizeImageValue(patch.paymentQrImageUrl, { allowAssetPath: true, allowExistingSvg: true }) : void 0;
    }
    if ("adminOrderLink" in patch) {
      shop.adminOrderLink = patch.adminOrderLink ? sanitizeExternalUrl(patch.adminOrderLink) : void 0;
    }
    if (typeof patch.codEnabled === "boolean") shop.codEnabled = patch.codEnabled;
    if (typeof patch.adminLinkEnabled === "boolean") shop.adminLinkEnabled = patch.adminLinkEnabled;
    if (typeof patch.qrEnabled === "boolean") shop.qrEnabled = patch.qrEnabled;
    if (typeof patch.autoSendTelegramOrderSummary === "boolean") {
      shop.autoSendTelegramOrderSummary = patch.autoSendTelegramOrderSummary;
    }
    await persistDb();
    res.json({ ok: true, shop: sanitizePublicShop(shop) });
  });
  app2.post("/api/owner/products", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const incoming = req.body?.product || {};
    const baseVersion = typeof req.body?.baseVersion === "number" ? req.body.baseVersion : incoming.version;
    if (!incoming.id || !incoming.name?.en?.trim()) {
      res.status(400).json({ error: "Product ID and English name are required." });
      return;
    }
    const safeMainImage = sanitizeImageValue(incoming.mainImage, { allowAssetPath: true, allowExistingSvg: false }) || "/src/assets/images/product_iced_latte_1796879852739.jpg";
    const existing = db.products.find((p) => p.id === incoming.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden: product belongs to another shop." });
      return;
    }
    if (existing && typeof baseVersion === "number" && baseVersion > 0 && existing.version > baseVersion) {
      res.status(409).json({
        error: `Server version (${existing.version}) is newer than local base (${baseVersion}).`,
        serverSnapshot: existing
      });
      return;
    }
    if (!existing) {
      const sub = db.subscriptions.find((s) => s.shopId === session.shopId);
      const plan = db.plans.find((p) => p.id === sub?.planId) || db.plans[0];
      const activeCount = db.products.filter(
        (p) => p.shopId === session.shopId && p.status !== "archived"
      ).length;
      if (plan && activeCount >= plan.productLimit) {
        res.status(403).json({
          error: `Product limit reached (${plan.productLimit} products on ${plan.name.en} plan).`
        });
        return;
      }
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const cleanProduct = {
      id: existing?.id || String(incoming.id),
      shopId: session.shopId,
      categoryId: String(incoming.categoryId || ""),
      name: {
        km: String(incoming.name?.km || incoming.name?.en || "").trim().slice(0, 140),
        en: String(incoming.name?.en || "").trim().slice(0, 140)
      },
      description: {
        km: String(incoming.description?.km || "").trim().slice(0, 600),
        en: String(incoming.description?.en || "").trim().slice(0, 600)
      },
      sku: String(incoming.sku || "SKU-001").trim().slice(0, 60),
      mainImage: safeMainImage,
      additionalImages: Array.isArray(incoming.additionalImages) ? incoming.additionalImages.map((u) => sanitizeImageValue(u, { allowAssetPath: true, allowExistingSvg: false })).filter((u) => Boolean(u)) : [],
      regularPrice: Math.max(0, Number(incoming.regularPrice) || 0),
      salePrice: typeof incoming.salePrice === "number" && incoming.salePrice >= 0 ? incoming.salePrice : void 0,
      stock: existing ? existing.stock : Math.max(0, Math.floor(Number(incoming.stock) || 0)),
      lowStockThreshold: Math.max(0, Math.floor(Number(incoming.lowStockThreshold) || 5)),
      status: incoming.status === "draft" || incoming.status === "archived" ? incoming.status : "active",
      featured: Boolean(incoming.featured),
      attributes: incoming.attributes && typeof incoming.attributes === "object" ? incoming.attributes : {},
      variants: Array.isArray(incoming.variants) ? incoming.variants : [],
      version: existing ? existing.version + 1 : 1,
      isOfflineDraft: false,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    if (existing) {
      db.products = db.products.map((p) => p.id === existing.id ? cleanProduct : p);
    } else {
      db.products.unshift(cleanProduct);
    }
    await persistDb();
    res.json({ ok: true, product: cleanProduct });
  });
  app2.post("/api/owner/products/:id/archive", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const product = db.products.find((p) => p.id === req.params.id && p.shopId === session.shopId);
    if (!product) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    product.status = "archived";
    product.version += 1;
    product.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    await persistDb();
    res.json({ ok: true, product });
  });
  app2.post("/api/owner/products/:id/duplicate", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const src = db.products.find((p) => p.id === req.params.id && p.shopId === session.shopId);
    if (!src) {
      res.status(404).json({ error: "Product not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const copy = {
      ...structuredClone(src),
      id: `prod-${Date.now()}`,
      name: { km: `${src.name.km} (\u1785\u17D2\u1794\u17B6\u1794\u17CB\u1785\u1798\u17D2\u179B\u1784)`, en: `${src.name.en} (Copy)` },
      sku: `${src.sku}-COPY-${crypto2.randomInt(10, 99)}`,
      status: "draft",
      version: 1,
      createdAt: now,
      updatedAt: now
    };
    db.products.unshift(copy);
    await persistDb();
    res.status(201).json({ ok: true, product: copy });
  });
  app2.post("/api/owner/inventory/adjust", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const productId = typeof req.body?.productId === "string" ? req.body.productId : "";
    const variantId = typeof req.body?.variantId === "string" ? req.body.variantId : void 0;
    const delta = Math.trunc(Number(req.body?.delta || 0));
    const movementType = req.body?.movementType || "adjustment_in";
    const reference = typeof req.body?.reference === "string" ? req.body.reference.trim().slice(0, 80) : "Manual adjustment";
    const product = db.products.find((p) => p.id === productId && p.shopId === session.shopId);
    if (!product) {
      res.status(404).json({ error: "Product not found in authorized shop." });
      return;
    }
    if (variantId) {
      const variant = product.variants.find((v) => v.id === variantId);
      if (!variant) {
        res.status(404).json({ error: "Variant not found." });
        return;
      }
      if (variant.stock + delta < 0) {
        res.status(400).json({ error: "Negative stock prevented by server validation." });
        return;
      }
      variant.stock += delta;
      product.stock = product.variants.reduce((sum, v) => sum + v.stock, 0);
    } else {
      if (product.stock + delta < 0) {
        res.status(400).json({ error: "Negative stock prevented by server validation." });
        return;
      }
      product.stock += delta;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    product.updatedAt = now;
    const movement = {
      id: `sm-${Date.now()}-${crypto2.randomBytes(2).toString("hex")}`,
      shopId: session.shopId,
      productId: product.id,
      productName: product.name.en,
      variantId,
      variantName: product.variants.find((v) => v.id === variantId)?.name,
      movementType,
      quantity: delta,
      reference,
      createdBy: session.actorName,
      createdAt: now
    };
    db.stockMovements.unshift(movement);
    await persistDb();
    res.json({ ok: true, product, movement });
  });
  app2.post("/api/owner/categories", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const cat = req.body;
    if (!cat?.id || !cat?.name?.en?.trim()) {
      res.status(400).json({ error: "Category name is required." });
      return;
    }
    const existing = db.categories.find((c) => c.id === cat.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const nextCat = {
      id: existing?.id || String(cat.id),
      shopId: session.shopId,
      name: {
        km: String(cat.name.km || cat.name.en).trim().slice(0, 80),
        en: String(cat.name.en).trim().slice(0, 80)
      },
      sortOrder: Number(cat.sortOrder) || 1,
      active: cat.active !== false
    };
    if (existing) {
      db.categories = db.categories.map((c) => c.id === existing.id ? nextCat : c);
    } else {
      db.categories.push(nextCat);
    }
    await persistDb();
    res.json({ ok: true, category: nextCat });
  });
  app2.delete("/api/owner/categories/:id", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const target = db.categories.find((c) => c.id === req.params.id && c.shopId === session.shopId);
    if (!target) {
      res.status(404).json({ error: "Category not found." });
      return;
    }
    db.categories = db.categories.filter((c) => c.id !== target.id);
    await persistDb();
    res.json({ ok: true });
  });
  app2.post("/api/owner/coupons", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const cp = req.body;
    if (!cp?.id || !cp?.code?.trim()) {
      res.status(400).json({ error: "Coupon code is required." });
      return;
    }
    const existing = db.coupons.find((c) => c.id === cp.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const nextCoupon = {
      id: existing?.id || String(cp.id),
      shopId: session.shopId,
      code: cp.code.trim().toUpperCase().slice(0, 40),
      discountType: cp.discountType === "fixed" ? "fixed" : "percentage",
      discountValue: Math.max(0, Number(cp.discountValue) || 0),
      minOrderAmount: Math.max(0, Number(cp.minOrderAmount) || 0),
      maxUses: Math.max(1, Number(cp.maxUses) || 50),
      usedCount: existing?.usedCount ?? Number(cp.usedCount || 0),
      expiresAt: cp.expiresAt || new Date(Date.now() + 90 * 864e5).toISOString(),
      active: cp.active !== false
    };
    if (existing) {
      db.coupons = db.coupons.map((c) => c.id === existing.id ? nextCoupon : c);
    } else {
      db.coupons.push(nextCoupon);
    }
    await persistDb();
    res.json({ ok: true, coupon: nextCoupon });
  });
  app2.post("/api/owner/shipping-methods", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const m = req.body;
    if (!m?.id || !m?.name?.en?.trim()) {
      res.status(400).json({ error: "Shipping method name is required." });
      return;
    }
    const existing = db.shippingMethods.find((x) => x.id === m.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const nextMethod = {
      id: existing?.id || String(m.id),
      shopId: session.shopId,
      type: m.type === "pickup" || m.type === "province_courier" ? m.type : "local_delivery",
      name: {
        km: String(m.name.km || m.name.en).trim().slice(0, 100),
        en: String(m.name.en).trim().slice(0, 100)
      },
      baseFee: Math.max(0, Number(m.baseFee) || 0),
      notes: String(m.notes || "").trim().slice(0, 200),
      active: m.active !== false
    };
    if (existing) {
      db.shippingMethods = db.shippingMethods.map((x) => x.id === existing.id ? nextMethod : x);
    } else {
      db.shippingMethods.push(nextMethod);
    }
    await persistDb();
    res.json({ ok: true, shippingMethod: nextMethod });
  });
  app2.post("/api/owner/delivery-zones", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const z = req.body;
    if (!z?.id || !z?.province?.trim() || !z?.district?.trim()) {
      res.status(400).json({ error: "Province and district are required." });
      return;
    }
    const existing = db.deliveryZones.find((x) => x.id === z.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const nextZone = {
      id: existing?.id || String(z.id),
      shopId: session.shopId,
      province: z.province.trim().slice(0, 80),
      district: z.district.trim().slice(0, 80),
      fee: Math.max(0, Number(z.fee) || 0),
      estimatedTime: String(z.estimatedTime || "1\u20132 hours").trim().slice(0, 60),
      active: z.active !== false
    };
    if (existing) {
      db.deliveryZones = db.deliveryZones.map((x) => x.id === existing.id ? nextZone : x);
    } else {
      db.deliveryZones.push(nextZone);
    }
    await persistDb();
    res.json({ ok: true, deliveryZone: nextZone });
  });
  app2.post("/api/owner/banners", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const b = req.body;
    if (!b?.id || !b?.title?.en?.trim()) {
      res.status(400).json({ error: "Banner title is required." });
      return;
    }
    const existing = db.banners.find((x) => x.id === b.id);
    if (existing && existing.shopId !== session.shopId) {
      res.status(403).json({ error: "Forbidden." });
      return;
    }
    const nextBanner = {
      id: existing?.id || String(b.id),
      shopId: session.shopId,
      title: {
        km: String(b.title.km || b.title.en).trim().slice(0, 120),
        en: String(b.title.en).trim().slice(0, 120)
      },
      subtitle: {
        km: String(b.subtitle?.km || "").trim().slice(0, 240),
        en: String(b.subtitle?.en || "").trim().slice(0, 240)
      },
      imageUrl: sanitizeImageValue(b.imageUrl, { allowAssetPath: true, allowExistingSvg: false }) || "/src/assets/images/shop_banner_coffee_1796879853773.jpg",
      ctaLabel: {
        km: String(b.ctaLabel?.km || "\u1791\u17B7\u1789\u17A5\u17A1\u17BC\u179C\u1793\u17C1\u17C7").trim().slice(0, 60),
        en: String(b.ctaLabel?.en || "Shop Now").trim().slice(0, 60)
      },
      active: b.active !== false,
      sortOrder: Number(b.sortOrder) || 1
    };
    if (existing) {
      db.banners = db.banners.map((x) => x.id === existing.id ? nextBanner : x);
    } else {
      db.banners.push(nextBanner);
    }
    await persistDb();
    res.json({ ok: true, banner: nextBanner });
  });
  app2.post("/api/owner/orders/:id/transition", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const toStatus = req.body?.toStatus;
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    const allowed = VALID_ORDER_TRANSITIONS[order.status] || [];
    if (!allowed.includes(toStatus)) {
      res.status(400).json({ error: `Invalid transition from ${order.status} to ${toStatus}.` });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (toStatus === "Cancelled" || toStatus === "Refunded") {
      for (const item of order.items) {
        const prod = db.products.find((p) => p.id === item.productId && p.shopId === order.shopId);
        if (!prod) continue;
        if (item.variantId) {
          prod.variants = prod.variants.map(
            (v) => v.id === item.variantId ? { ...v, stock: v.stock + item.quantity } : v
          );
          prod.stock = prod.variants.reduce((sum, v) => sum + v.stock, 0);
        } else {
          prod.stock += item.quantity;
        }
        prod.updatedAt = now;
        db.stockMovements.unshift({
          id: `sm-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          shopId: order.shopId,
          productId: prod.id,
          productName: prod.name.en,
          variantId: item.variantId,
          variantName: item.variantName,
          movementType: toStatus === "Cancelled" ? "cancel_restore" : "refund_restore",
          quantity: item.quantity,
          reference: order.orderNumber,
          createdBy: session.actorName,
          createdAt: now
        });
      }
      if (toStatus === "Refunded") {
        order.paymentStatus = "Refunded";
      }
    }
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus,
      changedBy: session.actorName,
      note: note || `Status updated to ${toStatus}`,
      createdAt: now
    });
    order.status = toStatus;
    order.updatedAt = now;
    await persistDb();
    res.json({ ok: true, order });
  });
  app2.post("/api/owner/orders/:id/verify-payment", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const decision = req.body?.decision === "approved" || req.body?.decision === "rejected" || req.body?.decision === "cod_collected" ? req.body.decision : null;
    if (!decision) {
      res.status(400).json({ error: "Invalid payment decision." });
      return;
    }
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const nextPayStatus = decision === "rejected" ? "Rejected" : "Paid";
    const nextStatus = decision === "approved" && order.status === "Pending" ? "Confirmed" : order.status;
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: nextStatus,
      changedBy: session.actorName,
      note: decision === "approved" ? `Payment Approved${note ? `: ${note}` : ""}` : decision === "rejected" ? `Payment Rejected${note ? `: ${note}` : ""}` : `Direct / COD Payment Collected${note ? `: ${note}` : ""}`,
      createdAt: now
    });
    order.status = nextStatus;
    order.paymentStatus = nextPayStatus;
    order.verifiedBy = session.actorName;
    order.verifiedAt = now;
    order.verificationNote = note || void 0;
    order.updatedAt = now;
    await persistDb();
    res.json({ ok: true, order });
  });
  app2.post("/api/owner/orders/:id/telegram-dispatch", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const order = db.orders.find((o) => o.id === req.params.id && o.shopId === session.shopId);
    if (!order) {
      res.status(404).json({ error: "Order not found." });
      return;
    }
    const customerTelegram = typeof req.body?.customerTelegram === "string" ? req.body.customerTelegram.trim().slice(0, 80) : void 0;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (customerTelegram) order.customerTelegram = customerTelegram;
    order.telegramDispatchAt = now;
    order.updatedAt = now;
    order.history.push({
      id: `h-${Date.now()}`,
      fromStatus: order.status,
      toStatus: order.status,
      changedBy: session.actorName,
      note: `Sent direct payment link & item summary via Telegram${customerTelegram ? ` (${customerTelegram})` : ""}`,
      createdAt: now
    });
    for (const n of db.notifications) {
      if (n.orderId === order.id && n.channel === "telegram") {
        n.read = true;
      }
    }
    await persistDb();
    res.json({ ok: true, order });
  });
  app2.post("/api/owner/notifications/:id/read", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const notif = db.notifications.find((n) => n.id === req.params.id && n.shopId === session.shopId);
    if (notif) {
      notif.read = true;
      await persistDb();
    }
    res.json({ ok: true });
  });
  app2.post("/api/owner/subscription-payments", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const shop = db.shops.find((s) => s.id === session.shopId);
    const profile = db.profiles.find((p) => p.id === session.sub);
    const planId = typeof req.body?.planId === "string" ? req.body.planId.trim() : "";
    const plan = db.plans.find((p) => p.id === planId && p.active);
    if (!shop || !plan) {
      res.status(400).json({ error: "Valid subscription plan is required." });
      return;
    }
    if (plan.priceMonthly <= 0) {
      res.status(400).json({ error: "Please select a paid subscription plan to renew or upgrade." });
      return;
    }
    const receiptPreview = sanitizeImageValue(req.body?.receiptPreview, {
      allowAssetPath: false,
      allowExistingSvg: false
    });
    if (!receiptPreview) {
      res.status(400).json({ error: "Please upload a valid PNG, JPG, or WebP payment receipt image (max 2MB)." });
      return;
    }
    const transferNote = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    let sub = db.subscriptions.find((s) => s.shopId === shop.id);
    if (!sub) {
      const now = (/* @__PURE__ */ new Date()).toISOString();
      sub = {
        id: `sub-${shop.id}`,
        shopId: shop.id,
        planId: "plan-free",
        status: "pending_payment",
        isTrial: false,
        startsAt: now,
        endsAt: now
      };
      db.subscriptions.push(sub);
    } else if (sub.status === "expired") {
      sub.status = "pending_payment";
    }
    const submittedAt = (/* @__PURE__ */ new Date()).toISOString();
    const rate = db.systemSettings.defaultExchangeRate || 4100;
    const khrAmount = Math.round(plan.priceMonthly * rate).toLocaleString("en-US");
    const originHeader = `${req.protocol}://${req.get("host") || "localhost:3000"}`;
    const adminConsoleUrl = `${originHeader}/#/admin`;
    const botMessage = [
      `\u{1F4B3} \u1780\u17B6\u179A\u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6\u1790\u17D2\u1798\u17B8 (New Subscription Receipt)`,
      `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`,
      `\u{1F3EA} \u17A0\u17B6\u1784 / Shop: ${shop.name.km} (${shop.name.en})`,
      `\u{1F517} Slug: /shop/${shop.slug}`,
      `\u{1F464} \u1798\u17D2\u1785\u17B6\u179F\u17CB\u17A0\u17B6\u1784 / Owner: ${profile ? `${profile.firstName} (@${profile.username})` : session.actorName}`,
      `\u{1F4DE} \u1791\u17BC\u179A\u179F\u17D0\u1796\u17D2\u1791 / Phone: ${shop.phone || "\u2014"}`,
      `\u{1F4E6} \u1782\u1798\u17D2\u179A\u17C4\u1784 / Plan: ${plan.name.km} (${plan.name.en})`,
      `\u{1F4B0} \u1791\u17B9\u1780\u1794\u17D2\u179A\u17B6\u1780\u17CB / Amount: $${plan.priceMonthly.toFixed(2)} (${khrAmount} \u17DB)`,
      transferNote ? `\u{1F4DD} \u1780\u17C6\u178E\u178F\u17CB\u1785\u17C6\u178E\u17B6\u17C6 / Note: ${transferNote}` : "",
      `\u{1F4CC} \u179F\u17D2\u1790\u17B6\u1793\u1797\u17B6\u1796\u17A0\u17B6\u1784 / Shop Status: ${shop.status === "active" ? "Open" : "Auto-Closed (Waiting Approval)"}`,
      `\u{1F449} \u1796\u17B7\u1793\u17B7\u178F\u17D2\u1799 \u1793\u17B7\u1784\u17A2\u1793\u17BB\u1798\u17D0\u178F / Review in Super Admin:`,
      adminConsoleUrl
    ].filter(Boolean).join("\n");
    const targetAdminChatId = (db.systemSettings.superAdminTelegramChatId || "").trim() || cleanServerEnv(process.env.SUPER_ADMIN_TELEGRAM_CHAT_ID);
    const telegramNotified = targetAdminChatId ? await sendTelegramBotAlert({
      chatId: targetAdminChatId,
      text: botMessage,
      photoDataUrl: receiptPreview
    }) : false;
    const pp = {
      id: `pp-${Date.now()}`,
      shopId: shop.id,
      shopName: shop.name.en,
      subscriptionId: sub.id,
      planId: plan.id,
      planName: `${plan.name.en} ($${plan.priceMonthly}/mo)`,
      amount: plan.priceMonthly,
      status: "Pending Verification",
      receiptPreview,
      note: transferNote || void 0,
      submittedAt,
      telegramNotified
    };
    db.platformPayments.unshift(pp);
    appendAdminAudit({
      actorName: session.actorName,
      action: "SUBSCRIPTION_RECEIPT_SUBMITTED",
      targetType: "platform_payment",
      targetId: pp.id,
      details: `${shop.name.en} submitted $${plan.priceMonthly.toFixed(2)} receipt for ${plan.name.en}${telegramNotified ? " (Super Admin Telegram Bot notified)" : ""}`,
      severity: "info"
    });
    await persistDb();
    const cleanAdminHandle = (db.systemSettings.superAdminTelegramHandle || db.systemSettings.botUsername || "").trim().replace(/^https?:\/\/t\.me\//i, "").replace(/^@/, "").replace(/[^a-zA-Z0-9_]/g, "");
    const telegramFallbackUrl = cleanAdminHandle ? `https://t.me/${encodeURIComponent(cleanAdminHandle)}?text=${encodeURIComponent(botMessage)}` : void 0;
    res.status(201).json({
      ok: true,
      payment: pp,
      subscription: sub,
      telegramNotified,
      telegramFallbackUrl
    });
  });
  app2.post("/api/owner/tickets", requireShopOwnerBearer, async (req, res) => {
    const session = req.ownerSession;
    const shop = db.shops.find((s) => s.id === session.shopId);
    const subject = typeof req.body?.subject === "string" ? req.body.subject.trim().slice(0, 140) : "";
    const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 1e3) : "";
    if (!shop || !subject || !message) {
      res.status(400).json({ error: "Subject and message are required." });
      return;
    }
    const ticket = {
      id: `tkt-${Date.now()}`,
      shopId: shop.id,
      shopName: shop.name.en,
      subject,
      message,
      status: "open",
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    db.tickets.unshift(ticket);
    await persistDb();
    res.status(201).json({ ok: true, ticket });
  });
  app2.get("/api/admin/bootstrap/status", (req, res) => {
    const envConfigured = Boolean(getEnvBootstrapKey());
    const { token, viaCookie } = extractAuthCandidate(req, "super_admin");
    const session = token ? verifySessionToken(token, "super_admin") : null;
    if (viaCookie && !session) {
      clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    }
    res.json({
      mode: envConfigured ? "env_key" : db.adminBootstrap ? "claimed" : "unclaimed",
      requiresInitialClaim: !envConfigured && !db.adminBootstrap,
      verified: Boolean(session),
      expiresAt: session ? new Date(session.exp).toISOString() : null,
      claimedBy: db.adminBootstrap?.claimedBy || null,
      claimedAt: db.adminBootstrap?.claimedAt || null
    });
  });
  app2.post("/api/admin/bootstrap/claim", async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({ error: "Too many attempts. Please wait 5 minutes and try again." });
      return;
    }
    if (getEnvBootstrapKey()) {
      res.status(409).json({
        error: "Bootstrap key is already configured via server environment. Please verify with that key."
      });
      return;
    }
    if (db.adminBootstrap) {
      res.status(409).json({
        error: "Bootstrap credentials have already been claimed. Enter your existing Super Admin passcode."
      });
      return;
    }
    const passcode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    const actorName = typeof req.body?.actorName === "string" && req.body.actorName.trim() ? req.body.actorName.trim().slice(0, 80) : "Super Admin";
    if (passcode.length < 8 || passcode.length > 128) {
      res.status(400).json({ error: "Bootstrap passcode must be between 8 and 128 characters." });
      return;
    }
    const { saltHex, hashHex } = hashSecretScrypt(passcode);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.adminBootstrap = {
      saltHex,
      hashHex,
      claimedBy: actorName,
      claimedAt: now,
      updatedAt: now
    };
    clearAuthFailures(ip);
    const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: "prof-admin-1",
      actorName,
      role: "super_admin",
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    const auditEntry = appendAdminAudit({
      actorName,
      action: "ADMIN_BOOTSTRAP_CLAIMED",
      targetType: "system_auth",
      targetId: "super_admin_bootstrap",
      details: "First-run Super Admin bootstrap credential claimed and scrypt-hashed on server",
      severity: "critical"
    });
    await persistDb();
    setSessionCookie(res, ADMIN_SESSION_COOKIE, token, ADMIN_COOKIE_MAX_AGE_SEC);
    res.status(201).json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      auditEntry
    });
  });
  app2.post("/api/admin/auth/verify", async (req, res) => {
    const ip = getClientIp(req);
    if (isAuthRateLimited(ip)) {
      res.status(429).json({ error: "Too many failed verification attempts. Wait 5 minutes before retrying." });
      return;
    }
    const envKey = getEnvBootstrapKey();
    if (!envKey && !db.adminBootstrap) {
      res.status(412).json({
        error: "Bootstrap credentials have not been claimed yet. Complete first-run setup first."
      });
      return;
    }
    const passcode = typeof req.body?.passcode === "string" ? req.body.passcode.trim() : "";
    const actorName = typeof req.body?.actorName === "string" && req.body.actorName.trim() ? req.body.actorName.trim().slice(0, 80) : "Super Admin";
    if (!passcode) {
      res.status(400).json({ error: "Bootstrap passcode is required." });
      return;
    }
    let valid = false;
    if (envKey) {
      valid = safeEqualStrings(passcode, envKey);
    } else if (db.adminBootstrap) {
      const candidate = hashSecretScrypt(passcode, db.adminBootstrap.saltHex);
      valid = safeEqualHex(candidate.hashHex, db.adminBootstrap.hashHex);
    }
    if (!valid) {
      recordAuthFailure(ip);
      const failLog = appendAdminAudit({
        actorName,
        action: "ADMIN_AUTH_FAILED",
        targetType: "system_auth",
        targetId: "super_admin_bootstrap",
        details: `Failed Super Admin credential verification from ${ip}`,
        severity: "warning"
      });
      await persistDb();
      res.status(401).json({ error: "Invalid Super Admin bootstrap credentials.", auditEntry: failLog });
      return;
    }
    clearAuthFailures(ip);
    const expiresAt = Date.now() + ADMIN_TOKEN_TTL_MS;
    const token = signSessionToken({
      sub: "prof-admin-1",
      actorName,
      role: "super_admin",
      iat: Date.now(),
      exp: expiresAt,
      jti: crypto2.randomUUID()
    });
    const auditEntry = appendAdminAudit({
      actorName,
      action: "ADMIN_AUTH_VERIFIED",
      targetType: "system_auth",
      targetId: "super_admin_bootstrap",
      details: `Super Admin session verified (${envKey ? "env bootstrap key" : "scrypt claimed credential"})`,
      severity: "info"
    });
    await persistDb();
    setSessionCookie(res, ADMIN_SESSION_COOKIE, token, ADMIN_COOKIE_MAX_AGE_SEC);
    res.json({
      ok: true,
      token,
      expiresAt: new Date(expiresAt).toISOString(),
      auditEntry
    });
  });
  app2.post("/api/admin/auth/logout", async (req, res) => {
    const { token, viaCookie } = extractAuthCandidate(req, "super_admin");
    if (viaCookie && !isTrustedCookieMutationRequest(req)) {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
    const session = token ? verifySessionToken(token, "super_admin") : null;
    let auditEntry;
    if (session?.jti) {
      revokeTokenId(session.jti, session.exp);
      auditEntry = appendAdminAudit({
        actorName: session.actorName || "Super Admin",
        action: "ADMIN_SESSION_LOCKED",
        targetType: "system_auth",
        targetId: "super_admin_bootstrap",
        details: "Super Admin console manually locked and session cookie cleared",
        severity: "info"
      });
      await persistDb();
    }
    clearSessionCookie(res, ADMIN_SESSION_COOKIE);
    res.json({ ok: true, auditEntry });
  });
  app2.get("/api/admin/audit-logs", requireSuperAdminBearer, (_req, res) => {
    res.json({ logs: db.adminLogs });
  });
  app2.post("/api/admin/audit-logs", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const action = typeof req.body?.action === "string" ? req.body.action.trim().slice(0, 80) : "";
    const targetType = typeof req.body?.targetType === "string" ? req.body.targetType.trim().slice(0, 60) : "system";
    const targetId = typeof req.body?.targetId === "string" ? req.body.targetId.trim().slice(0, 120) : "global";
    const details = typeof req.body?.details === "string" ? req.body.details.trim().slice(0, 500) : "";
    const severity = req.body?.severity === "critical" || req.body?.severity === "warning" ? req.body.severity : "info";
    if (!action) {
      res.status(400).json({ error: "Audit action name is required." });
      return;
    }
    const entry = appendAdminAudit({
      actorName: session.actorName,
      action,
      targetType,
      targetId,
      details,
      severity
    });
    await persistDb();
    res.status(201).json({ ok: true, entry });
  });
  app2.get("/api/admin/console-data", requireSuperAdminBearer, async (_req, res) => {
    if (enforceSubscriptionExpiries()) {
      await persistDb(["subscriptions", "shops", "notifications", "adminLogs"]);
    }
    res.json({
      profiles: db.profiles.filter((p) => p.role === "super_admin" || p.role === "shop_owner"),
      shops: db.shops.map(sanitizePublicShop),
      shopTypes: db.shopTypes,
      plans: db.plans,
      subscriptions: db.subscriptions,
      platformPayments: db.platformPayments,
      tickets: db.tickets,
      adminLogs: db.adminLogs,
      systemSettings: db.systemSettings
    });
  });
  app2.patch("/api/admin/shops/:id", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const shop = db.shops.find((s) => s.id === req.params.id);
    if (!shop) {
      res.status(404).json({ error: "Shop not found." });
      return;
    }
    const patch = req.body || {};
    if (typeof patch.slug === "string") {
      const normalized = slugify(patch.slug);
      if (!normalized) {
        res.status(400).json({ error: "Slug cannot be empty." });
        return;
      }
      if (db.shops.some((s) => s.id !== shop.id && s.slug === normalized)) {
        res.status(409).json({ error: "That shop slug is already in use." });
        return;
      }
      shop.slug = normalized;
    }
    if (patch.name && typeof patch.name === "object") {
      shop.name = {
        km: String(patch.name.km ?? shop.name.km).trim().slice(0, 120),
        en: String(patch.name.en ?? shop.name.en).trim().slice(0, 120)
      };
    }
    if (patch.description && typeof patch.description === "object") {
      shop.description = {
        km: String(patch.description.km ?? shop.description.km).trim().slice(0, 400),
        en: String(patch.description.en ?? shop.description.en).trim().slice(0, 400)
      };
    }
    if (typeof patch.shopTypeSlug === "string" && db.shopTypes.some((st) => st.slug === patch.shopTypeSlug)) {
      shop.shopTypeSlug = patch.shopTypeSlug;
    }
    if (patch.currency === "USD" || patch.currency === "KHR") {
      shop.currency = patch.currency;
    }
    if (typeof patch.exchangeRate === "number" && patch.exchangeRate > 0) {
      shop.exchangeRate = patch.exchangeRate;
    }
    if (typeof patch.phone === "string") shop.phone = patch.phone.trim().slice(0, 40);
    if (typeof patch.telegramHandle === "string") shop.telegramHandle = patch.telegramHandle.trim().slice(0, 60);
    if (typeof patch.address === "string") shop.address = patch.address.trim().slice(0, 200);
    if ("adminOrderLink" in patch) {
      shop.adminOrderLink = patch.adminOrderLink ? sanitizeExternalUrl(patch.adminOrderLink) : void 0;
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "ADMIN_EDIT_SHOP",
      targetType: "shop",
      targetId: shop.id,
      details: `Super Admin updated shop details (${shop.slug})`,
      severity: "warning"
    });
    await persistDb();
    res.json({ ok: true, shop: sanitizePublicShop(shop), auditEntry });
  });
  app2.post("/api/admin/shops/:id/status", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const shop = db.shops.find((s) => s.id === req.params.id);
    if (!shop) {
      res.status(404).json({ error: "Shop not found." });
      return;
    }
    const status = req.body?.status;
    if (status !== "active" && status !== "suspended" && status !== "disabled") {
      res.status(400).json({ error: "Invalid shop status." });
      return;
    }
    shop.status = status;
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: `SET_SHOP_STATUS_${status.toUpperCase()}`,
      targetType: "shop",
      targetId: shop.id,
      details: `Updated shop status to ${status} (business data preserved)`,
      severity: status === "suspended" ? "warning" : "info"
    });
    await persistDb();
    res.json({ ok: true, shop: sanitizePublicShop(shop), auditEntry });
  });
  app2.patch("/api/admin/plans/:id", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const plan = db.plans.find((p) => p.id === req.params.id);
    if (!plan) {
      res.status(404).json({ error: "Plan not found." });
      return;
    }
    if (typeof req.body?.priceMonthly === "number" && req.body.priceMonthly >= 0) {
      plan.priceMonthly = req.body.priceMonthly;
    }
    if (typeof req.body?.productLimit === "number" && req.body.productLimit >= 1) {
      plan.productLimit = Math.floor(req.body.productLimit);
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "UPDATE_SUBSCRIPTION_PLAN",
      targetType: "subscription_plan",
      targetId: plan.id,
      details: `Updated plan "${plan.name.en}" ($${plan.priceMonthly}/mo, ${plan.productLimit} products)`,
      severity: "critical"
    });
    await persistDb();
    res.json({ ok: true, plan, auditEntry });
  });
  app2.post("/api/admin/platform-payments/:id/review", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const target = db.platformPayments.find((p) => p.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "Platform payment not found." });
      return;
    }
    const decision = req.body?.decision === "Paid" ? "Paid" : req.body?.decision === "Rejected" ? "Rejected" : null;
    if (!decision) {
      res.status(400).json({ error: "Decision must be Paid or Rejected." });
      return;
    }
    const note = typeof req.body?.note === "string" ? req.body.note.trim().slice(0, 240) : "";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    target.status = decision;
    target.reviewedBy = session.actorName;
    target.reviewedAt = now;
    if (note) {
      target.note = note;
    }
    const shop = db.shops.find((s) => s.id === target.shopId);
    const ownerProfile = shop ? db.profiles.find((p) => p.id === shop.ownerId) : void 0;
    const sub = db.subscriptions.find((s) => s.shopId === target.shopId);
    if (decision === "Paid") {
      const matchedPlan = (target.planId ? db.plans.find((pl) => pl.id === target.planId) : void 0) || db.plans.find((pl) => target.planName.includes(pl.name.en)) || db.plans.find((pl) => pl.code === "pro");
      if (sub && matchedPlan) {
        const currentEndMs = new Date(sub.endsAt).getTime();
        const baseMs = !sub.isTrial && sub.status === "active" && currentEndMs > Date.now() ? currentEndMs : Date.now();
        sub.planId = matchedPlan.id;
        sub.status = "active";
        sub.isTrial = false;
        sub.startsAt = now;
        sub.endsAt = new Date(baseMs + 30 * 864e5).toISOString();
      }
      if (shop && (shop.status === "disabled" || shop.disabledReason === "subscription_expired")) {
        shop.status = "active";
        shop.disabledReason = void 0;
      }
      if (shop) {
        db.notifications.unshift({
          id: `notif-sub-ok-${Date.now()}`,
          shopId: shop.id,
          channel: "in_app",
          type: "payment_approved",
          title: {
            km: "\u1780\u17B6\u179A\u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6\u178F\u17D2\u179A\u17BC\u179C\u1794\u17B6\u1793\u17A2\u1793\u17BB\u1798\u17D0\u178F \xB7 \u17A0\u17B6\u1784\u178A\u17C6\u178E\u17BE\u179A\u1780\u17B6\u179A\u179C\u17B7\u1789\u17A0\u17BE\u1799",
            en: "Subscription Approved \xB7 Shop Is Live!"
          },
          message: {
            km: `\u1782\u1798\u17D2\u179A\u17C4\u1784 ${target.planName} \u178F\u17D2\u179A\u17BC\u179C\u1794\u17B6\u1793\u1794\u17BE\u1780\u178A\u17C6\u178E\u17BE\u179A\u1780\u17B6\u179A \u17E3\u17E0 \u1790\u17D2\u1784\u17C3\u17D4 \u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u17A2\u17B6\u1785\u1791\u1791\u17BD\u179B\u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u1794\u17B6\u1793\u1792\u1798\u17D2\u1798\u178F\u17B6\u17D4`,
            en: `Your ${target.planName} plan is active for 30 days and your storefront is live.`
          },
          read: false,
          eventKey: `sub_paid:${target.id}`,
          createdAt: now
        });
        if (ownerProfile?.telegramUserId) {
          void sendTelegramBotAlert({
            chatId: ownerProfile.telegramUserId,
            text: `\u2705 \u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6\u178F\u17D2\u179A\u17BC\u179C\u1794\u17B6\u1793\u17A2\u1793\u17BB\u1798\u17D0\u178F!
\u{1F3EA} ${shop.name.km} (${shop.name.en})
\u{1F4E6} ${target.planName}
\u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u1780\u17C6\u1796\u17BB\u1784\u1794\u17BE\u1780\u178A\u17C6\u178E\u17BE\u179A\u1780\u17B6\u179A\u179C\u17B7\u1789\u179F\u1798\u17D2\u179A\u17B6\u1794\u17CB\u179A\u1799\u17C8\u1796\u17C1\u179B \u17E3\u17E0 \u1790\u17D2\u1784\u17C3\u17D4`
          });
        }
      }
    } else if (decision === "Rejected") {
      if (sub && new Date(sub.endsAt).getTime() <= Date.now()) {
        sub.status = "expired";
      }
      if (shop) {
        db.notifications.unshift({
          id: `notif-sub-rej-${Date.now()}`,
          shopId: shop.id,
          channel: "in_app",
          type: "payment_rejected",
          title: {
            km: "\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A\u1782\u1798\u17D2\u179A\u17C4\u1784\u179F\u17C1\u179C\u17B6\u178F\u17D2\u179A\u17BC\u179C\u1794\u17B6\u1793\u1794\u178A\u17B7\u179F\u17C1\u1792",
            en: "Subscription Receipt Rejected"
          },
          message: {
            km: note || "\u179F\u17BC\u1798\u1796\u17B7\u1793\u17B7\u178F\u17D2\u1799 \u1793\u17B7\u1784\u1795\u17D2\u1791\u17BB\u1780\u17A1\u17BE\u1784\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A\u1794\u1784\u17CB\u1794\u17D2\u179A\u17B6\u1780\u17CB\u178F\u17D2\u179A\u17B9\u1798\u178F\u17D2\u179A\u17BC\u179C\u1798\u17D2\u178F\u1784\u1791\u17C0\u178F\u17D4",
            en: note || "Please verify your transfer and upload a valid payment receipt again."
          },
          read: false,
          eventKey: `sub_rej:${target.id}`,
          createdAt: now
        });
      }
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: decision === "Paid" ? "APPROVE_PLATFORM_PAYMENT" : "REJECT_PLATFORM_PAYMENT",
      targetType: "platform_payment",
      targetId: target.id,
      details: `${decision} $${target.amount.toFixed(2)} for ${target.shopName}${decision === "Paid" ? " (subscription +30d, shop active)" : ""}${note ? ` (${note})` : ""}`,
      severity: decision === "Paid" ? "info" : "warning"
    });
    await persistDb();
    res.json({
      ok: true,
      payment: target,
      subscriptions: db.subscriptions,
      shops: db.shops.map(sanitizePublicShop),
      auditEntry
    });
  });
  app2.post("/api/admin/subscriptions/:shopId/manage", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const shop = db.shops.find((s) => s.id === req.params.shopId);
    const sub = db.subscriptions.find((s) => s.shopId === req.params.shopId);
    if (!shop || !sub) {
      res.status(404).json({ error: "Shop subscription not found." });
      return;
    }
    const action = req.body?.action;
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (action === "expire_now") {
      sub.endsAt = new Date(Date.now() - 6e4).toISOString();
      sub.status = "expired";
      shop.status = "disabled";
      shop.disabledReason = "subscription_expired";
      const auditEntry = appendAdminAudit({
        actorName: session.actorName,
        action: "EXPIRE_SUBSCRIPTION_NOW",
        targetType: "subscription",
        targetId: sub.id,
        details: `Expired subscription and auto-closed shop "${shop.name.en}" (/${shop.slug})`,
        severity: "warning"
      });
      await persistDb();
      res.json({
        ok: true,
        subscriptions: db.subscriptions,
        shops: db.shops.map(sanitizePublicShop),
        auditEntry
      });
      return;
    }
    if (action === "activate_30d") {
      const planId = typeof req.body?.planId === "string" ? req.body.planId.trim() : "";
      const targetPlan = db.plans.find((p) => p.id === planId) || db.plans.find((p) => p.code === "pro") || db.plans[0];
      if (targetPlan) sub.planId = targetPlan.id;
      sub.status = "active";
      sub.isTrial = false;
      sub.startsAt = now;
      sub.endsAt = new Date(Date.now() + 30 * 864e5).toISOString();
      shop.status = "active";
      shop.disabledReason = void 0;
      const auditEntry = appendAdminAudit({
        actorName: session.actorName,
        action: "ACTIVATE_SUBSCRIPTION_30D",
        targetType: "subscription",
        targetId: sub.id,
        details: `Activated 30-day subscription and reopened shop "${shop.name.en}" (/${shop.slug})`,
        severity: "info"
      });
      await persistDb();
      res.json({
        ok: true,
        subscriptions: db.subscriptions,
        shops: db.shops.map(sanitizePublicShop),
        auditEntry
      });
      return;
    }
    res.status(400).json({ error: "Unsupported subscription management action." });
  });
  app2.post("/api/admin/tickets/:id/resolve", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const target = db.tickets.find((t) => t.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: "Ticket not found." });
      return;
    }
    const reply = typeof req.body?.reply === "string" && req.body.reply.trim() ? req.body.reply.trim().slice(0, 800) : "Resolved by support.";
    target.status = "resolved";
    target.reply = reply;
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "RESOLVE_SUPPORT_TICKET",
      targetType: "support_ticket",
      targetId: target.id,
      details: `Resolved ticket "${target.subject}" for ${target.shopName}`,
      severity: "info"
    });
    await persistDb();
    res.json({ ok: true, ticket: target, auditEntry });
  });
  app2.patch("/api/admin/settings", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const body = req.body || {};
    if (typeof body.botUsername === "string" && body.botUsername.trim()) {
      db.systemSettings.botUsername = body.botUsername.trim().slice(0, 80);
    }
    if (typeof body.defaultExchangeRate === "number" && body.defaultExchangeRate > 0) {
      db.systemSettings.defaultExchangeRate = Math.round(body.defaultExchangeRate);
    }
    if (typeof body.rateLimitPerMin === "number" && body.rateLimitPerMin >= 5) {
      db.systemSettings.rateLimitPerMin = Math.min(200, Math.round(body.rateLimitPerMin));
    }
    if (typeof body.freeTrialDays === "number" && body.freeTrialDays >= 1 && body.freeTrialDays <= 90) {
      db.systemSettings.freeTrialDays = Math.round(body.freeTrialDays);
    }
    if (typeof body.platformQrBankName === "string") {
      db.systemSettings.platformQrBankName = body.platformQrBankName.trim().slice(0, 80);
    }
    if (typeof body.platformQrAccountName === "string") {
      db.systemSettings.platformQrAccountName = body.platformQrAccountName.trim().slice(0, 80);
    }
    if (typeof body.platformQrAccountNumber === "string") {
      db.systemSettings.platformQrAccountNumber = body.platformQrAccountNumber.trim().slice(0, 60);
    }
    if ("platformQrImageUrl" in body) {
      db.systemSettings.platformQrImageUrl = body.platformQrImageUrl ? sanitizeImageValue(body.platformQrImageUrl, { allowAssetPath: true, allowExistingSvg: true }) : void 0;
    }
    if (typeof body.superAdminTelegramChatId === "string") {
      db.systemSettings.superAdminTelegramChatId = body.superAdminTelegramChatId.trim().replace(/[^0-9-]/g, "").slice(0, 40);
    }
    if (typeof body.superAdminTelegramHandle === "string") {
      db.systemSettings.superAdminTelegramHandle = body.superAdminTelegramHandle.trim().slice(0, 80);
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "UPDATE_SYSTEM_SETTINGS",
      targetType: "system_settings",
      targetId: "global",
      details: `Updated platform settings (bot=${db.systemSettings.botUsername}, trial=${db.systemSettings.freeTrialDays || 14}d, rate=${db.systemSettings.defaultExchangeRate})`,
      severity: "critical"
    });
    await persistDb();
    res.json({ ok: true, systemSettings: db.systemSettings, auditEntry });
  });
  app2.get("/api/admin/storage/status", requireSuperAdminBearer, (_req, res) => {
    res.json({ ok: true, ...getStorageDiagnostics() });
  });
  app2.post("/api/admin/storage/sync-supabase", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const result = await syncAllDataToSupabase();
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "SUPABASE_FULL_SYNC",
      targetType: "database",
      targetId: "supabase",
      details: `Synced ${result.collectionsSynced} collections and ${result.relationalTablesSynced} relational tables to Supabase`,
      severity: "info"
    });
    await persistDb(["adminLogs"]);
    res.json({ ...result, auditEntry });
  });
  app2.get("/api/admin/telegram/status", requireSuperAdminBearer, async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    const webhookSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith("https://") ? origin : null;
    const suggestedWebhookUrl = `${origin}/api/telegram/webhook`;
    const superAdminChatId = (db.systemSettings.superAdminTelegramChatId || "").trim();
    let botApiReachable = false;
    let botInfo = null;
    let webhookInfo = null;
    let botApiError = null;
    if (botToken) {
      const [meRes, whRes] = await Promise.all([
        callTelegramBotMethod(botToken, "getMe"),
        callTelegramBotMethod(botToken, "getWebhookInfo")
      ]);
      if (meRes.ok && meRes.result) {
        botApiReachable = true;
        botInfo = {
          id: meRes.result.id,
          username: meRes.result.username,
          firstName: meRes.result.first_name
        };
      } else {
        botApiError = meRes.error || "Could not reach Telegram Bot API.";
      }
      if (whRes.ok && whRes.result) {
        webhookInfo = {
          url: whRes.result.url || "",
          hasCustomCertificate: Boolean(whRes.result.has_custom_certificate),
          pendingUpdateCount: Number(whRes.result.pending_update_count || 0),
          lastErrorMessage: whRes.result.last_error_message || void 0
        };
      }
    }
    res.json({
      ok: true,
      botTokenConfigured: Boolean(botToken),
      botTokenFormatOk: /^\d{6,15}:[A-Za-z0-9_-]{20,}$/.test(botToken),
      webhookSecretConfigured: Boolean(webhookSecret),
      superAdminChatConfigured: isValidTelegramChatId(superAdminChatId),
      httpsAppReady: Boolean(httpsOrigin),
      suggestedWebhookUrl,
      botApiReachable,
      botApiError,
      botInfo,
      webhookInfo
    });
  });
  app2.post("/api/admin/telegram/set-webhook", requireSuperAdminBearer, async (req, res) => {
    const session = req.adminSession;
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(400).json({ error: "TELEGRAM_BOT_TOKEN is not configured on the server." });
      return;
    }
    const origin = resolvePublicAppOrigin(req);
    if (!origin.startsWith("https://")) {
      res.status(400).json({
        error: `Telegram requires an HTTPS webhook URL. Current resolved origin is "${origin}". Set VITE_APP_URL=https://... or open from your HTTPS Vercel/production domain.`
      });
      return;
    }
    const webhookUrl = `${origin}/api/telegram/webhook`;
    const webhookSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const setRes = await callTelegramBotMethod(botToken, "setWebhook", {
      url: webhookUrl,
      ...webhookSecret ? { secret_token: webhookSecret } : {},
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false
    });
    if (!setRes.ok) {
      res.status(502).json({ error: setRes.error || "Telegram setWebhook failed." });
      return;
    }
    await callTelegramBotMethod(botToken, "setMyCommands", {
      commands: [
        { command: "start", description: "Open SUPER MINI SHOP / \u1794\u17BE\u1780\u1780\u1798\u17D2\u1798\u179C\u17B7\u1792\u17B8\u17A0\u17B6\u1784" },
        { command: "myshop", description: "Manage my shop / \u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u1781\u17D2\u1789\u17BB\u17C6" },
        { command: "help", description: "Bot guide & support / \u1787\u17C6\u1793\u17BD\u1799\u1780\u17B6\u179A\u1794\u17D2\u179A\u17BE\u1794\u17D2\u179A\u17B6\u179F\u17CB" }
      ]
    });
    const auditEntry = appendAdminAudit({
      actorName: session.actorName,
      action: "TELEGRAM_SET_WEBHOOK",
      targetType: "telegram_bot",
      targetId: "webhook",
      details: `Registered Telegram webhook -> ${webhookUrl}`,
      severity: "info"
    });
    await persistDb(["adminLogs"]);
    res.json({ ok: true, webhookUrl, auditEntry });
  });
  app2.post("/api/admin/telegram/test", requireSuperAdminBearer, async (req, res) => {
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    if (!botToken) {
      res.status(400).json({ error: "TELEGRAM_BOT_TOKEN is not configured on the server." });
      return;
    }
    const chatId = (db.systemSettings.superAdminTelegramChatId || "").trim();
    if (!isValidTelegramChatId(chatId)) {
      res.status(400).json({
        error: "Configure a valid numeric Super Admin Telegram Chat ID first (then send /start to your bot)."
      });
      return;
    }
    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith("https://") ? origin : null;
    const sendRes = await sendTelegramBotAlertDetailed({
      chatId,
      text: [
        "\u2705 SUPER MINI SHOP \xB7 Telegram Bot Test Successful!",
        `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`,
        `\u{1F916} Bot Handle: ${db.systemSettings.botUsername || "@SuperMiniShopBot"}`,
        `\u{1F5C4}\uFE0F Storage: Supabase PostgreSQL (${db.shops.length} shops, ${db.orders.length} orders)`,
        `\u{1F310} App URL: ${origin}`
      ].join("\n"),
      replyMarkup: httpsOrigin ? {
        inline_keyboard: [
          [{ text: "\u{1F6E1}\uFE0F Open Super Admin", web_app: { url: `${httpsOrigin}/#/admin` } }]
        ]
      } : void 0
    });
    if (!sendRes.ok) {
      res.status(502).json({ error: sendRes.error || "Failed to deliver Telegram test message." });
      return;
    }
    res.json({ ok: true });
  });
  app2.post("/api/telegram/webhook", async (req, res) => {
    const expectedSecret = cleanServerEnv(process.env.TELEGRAM_WEBHOOK_SECRET);
    const headerSecret = String(req.headers["x-telegram-bot-api-secret-token"] || "").trim();
    if (expectedSecret && (!headerSecret || !safeEqualStrings(headerSecret, expectedSecret))) {
      res.status(401).json({ error: "Unauthorized webhook secret." });
      return;
    }
    const update = req.body || {};
    const botToken = cleanServerEnv(process.env.TELEGRAM_BOT_TOKEN);
    const origin = resolvePublicAppOrigin(req);
    const httpsOrigin = origin.startsWith("https://") ? origin : null;
    if (update.callback_query?.id) {
      if (botToken) {
        await callTelegramBotMethod(botToken, "answerCallbackQuery", {
          callback_query_id: update.callback_query.id
        });
      }
      const cbChatId = update.callback_query.message?.chat?.id !== void 0 ? String(update.callback_query.message.chat.id).trim() : update.callback_query.from?.id !== void 0 ? String(update.callback_query.from.id).trim() : "";
      if (isValidTelegramChatId(cbChatId) && update.callback_query.data === "help") {
        await sendTelegramBotAlertDetailed({
          chatId: cbChatId,
          text: [
            "\u{1F4D8} \u1787\u17C6\u1793\u17BD\u1799 SUPER MINI SHOP Bot",
            "\u2022 /start \u2014 \u1794\u17BE\u1780\u1780\u1798\u17D2\u1798\u179C\u17B7\u1792\u17B8\u1794\u1784\u17D2\u1780\u17BE\u178F \u17AC\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784",
            "\u2022 /myshop \u2014 \u1798\u17BE\u179B\u1796\u17D0\u178F\u17CC\u1798\u17B6\u1793\u17A0\u17B6\u1784 \u1793\u17B7\u1784\u1794\u17BE\u1780\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784",
            "\u2022 \u179A\u17B6\u179B\u17CB\u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u1790\u17D2\u1798\u17B8 \u1793\u17B9\u1784\u1795\u17D2\u1789\u17BE\u179F\u17B6\u179A\u1787\u17BC\u1793\u178A\u17C6\u178E\u17B9\u1784\u1798\u1780\u1791\u17B8\u1793\u17C1\u17C7\u1797\u17D2\u179B\u17B6\u1798\u17D7!"
          ].join("\n")
        });
      }
      res.json({ ok: true });
      return;
    }
    const messageText = typeof update?.message?.text === "string" ? update.message.text.trim() : "";
    const chatIdRaw = update?.message?.chat?.id !== void 0 ? String(update.message.chat.id).trim() : "";
    if (!isValidTelegramChatId(chatIdRaw)) {
      res.json({ ok: true });
      return;
    }
    const senderId = update?.message?.from?.id !== void 0 ? String(update.message.from.id).trim() : chatIdRaw;
    const senderUsername = (update?.message?.from?.username || "").replace(/^@/, "").toLowerCase();
    const ownerProfile = db.profiles.find(
      (p) => p.telegramUserId === senderId || p.telegramUserId === chatIdRaw || senderUsername && p.username.toLowerCase() === senderUsername
    );
    const ownerShop = ownerProfile ? db.shops.find((s) => s.ownerId === ownerProfile.id) : void 0;
    const cmd = messageText.split(/\s+/)[0]?.toLowerCase() || "";
    if (cmd.startsWith("/help") || /^help$/i.test(messageText)) {
      const supportHandle = db.systemSettings.superAdminTelegramHandle || "";
      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: [
          "\u{1F4D8} \u1787\u17C6\u1793\u17BD\u1799 SUPER MINI SHOP Bot \xB7 Help",
          "\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501",
          "1\uFE0F\u20E3 \u1785\u17BB\u1785\u1794\u17CA\u17BC\u178F\u17BB\u1784\u1781\u17B6\u1784\u1780\u17D2\u179A\u17C4\u1798\u178A\u17BE\u1798\u17D2\u1794\u17B8\u1794\u1784\u17D2\u1780\u17BE\u178F\u17A0\u17B6\u1784\u1780\u17D2\u1793\u17BB\u1784 \u17E1\u17E0 \u179C\u17B7\u1793\u17B6\u1791\u17B8 (1 Telegram = 1 Shop)",
          "2\uFE0F\u20E3 \u1794\u17D2\u179A\u17BE /myshop \u178A\u17BE\u1798\u17D2\u1794\u17B8\u1794\u17BE\u1780\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784 \u1793\u17B7\u1784\u178F\u17C6\u178E\u179B\u1780\u17CB\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780",
          "3\uFE0F\u20E3 \u1796\u17C1\u179B\u17A2\u178F\u17B7\u1790\u17B7\u1787\u1793\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789 \u17AC\u1795\u17D2\u1789\u17BE\u179C\u17B7\u1780\u17D2\u1780\u1799\u1794\u178F\u17D2\u179A QR Bot \u1793\u17B9\u1784\u1795\u17D2\u1789\u17BE\u179F\u17B6\u179A\u1794\u17D2\u179A\u17B6\u1794\u17CB\u1797\u17D2\u179B\u17B6\u1798\u17D7",
          supportHandle ? `\u{1F4AC} \u1791\u17B6\u1780\u17CB\u1791\u1784 Admin: ${supportHandle}` : ""
        ].filter(Boolean).join("\n"),
        replyMarkup: httpsOrigin ? {
          inline_keyboard: [
            [
              {
                text: ownerShop ? "\u{1F3EA} \u1794\u17BE\u1780\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784" : "\u{1F680} \u1794\u1784\u17D2\u1780\u17BE\u178F\u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u1781\u17D2\u1789\u17BB\u17C6",
                web_app: { url: ownerShop ? `${httpsOrigin}/#/owner` : `${httpsOrigin}/#/onboarding` }
              }
            ]
          ]
        } : void 0
      });
      res.json({ ok: result.ok, ...result.error ? { error: result.error } : {} });
      return;
    }
    if (cmd.startsWith("/myshop") || cmd.startsWith("/orders")) {
      if (ownerShop) {
        const shopOrdersCount = db.orders.filter((o) => o.shopId === ownerShop.id).length;
        const pendingOrdersCount = db.orders.filter(
          (o) => o.shopId === ownerShop.id && o.status === "Pending"
        ).length;
        const storefrontUrl = `${origin}/#/shop/${ownerShop.slug}`;
        const ownerAdminUrl = `${origin}/#/owner`;
        const result2 = await sendTelegramBotAlertDetailed({
          chatId: chatIdRaw,
          text: [
            `\u{1F3EA} ${ownerShop.name.km} (${ownerShop.name.en})`,
            `\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`,
            `\u{1F517} \u178F\u17C6\u178E\u17A0\u17B6\u1784: ${storefrontUrl}`,
            `\u{1F4CA} \u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u179F\u179A\u17BB\u1794: ${shopOrdersCount} (\u179A\u1784\u17CB\u1785\u17B6\u17C6: ${pendingOrdersCount})`,
            `\u{1F7E2} \u179F\u17D2\u1790\u17B6\u1793\u1797\u17B6\u1796: ${ownerShop.status === "active" ? "\u1780\u17C6\u1796\u17BB\u1784\u1794\u17BE\u1780\u179B\u1780\u17CB \xB7 Active" : "\u1794\u17B6\u1793\u1795\u17D2\u17A2\u17B6\u1780 \xB7 Disabled"}`
          ].join("\n"),
          replyMarkup: httpsOrigin ? {
            inline_keyboard: [
              [{ text: "\u{1F4E6} Open Shop Admin / \u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784", web_app: { url: `${httpsOrigin}/#/owner` } }],
              [{ text: "\u{1F6CD}\uFE0F Open Storefront / \u1798\u17BE\u179B\u17A0\u17B6\u1784", web_app: { url: `${httpsOrigin}/#/shop/${ownerShop.slug}` } }]
            ]
          } : {
            inline_keyboard: [[{ text: "\u{1F4E6} Open Shop Admin", url: ownerAdminUrl }]]
          }
        });
        res.json({ ok: result2.ok, ...result2.error ? { error: result2.error } : {} });
        return;
      }
      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: httpsOrigin ? "\u{1F6CD}\uFE0F \u17A2\u17D2\u1793\u1780\u1798\u17B7\u1793\u1791\u17B6\u1793\u17CB\u1798\u17B6\u1793\u17A0\u17B6\u1784\u1793\u17C5\u17A1\u17BE\u1799\u1791\u17C1!\n\u1785\u17BB\u1785\u1794\u17CA\u17BC\u178F\u17BB\u1784\u1781\u17B6\u1784\u1780\u17D2\u179A\u17C4\u1798\u178A\u17BE\u1798\u17D2\u1794\u17B8\u1794\u1784\u17D2\u1780\u17BE\u178F\u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u178A\u17C4\u1799\u17A5\u178F\u1782\u17B7\u178F\u1790\u17D2\u179B\u17C3\u17D6" : `\u{1F6CD}\uFE0F You don't have a shop yet. Create one here: ${origin}/#/onboarding`,
        replyMarkup: httpsOrigin ? {
          inline_keyboard: [
            [{ text: "\u{1F680} \u1794\u1784\u17D2\u1780\u17BE\u178F\u17A0\u17B6\u1784\u17A5\u17A1\u17BC\u179C\u1793\u17C1\u17C7 \xB7 Create Shop", web_app: { url: `${httpsOrigin}/#/onboarding` } }]
          ]
        } : void 0
      });
      res.json({ ok: result.ok, ...result.error ? { error: result.error } : {} });
      return;
    }
    if (cmd.startsWith("/start")) {
      const startParam = messageText.slice(cmd.length).trim();
      const targetShopSlug = startParam.startsWith("shop_") ? startParam.slice("shop_".length) : "";
      const linkedShop = targetShopSlug ? db.shops.find((s) => s.slug.toLowerCase() === targetShopSlug.toLowerCase()) : void 0;
      if (linkedShop && httpsOrigin) {
        const result2 = await sendTelegramBotAlertDetailed({
          chatId: chatIdRaw,
          text: `\u{1F6CD}\uFE0F \u179F\u17BC\u1798\u179F\u17D2\u179C\u17B6\u1782\u1798\u1793\u17CD\u1798\u1780\u1780\u17B6\u1793\u17CB ${linkedShop.name.km} (${linkedShop.name.en})!
\u1785\u17BB\u1785\u1794\u17CA\u17BC\u178F\u17BB\u1784\u1781\u17B6\u1784\u1780\u17D2\u179A\u17C4\u1798\u178A\u17BE\u1798\u17D2\u1794\u17B8\u1798\u17BE\u179B\u1791\u17C6\u1793\u17B7\u1789 \u1793\u17B7\u1784\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u17D6`,
          replyMarkup: {
            inline_keyboard: [
              [{ text: `\u{1F6CD}\uFE0F \u1794\u17BE\u1780\u17A0\u17B6\u1784 ${linkedShop.name.en}`, web_app: { url: `${httpsOrigin}/#/shop/${linkedShop.slug}` } }]
            ]
          }
        });
        res.json({ ok: result2.ok, ...result2.error ? { error: result2.error } : {} });
        return;
      }
      const replyMarkup = httpsOrigin ? ownerShop ? {
        inline_keyboard: [
          [{ text: "\u{1F4E6} \u1794\u17BE\u1780\u1795\u17D2\u1791\u17B6\u17C6\u1784\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784 \xB7 Shop Admin", web_app: { url: `${httpsOrigin}/#/owner` } }],
          [{ text: "\u{1F6CD}\uFE0F \u1798\u17BE\u179B\u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u1781\u17D2\u1789\u17BB\u17C6 \xB7 Storefront", web_app: { url: `${httpsOrigin}/#/shop/${ownerShop.slug}` } }],
          [{ text: "\u2139\uFE0F \u1787\u17C6\u1793\u17BD\u1799 \xB7 Help", callback_data: "help" }]
        ]
      } : {
        inline_keyboard: [
          [{ text: "\u{1F680} \u1794\u17BE\u1780 SUPER MINI SHOP \xB7 Create Shop", web_app: { url: `${httpsOrigin}/#/onboarding` } }],
          [{ text: "\u2139\uFE0F \u1787\u17C6\u1793\u17BD\u1799 \xB7 Help", callback_data: "help" }]
        ]
      } : void 0;
      const result = await sendTelegramBotAlertDetailed({
        chatId: chatIdRaw,
        text: ownerShop ? `\u{1F44B} \u179F\u17BC\u1798\u179F\u17D2\u179C\u17B6\u1782\u1798\u1793\u17CD\u1780\u17B6\u179A\u178F\u17D2\u179A\u17A1\u1794\u17CB\u1798\u1780\u179C\u17B7\u1789, ${ownerProfile?.firstName || "Merchant"}!
\u{1F3EA} \u17A0\u17B6\u1784\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u17D6 ${ownerShop.name.km} (/${ownerShop.slug})
\u1785\u17BB\u1785\u1794\u17CA\u17BC\u178F\u17BB\u1784\u1781\u17B6\u1784\u1780\u17D2\u179A\u17C4\u1798\u178A\u17BE\u1798\u17D2\u1794\u17B8\u1782\u17D2\u179A\u1794\u17CB\u1782\u17D2\u179A\u1784\u17A0\u17B6\u1784 \u17AC\u1798\u17BE\u179B\u1780\u17B6\u179A\u1794\u1789\u17D2\u1787\u17B6\u1791\u17B7\u1789\u17D6` : httpsOrigin ? `\u{1F6CD}\uFE0F \u179F\u17BC\u1798\u179F\u17D2\u179C\u17B6\u1782\u1798\u1793\u17CD\u1798\u1780\u1780\u17B6\u1793\u17CB SUPER MINI SHOP!
Telegram ID \u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u1782\u17BA ${chatIdRaw}\u17D4 \u1785\u17BB\u1785\u1794\u17CA\u17BC\u178F\u17BB\u1784\u1781\u17B6\u1784\u1780\u17D2\u179A\u17C4\u1798\u178A\u17BE\u1798\u17D2\u1794\u17B8\u1794\u1784\u17D2\u1780\u17BE\u178F\u17A0\u17B6\u1784\u17A2\u1793\u17A1\u17B6\u1789\u179A\u1794\u179F\u17CB\u17A2\u17D2\u1793\u1780\u1797\u17D2\u179B\u17B6\u1798\u17D7\u17D6` : `\u{1F6CD}\uFE0F Welcome to SUPER MINI SHOP!
Open app: ${origin}`,
        replyMarkup
      });
      res.json({ ok: result.ok, ...result.error ? { error: result.error } : {} });
      return;
    }
    res.json({ ok: true });
  });
  app2.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });
  app2.use((err, req, res, _next) => {
    console.error("Unhandled server error:", err);
    if (res.headersSent) return;
    if (req.path.startsWith("/api/")) {
      res.status(500).json({ error: "Internal server error." });
      return;
    }
    res.status(500).send("Internal server error.");
  });
  return app2;
}

// server/vercelEntry.ts
var app = createApiApp();
var config = {
  api: {
    bodyParser: false
  }
};
var vercelEntry_default = app;
export {
  config,
  vercelEntry_default as default
};
