import { BatchAllocation, InventoryProduct, ProductUnitConfig, StockDisplayMode } from '../types';

export interface MultiUnitPreset {
  id: string;
  label: string;
  categoryHint: string;
  baseUnit: string;
  purchaseUnit: string;
  purchaseConversion: number;
  extraUnits: {
    unitName: string;
    conversionToBase: number;
    isSellable?: boolean;
  }[];
}

export const MULTI_UNIT_PRESETS: MultiUnitPreset[] = [
  {
    id: 'retail-matchbox',
    label: 'Retail: Box -> Matchbox',
    categoryHint: 'Matches, pens, batteries',
    baseUnit: 'Matchbox',
    purchaseUnit: 'Box',
    purchaseConversion: 50,
    extraUnits: [{ unitName: 'Box', conversionToBase: 50, isSellable: true }],
  },
  {
    id: 'pharmacy-medicine',
    label: 'Pharmacy: Carton -> Packet -> Strip -> Tablet',
    categoryHint: 'Tablets, capsules, blisters',
    baseUnit: 'Tablet',
    purchaseUnit: 'Carton',
    purchaseConversion: 1000,
    extraUnits: [
      { unitName: 'Strip', conversionToBase: 10, isSellable: true },
      { unitName: 'Packet', conversionToBase: 100, isSellable: true },
      { unitName: 'Carton', conversionToBase: 1000, isSellable: true },
    ],
  },
  {
    id: 'supermarket-soda',
    label: 'Supermarket: Crate -> Bottle',
    categoryHint: 'Soda, water, beer, juice',
    baseUnit: 'Bottle',
    purchaseUnit: 'Crate',
    purchaseConversion: 24,
    extraUnits: [
      { unitName: 'Half Crate', conversionToBase: 12, isSellable: true },
      { unitName: 'Crate', conversionToBase: 24, isSellable: true },
    ],
  },
  {
    id: 'wholesale-sugar',
    label: 'Wholesale: Sack -> kg',
    categoryHint: 'Sugar, rice, flour, beans',
    baseUnit: 'kg',
    purchaseUnit: 'Sack',
    purchaseConversion: 50,
    extraUnits: [{ unitName: 'Sack', conversionToBase: 50, isSellable: true }],
  },
  {
    id: 'hardware-nails',
    label: 'Hardware: Box -> Piece',
    categoryHint: 'Nails, screws, bolts',
    baseUnit: 'Piece',
    purchaseUnit: 'Box',
    purchaseConversion: 100,
    extraUnits: [{ unitName: 'Box', conversionToBase: 100, isSellable: true }],
  },
  {
    id: 'cosmetics-soap',
    label: 'Cosmetics: Carton -> Bar',
    categoryHint: 'Soap bars, creams, lotions',
    baseUnit: 'Bar',
    purchaseUnit: 'Carton',
    purchaseConversion: 24,
    extraUnits: [
      { unitName: 'Dozen', conversionToBase: 12, isSellable: true },
      { unitName: 'Carton', conversionToBase: 24, isSellable: true },
    ],
  },
];

const INVARIANT_PLURAL_UNITS = new Set([
  'kg',
  'g',
  'mg',
  'l',
  'lt',
  'ltr',
  'ml',
  'pcs',
  'pc',
  'oz',
  'lb',
  'lbs',
  'm',
  'cm',
  'mm',
  'ft',
  'doz',
  'dozen',
  'pair',
]);

export function roundStockQty(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10000) / 10000;
}

