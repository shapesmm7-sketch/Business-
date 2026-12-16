import React, { useMemo, useState } from 'react';
import { AlertTriangle, Building2, Check, Edit3, Layers, Plus, Trash2, Users, X } from 'lucide-react';
import {
  BusinessDepartment,
  BusinessOrder,
  BusinessWorker,
  MenuCategory,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';

interface DepartmentsRoutingSectionProps {
  workers: BusinessWorker[];
  orders: BusinessOrder[];
  canManageDepartments: boolean;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

export const DepartmentsRoutingSection: React.FC<DepartmentsRoutingSectionProps> = ({
  workers,
  orders,
  canManageDepartments,
  onDataChanged,
  showToast,
}) => {
  const [departments, setDepartments] = useState<BusinessDepartment[]>(() => StorageService.getDepartments());
  const [categories, setCategories] = useState<MenuCategory[]>(() => StorageService.getMenuCategories());

  const [showAddForm, setShowAddForm] = useState(false);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptFallback, setDeptFallback] = useState(false);

  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editFallback, setEditFallback] = useState(false);
  const [savingDeptId, setSavingDeptId] = useState<string | null>(null);

  const [confirmDeleteDeptId, setConfirmDeleteDeptId] = useState<string | null>(null);

  const reload = () => {
    setDepartments(StorageService.getDepartments());
    setCategories(StorageService.getMenuCategories());
    onDataChanged();
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageDepartments || !deptName.trim()) return;
    const now = new Date().toISOString();
    const dept: BusinessDepartment = {
      id: `dept-${Date.now()}`,
      name: deptName.trim(),
      code: deptCode.trim() || deptName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      defaultFallback: deptFallback,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    StorageService.saveDepartment(dept);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveDepartmentToD1(dept);
    }
    setDeptName('');
    setDeptCode('');
    setDeptFallback(false);
    setShowAddForm(false);
    reload();
    showToast(`Added workstation "${dept.name}"`);
  };

  const startEditDept = (dept: BusinessDepartment) => {
    setConfirmDeleteDeptId(null);
    setShowAddForm(false);
    setEditingDeptId(dept.id);
    setEditName(dept.name);
    setEditCode(dept.code || '');
    setEditFallback(Boolean(dept.defaultFallback));
  };

  const cancelEditDept = () => {
    setEditingDeptId(null);
    setEditName('');
    setEditCode('');
    setEditFallback(false);
  };

  const handleSaveEditDept = async (e: React.FormEvent, dept: BusinessDepartment) => {
    e.preventDefault();
    if (!canManageDepartments || !editName.trim()) return;
    setSavingDeptId(dept.id);
    try {
      const cleanName = editName.trim();
      const updated: BusinessDepartment = {
        ...dept,
        name: cleanName,
        code: editCode.trim() || cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        defaultFallback: editFallback,
        updatedAt: new Date().toISOString(),
      };
      StorageService.saveDepartment(updated);
      if (StorageService.getAuthSession()?.sessionToken) {
        await CloudflareService.saveDepartmentToD1(updated);
      }
      cancelEditDept();
      reload();
      showToast(`Updated workstation "${updated.name}"`);
    } finally {
      setSavingDeptId(null);
    }
  };

  const handleSetFallback = async (dept: BusinessDepartment) => {
    if (!canManageDepartments) return;
    const updated: BusinessDepartment = { ...dept, defaultFallback: true, updatedAt: new Date().toISOString() };
    StorageService.saveDepartment(updated);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveDepartmentToD1(updated);
    }
    reload();
    showToast(`${dept.name} set as default fallback workstation`);
  };

  const handleToggleWorkerInDept = async (worker: BusinessWorker, deptId: string) => {
    if (!canManageDepartments) return;
    const current = new Set(worker.departmentIds || []);
    if (current.has(deptId)) current.delete(deptId);
    else current.add(deptId);
    const nextIds = Array.from(current);
    StorageService.updateWorker(worker.id, { departmentIds: nextIds });
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveWorkerToD1({ ...worker, departmentIds: nextIds });
    }
    onDataChanged();
    showToast(`Updated ${worker.name} department routing`);
  };

  const handleMapCategoryDept = async (cat: MenuCategory, departmentId: string) => {
    if (!canManageDepartments) return;
    const updated: MenuCategory = {
      ...cat,
      defaultDepartmentId: departmentId,
      updatedAt: new Date().toISOString(),
    };
    StorageService.saveMenuCategory(updated);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveMenuCategoryToD1(updated);
    }
    reload();
    showToast(`Mapped "${cat.name}" to ${departments.find((d) => d.id === departmentId)?.name || 'Auto-detect'}`);
  };

  const canDeleteDepartments = canManageDepartments && StorageService.canAdminDelete();

  const handleDeleteDept = async (dept: BusinessDepartment) => {
    if (!canDeleteDepartments) return;
    setSavingDeptId(dept.id);
    try {
      StorageService.deleteDepartment(dept.id);
      if (StorageService.getAuthSession()?.sessionToken) {
        await CloudflareService.deleteDepartmentInD1(dept.id);
      }
      if (editingDeptId === dept.id) {
        cancelEditDept();
      }
      setConfirmDeleteDeptId(null);
      reload();
      showToast(`Removed workstation "${dept.name}"`);
    } finally {
      setSavingDeptId(null);
    }
  };

  const unresolvedOrders = useMemo(
    () => orders.filter((o) => o.unresolvedRouting && o.status !== 'Completed' && o.status !== 'Cancelled'),
    [orders]
  );

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#0E6A33]" />
            <span>Departments & Automatic Order Routing</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Configure Kitchen, Bar, Reception & custom workstations. Mixed food + drinks auto-split by category/item.
          </p>
        </div>
        {canManageDepartments && (
          <button
            type="button"
            onClick={() => {
              cancelEditDept();
              setConfirmDeleteDeptId(null);
              setShowAddForm((prev) => !prev);
            }}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Workstation</span>
          </button>
        )}
      </div>

      {unresolvedOrders.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1.5">
          <div className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>
              {unresolvedOrders.length} active order{unresolvedOrders.length > 1 ? 's' : ''} had unmapped custom items routed to fallback
            </span>
          </div>
          <p className="text-[11px] text-amber-800 dark:text-amber-300">
            Map your menu categories below or assign departments directly on Menu items so future orders split cleanly without fallback.
          </p>
        </div>
      )}

      {showAddForm && canManageDepartments && (
        <form
          onSubmit={handleSaveDepartment}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-3.5 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-slate-800 dark:text-white">New Workstation Department</span>
            <button type="button" onClick={() => setShowAddForm(false)} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Workstation Name (e.g. Pastry Bar, Grill)"
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            />
            <input
              type="text"
              value={deptCode}
              onChange={(e) => setDeptCode(e.target.value)}
              placeholder="Code (optional, e.g. grill)"
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={deptFallback}
              onChange={(e) => setDeptFallback(e.target.checked)}
            />
            <span>Set as default fallback workstation for unmapped items</span>
          </label>
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[36px] px-4 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
            >
              Save Department
            </button>
          </div>
        </form>
      )}

      {/* Departments Cards */}
      {departments.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center space-y-2">
          <Building2 className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">No workstations configured yet.</p>
          {canManageDepartments && (
            <button
              type="button"
              onClick={() => setShowAddForm(true)}
              className="px-3.5 py-2 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold cursor-pointer"
            >
              + Add Workstation
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {departments.map((dept) => {
            const deptWorkers = workers.filter((w) => (w.departmentIds || []).includes(dept.id));
            const isEditing = editingDeptId === dept.id;
            const isConfirmingDelete = confirmDeleteDeptId === dept.id;
            const isBusy = savingDeptId === dept.id;

            return (
              <div
                key={dept.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-3.5 space-y-2.5 ${
                  isEditing
                    ? 'border-emerald-400 dark:border-emerald-700'
                    : isConfirmingDelete
                    ? 'border-rose-300 dark:border-rose-800'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Building2 className="w-4 h-4 text-[#0E6A33] shrink-0" />
                      <span className="text-xs font-black text-slate-900 dark:text-white truncate">{dept.name}</span>
                      {dept.defaultFallback && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[10px] font-extrabold text-[#0E6A33] dark:text-emerald-300 shrink-0">
                          Fallback Default
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Code: {dept.code} · {deptWorkers.length} staff assigned
                    </div>
                  </div>
                  {canManageDepartments && (
                    <div className="flex items-center gap-1 shrink-0">
                      {!dept.defaultFallback && (
                        <button
                          type="button"
                          onClick={() => handleSetFallback(dept)}
                          disabled={isBusy}
                          className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] font-bold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Set Fallback
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (isEditing ? cancelEditDept() : startEditDept(dept))}
                        disabled={isBusy}
                        title={`Edit ${dept.name}`}
                        aria-label={`Edit ${dept.name}`}
                        className={`p-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                          isEditing
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-[#0E6A33] dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteDepartments && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDeptId(null);
                            setConfirmDeleteDeptId(isConfirmingDelete ? null : dept.id);
                          }}
                          disabled={isBusy}
                          title={`Delete ${dept.name}`}
                          aria-label={`Delete ${dept.name}`}
                          className={`p-1.5 rounded-lg border transition cursor-pointer ${
                            isConfirmingDelete
                              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-600'
                              : 'border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isEditing && canManageDepartments && (
                  <form
                    onSubmit={(e) => handleSaveEditDept(e, dept)}
                    className="p-2.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/70 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Workstation Name"
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      />
                      <input
                        type="text"
                        value={editCode}
                        onChange={(e) => setEditCode(e.target.value)}
                        placeholder="Code (e.g. kitchen)"
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editFallback}
                        onChange={(e) => setEditFallback(e.target.checked)}
                      />
                      <span>Default fallback workstation</span>
                    </label>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEditDept}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="px-3 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                )}

                {isConfirmingDelete && canDeleteDepartments && (
                  <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                      Delete &ldquo;{dept.name}&rdquo;?
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDeptId(null)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteDept(dept)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-60"
                      >
                        {isBusy ? 'Removing...' : 'Confirm Delete'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Staff Assignments Pills */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    <span>Assigned Department Staff</span>
                  </div>
                  {workers.length === 0 ? (
                    <p className="text-[11px] text-slate-400">Add workers in Workers & Assign tab first.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {workers.map((w) => {
                        const assigned = (w.departmentIds || []).includes(dept.id);
                        return (
                          <button
                            key={w.id}
                            type="button"
                            disabled={!canManageDepartments}
                            onClick={() => handleToggleWorkerInDept(w, dept.id)}
                            className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                              assigned
                                ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {assigned && <Check className="w-3 h-3" />}
                            <span>{w.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Category -> Department Routing Map */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
        <span className="text-xs font-extrabold text-slate-900 dark:text-white block">
          Category Routing Rules
        </span>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {categories.map((cat) => {
            const mappedValue = departments.some((d) => d.id === cat.defaultDepartmentId)
              ? cat.defaultDepartmentId || ''
              : '';
            return (
              <div key={cat.id} className="py-2 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-800 dark:text-white">{cat.name}</div>
                  <div className="text-[10px] text-slate-400 capitalize">{cat.kind.replace(/_/g, ' ')}</div>
                </div>
                <select
                  disabled={!canManageDepartments}
                  value={mappedValue}
                  onChange={(e) => handleMapCategoryDept(cat, e.target.value)}
                  className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                >
                  <option value="">Auto-detect</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
