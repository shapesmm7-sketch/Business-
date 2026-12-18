import { BatchAllocation, InventoryProduct, InventoryProductVariant, ProductUnitConfig, SalePriceTier, StockDisplayMode } from '../types';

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
    label: 'Retail: Box -> Packet -> 1 Matchbox',
    categoryHint: 'Matches, pens, batteries',
    baseUnit: '1 Matchbox',
    purchaseUnit: 'Box',
    purchaseConversion: 144,
    extraUnits: [
      { unitName: 'Packet', conversionToBase: 12, isSellable: true },
      { unitName: 'Box', conversionToBase: 144, isSellable: true },
    ],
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

export function roundUnitCost(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 1000000) / 1000000;
}

export function formatQtyNumber(val: number): string {
  const rounded = roundStockQty(val);
  if (Number.isInteger(rounded)) return rounded.toLocaleString();
  return rounded.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export function pluralizeUnitName(unitName: string, qty: number): string {
  const raw = (unitName || 'unit').trim();
  if (!raw) return 'units';
  const cleaned = raw.replace(/^1\s+/i, '').trim() || raw;
  const absQty = Math.abs(roundStockQty(qty));
  if (absQty === 1) return cleaned;
  const lower = cleaned.toLowerCase();
  if (INVARIANT_PLURAL_UNITS.has(lower)) return cleaned;
  if (/(s|x|z|ch|sh)$/i.test(cleaned)) {
    if (cleaned.endsWith('s') && !/(ss|us|is|x|ch|sh)$/i.test(cleaned)) {
      return cleaned;
    }
    return `${cleaned}es`;
  }
  if (/[^aeiou]y$/i.test(cleaned)) {
    return `${cleaned.slice(0, -1)}ies`;
  }
  return `${cleaned}s`;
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

  // Derive cost per base unit (high precision so larger-unit multiples stay exact)
  const purchCfg = validConfigs.find((u) => u.isPurchaseDefault) || validConfigs.find((u) => u.unitName.toLowerCase() === purchaseUnitName.toLowerCase());
  const rawPurchaseUnitCost = Number(product.purchaseUnitCost);
  let costPerBaseUnit = Number(product.costPrice) || 0;
  if (Number.isFinite(rawPurchaseUnitCost) && rawPurchaseUnitCost > 0 && purchaseConv > 0) {
    costPerBaseUnit = roundUnitCost(rawPurchaseUnitCost / purchaseConv);
  } else if (purchCfg && Number(purchCfg.purchasePrice) > 0 && purchCfg.conversionToBase > 0) {
    costPerBaseUnit = roundUnitCost(Number(purchCfg.purchasePrice) / purchCfg.conversionToBase);
  } else if (Number(baseEntry.purchasePrice) > 0) {
    costPerBaseUnit = roundUnitCost(Number(baseEntry.purchasePrice));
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
  const { costPerBaseUnit, purchaseUnitCost, purchaseConversion } = normalizeProductUnits(product);
  const effectiveBaseCost =
    purchaseUnitCost > 0 && purchaseConversion > 1
      ? purchaseUnitCost / purchaseConversion
      : costPerBaseUnit;
  if (!unit) return roundCurrency(effectiveBaseCost);
  if (unit.conversionToBase === 1) {
    return unit.purchasePrice !== undefined && unit.purchasePrice > 0
      ? roundCurrency(unit.purchasePrice)
      : roundCurrency(effectiveBaseCost);
  }
  if (purchaseUnitCost > 0 && purchaseConversion > 1) {
    return roundCurrency(effectiveBaseCost * unit.conversionToBase);
  }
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
  const batches = Array.isArray(product.batches) ? product.batches : [];
  let totalCostValue = 0;

  if (batches.length > 0 && baseQty > 0) {
    let batchedRemaining = 0;
    let batchedCost = 0;
    for (const b of batches) {
      const rem = roundStockQty(Math.max(0, Number(b.remainingQuantityBase || 0)));
      if (rem <= 0) continue;
      const bCost = Number(b.unitCost ?? costPerBaseUnit);
      batchedRemaining = roundStockQty(batchedRemaining + rem);
      batchedCost += rem * (Number.isFinite(bCost) && bCost >= 0 ? bCost : costPerBaseUnit);
    }
    const unbatchedDiff = roundStockQty(Math.max(0, baseQty - batchedRemaining));
    totalCostValue = roundCurrency(batchedCost + unbatchedDiff * costPerBaseUnit);
  } else {
    totalCostValue = roundCurrency(baseQty * costPerBaseUnit);
  }

  const effectiveCostPerBase =
    baseQty > 0 ? roundUnitCost(totalCostValue / baseQty) : costPerBaseUnit;
  const totalRetailValue = roundCurrency(baseQty * baseSellingPrice);
  const potentialProfit = roundCurrency(totalRetailValue - totalCostValue);
  return {
    baseQty,
    costPerBaseUnit: effectiveCostPerBase,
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
): { product: InventoryProduct; matchedUnit: ProductUnitConfig; matchedVariant?: InventoryProductVariant } | null {
  const clean = (scannedCode || '').trim().toLowerCase();
  if (!clean) return null;

  // 0. Variant-level barcode or SKU match
  for (const prod of products) {
    if (Array.isArray(prod.variants) && prod.variants.length > 0) {
      for (const variant of prod.variants) {
        if (
          (variant.barcode && variant.barcode.trim().toLowerCase() === clean) ||
          (variant.itemId && variant.itemId.trim().toLowerCase() === clean)
        ) {
          return {
            product: prod,
            matchedUnit: getDefaultSellingUnit(prod),
            matchedVariant: variant,
          };
        }
      }
    }
  }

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

export interface UnitHierarchyInput {
  baseUnitName: string;
  baseSellingPrice: number;
  costPerBaseUnit: number;
  units: ProductUnitConfig[];
}

/**
 * Resolves multi-level conversion chains (e.g. Box -> Blister -> Tablet),
 * auto-calculates every unit's cost price from costPerBaseUnit (single purchase cost source),
 * and calculates suggested larger-unit selling prices without overwriting manual prices.
 */
export function recalculateUnitHierarchy({
  baseUnitName,
  baseSellingPrice,
  costPerBaseUnit,
  units,
}: UnitHierarchyInput): ProductUnitConfig[] {
  const safeBaseCost = Math.max(0, Number(costPerBaseUnit) || 0);
  const safeBaseSell = Math.max(0, Number(baseSellingPrice) || 0);
  const byId = new Map<string, ProductUnitConfig>();
  const cloned = units.map((u) => ({ ...u }));
  for (const u of cloned) {
    byId.set(u.id, u);
  }

  const resolveConv = (unit: ProductUnitConfig, visited: Set<string>): number => {
    if (unit.isBase || unit.id === 'unit-base') return 1;
    if (!unit.parentUnitId || unit.parentUnitId === 'unit-base') {
      const qty = Number(unit.parentUnitQty);
      if (Number.isFinite(qty) && qty > 0) return roundStockQty(qty);
      return Number(unit.conversionToBase) > 0 ? roundStockQty(Number(unit.conversionToBase)) : 1;
    }
    const parent = byId.get(unit.parentUnitId);
    const stepQty = Number(unit.parentUnitQty);
    if (!parent || visited.has(unit.parentUnitId) || !Number.isFinite(stepQty) || stepQty <= 0) {
      return Number(unit.conversionToBase) > 0 ? roundStockQty(Number(unit.conversionToBase)) : 1;
    }
    visited.add(unit.id);
    const parentConv = resolveConv(parent, visited);
    return roundStockQty(stepQty * parentConv);
  };

  for (const u of cloned) {
    u.conversionToBase = resolveConv(u, new Set<string>());
    u.purchasePrice = roundCurrency(safeBaseCost * u.conversionToBase);
  }

  // Sort ascending so smaller units resolve suggested selling prices before larger units
  const ordered = [...cloned].sort((a, b) => a.conversionToBase - b.conversionToBase);
  const resolvedSellMap = new Map<string, number>();
  resolvedSellMap.set('unit-base', safeBaseSell);

  for (const u of ordered) {
    if (u.isBase || u.id === 'unit-base') {
      u.unitName = baseUnitName || u.unitName || 'pcs';
      u.suggestedSellingPrice = safeBaseSell;
      u.sellingPrice = safeBaseSell;
      resolvedSellMap.set(u.id, safeBaseSell);
      continue;
    }
    const parentId = u.parentUnitId || 'unit-base';
    const parentUnit = parentId === 'unit-base' ? undefined : byId.get(parentId);
    const parentSell = resolvedSellMap.get(parentId) ?? safeBaseSell;
    const stepQty =
      parentId === 'unit-base'
        ? u.conversionToBase
        : Number(u.parentUnitQty) > 0
        ? Number(u.parentUnitQty)
        : parentUnit && parentUnit.conversionToBase > 0
        ? u.conversionToBase / parentUnit.conversionToBase
        : u.conversionToBase;

    const suggested = roundCurrency(parentSell * stepQty);
    u.suggestedSellingPrice = suggested;
    if (!u.isSellingPriceManual && suggested > 0) {
      u.sellingPrice = suggested;
    }
    resolvedSellMap.set(u.id, Math.max(0, Number(u.sellingPrice) || 0));
  }

  // Preserve original relative non-base order in return value
  const mapById = new Map(ordered.map((u) => [u.id, u]));
  return cloned.map((u) => mapById.get(u.id) || u);
}

export type BatchExpiryStatus = 'Good' | 'Expiring Soon' | 'Critical' | 'Expired' | 'No Expiry';

export function getDaysUntilExpiry(expiryDate?: string): number | null {
  if (!expiryDate || !String(expiryDate).trim()) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  if (isNaN(exp.getTime())) return null;
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function calculateBatchExpiryStatus(
  expiryDate?: string,
  warningDays: number = 90,
  criticalDays: number = 30
): BatchExpiryStatus {
  const diffDays = getDaysUntilExpiry(expiryDate);
  if (diffDays === null) return 'No Expiry';
  const safeCrit = Math.max(0, Number.isFinite(criticalDays) ? criticalDays : 30);
  const safeWarn = Math.max(safeCrit + 1, Number.isFinite(warningDays) ? warningDays : 90);
  if (diffDays < 0) return 'Expired';
  if (diffDays <= safeCrit) return 'Critical';
  if (diffDays <= safeWarn) return 'Expiring Soon';
  return 'Good';
}

export function getUnexpiredAvailableStockBase(
  product: Partial<InventoryProduct>,
  warningDays: number = 90,
  criticalDays: number = 30
): number {
  const batches = Array.isArray(product.batches) ? product.batches : [];
  if (batches.length === 0) {
    return roundStockQty(Math.max(0, Number(product.quantity ?? product.stockQuantity ?? 0)));
  }
  return roundStockQty(
    batches.reduce((sum, b) => {
      const rem = roundStockQty(Number(b.remainingQuantityBase || 0));
      if (rem <= 0) return sum;
      if (calculateBatchExpiryStatus(b.expiryDate, warningDays, criticalDays) === 'Expired') return sum;
      return sum + rem;
    }, 0)
  );
}

export function getExpiredStockBase(
  product: Partial<InventoryProduct>,
  warningDays: number = 90,
  criticalDays: number = 30
): number {
  const batches = Array.isArray(product.batches) ? product.batches : [];
  return roundStockQty(
    batches.reduce((sum, b) => {
      const rem = roundStockQty(Number(b.remainingQuantityBase || 0));
      if (rem <= 0) return sum;
      if (calculateBatchExpiryStatus(b.expiryDate, warningDays, criticalDays) !== 'Expired') return sum;
      return sum + rem;
    }, 0)
  );
}

export function getProductBatchSummary(
  product: Partial<InventoryProduct>,
  warningDays: number = 90,
  criticalDays: number = 30
): {
  totalBatches: number;
  activeBatches: number;
  expiredBatches: number;
  criticalBatches: number;
  expiringSoonBatches: number;
  unexpiredBase: number;
  expiredBase: number;
  worstStatus: BatchExpiryStatus | null;
  earliestExpiryDate?: string;
} {
  const batches = Array.isArray(product.batches) ? product.batches : [];
  let activeBatches = 0;
  let expiredBatches = 0;
  let criticalBatches = 0;
  let expiringSoonBatches = 0;
  let unexpiredBase = 0;
  let expiredBase = 0;
  let earliestExpiryDate: string | undefined;

  for (const b of batches) {
    const rem = roundStockQty(Number(b.remainingQuantityBase || 0));
    if (rem <= 0) continue;
    activeBatches++;
    const st = calculateBatchExpiryStatus(b.expiryDate, warningDays, criticalDays);
    if (st === 'Expired') {
      expiredBatches++;
      expiredBase = roundStockQty(expiredBase + rem);
    } else {
      unexpiredBase = roundStockQty(unexpiredBase + rem);
      if (st === 'Critical') criticalBatches++;
      else if (st === 'Expiring Soon') expiringSoonBatches++;
      if (b.expiryDate && (!earliestExpiryDate || b.expiryDate < earliestExpiryDate)) {
        earliestExpiryDate = b.expiryDate;
      }
    }
  }

  let worstStatus: BatchExpiryStatus | null = null;
  if (expiredBatches > 0) worstStatus = 'Expired';
  else if (criticalBatches > 0) worstStatus = 'Critical';
  else if (expiringSoonBatches > 0) worstStatus = 'Expiring Soon';
  else if (activeBatches > 0) worstStatus = batches.some((b) => (b.remainingQuantityBase || 0) > 0 && b.expiryDate) ? 'Good' : 'No Expiry';

  return {
    totalBatches: batches.length,
    activeBatches,
    expiredBatches,
    criticalBatches,
    expiringSoonBatches,
    unexpiredBase: batches.length > 0 ? unexpiredBase : roundStockQty(Math.max(0, Number(product.quantity ?? 0))),
    expiredBase,
    worstStatus,
    earliestExpiryDate,
  };
}

export function extractManufacturerBatchCode(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object') {
        const candidate = parsed.batchNumber || parsed.lotNumber || parsed.batch || parsed.lot;
        if (typeof candidate === 'string' && candidate.trim()) {
          return candidate.trim();
        }
      }
    } catch {}
  }
  // Support GS1 AI (10) Batch/Lot code inside human-readable GS1 strings e.g. (01)...(10)LOT123(17)...
  const gs1Paren = trimmed.match(/\(10\)([^\(\)]+)/);
  if (gs1Paren && gs1Paren[1]?.trim()) {
    return gs1Paren[1].trim();
  }
  return trimmed;
}

export function allocateStockFEFO(
  product: InventoryProduct,
  neededBaseUnits: number,
  sellingPricePerBase: number,
  preferredBatchId?: string,
  warningDays: number = 90,
  criticalDays: number = 30
): { allocations: BatchAllocation[]; remainingUnsatisfiedBase: number; error?: string } {
  const batches = Array.isArray(product.batches) ? [...product.batches] : [];
  if (preferredBatchId) {
    const chosen = batches.find((b) => b.id === preferredBatchId);
    if (chosen && calculateBatchExpiryStatus(chosen.expiryDate, warningDays, criticalDays) === 'Expired') {
      return {
        allocations: [],
        remainingUnsatisfiedBase: roundStockQty(neededBaseUnits),
        error: `Batch "${chosen.batchNumber || 'Selected'}" for "${product.name}" is expired (${chosen.expiryDate}) and cannot be sold.`,
      };
    }
  }

  const getFifoTimestamp = (b: { purchaseDate?: string; createdAt?: string }): number => {
    const raw = b.createdAt || b.purchaseDate || '';
    const ts = raw ? new Date(raw).getTime() : NaN;
    return Number.isFinite(ts) ? ts : 0;
  };

  batches.sort((a, b) => {
    if (preferredBatchId) {
      if (a.id === preferredBatchId && b.id !== preferredBatchId) return -1;
      if (b.id === preferredBatchId && a.id !== preferredBatchId) return 1;
    }
    const aHasExp = Boolean(a.expiryDate && String(a.expiryDate).trim());
    const bHasExp = Boolean(b.expiryDate && String(b.expiryDate).trim());
    // FEFO: batches with expiry dates come before batches without expiry dates
    if (aHasExp && !bHasExp) return -1;
    if (!aHasExp && bHasExp) return 1;
    if (aHasExp && bHasExp) {
      const aExp = new Date(a.expiryDate!).getTime();
      const bExp = new Date(b.expiryDate!).getTime();
      if (Number.isFinite(aExp) && Number.isFinite(bExp) && aExp !== bExp) {
        return aExp - bExp;
      }
      if (a.expiryDate !== b.expiryDate) {
        return String(a.expiryDate).localeCompare(String(b.expiryDate));
      }
    }
    // FIFO tie-breaker / non-expiring items: earliest received/created batch first
    return getFifoTimestamp(a) - getFifoTimestamp(b);
  });

  const allocations: BatchAllocation[] = [];
  let remainingNeeded = roundStockQty(neededBaseUnits);

  for (const batch of batches) {
    if (remainingNeeded <= 1e-6) break;
    const avail = roundStockQty(batch.remainingQuantityBase || 0);
    if (avail <= 0) continue;

    const status = calculateBatchExpiryStatus(batch.expiryDate, warningDays, criticalDays);
    if (status === 'Expired') continue;

    const takeBase = Math.min(remainingNeeded, avail);
    if (takeBase <= 0) continue;

    const unitCost = Number(batch.unitCost ?? product.costPrice ?? 0);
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

  const hasExpiredRemaining = batches.some(
    (b) => (b.remainingQuantityBase || 0) > 0 && calculateBatchExpiryStatus(b.expiryDate, warningDays, criticalDays) === 'Expired'
  );

  return {
    allocations,
    remainingUnsatisfiedBase: remainingNeeded,
    ...(remainingNeeded > 1e-6
      ? {
          error: hasExpiredRemaining
            ? `Insufficient unexpired stock batches for "${product.name}". Expired batches are blocked from sale.`
            : `Insufficient unexpired stock batch quantities available for "${product.name}".`,
        }
      : {}),
  };
}

export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

export function getProductLowStockThreshold(product: Partial<InventoryProduct>): number {
  const raw = Number(product.lowStockLevel);
  if (
    product.lowStockLevel !== undefined &&
    product.lowStockLevel !== null &&
    Number.isFinite(raw) &&
    raw >= 0
  ) {
    return roundStockQty(raw);
  }
  return DEFAULT_LOW_STOCK_THRESHOLD;
}

export function isProductLowStock(
  product: Partial<InventoryProduct>,
  availableBase?: number
): boolean {
  const qty = roundStockQty(
    availableBase !== undefined
      ? availableBase
      : Number(product.quantity ?? product.stockQuantity ?? 0)
  );
  if (qty <= 0) return false;
  const raw = Number(product.lowStockLevel);
  if (
    product.lowStockLevel !== undefined &&
    product.lowStockLevel !== null &&
    Number.isFinite(raw) &&
    raw >= 0
  ) {
    return qty <= roundStockQty(raw);
  }
  return qty < DEFAULT_LOW_STOCK_THRESHOLD;
}

export function shouldTriggerLowStockAlert(
  product: Partial<InventoryProduct>,
  availableBase?: number
): boolean {
  const qty = roundStockQty(
    availableBase !== undefined
      ? availableBase
      : Number(product.quantity ?? product.stockQuantity ?? 0)
  );
  return qty <= getProductLowStockThreshold(product);
}

export function hasProductWholesalePriceLimits(product: Partial<InventoryProduct>): boolean {
  return (
    (product.minWholesalePrice !== undefined && product.minWholesalePrice !== null && Number.isFinite(Number(product.minWholesalePrice))) ||
    (product.maxWholesalePrice !== undefined && product.maxWholesalePrice !== null && Number.isFinite(Number(product.maxWholesalePrice)))
  );
}

export function hasProductRetailPriceLimits(product: Partial<InventoryProduct>): boolean {
  return (
    (product.minRetailPrice !== undefined && product.minRetailPrice !== null && Number.isFinite(Number(product.minRetailPrice))) ||
    (product.maxRetailPrice !== undefined && product.maxRetailPrice !== null && Number.isFinite(Number(product.maxRetailPrice)))
  );
}

export function getProductSellingPriceBounds(
  product: Partial<InventoryProduct>,
  priceTier: SalePriceTier = 'retail',
  conversionToBase: number = 1
): {
  min?: number;
  max?: number;
  hasTierRestrictions: boolean;
  hasRetailRestrictions: boolean;
  hasWholesaleRestrictions: boolean;
} {
  const conv = conversionToBase > 0 ? conversionToBase : 1;
  const hasRetailRestrictions = hasProductRetailPriceLimits(product);
  const hasWholesaleRestrictions = hasProductWholesalePriceLimits(product);
  const rawMin = priceTier === 'wholesale' ? product.minWholesalePrice : product.minRetailPrice;
  const rawMax = priceTier === 'wholesale' ? product.maxWholesalePrice : product.maxRetailPrice;

  const min =
    rawMin !== undefined && rawMin !== null && Number.isFinite(Number(rawMin)) && Number(rawMin) >= 0
      ? roundCurrency(Number(rawMin) * conv)
      : undefined;
  const max =
    rawMax !== undefined && rawMax !== null && Number.isFinite(Number(rawMax)) && Number(rawMax) >= 0
      ? roundCurrency(Number(rawMax) * conv)
      : undefined;

  return {
    min,
    max,
    hasTierRestrictions: min !== undefined || max !== undefined,
    hasRetailRestrictions,
    hasWholesaleRestrictions,
  };
}

export function validateProductSellingPrice(params: {
  product: Partial<InventoryProduct>;
  enteredUnitPrice: number;
  priceTier: SalePriceTier;
  conversionToBase?: number;
  canOverride?: boolean;
  currency?: string;
  unitName?: string;
}): {
  ok: boolean;
  isOverride: boolean;
  overrideDirection?: 'below_min' | 'above_max';
  min?: number;
  max?: number;
  error?: string;
} {
  const {
    product,
    enteredUnitPrice,
    priceTier,
    conversionToBase = 1,
    canOverride = false,
    currency = '',
    unitName = '',
  } = params;

  const bounds = getProductSellingPriceBounds(product, priceTier, conversionToBase);
  if (!bounds.hasTierRestrictions) {
    return { ok: true, isOverride: false };
  }

  const price = roundCurrency(Math.max(0, Number(enteredUnitPrice) || 0));
  const tierLabel = priceTier === 'wholesale' ? 'wholesale' : 'retail';
  const currPrefix = currency ? `${currency} ` : '';
  const unitSuffix = unitName ? ` per ${unitName}` : '';
  const eps = 1e-2;

  if (bounds.min !== undefined && price + eps < bounds.min) {
    if (canOverride) {
      return {
        ok: true,
        isOverride: true,
        overrideDirection: 'below_min',
        min: bounds.min,
        max: bounds.max,
      };
    }
    const rangeHint =
      bounds.max !== undefined
        ? `${currPrefix}${bounds.min.toLocaleString()} – ${currPrefix}${bounds.max.toLocaleString()}`
        : `at least ${currPrefix}${bounds.min.toLocaleString()}`;
    return {
      ok: false,
      isOverride: false,
      min: bounds.min,
      max: bounds.max,
      error: `Price below minimum ${tierLabel} limit for "${product.name || 'item'}" (${rangeHint}${unitSuffix}). Override permission required.`,
    };
  }

  if (bounds.max !== undefined && price - eps > bounds.max) {
    if (canOverride) {
      return {
        ok: true,
        isOverride: true,
        overrideDirection: 'above_max',
        min: bounds.min,
        max: bounds.max,
      };
    }
    const rangeHint =
      bounds.min !== undefined
        ? `${currPrefix}${bounds.min.toLocaleString()} – ${currPrefix}${bounds.max.toLocaleString()}`
        : `at most ${currPrefix}${bounds.max.toLocaleString()}`;
    return {
      ok: false,
      isOverride: false,
      min: bounds.min,
      max: bounds.max,
      error: `Price exceeds maximum ${tierLabel} limit for "${product.name || 'item'}" (${rangeHint}${unitSuffix}). Override permission required.`,
    };
  }

  return { ok: true, isOverride: false, min: bounds.min, max: bounds.max };
}