export function roundCurrency(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function formatQtyNumber(val: number): string {
  const rounded = roundStockQty(val);
  if (Number.isInteger(rounded)) return rounded.toLocaleString();
  return rounded.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export function pluralizeUnitName(unitName: string, qty: number): string {
  const raw = (unitName || 'unit').trim();
  if (!raw) return 'units';
  const absQty = Math.abs(roundStockQty(qty));
  if (absQty === 1) return raw;
  const lower = raw.toLowerCase();
  if (INVARIANT_PLURAL_UNITS.has(lower)) return raw;
  if (/(s|x|z|ch|sh)$/i.test(raw)) {
    if (raw.endsWith('s') && !/(ss|us|is|x|ch|sh)$/i.test(raw)) {
      return raw;
    }
    return `${raw}es`;
  }
  if (/[^aeiou]y$/i.test(raw)) {
    return `${raw.slice(0, -1)}ies`;
  }
  return `${raw}s`;
}

export function toBaseUnits(quantityInUnit: number, conversionToBase: number): number {
  const q = Number(quantityInUnit);
  const c = Number(conversionToBase);
  if (!Number.isFinite(q) || !Number.isFinite(c) || c <= 0) return 0;
  return roundStockQty(q * c);
}

export function fromBaseUnits(baseQuantity: number, conversionToBase: number): number {
  const q = Number(baseQuantity);
  const c = Number(conversionToBase);
  if (!Number.isFinite(q) || !Number.isFinite(c) || c <= 0) return 0;
  return roundStockQty(q / c);
}

export function getProductBaseUnit(product: Partial<InventoryProduct>): string {
  const candidate = (product.baseUnit || product.unit || 'pcs').trim();
  return candidate || 'pcs';
}

export function normalizeProductUnits(product: Partial<InventoryProduct>): {
  baseUnit: string;
  purchaseUnit: string;
  purchaseConversion: number;
  purchaseUnitCost: number;
  costPerBaseUnit: number;
  baseSellingPrice: number;
  unitConfigs: ProductUnitConfig[];
  multiUnitEnabled: boolean;
} {
  const baseUnit = getProductBaseUnit(product);
  const rawConfigs = Array.isArray(product.unitConfigs) ? product.unitConfigs : [];

  const validConfigs: ProductUnitConfig[] = [];
  const seenKeys = new Set<string>();

  for (const cfg of rawConfigs) {
    if (!cfg) continue;
    const name = String(cfg.unitName || '').trim();
    const conv = Number(cfg.conversionToBase);
    if (!name || !Number.isFinite(conv) || conv <= 0) continue;
    const key = `${name.toLowerCase()}::${roundStockQty(conv)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    validConfigs.push({
      ...cfg,
      id: cfg.id || `unit-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${conv}`,
      unitName: name,
      conversionToBase: roundStockQty(conv),
      sellingPrice: Math.max(0, Number(cfg.sellingPrice) || 0),
      purchasePrice: cfg.purchasePrice !== undefined && cfg.purchasePrice !== null
        ? Math.max(0, Number(cfg.purchasePrice) || 0)
        : undefined,
      barcode: cfg.barcode ? String(cfg.barcode).trim() : undefined,
      isBase: cfg.isBase || roundStockQty(conv) === 1 && name.toLowerCase() === baseUnit.toLowerCase(),
      isSellable: cfg.isSellable !== false,
    });
  }

  let baseEntry = validConfigs.find((u) => u.isBase) || validConfigs.find((u) => u.conversionToBase === 1);
  if (!baseEntry) {
    baseEntry = {
      id: 'unit-base',
      unitName: baseUnit,
      conversionToBase: 1,
      purchasePrice: Number(product.costPrice) || 0,
      sellingPrice: Number(product.sellingPrice) || 0,
      barcode: product.barcode ? String(product.barcode).trim() : undefined,
      isBase: true,
      isSellable: true,
    };
    validConfigs.unshift(baseEntry);
  } else {
    baseEntry.isBase = true;
    baseEntry.conversionToBase = 1;
    if (!baseEntry.unitName) baseEntry.unitName = baseUnit;
    if (!baseEntry.barcode && product.barcode && validConfigs.length === 1) {
      baseEntry.barcode = String(product.barcode).trim();
    }
  }

  const purchaseConv = Number(product.purchaseConversion) > 0 ? roundStockQty(Number(product.purchaseConversion)) : 1;
  const purchaseUnitName = (product.purchaseUnit || '').trim() || baseEntry.unitName;

  // Ensure purchase unit exists in configs if distinct and conversion > 1
  if (
    purchaseUnitName.toLowerCase() !== baseEntry.unitName.toLowerCase() ||
    purchaseConv > 1
  ) {
    const existingPurch = validConfigs.find(
      (u) => u.unitName.toLowerCase() === purchaseUnitName.toLowerCase()
    );
    if (!existingPurch && purchaseConv > 0) {
      validConfigs.push({
        id: `unit-purch-${purchaseUnitName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
        unitName: purchaseUnitName,
        conversionToBase: purchaseConv,
        purchasePrice: Number(product.purchaseUnitCost) || roundCurrency((Number(product.costPrice) || 0) * purchaseConv),
        sellingPrice: roundCurrency((Number(product.sellingPrice) || 0) * purchaseConv),
        isBase: false,
        isPurchaseDefault: true,
        isSellable: true,
      });
    } else if (existingPurch) {
      existingPurch.isPurchaseDefault = true;
    }
  }

  // Sort ascending by conversionToBase so base unit is always first
  validConfigs.sort((a, b) => a.conversionToBase - b.conversionToBase);

  // Derive cost per base unit
  const purchCfg = validConfigs.find((u) => u.isPurchaseDefault) || validConfigs.find((u) => u.unitName.toLowerCase() === purchaseUnitName.toLowerCase());
  const rawPurchaseUnitCost = Number(product.purchaseUnitCost);
  let costPerBaseUnit = Number(product.costPrice) || 0;
  if (Number.isFinite(rawPurchaseUnitCost) && rawPurchaseUnitCost > 0 && purchaseConv > 0) {
    costPerBaseUnit = roundCurrency(rawPurchaseUnitCost / purchaseConv);
  } else if (purchCfg && Number(purchCfg.purchasePrice) > 0 && purchCfg.conversionToBase > 0) {
    costPerBaseUnit = roundCurrency(Number(purchCfg.purchasePrice) / purchCfg.conversionToBase);
  } else if (Number(baseEntry.purchasePrice) > 0) {
    costPerBaseUnit = roundCurrency(Number(baseEntry.purchasePrice));
  }

  // Derive selling price per base unit
  let baseSellingPrice = Number(product.sellingPrice) || 0;
  if (baseEntry.sellingPrice > 0) {
    baseSellingPrice = roundCurrency(baseEntry.sellingPrice);
  } else {
    const sellFallback = validConfigs.find((u) => u.sellingPrice > 0);
    if (sellFallback) {
      baseSellingPrice = roundCurrency(sellFallback.sellingPrice / sellFallback.conversionToBase);
    }
  }

  const purchaseUnitCost =
    Number.isFinite(rawPurchaseUnitCost) && rawPurchaseUnitCost > 0
      ? roundCurrency(rawPurchaseUnitCost)
      : roundCurrency(costPerBaseUnit * purchaseConv);

  const multiUnitEnabled = validConfigs.length > 1 || Boolean(product.multiUnitEnabled && validConfigs.length > 1);

  return {
    baseUnit: baseEntry.unitName,
    purchaseUnit: purchaseUnitName,
    purchaseConversion: purchaseConv,
    purchaseUnitCost,
    costPerBaseUnit,
    baseSellingPrice,
    unitConfigs: validConfigs,
    multiUnitEnabled,
  };
}

