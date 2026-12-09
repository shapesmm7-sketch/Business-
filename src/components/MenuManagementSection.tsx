import React, { useEffect, useMemo, useState } from 'react';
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
import { getProductBaseUnit, getSellableUnits, roundCurrency, roundStockQty } from '../utils/unitConversion';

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
  const [departments] = useState<BusinessDepartment[]>(() => StorageService.getDepartments());

  useEffect(() => {
    const syncCatalog = () => {
      setCategories(StorageService.getMenuCategories());
      setItems(StorageService.getMenuItems());
    };
    window.addEventListener('brivu_orders_changed', syncCatalog);
    window.addEventListener('brivu_data_refreshed', syncCatalog);
    window.addEventListener('brivu_data_refreshed_menu', syncCatalog);
    window.addEventListener('brivu_data_restored', syncCatalog);
    return () => {
      window.removeEventListener('brivu_orders_changed', syncCatalog);
      window.removeEventListener('brivu_data_refreshed', syncCatalog);
      window.removeEventListener('brivu_data_refreshed_menu', syncCatalog);
      window.removeEventListener('brivu_data_restored', syncCatalog);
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

  // Menu Item Form State
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemDesc, setItemDesc] = useState('');
  const [itemCategoryId, setItemCategoryId] = useState<string>(categories[0]?.id || '');
  const [itemDepartmentId, setItemDepartmentId] = useState<string>(departments[0]?.id || 'dept-kitchen');
  const [itemPrice, setItemPrice] = useState('');
  const [itemPhoto, setItemPhoto] = useState<string | undefined>(undefined);
  const [itemAvailable, setItemAvailable] = useState(true);
  const [variants, setVariants] = useState<MenuItemVariant[]>([]);
  const [newVariantName, setNewVariantName] = useState('');
  const [newVariantPrice, setNewVariantPrice] = useState('');

  const [linkMode, setLinkMode] = useState<'none' | 'product' | 'recipe'>('none');
  const [linkedProductId, setLinkedProductId] = useState<string>('');
  const [linkedUnitId, setLinkedUnitId] = useState<string>('');
  const [recipeIngredients, setRecipeIngredients] = useState<MenuRecipeIngredient[]>([]);
  const [recProdId, setRecProdId] = useState<string>('');
  const [recQty, setRecQty] = useState<string>('1');
  const [isSaving, setIsSaving] = useState(false);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);

  // Inline "+ Add Custom Category" inside Create/Edit Menu Item Form
  const [showInlineCustomCat, setShowInlineCustomCat] = useState(false);
  const [inlineCustomCatName, setInlineCustomCatName] = useState('');
  const [inlineCustomCatKind, setInlineCustomCatKind] = useState<MenuCategoryKind>('food');
  const [isSavingInlineCat, setIsSavingInlineCat] = useState(false);

  const reloadLocal = () => {
    setCategories(StorageService.getMenuCategories());
    setItems(StorageService.getMenuItems());
    onDataChanged();
  };

  const resetCategoryForm = () => {
    setEditingCatId(null);
    setCatName('');
    setCatKind('food');
    setCatDeptId(departments[0]?.id || 'dept-kitchen');
    setShowCatForm(false);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMenus || !catName.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const cat: MenuCategory = {
        id: editingCatId || `mcat-${Date.now()}`,
        name: catName.trim(),
        kind: catKind,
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

  const handleDeleteCategory = async (cat: MenuCategory) => {
    if (!canManageMenus) return;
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
    setItemPhoto(undefined);
    setItemAvailable(true);
    setVariants([]);
    setNewVariantName('');
    setNewVariantPrice('');
    setLinkMode('none');
    setLinkedProductId('');
    setLinkedUnitId('');
    setRecipeIngredients([]);
    setRecProdId('');
    setRecQty('1');
    setShowInlineCustomCat(false);
    setInlineCustomCatName('');
    setInlineCustomCatKind('food');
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
    setItemPhoto(m.photoUrl);
    setItemAvailable(m.isAvailable !== false);
    setVariants(Array.isArray(m.variants) ? m.variants : []);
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

  const handleAddVariant = () => {
    if (!newVariantName.trim()) return;
    const p = roundCurrency(Math.max(0, parseFloat(newVariantPrice) || parseFloat(itemPrice) || 0));
    setVariants((prev) => [
      ...prev,
      { id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, name: newVariantName.trim(), price: p },
    ]);
    setNewVariantName('');
    setNewVariantPrice('');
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
    if (!canManageMenus) return;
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

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((m) => {
      if (selectedCategoryId !== 'all' && m.categoryId !== selectedCategoryId) return false;
      if (q) {
        const hay = `${m.name} ${m.description || ''} ${m.categoryName || ''} ${m.departmentName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedCategoryId, searchQuery]);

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
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="Category name (e.g. Grills & Platters)"
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
            />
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
          onSubmit={handleSaveMenuItem}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              {editingItemId ? 'Edit Menu Item' : 'Create Menu Item'}
            </h4>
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
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value={ADD_CUSTOM_CATEGORY_VALUE}>+ Add Custom Category...</option>
              </select>

              {showInlineCustomCat && (
                <div className="mt-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-2">
                  <div className="text-[10.5px] font-extrabold text-emerald-900 dark:text-emerald-200">
                    New Custom Menu Category
                  </div>
                  <div className="grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={inlineCustomCatName}
                      onChange={(e) => setInlineCustomCatName(e.target.value)}
                      placeholder="e.g. Grills & Platters, Smoothies"
                      className="w-full min-h-[36px] px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                    />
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
                <img src={itemPhoto} alt="Item" className="w-12 h-12 rounded-xl object-cover border border-slate-200" />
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

          {/* Variants / Sizes */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Tag className="w-3.5 h-3.5 text-emerald-600" />
              <span>Portion Sizes / Variants (Optional)</span>
            </span>
            {variants.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {variants.map((v) => (
                  <span
                    key={v.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
                  >
                    <span>
                      {v.name}: {formatCurrency(v.price, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVariants((prev) => prev.filter((x) => x.id !== v.id))}
                      className="text-rose-500 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <input
                type="text"
                value={newVariantName}
                onChange={(e) => setNewVariantName(e.target.value)}
                placeholder="Size (e.g. Half, Large)"
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
              />
              <input
                type="number"
                min="0"
                step="any"
                value={newVariantPrice}
                onChange={(e) => setNewVariantPrice(e.target.value)}
                placeholder="Price"
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] tabular-nums"
              />
              <button
                type="button"
                onClick={handleAddVariant}
                className="min-h-[34px] px-2.5 rounded-lg bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
              >
                Add Variant
              </button>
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

      {/* Categories Strip & Search */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedCategoryId('all')}
          className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
            selectedCategoryId === 'all'
              ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
          }`}
        >
          All Categories ({items.length})
        </button>
        {categories.map((cat) => (
          <div key={cat.id} className="inline-flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold whitespace-nowrap cursor-pointer ${
                selectedCategoryId === cat.id
                  ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800'
              }`}
            >
              {cat.name}
            </button>
            {canManageMenus && !BUILTIN_DEFAULT_CATEGORY_IDS.includes(cat.id) && (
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
        ))}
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
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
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
                  <div className="text-xs font-black text-[#0E6A33] dark:text-emerald-400 tabular-nums shrink-0">
                    {formatCurrency(item.price, currency)}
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
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(item)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 cursor-pointer"
                        title="Delete menu item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
