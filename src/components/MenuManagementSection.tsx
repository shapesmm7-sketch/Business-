import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Edit3,
  FolderPlus,
  Layers,
  Package,
  Plus,
  Search,
  Tag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import {
  BusinessDepartment,
  InventoryProduct,
  MenuCategory,
  MenuCategoryKind,
  MenuItem,
  MenuItemVariant,
  MenuRecipeIngredient,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import { formatCurrency } from '../utils/currencies';
import { compressImageFile } from '../utils/imageCompressor';
import { resolveCloudMediaUrl } from '../utils/mediaUrl';
import { getProductBaseUnit, getSellableUnits, roundCurrency, roundStockQty } from '../utils/unitConversion';
import {
  buildCategoryDrilldownRows,
  flattenCategoriesIndented,
  getDescendantCategoryIds,
  normalizeParentId,
} from '../utils/categoryTree';

interface MenuManagementSectionProps {
  currency: string;
  products: InventoryProduct[];
  canManageMenus: boolean;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
  showConfirm?: (title: string, message: string, onConfirm: () => void) => void;
}

const ADD_CUSTOM_CATEGORY_VALUE = '__add_custom__';
const BUILTIN_DEFAULT_CATEGORY_IDS = [
  'mcat-meals',
  'mcat-soft-drinks',
  'mcat-alcohol',
  'mcat-wines-liquors',
  'mcat-cocktails',
  'mcat-snacks',
];

const CATEGORY_KIND_LABELS: { id: MenuCategoryKind; label: string }[] = [
  { id: 'food', label: 'Meals & Food' },
  { id: 'non_alcoholic_drink', label: 'Drinks (Soda, Water, Juice)' },
  { id: 'alcoholic_drink', label: 'Beer, Cider, Wines, Liquors & Cocktails' },
  { id: 'snack', label: 'Desserts, Sweets & Snacks' },
  { id: 'other', label: 'Other / Custom' },
];

export const MenuManagementSection: React.FC<MenuManagementSectionProps> = ({
  currency,
  products,
  canManageMenus,
  onDataChanged,
  showToast,
  showConfirm,
}) => {
  const [categories, setCategories] = useState<MenuCategory[]>(() => StorageService.getMenuCategories());
  const [items, setItems] = useState<MenuItem[]>(() => StorageService.getMenuItems());
  const [departments, setDepartments] = useState<BusinessDepartment[]>(() => StorageService.getDepartments());

  useEffect(() => {
    const syncCatalog = () => {
      setCategories(StorageService.getMenuCategories());
      setItems(StorageService.getMenuItems());
      setDepartments(StorageService.getDepartments());
    };
    window.addEventListener('brivu_orders_changed', syncCatalog);
    window.addEventListener('brivu_data_refreshed', syncCatalog);
    window.addEventListener('brivu_data_refreshed_menu', syncCatalog);
    window.addEventListener('brivu_data_restored', syncCatalog);
    window.addEventListener('brivu_branch_changed', syncCatalog);
    return () => {
      window.removeEventListener('brivu_orders_changed', syncCatalog);
      window.removeEventListener('brivu_data_refreshed', syncCatalog);
      window.removeEventListener('brivu_data_refreshed_menu', syncCatalog);
      window.removeEventListener('brivu_data_restored', syncCatalog);
      window.removeEventListener('brivu_branch_changed', syncCatalog);
    };
  }, []);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Category Form State
  const [showCatForm, setShowCatForm] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catName, setCatName] = useState('');
  const [catKind, setCatKind] = useState<MenuCategoryKind>('food');
  const [catDeptId, setCatDeptId] = useState<string>('dept-kitchen');
  const [catParentId, setCatParentId] = useState<string>('');

  // Menu Item Form State
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState<string>(categories[0]?.id || '');
  const [itemDepartmentId, setItemDepartmentId] = useState<string>(departments[0]?.id || 'dept-kitchen');
  const [itemPrice, setItemPrice] = useState('');
  const [itemPriceLabel, setItemPriceLabel] = useState('');
  const [itemPhoto, setItemPhoto] = useState<string | undefined>(undefined);
  const [itemAvailable, setItemAvailable] = useState(true);
  const itemFormRef = useRef<HTMLFormElement | null>(null);
  const [variants, setVariants] = useState<MenuItemVariant[]>([]);
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [newVariantName, setNewVariantName] = useState('');
  const [newVariantPrice, setNewVariantPrice] = useState('');
  const [newVariantStockLinkMode, setNewVariantStockLinkMode] = useState<
    'inherit' | 'none' | 'product' | 'recipe'
  >('inherit');
  const [newVariantLinkedProductId, setNewVariantLinkedProductId] = useState('');
  const [newVariantLinkedUnitId, setNewVariantLinkedUnitId] = useState('');
  const [newVariantStockDeductionQty, setNewVariantStockDeductionQty] = useState('1');
  const [newVariantRecipeIngredients, setNewVariantRecipeIngredients] = useState<MenuRecipeIngredient[]>([]);
  const [newVariantRecProdId, setNewVariantRecProdId] = useState('');
  const [newVariantRecQty, setNewVariantRecQty] = useState('1');

  const [linkMode, setLinkMode] = useState<'none' | 'product' | 'recipe'>('none');
  const [linkedProductId, setLinkedProductId] = useState<string>('');
  const [linkedUnitId, setLinkedUnitId] = useState<string>('');
  const [recipeIngredients, setRecipeIngredients] = useState<MenuRecipeIngredient[]>([]);
  const [recProdId, setRecProdId] = useState<string>('');
  const [recQty, setRecQty] = useState<string>('1');

  const [stockPickerModalOpen, setStockPickerModalOpen] = useState(false);
  const [stockPickerTarget, setStockPickerTarget] = useState<'main' | 'variant'>('main');
  const [stockPickerSearch, setStockPickerSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

  // Inline "+ Add Custom Category" inside Create/Edit Menu Item Form
  const [showInlineCustomCat, setShowInlineCustomCat] = useState(false);
  const [inlineCustomCatName, setInlineCustomCatName] = useState('');
  const [inlineCustomCatKind, setInlineCustomCatKind] = useState<MenuCategoryKind>('food');
  const [inlineCustomCatParentId, setInlineCustomCatParentId] = useState<string>('');
  const [isSavingInlineCat, setIsSavingInlineCat] = useState(false);

  const reloadLocal = () => {
    setCategories(StorageService.getMenuCategories());
    setItems(StorageService.getMenuItems());
    onDataChanged();
  };

  const scrollToItemForm = () => {
    requestAnimationFrame(() => {
      setTimeout(() => {
        const el = itemFormRef.current;
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    });
  };

  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatKind('food');
    setCatDeptId(departments[0]?.id || 'dept-kitchen');
    setCatParentId('');
    setShowCatForm(false);
  };

  const openAddSubCategory = (parentId: string) => {
    const parentCat = categories.find((c) => c.id === parentId);
    setEditingCatId(null);
    setCatName('');
    setCatKind(parentCat?.kind || 'food');
    setCatDeptId(parentCat?.defaultDepartmentId || departments[0]?.id || 'dept-kitchen');
    setCatParentId(parentId);
    setShowCatForm(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMenus || !catName.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const targetId = editingCatId || `mcat-${Date.now()}`;
      const requestedParent = normalizeParentId(catParentId);
      const invalidParentIds = editingCatId ? getDescendantCategoryIds(editingCatId, categories) : new Set<string>();
      const safeParentId =
        requestedParent && requestedParent !== targetId && !invalidParentIds.has(requestedParent)
          ? requestedParent
          : undefined;
      const cat: MenuCategory = {
        id: targetId,
        name: catName.trim(),
        kind: catKind,
        parentCategoryId: safeParentId,
        sortOrder: editingCatId
          ? categories.find((c) => c.id === editingCatId)?.sortOrder || categories.length + 1
          : categories.length + 1,
        defaultDepartmentId: catDeptId || undefined,
        isActive: true,
        createdAt: editingCatId ? categories.find((c) => c.id === editingCatId)?.createdAt || now : now,
        updatedAt: now,
      };
      StorageService.saveMenuCategory(cat);
      let cloudSynced = false;
      if (StorageService.getAuthSession()?.sessionToken) {
        let res = await CloudflareService.saveMenuCategoryToD1(cat);
        if (!res.success) {
          await new Promise((r) => setTimeout(r, 350));
          res = await CloudflareService.saveMenuCategoryToD1(cat);
        }
        if (res.success) {
          cloudSynced = true;
          if (res.category) StorageService.saveMenuCategory(res.category);
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
      }
      reloadLocal();
      resetCategoryForm();
      showToast(
        cloudSynced || !StorageService.getAuthSession()?.sessionToken
          ? editingCatId
            ? 'Menu category updated'
            : 'Menu category added'
          : 'Category saved locally; cloud sync will retry shortly'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const canDeleteMenu = canManageMenus && StorageService.canAdminDelete();

  const handleDeleteCategory = async (cat: MenuCategory) => {
    if (!canDeleteMenu) return;
    const executeDelete = async () => {
      StorageService.deleteMenuCategory(cat.id);
      if (StorageService.getAuthSession()?.sessionToken) {
        await CloudflareService.deleteMenuCategoryInD1(cat.id);
        if (CloudflareService.shouldAutoSyncData()) {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
      }
      if (selectedCategoryId === cat.id) setSelectedCategoryId('all');
      reloadLocal();
      showToast(`Deleted category "${cat.name}"`);
    };

    if (showConfirm) {
      showConfirm(
        'Delete Menu Category',
        `Are you sure you want to delete category "${cat.name}"?`,
        () => {
          void executeDelete();
        }
      );
    } else {
      await executeDelete();
    }
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemName('');
    setItemDesc('');
    setItemCategoryId(categories[0]?.id || '');
    setItemDepartmentId(departments[0]?.id || 'dept-kitchen');
    setItemPrice('');
    setItemPriceLabel('');
    setItemPhoto(undefined);
    setItemAvailable(true);
    setVariants([]);
    setEditingVariantId(null);
    setNewVariantName('');
    setNewVariantPrice('');
    setNewVariantStockLinkMode('inherit');
    setNewVariantLinkedProductId('');
    setNewVariantLinkedUnitId('');
    setNewVariantStockDeductionQty('1');
    setNewVariantRecipeIngredients([]);
    setNewVariantRecProdId('');
    setNewVariantRecQty('1');
    setLinkMode('none');
    setLinkedProductId('');
    setLinkedUnitId('');
    setRecipeIngredients([]);
    setRecProdId('');
    setRecQty('1');
    setShowInlineCustomCat(false);
    setInlineCustomCatName('');
    setInlineCustomCatKind('food');
    setInlineCustomCatParentId('');
    setShowItemForm(false);
  };

  const handleSaveInlineCustomCategory = async () => {
    if (!canManageMenus || !inlineCustomCatName.trim() || isSavingInlineCat) return;
    setIsSavingInlineCat(true);
    try {
      const now = new Date().toISOString();
      const cat: MenuCategory = {
        id: `mcat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: inlineCustomCatName.trim(),
        kind: inlineCustomCatKind,
        parentCategoryId: normalizeParentId(inlineCustomCatParentId),
        sortOrder: categories.length + 1,
        defaultDepartmentId: itemDepartmentId || departments[0]?.id || 'dept-kitchen',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      };
      StorageService.saveMenuCategory(cat);
      if (StorageService.getAuthSession()?.sessionToken) {
        let res = await CloudflareService.saveMenuCategoryToD1(cat);
        if (!res.success) {
          await new Promise((r) => setTimeout(r, 300));
          res = await CloudflareService.saveMenuCategoryToD1(cat);
        }
        if (res.success && res.category) {
          StorageService.saveMenuCategory(res.category);
        }
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
      const nextCats = StorageService.getMenuCategories();
      setCategories(nextCats);
      setItemCategoryId(cat.id);
      if (cat.defaultDepartmentId) setItemDepartmentId(cat.defaultDepartmentId);
      setInlineCustomCatName('');
      setInlineCustomCatParentId('');
      setShowInlineCustomCat(false);
      onDataChanged();
      showToast(`Custom category "${cat.name}" created and selected`);
    } finally {
      setIsSavingInlineCat(false);
    }
  };

  const openEditItem = (m: MenuItem) => {
    setEditingItemId(m.id);
    setItemName(m.name);
    setItemDesc(m.description || '');
    setItemCategoryId(m.categoryId || categories[0]?.id || '');
    setItemDepartmentId(m.departmentId || departments[0]?.id || 'dept-kitchen');
    setItemPrice(String(m.price || 0));
    setItemPriceLabel(m.priceLabel || '');
    setItemPhoto(m.photoUrl);
    setItemAvailable(m.isAvailable !== false);
    setVariants(Array.isArray(m.variants) ? m.variants : []);
    setEditingVariantId(null);
    setNewVariantName('');
    setNewVariantPrice('');
    setNewVariantStockLinkMode('inherit');
    setNewVariantLinkedProductId('');
    setNewVariantLinkedUnitId('');
    setNewVariantStockDeductionQty('1');
    setNewVariantRecipeIngredients([]);
    setNewVariantRecProdId('');
    setNewVariantRecQty('1');
    if (Array.isArray(m.recipeIngredients) && m.recipeIngredients.length > 0) {
      setLinkMode('recipe');
      setRecipeIngredients(m.recipeIngredients);
      setLinkedProductId('');
      setLinkedUnitId('');
    } else if (m.linkedProductId) {
      setLinkMode('product');
      setLinkedProductId(m.linkedProductId);
      setLinkedUnitId(m.linkedUnitId || '');
      setRecipeIngredients([]);
    } else {
      setLinkMode('none');
      setLinkedProductId('');
      setLinkedUnitId('');
      setRecipeIngredients([]);
    }
    setShowItemForm(true);
    scrollToItemForm();
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsCompressingPhoto(true);
    try {
      const compressed = await compressImageFile(file, {
        maxWidth: 640,
        maxHeight: 640,
        quality: 0.76,
        mimeType: 'image/webp',
      });
      setItemPhoto(compressed);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setItemPhoto(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsCompressingPhoto(false);
    }
  };

  const handleStartEditVariant = (v: MenuItemVariant) => {
    setEditingVariantId(v.id);
    setNewVariantName(v.name);
    setNewVariantPrice(String(v.price));
    if (v.recipeIngredients && v.recipeIngredients.length > 0) {
      setNewVariantStockLinkMode('recipe');
      setNewVariantRecipeIngredients([...v.recipeIngredients]);
      setNewVariantLinkedProductId('');
      setNewVariantLinkedUnitId('');
      setNewVariantStockDeductionQty('1');
    } else if (v.linkedProductId) {
      setNewVariantStockLinkMode('product');
      setNewVariantLinkedProductId(v.linkedProductId);
      setNewVariantLinkedUnitId(v.linkedUnitId || '');
      setNewVariantStockDeductionQty(String(v.stockDeductionQty ?? 1));
      setNewVariantRecipeIngredients([]);
    } else if (v.stockDeductionQty !== undefined && v.stockDeductionQty === 0) {
      setNewVariantStockLinkMode('none');
      setNewVariantLinkedProductId('');
      setNewVariantLinkedUnitId('');
      setNewVariantStockDeductionQty('0');
      setNewVariantRecipeIngredients([]);
    } else {
      setNewVariantStockLinkMode('inherit');
      setNewVariantLinkedProductId('');
      setNewVariantLinkedUnitId('');
      setNewVariantStockDeductionQty('1');
      setNewVariantRecipeIngredients([]);
    }
  };

  const handleCancelEditVariant = () => {
    setEditingVariantId(null);
    setNewVariantName('');
    setNewVariantPrice('');
    setNewVariantStockLinkMode('inherit');
    setNewVariantLinkedProductId('');
    setNewVariantLinkedUnitId('');
    setNewVariantStockDeductionQty('1');
    setNewVariantRecipeIngredients([]);
    setNewVariantRecProdId('');
    setNewVariantRecQty('1');
  };

  const handleSaveVariantDraft = () => {
    if (!newVariantName.trim()) return;
    const p = roundCurrency(Math.max(0, parseFloat(newVariantPrice) || parseFloat(itemPrice) || 0));
    const qtyMult = Math.max(0.001, parseFloat(newVariantStockDeductionQty) || 1);

    let vLinkedProdId: string | undefined = undefined;
    let vLinkedProdName: string | undefined = undefined;
    let vLinkedUnitId: string | undefined = undefined;
    let vLinkedUnitName: string | undefined = undefined;
    let vConv: number = 1;
    let vDeductQty: number = 1;
    let vRecipe: MenuRecipeIngredient[] | undefined = undefined;

    if (newVariantStockLinkMode === 'product') {
      const targetProdId = newVariantLinkedProductId || linkedProductId;
      const linkedProd = products.find((p) => p.id === targetProdId);
      if (linkedProd) {
        const sellable = getSellableUnits(linkedProd);
        const u = sellable.find((unit) => unit.id === newVariantLinkedUnitId) || sellable[0];
        vLinkedProdId = linkedProd.id;
        vLinkedProdName = linkedProd.name;
        vLinkedUnitId = u?.id;
        vLinkedUnitName = u?.unitName || getProductBaseUnit(linkedProd);
        vConv = u?.conversionToBase || 1;
        vDeductQty = qtyMult;
      }
    } else if (newVariantStockLinkMode === 'recipe') {
      vRecipe = newVariantRecipeIngredients.length > 0 ? newVariantRecipeIngredients : undefined;
    } else if (newVariantStockLinkMode === 'none') {
      vLinkedProdId = undefined;
      vDeductQty = 0;
    }

    const varObj: MenuItemVariant = {
      id: editingVariantId || `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: newVariantName.trim(),
      price: p,
      linkedProductId: vLinkedProdId,
      linkedProductName: vLinkedProdName,
      linkedUnitId: vLinkedUnitId,
      linkedUnitName: vLinkedUnitName,
      conversionToBase: vConv,
      stockDeductionQty: vDeductQty,
      recipeIngredients: vRecipe,
    };

    if (editingVariantId) {
      setVariants((prev) => prev.map((v) => (v.id === editingVariantId ? varObj : v)));
      setEditingVariantId(null);
    } else {
      setVariants((prev) => [...prev, varObj]);
    }

    setNewVariantName('');
    setNewVariantPrice('');
    setNewVariantLinkedProductId('');
    setNewVariantLinkedUnitId('');
    setNewVariantStockDeductionQty('1');
    setNewVariantStockLinkMode('inherit');
    setNewVariantRecipeIngredients([]);
    setNewVariantRecProdId('');
    setNewVariantRecQty('1');
  };

  const handleAddVariantRecipeIngredient = () => {
    const prod = products.find((p) => p.id === newVariantRecProdId);
    const qty = roundStockQty(parseFloat(newVariantRecQty) || 0);
    if (!prod || qty <= 0) return;
    const units = getSellableUnits(prod);
    const defaultUnit = units[0];
    const conv = defaultUnit?.conversionToBase && defaultUnit.conversionToBase > 0 ? defaultUnit.conversionToBase : 1;
    const unitName = defaultUnit?.unitName || getProductBaseUnit(prod);
    setNewVariantRecipeIngredients((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        unitId: defaultUnit?.id,
        unitName,
        quantityInUnit: qty,
        conversionToBase: conv,
      },
    ]);
    setNewVariantRecProdId('');
    setNewVariantRecQty('1');
  };

  const handleSelectProductFromStock = (prod: InventoryProduct) => {
    if (stockPickerTarget === 'variant') {
      setNewVariantLinkedProductId(prod.id);
      setNewVariantStockLinkMode('product');
      const sellable = getSellableUnits(prod);
      if (sellable[0]) {
        setNewVariantLinkedUnitId(sellable[0].id);
      }
      if (!newVariantName) {
        setNewVariantName(prod.name);
      }
      if (!newVariantPrice) {
        setNewVariantPrice(String(prod.sellingPrice || 0));
      }
      setStockPickerModalOpen(false);
      showToast(`Linked variant to stock product "${prod.name}"`);
      return;
    }

    setItemName(prod.name);
    setItemPrice(String(prod.sellingPrice || 0));
    if (prod.image && !itemPhoto) {
      setItemPhoto(prod.image);
    }
    setLinkMode('product');
    setLinkedProductId(prod.id);
    const sellable = getSellableUnits(prod);
    const defaultUnit = sellable[0];
    setLinkedUnitId(defaultUnit?.id || '');

    if (sellable.length > 1 && variants.length === 0) {
      const generatedVariants: MenuItemVariant[] = sellable.map((u, i) => ({
        id: `var-${Date.now()}-${i}`,
        name: u.unitName,
        price: roundCurrency(u.sellingPrice || prod.sellingPrice || 0),
        linkedProductId: prod.id,
        linkedProductName: prod.name,
        linkedUnitId: u.id,
        linkedUnitName: u.unitName,
        conversionToBase: u.conversionToBase || 1,
        stockDeductionQty: 1,
      }));
      setVariants(generatedVariants);
      showToast(`Selected "${prod.name}" and imported ${sellable.length} size variants`);
    } else {
      showToast(`Selected "${prod.name}" from inventory stock`);
    }

    setStockPickerModalOpen(false);
  };

  const handleAddRecipeIngredient = () => {
    const prod = products.find((p) => p.id === recProdId);
    const qty = roundStockQty(parseFloat(recQty) || 0);
    if (!prod || qty <= 0) return;
    const units = getSellableUnits(prod);
    const defaultUnit = units[0];
    const conv = defaultUnit?.conversionToBase && defaultUnit.conversionToBase > 0 ? defaultUnit.conversionToBase : 1;
    const unitName = defaultUnit?.unitName || getProductBaseUnit(prod);
    setRecipeIngredients((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        unitId: defaultUnit?.id,
        unitName,
        quantityInUnit: qty,
        conversionToBase: conv,
      },
    ]);
    setRecProdId('');
    setRecQty('1');
  };

  const handleSaveMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMenus || !itemName.trim() || isSaving || isCompressingPhoto) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const cat = categories.find((c) => c.id === itemCategoryId);
      const dept = departments.find((d) => d.id === itemDepartmentId);
      const linkedProd = linkMode === 'product' ? products.find((p) => p.id === linkedProductId) : undefined;
      const sellable = linkedProd ? getSellableUnits(linkedProd) : [];
      const linkedUnit = sellable.find((u) => u.id === linkedUnitId) || sellable[0];

      const existing = editingItemId ? items.find((i) => i.id === editingItemId) : undefined;
      const item: MenuItem = {
        id: editingItemId || `mitem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: itemName.trim(),
        description: itemDesc.trim() || undefined,
        categoryId: cat?.id || itemCategoryId || 'mcat-meals',
        categoryName: cat?.name || 'Menu',
        price: roundCurrency(Math.max(0, parseFloat(itemPrice) || 0)),
        priceLabel: itemPriceLabel.trim() || undefined,
        variants: variants.length > 0 ? variants : undefined,
        photoUrl: itemPhoto,
        departmentId: dept?.id || itemDepartmentId,
        departmentName: dept?.name,
        linkedProductId: linkedProd?.id,
        linkedProductName: linkedProd?.name,
        linkedUnitId: linkedUnit?.id,
        linkedUnitName: linkedUnit?.unitName || (linkedProd ? getProductBaseUnit(linkedProd) : undefined),
        conversionToBase: linkedUnit?.conversionToBase || 1,
        recipeIngredients: linkMode === 'recipe' && recipeIngredients.length > 0 ? recipeIngredients : undefined,
        isAvailable: itemAvailable,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      StorageService.saveMenuItem(item);
      let cloudSynced = false;
      let cloudErr = '';
      if (StorageService.getAuthSession()?.sessionToken) {
        let res = await CloudflareService.saveMenuItemToD1(item);
        if (!res.success) {
          await new Promise((r) => setTimeout(r, 350));
          res = await CloudflareService.saveMenuItemToD1(item);
        }
        if (res.success) {
          cloudSynced = true;
          if (res.item) StorageService.saveMenuItem(res.item);
          CloudflareService.syncAllToCloudflare().catch(() => {});
        } else {
          cloudErr = res.message || '';
        }
      }
      reloadLocal();
      resetItemForm();
      if (StorageService.getAuthSession()?.sessionToken && !cloudSynced) {
        showToast(
          cloudErr
            ? `Saved "${item.name}" locally (${cloudErr})`
            : `Saved "${item.name}" locally; cloud sync will retry shortly`
        );
      } else {
        showToast(editingItemId ? `Updated "${item.name}"` : `Added "${item.name}" to official menu`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    if (!canManageMenus) return;
    const updated: MenuItem = {
      ...item,
      isAvailable: item.isAvailable === false,
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveMenuItem(updated);
    if (StorageService.getAuthSession()?.sessionToken) {
      let res = await CloudflareService.saveMenuItemToD1(updated);
      if (!res.success) {
        await new Promise((r) => setTimeout(r, 350));
        res = await CloudflareService.saveMenuItemToD1(updated);
      }
      if (res.success) {
        CloudflareService.syncAllToCloudflare().catch(() => {});
      }
    }
    reloadLocal();
    showToast(`${item.name}: ${updated.isAvailable ? 'Available' : 'Marked Unavailable'}`);
  };

  const handleDeleteItem = async (item: MenuItem) => {
    if (!canDeleteMenu) return;
    const executeDelete = async () => {
      StorageService.deleteMenuItem(item.id);
      if (StorageService.getAuthSession()?.sessionToken) {
        if (item.photoUrl && (item.photoUrl.includes('/api/files/') || item.photoUrl.startsWith('http'))) {
          CloudflareService.deleteFile(item.photoUrl).catch(() => {});
        }
        await CloudflareService.deleteMenuItemInD1(item.id);
        if (CloudflareService.shouldAutoSyncData()) {
          CloudflareService.syncAllToCloudflare().catch(() => {});
        }
      }
      reloadLocal();
      showToast(`Removed "${item.name}" from menu`);
    };

    if (showConfirm) {
      showConfirm(
        'Delete Menu Item',
        `Are you sure you want to delete "${item.name}" from the menu?`,
        () => {
          void executeDelete();
        }
      );
    } else {
      await executeDelete();
    }
  };

  const indentedCategories = useMemo(() => flattenCategoriesIndented(categories), [categories]);
  const parentOptionsForCatForm = useMemo(
    () => flattenCategoriesIndented(categories, editingCatId || undefined),
    [categories, editingCatId]
  );
  const categoryDrilldownRows = useMemo(
    () => buildCategoryDrilldownRows(selectedCategoryId, categories),
    [selectedCategoryId, categories]
  );
  const getCategoryItemCount = (catId: string) => {
    const ids = getDescendantCategoryIds(catId, categories);
    return items.filter((m) => ids.has(m.categoryId)).length;
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchingCatIds =
      selectedCategoryId !== 'all' ? getDescendantCategoryIds(selectedCategoryId, categories) : null;
    return items.filter((m) => {
      if (matchingCatIds && !matchingCatIds.has(m.categoryId)) return false;
      if (q) {
        const hay = `${m.name} ${m.description || ''} ${m.categoryName || ''} ${m.departmentName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, categories, selectedCategoryId, searchQuery]);

  const selectedProductObj = products.find((p) => p.id === linkedProductId);
  const selectedProductUnits = selectedProductObj ? getSellableUnits(selectedProductObj) : [];

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Utensils className="w-4 h-4 text-[#0E6A33]" />
            <span>Official Menu Catalog & Recipes</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Owner/Manager pricing, dishes & drinks, department routing, and optional stock or recipe deductions.
          </p>
        </div>
        {canManageMenus && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                resetCategoryForm();
                setShowCatForm((prev) => !prev);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Category</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetItemForm();
                setShowItemForm(true);
                scrollToItemForm();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Menu Item</span>
            </button>
          </div>
        )}
      </div>

      {/* Category Form */}
      {showCatForm && canManageMenus && (
        <form
          onSubmit={handleSaveCategory}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-900 dark:text-white">
              {editingCatId ? 'Edit Category' : 'Add Menu Category'}
            </span>
            <button type="button" onClick={resetCategoryForm} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder={catParentId ? 'Sub-category name (e.g. Sodas, Coca-Cola)' : 'Category name (e.g. Drinks, Grills)'}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <select
              value={catParentId}
              onChange={(e) => {
                const pid = e.target.value;
                setCatParentId(pid);
                if (pid) {
                  const p = categories.find((c) => c.id === pid);
                  if (p?.kind) setCatKind(p.kind);
                  if (p?.defaultDepartmentId) setCatDeptId(p.defaultDepartmentId);
                }
              }}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              <option value="">Main Category (Top Level)</option>
              {parentOptionsForCatForm.map((opt) => (
                <option key={opt.category.id} value={opt.category.id}>
                  Parent: {opt.pathLabel}
                </option>
              ))}
            </select>
            <select
              value={catKind}
              onChange={(e) => setCatKind(e.target.value as MenuCategoryKind)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              {CATEGORY_KIND_LABELS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
            <select
              value={catDeptId}
              onChange={(e) => setCatDeptId(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  Route to: {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[36px] px-4 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
            >
              Save Category
            </button>
          </div>
        </form>
      )}

      {/* Menu Item Form */}
      {showItemForm && canManageMenus && (
        <form
          ref={itemFormRef}
          onSubmit={handleSaveMenuItem}
          className="scroll-mt-24 bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 ring-2 ring-emerald-500/15 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <div className="flex items-center gap-3">
              <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
                {editingItemId ? 'Edit Menu Item' : 'Create Menu Item'}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setStockPickerTarget('main');
                  setStockPickerSearch('');
                  setStockPickerModalOpen(true);
                }}
                className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-sky-100"
              >
                <Package className="w-3.5 h-3.5" />
                <span>Pick From Stock</span>
              </button>
            </div>
            <button type="button" onClick={resetItemForm} className="text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Dish / Drink Name *
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Grilled Chicken Platter"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Official Price ({currency}) *
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={itemPrice}
                  onChange={(e) => setItemPrice(e.target.value)}
                  placeholder="15000"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  Type / Size (Optional)
                </label>
                <input
                  type="text"
                  value={itemPriceLabel}
                  onChange={(e) => setItemPriceLabel(e.target.value)}
                  placeholder="e.g. Full, Big, 500ml"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Menu Category
                </label>
                <button
                  type="button"
                  onClick={() => setShowInlineCustomCat((v) => !v)}
                  className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Custom Category</span>
                </button>
              </div>
              <select
                value={showInlineCustomCat ? ADD_CUSTOM_CATEGORY_VALUE : itemCategoryId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === ADD_CUSTOM_CATEGORY_VALUE) {
                    setShowInlineCustomCat(true);
                    return;
                  }
                  setShowInlineCustomCat(false);
                  setItemCategoryId(val);
                  const cat = categories.find((c) => c.id === val);
                  if (cat?.defaultDepartmentId) setItemDepartmentId(cat.defaultDepartmentId);
                }}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
              >
                {indentedCategories.map((opt) => (
                  <option key={opt.category.id} value={opt.category.id}>
                    {opt.indentedLabel}
                  </option>
                ))}
                <option value={ADD_CUSTOM_CATEGORY_VALUE}>+ Add Custom Category...</option>
              </select>

              {showInlineCustomCat && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                  <div className="text-[10.5px] font-extrabold text-emerald-900 dark:text-emerald-200">
                    New Custom Menu Category / Sub-Category
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={inlineCustomCatName}
                      onChange={(e) => setInlineCustomCatName(e.target.value)}
                      placeholder="e.g. Drinks, Sodas, Coca-Cola"
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                    />
                    <select
                      value={inlineCustomCatParentId}
                      onChange={(e) => setInlineCustomCatParentId(e.target.value)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      <option value="">Main Category (Top Level)</option>
                      {indentedCategories.map((opt) => (
                        <option key={opt.category.id} value={opt.category.id}>
                          Under: {opt.pathLabel}
                        </option>
                      ))}
                    </select>
                    <select
                      value={inlineCustomCatKind}
                      onChange={(e) => setInlineCustomCatKind(e.target.value as MenuCategoryKind)}
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                    >
                      {CATEGORY_KIND_LABELS.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowInlineCustomCat(false);
                        setInlineCustomCatName('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={isSavingInlineCat || !inlineCustomCatName.trim()}
                      onClick={handleSaveInlineCustomCategory}
                      className="px-3 py-1.5 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{isSavingInlineCat ? 'Adding...' : 'Save & Select'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Prep Workstation / Department
              </label>
              <select
                value={itemDepartmentId}
                onChange={(e) => setItemDepartmentId(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
              >
                {departments.filter((d) => d.isActive !== false).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Description (Optional)
              </label>
              <input
                type="text"
                value={itemDesc}
                onChange={(e) => setItemDesc(e.target.value)}
                placeholder="Served with chips, greens & house sauce"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Photo & Availability */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-3">
              {itemPhoto ? (
                <img src={itemPhoto} alt="Item" className="w-12 h-12 rounded-xl object-contain border border-slate-200" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-slate-200/70 dark:bg-slate-700 flex items-center justify-center text-slate-400">
                  <Camera className="w-5 h-5" />
                </div>
              )}
              <div className="flex items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <span>{itemPhoto ? 'Change Photo' : 'Add Photo'}</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {itemPhoto && (
                  <button
                    type="button"
                    onClick={() => setItemPhoto(undefined)}
                    className="text-[11px] font-bold text-rose-600 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setItemAvailable((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                itemAvailable
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-300'
              }`}
            >
              {itemAvailable ? 'Available on Menu' : 'Marked Unavailable'}
            </button>
          </div>

          {/* Universal Portion Sizes / Variants */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-600" />
                <span>Portion Sizes & Drink Variants (Optional)</span>
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                Independent pricing & optional variant-level stock linking
              </span>
            </div>

            {/* Configured Variants List */}
            {variants.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                  Configured Variants ({variants.length}):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {variants.map((v) => {
                    const isEditingThis = editingVariantId === v.id;
                    return (
                      <div
                        key={v.id}
                        className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 transition ${
                          isEditingThis
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-400'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {v.name}
                            </span>
                            <span className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                              {formatCurrency(v.price, currency)}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {v.recipeIngredients && v.recipeIngredients.length > 0 ? (
                              <span className="text-amber-600 font-bold">
                                Recipe ({v.recipeIngredients.length} ingredients)
                              </span>
                            ) : v.linkedProductId ? (
                              <span className="text-sky-600 font-bold">
                                Stock: {v.linkedProductName || 'Product'} (deducts {v.stockDeductionQty ?? 1} {v.linkedUnitName || ''})
                              </span>
                            ) : v.stockDeductionQty === 0 ? (
                              <span className="text-slate-400">No stock deduction</span>
                            ) : (
                              <span className="text-emerald-600 font-semibold">
                                Inherits main item stock rule
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleStartEditVariant(v)}
                            title="Edit variant"
                            className="p-1 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingVariantId === v.id) handleCancelEditVariant();
                              setVariants((prev) => prev.filter((x) => x.id !== v.id));
                            }}
                            title="Delete variant"
                            className="p-1 rounded-md text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add / Edit Variant Draft Box */}
            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                  {editingVariantId ? 'Edit Variant Details' : 'Add New Variant / Portion'}
                </span>
                {editingVariantId && (
                  <button
                    type="button"
                    onClick={handleCancelEditVariant}
                    className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    Cancel Editing
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                    Variant / Portion Name *
                  </label>
                  <input
                    type="text"
                    value={newVariantName}
                    onChange={(e) => setNewVariantName(e.target.value)}
                    placeholder="e.g. Small, Large, 300ml, Half, Full Plate"
                    className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 block mb-0.5">
                    Selling Price ({currency}) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={newVariantPrice}
                    onChange={(e) => setNewVariantPrice(e.target.value)}
                    placeholder={itemPrice || 'Price'}
                    className="w-full min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>

              {/* Variant Stock Linking */}
              <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <label className="text-[10px] font-extrabold text-slate-700 dark:text-slate-300">
                    Stock Deduction for this Variant:
                  </label>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'inherit', label: 'Inherit Main' },
                        { id: 'none', label: 'None' },
                        { id: 'product', label: 'Specific Stock Item' },
                        { id: 'recipe', label: 'Recipe' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setNewVariantStockLinkMode(m.id)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border cursor-pointer ${
                          newVariantStockLinkMode === m.id
                            ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {newVariantStockLinkMode === 'product' && (
                  <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-8 flex items-center gap-1.5">
                        <select
                          value={newVariantLinkedProductId || linkedProductId}
                          onChange={(e) => {
                            setNewVariantLinkedProductId(e.target.value);
                            const p = products.find((x) => x.id === e.target.value);
                            const sellable = p ? getSellableUnits(p) : [];
                            setNewVariantLinkedUnitId(sellable[0]?.id || '');
                          }}
                          className="flex-1 min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                        >
                          <option value="">Choose inventory stock product...</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.quantity} {getProductBaseUnit(p)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            setStockPickerTarget('variant');
                            setStockPickerSearch('');
                            setStockPickerModalOpen(true);
                          }}
                          className="min-h-[34px] px-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-[10px] font-bold whitespace-nowrap cursor-pointer hover:bg-sky-100"
                        >
                          Pick Stock
                        </button>
                      </div>

                      <div className="sm:col-span-4 flex items-center gap-1.5">
                        <div className="flex-1">
                          <label className="text-[9px] font-bold text-slate-500 block">
                            Deduct Qty (e.g. 0.5 or 1)
                          </label>
                          <input
                            type="number"
                            min="0.001"
                            step="any"
                            value={newVariantStockDeductionQty}
                            onChange={(e) => setNewVariantStockDeductionQty(e.target.value)}
                            placeholder="1"
                            className="w-full min-h-[28px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-500">
                      Fractional deduction supported (e.g. 0.5 deducts half a whole chicken, 1 deducts full item).
                    </p>
                  </div>
                )}

                {newVariantStockLinkMode === 'recipe' && (
                  <div className="space-y-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700">
                    {newVariantRecipeIngredients.length > 0 && (
                      <div className="space-y-1">
                        {newVariantRecipeIngredients.map((ing, idx) => (
                          <div
                            key={`${ing.productId}-${idx}`}
                            className="flex items-center justify-between px-2 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                          >
                            <span className="font-semibold">
                              {ing.quantityInUnit} {ing.unitName} · {ing.productName}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setNewVariantRecipeIngredients((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-rose-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={newVariantRecProdId}
                        onChange={(e) => setNewVariantRecProdId(e.target.value)}
                        className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                      >
                        <option value="">Choose stock item...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min="0.01"
                        step="any"
                        value={newVariantRecQty}
                        onChange={(e) => setNewVariantRecQty(e.target.value)}
                        placeholder="Qty per serving"
                        className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddVariantRecipeIngredient}
                        className="min-h-[32px] px-2 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Add Ingredient
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                {editingVariantId && (
                  <button
                    type="button"
                    onClick={handleCancelEditVariant}
                    className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSaveVariantDraft}
                  disabled={!newVariantName.trim()}
                  className="min-h-[34px] px-4 rounded-lg bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingVariantId ? 'Update Variant' : 'Add Variant'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stock / Recipe Link */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                <span>Stock Deduction Rule</span>
              </span>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'none', label: 'No Stock Link' },
                    { id: 'product', label: 'Single Stock Item' },
                    { id: 'recipe', label: 'Multi-Ingredient Recipe' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLinkMode(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                      linkMode === opt.id
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {linkMode === 'product' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={linkedProductId}
                  onChange={(e) => {
                    setLinkedProductId(e.target.value);
                    setLinkedUnitId('');
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  <option value="">Select inventory product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.quantity} {getProductBaseUnit(p)})
                    </option>
                  ))}
                </select>
                {selectedProductUnits.length > 0 && (
                  <select
                    value={linkedUnitId || selectedProductUnits[0].id}
                    onChange={(e) => setLinkedUnitId(e.target.value)}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    {selectedProductUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        Deduct 1 {u.unitName} (= {u.conversionToBase} base)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {linkMode === 'recipe' && (
              <div className="space-y-2">
                {recipeIngredients.length > 0 && (
                  <div className="space-y-1">
                    {recipeIngredients.map((ing, idx) => (
                      <div
                        key={`${ing.productId}-${idx}`}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]"
                      >
                        <span className="font-bold">
                          {ing.quantityInUnit} {ing.unitName} · {ing.productName}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRecipeIngredients((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={recProdId}
                    onChange={(e) => setRecProdId(e.target.value)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                  >
                    <option value="">Choose stock ingredient...</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={recQty}
                    onChange={(e) => setRecQty(e.target.value)}
                    placeholder="Qty per serving"
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleAddRecipeIngredient}
                    className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Add Ingredient
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetItemForm}
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isCompressingPhoto}
              className="min-h-[38px] px-5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>
                {isCompressingPhoto
                  ? 'Optimizing Photo...'
                  : isSaving
                  ? 'Saving...'
                  : editingItemId
                  ? 'Update Menu Item'
                  : 'Save Menu Item'}
              </span>
            </button>
          </div>
        </form>
      )}

      {/* Categories Drill-Down Strip & Search */}
      <div className="space-y-1.5">
        {categoryDrilldownRows.map((row) => (
          <div key={`mcat-row-${row.depth}-${row.parent?.id || 'root'}`} className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {row.depth === 0 ? (
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className={`min-h-[32px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
                  selectedCategoryId === 'all'
                    ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                }`}
              >
                All ({items.length})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => row.parent && setSelectedCategoryId(row.parent.id)}
                className={`min-h-[30px] px-2.5 rounded-xl border text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                  selectedCategoryId === row.parent?.id
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                }`}
              >
                All {row.parent?.name} ({row.parent ? getCategoryItemCount(row.parent.id) : 0})
              </button>
            )}
            {row.categories.map((cat) => {
              const isInActiveChain = row.selectedIdInRow === cat.id || selectedCategoryId === cat.id;
              const count = getCategoryItemCount(cat.id);
              return (
                <div key={cat.id} className="inline-flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(cat.id)}
                    className={`min-h-[32px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                      isInActiveChain
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <span>{cat.name}</span>
                    <span className={`px-1.5 rounded-full text-[10px] ${isInActiveChain ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'}`}>
                      {count}
                    </span>
                  </button>
                  {canDeleteMenu && !BUILTIN_DEFAULT_CATEGORY_IDS.includes(cat.id) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(cat)}
                      title={`Delete ${cat.name}`}
                      className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}
            {canManageMenus && row.parent && (
              <button
                type="button"
                onClick={() => openAddSubCategory(row.parent!.id)}
                className="min-h-[30px] px-2.5 rounded-xl border border-dashed border-emerald-400 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-extrabold whitespace-nowrap hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer shrink-0"
              >
                + Sub in {row.parent.name}
              </button>
            )}
          </div>
        ))}
        {canManageMenus && selectedCategoryId !== 'all' && !categoryDrilldownRows.some((r) => r.parent?.id === selectedCategoryId) && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openAddSubCategory(selectedCategoryId)}
              className="min-h-[30px] px-3 rounded-xl border border-dashed border-emerald-400 text-[#0E6A33] dark:text-emerald-300 text-[11px] font-extrabold whitespace-nowrap hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Add Sub-Category under {categories.find((c) => c.id === selectedCategoryId)?.name}</span>
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search menu dishes, drinks, or routing department..."
          className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
        />
      </div>

      {/* Menu Items Grid */}
      {filteredItems.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-extrabold text-slate-800 dark:text-white">No menu items configured yet</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Add your restaurant meals, bar drinks, cocktails, and linked recipes so waiters and cashiers order using official prices.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className={`bg-white dark:bg-slate-900 rounded-2xl border p-3 flex items-start gap-3 transition ${
                item.isAvailable === false
                  ? 'border-slate-200 dark:border-slate-800 opacity-65'
                  : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300'
              }`}
            >
              {item.photoUrl ? (
                <img
                  src={item.photoUrl}
                  alt={item.name}
                  className="w-14 h-14 rounded-xl object-contain border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" />
                </div>
              )}

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {item.name}
                  </div>
                  <div className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums shrink-0 text-right">
                    {formatCurrency(item.price, currency)}
                    {item.priceLabel && (
                      <span className="ml-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        ({item.priceLabel})
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  {(categories.find((c) => c.id === item.categoryId)?.name || item.categoryName) && (
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      {categories.find((c) => c.id === item.categoryId)?.name || item.categoryName}
                    </span>
                  )}
                  {item.departmentName && (
                    <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/50 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                      → {item.departmentName}
                    </span>
                  )}
                  {item.recipeIngredients?.length ? (
                    <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                      Recipe ({item.recipeIngredients.length})
                    </span>
                  ) : item.linkedProductName ? (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                      Stock: {item.linkedProductName}
                    </span>
                  ) : null}
                </div>

                {canManageMenus && (
                  <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => handleToggleAvailability(item)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                        item.isAvailable !== false
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                      }`}
                    >
                      {item.isAvailable !== false ? 'In Stock / On Menu' : 'Unavailable'}
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditItem(item)}
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Edit menu item"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteMenu && (
                        <button
                          type="button"
                          onClick={() => handleDeleteItem(item)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                          title="Delete menu item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stock Product Picker Modal */}
      {stockPickerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg flex flex-col max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 flex items-center justify-center">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {stockPickerTarget === 'variant' ? 'Pick Stock for Variant' : 'Pick Product From Inventory Stock'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stockPickerTarget === 'variant'
                      ? 'Select an inventory product to link specifically to this size variant'
                      : 'Select a stock product to auto-fill name, price, photo & setup stock deduction'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStockPickerModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Search */}
            <div className="p-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={stockPickerSearch}
                  onChange={(e) => setStockPickerSearch(e.target.value)}
                  placeholder="Search by stock product name, category, or barcode..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Modal Product List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2 divide-y divide-slate-100 dark:divide-slate-800/50">
              {(() => {
                const q = stockPickerSearch.toLowerCase().trim();
                const filtered = products.filter(
                  (p) =>
                    !q ||
                    p.name.toLowerCase().includes(q) ||
                    (p.category && p.category.toLowerCase().includes(q)) ||
                    (p.barcode && p.barcode.toLowerCase().includes(q))
                );

                if (filtered.length === 0) {
                  return (
                    <div className="py-8 text-center space-y-1">
                      <Package className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {q ? 'No matching stock products found' : 'No inventory products in stock'}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Check your spelling or register products in the Inventory section first.
                      </p>
                    </div>
                  );
                }

                return filtered.map((prod) => {
                  const baseUnit = getProductBaseUnit(prod);
                  const isLow = (prod.quantity || 0) <= (prod.lowStockLevel || 5);
                  const isOut = (prod.quantity || 0) <= 0;

                  return (
                    <div
                      key={prod.id}
                      onClick={() => handleSelectProductFromStock(prod)}
                      className="pt-2 first:pt-0 flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {resolveCloudMediaUrl(prod.image) ? (
                          <img
                            src={resolveCloudMediaUrl(prod.image)}
                            alt={prod.name}
                            className="w-10 h-10 rounded-lg object-contain border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {prod.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px]">
                            {prod.category && (
                              <span className="text-slate-500 dark:text-slate-400">
                                {prod.category} ·
                              </span>
                            )}
                            <span
                              className={`font-bold ${
                                isOut
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : isLow
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }`}
                            >
                              {prod.quantity || 0} {baseUnit} in stock
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-xs font-extrabold text-[#0E6A33] dark:text-emerald-400 tabular-nums">
                          {formatCurrency(prod.sellingPrice || 0, currency)}
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 text-[10px] font-bold border border-sky-200 dark:border-sky-800">
                          Select
                        </span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setStockPickerModalOpen(false)}
                className="px-4 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