export function isMultiUnitProduct(product: Partial<InventoryProduct>): boolean {
  return normalizeProductUnits(product).unitConfigs.length > 1;
}

export function getCostPerBaseUnit(product: Partial<InventoryProduct>): number {
  return normalizeProductUnits(product).costPerBaseUnit;
}

export function getSellableUnits(product: Partial<InventoryProduct>): ProductUnitConfig[] {
  const { unitConfigs } = normalizeProductUnits(product);
  const sellable = unitConfigs.filter((u) => u.isSellable !== false);
  return sellable.length > 0 ? sellable : unitConfigs;
}

export function getDefaultSellingUnit(product: Partial<InventoryProduct>): ProductUnitConfig {
  const sellable = getSellableUnits(product);
  return (
    sellable.find((u) => u.isSellingDefault) ||
    sellable.find((u) => u.isBase) ||
    sellable[0]
  );
}

export function getUnitCost(product: Partial<InventoryProduct>, unit?: ProductUnitConfig): number {
  const { costPerBaseUnit } = normalizeProductUnits(product);
  if (!unit) return costPerBaseUnit;
  if (unit.purchasePrice !== undefined && unit.purchasePrice > 0) {
    return roundCurrency(unit.purchasePrice);
  }
  return roundCurrency(costPerBaseUnit * unit.conversionToBase);
}

export function getUnitSellingPrice(product: Partial<InventoryProduct>, unit?: ProductUnitConfig): number {
  const { baseSellingPrice } = normalizeProductUnits(product);
  if (!unit) return baseSellingPrice;
  if (unit.sellingPrice > 0) return roundCurrency(unit.sellingPrice);
  return roundCurrency(baseSellingPrice * unit.conversionToBase);
}

export function getProductStockValuation(product: Partial<InventoryProduct>): {
  baseQty: number;
  costPerBaseUnit: number;
  baseSellingPrice: number;
  totalCostValue: number;
  totalRetailValue: number;
  potentialProfit: number;
} {
  const baseQty = roundStockQty(Number(product.quantity ?? product.stockQuantity ?? 0));
  const { costPerBaseUnit, baseSellingPrice } = normalizeProductUnits(product);
  const totalCostValue = roundCurrency(baseQty * costPerBaseUnit);
  const totalRetailValue = roundCurrency(baseQty * baseSellingPrice);
  const potentialProfit = roundCurrency(totalRetailValue - totalCostValue);
  return {
    baseQty,
    costPerBaseUnit,
    baseSellingPrice,
    totalCostValue,
    totalRetailValue,
    potentialProfit,
  };
}

export interface StockBreakdownPart {
  unitName: string;
  quantity: number;
  conversionToBase: number;
}

export function getStockBreakdownParts(product: Partial<InventoryProduct>, customQty?: number): StockBreakdownPart[] {
  const rawQty = customQty !== undefined ? customQty : Number(product.quantity ?? product.stockQuantity ?? 0);
  const { unitConfigs, baseUnit } = normalizeProductUnits(product);

  const absQty = roundStockQty(Math.abs(rawQty));
  if (absQty === 0) {
    return [{ unitName: baseUnit, quantity: 0, conversionToBase: 1 }];
  }

  // Sort strictly descending by conversionToBase
  const desc = [...unitConfigs]
    .filter((u) => u.conversionToBase > 0)
    .sort((a, b) => b.conversionToBase - a.conversionToBase);

  const parts: StockBreakdownPart[] = [];
  let remaining = absQty;

  for (let i = 0; i < desc.length; i++) {
    const unit = desc[i];
    const isLast = i === desc.length - 1 || unit.conversionToBase === 1;
    if (isLast) {
      const qtyInSmallest = roundStockQty(remaining / unit.conversionToBase);
      if (qtyInSmallest > 0 || parts.length === 0) {
        parts.push({
          unitName: unit.unitName,
          quantity: rawQty < 0 ? -qtyInSmallest : qtyInSmallest,
          conversionToBase: unit.conversionToBase,
        });
      }
      remaining = 0;
      break;
    }

    // Use small epsilon to handle floating precision like 2999.9999 / 100
    const count = Math.floor((remaining + 1e-9) / unit.conversionToBase);
    if (count > 0) {
      parts.push({
        unitName: unit.unitName,
        quantity: rawQty < 0 ? -count : count,
        conversionToBase: unit.conversionToBase,
      });
      remaining = roundStockQty(remaining - count * unit.conversionToBase);
    }
  }

  return parts;
}

export function formatStockBreakdown(product: Partial<InventoryProduct>, customQty?: number): string {
  const parts = getStockBreakdownParts(product, customQty);
  return parts
    .map((p) => `${formatQtyNumber(p.quantity)} ${pluralizeUnitName(p.unitName, p.quantity)}`)
    .join(', ');
}

export function formatBaseStock(product: Partial<InventoryProduct>, customQty?: number): string {
  const rawQty = roundStockQty(customQty !== undefined ? customQty : Number(product.quantity ?? product.stockQuantity ?? 0));
  const baseUnit = getProductBaseUnit(product);
  return `${formatQtyNumber(rawQty)} ${pluralizeUnitName(baseUnit, rawQty)}`;
}

export function formatInventoryStockLabel(
  product: Partial<InventoryProduct>,
  mode: StockDisplayMode = 'both',
  customQty?: number
): string {
  const rawQty = roundStockQty(customQty !== undefined ? customQty : Number(product.quantity ?? product.stockQuantity ?? 0));
  const multi = isMultiUnitProduct(product);
  const baseText = formatBaseStock(product, rawQty);

  if (!multi || mode === 'base') {
    return baseText;
  }

  const breakdown = formatStockBreakdown(product, rawQty);
  if (mode === 'breakdown') {
    return breakdown;
  }

  // 'both'
  const parts = getStockBreakdownParts(product, rawQty);
  if (parts.length === 1 && parts[0].conversionToBase === 1) {
    return baseText;
  }
  return `${breakdown} (Total: ${baseText})`;
}

export function findProductAndUnitByBarcode(
  products: InventoryProduct[],
  scannedCode: string
): { product: InventoryProduct; matchedUnit: ProductUnitConfig } | null {
  const clean = (scannedCode || '').trim().toLowerCase();
  if (!clean) return null;

  // 1. Exact unit-level barcode match first (e.g., Carton vs Packet vs Strip vs Tablet)
  for (const prod of products) {
    const normalized = normalizeProductUnits(prod);
    for (const unitCfg of normalized.unitConfigs) {
      if (unitCfg.barcode && unitCfg.barcode.trim().toLowerCase() === clean) {
        return { product: prod, matchedUnit: unitCfg };
      }
    }
  }

  // 2. Fallback to product-level barcode or SKU/itemId
  for (const prod of products) {
    if (
      (prod.barcode && prod.barcode.trim().toLowerCase() === clean) ||
      (prod.itemId && prod.itemId.trim().toLowerCase() === clean)
    ) {
      return {
        product: prod,
        matchedUnit: getDefaultSellingUnit(prod),
      };
    }
  }

  return null;
}

export function validateUnitConfigs(
  baseUnit: string,
  unitConfigs: { unitName: string; conversionToBase: number; sellingPrice?: number; purchasePrice?: number; barcode?: string }[]
): { valid: boolean; error?: string } {
  const trimmedBase = (baseUnit || '').trim();
  if (!trimmedBase) {
    return { valid: false, error: 'Base unit name is required (e.g. Matchbox, Tablet, Bottle, kg).' };
  }

  const seenNames = new Set<string>();
  const seenBarcodes = new Set<string>();

  for (const u of unitConfigs) {
    const name = (u.unitName || '').trim();
    if (!name) {
      return { valid: false, error: 'Every configured unit must have a name.' };
    }
    const lowerName = name.toLowerCase();
    if (seenNames.has(lowerName)) {
      return { valid: false, error: `Duplicate unit name "${name}". Each unit name must be unique.` };
    }
    seenNames.add(lowerName);

    const conv = Number(u.conversionToBase);
    if (!Number.isFinite(conv) || conv <= 0) {
      return { valid: false, error: `Conversion factor for "${name}" must be greater than 0.` };
    }

    if (u.barcode && u.barcode.trim()) {
      const bLower = u.barcode.trim().toLowerCase();
      if (seenBarcodes.has(bLower)) {
        return { valid: false, error: `Duplicate barcode "${u.barcode.trim()}" across units of this product.` };
      }
      seenBarcodes.add(bLower);
    }
  }

  return { valid: true };
}

export type BatchExpiryStatus = 'Good' | 'Expiring Soon' | 'Critical' | 'Expired' | 'No Expiry';

export function calculateBatchExpiryStatus(expiryDate?: string, warningDays: number = 30): BatchExpiryStatus {
  if (!expiryDate || !String(expiryDate).trim()) return 'No Expiry';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  if (isNaN(exp.getTime())) return 'No Expiry';

  const diffDays = Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Expired';
  if (diffDays <= Math.max(1, warningDays)) return 'Critical';
  if (diffDays <= 90) return 'Expiring Soon';
  return 'Good';
}

export function allocateStockFEFO(
  product: InventoryProduct,
  neededBaseUnits: number,
  sellingPricePerBase: number
): { allocations: BatchAllocation[]; remainingUnsatisfiedBase: number; error?: string } {
  const batches = Array.isArray(product.batches) ? [...product.batches] : [];
  batches.sort((a, b) => {
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime();
  });

  const allocations: BatchAllocation[] = [];
  let remainingNeeded = roundStockQty(neededBaseUnits);

  for (const batch of batches) {
    if (remainingNeeded <= 1e-6) break;
    const avail = roundStockQty(batch.remainingQuantityBase || 0);
    if (avail <= 0) continue;

    const status = calculateBatchExpiryStatus(batch.expiryDate);
    if (status === 'Expired') continue;

    const takeBase = Math.min(remainingNeeded, avail);
    if (takeBase <= 0) continue;

    const unitCost = Number(batch.unitCost || product.costPrice || 0);
    const totalCost = roundCurrency(takeBase * unitCost);
    const revenueShare = roundCurrency(takeBase * sellingPricePerBase);
    const profit = roundCurrency(revenueShare - totalCost);

    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      quantityBase: takeBase,
      unitCost,
      totalCost,
      profit,
    });

    remainingNeeded = roundStockQty(remainingNeeded - takeBase);
  }

  return {
    allocations,
    remainingUnsatisfiedBase: remainingNeeded,
    ...(remainingNeeded > 1e-6 ? { error: `Insufficient unexpired stock batch quantities available for "${product.name}".` } : {}),
  };
}

