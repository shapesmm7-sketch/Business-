import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  Edit3,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  BusinessBranch,
  BusinessDepartment,
  BusinessWorker,
  StaffOrderPermissions,
  StaffQrPermissions,
  WorkerAllowedPages,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';
import {
  DEFAULT_STAFF_ORDER_PERMISSIONS,
  DEFAULT_WORKER_ALLOWED_PAGES,
  DEFAULT_WORKER_QR_PERMISSIONS,
  FULL_OWNER_ALLOWED_PAGES,
  FULL_QR_ACCESS_PERMISSIONS,
  getRolePresetPermissions,
  ORDER_PERMISSION_OPTIONS,
  QR_PERMISSION_OPTIONS,
  resolveWorkerAllowedPages,
  resolveWorkerQrPermissions,
  WORKER_PAGE_OPTIONS,
  WORKER_ROLE_PRESETS,
} from '../utils/orderHelpers';
import { PhoneInputField } from './PhoneInputField';

interface WorkerPermissionsPanelProps {
  workers: BusinessWorker[];
  canManageWorkers: boolean;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

export const WorkerPermissionsPanel: React.FC<WorkerPermissionsPanelProps> = ({
  workers,
  canManageWorkers,
  onDataChanged,
  showToast,
}) => {
  const [branches, setBranches] = useState<BusinessBranch[]>(() => StorageService.getBranches());
  const [departments] = useState<BusinessDepartment[]>(() => StorageService.getDepartments());

  // Branch Add Form
  const [showBranchForm, setShowBranchForm] = useState(false);
  const [branchName, setBranchName] = useState('');
  const [branchLocation, setBranchLocation] = useState('');

  // Worker Add / Edit Form
  const [showWorkerForm, setShowWorkerForm] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<string>('Waiter');
  const [branchId, setBranchId] = useState<string>('');
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [defaultAttendantId, setDefaultAttendantId] = useState<string>('');
  const [isAttendant, setIsAttendant] = useState<boolean>(false);
  const [isActive, setIsActive] = useState<boolean>(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [permsDraft, setPermsDraft] = useState<StaffOrderPermissions>(() =>
    getRolePresetPermissions('Waiter')
  );
  const [allowedPagesDraft, setAllowedPagesDraft] = useState<WorkerAllowedPages>(() => ({
    ...DEFAULT_WORKER_ALLOWED_PAGES,
  }));
  const [qrPermissionsDraft, setQrPermissionsDraft] = useState<StaffQrPermissions>(() => ({
    ...DEFAULT_WORKER_QR_PERMISSIONS,
  }));
  const [isSaving, setIsSaving] = useState(false);

  const attendantCandidates = useMemo(
    () =>
      workers.filter(
        (w) =>
          w.isActive !== false &&
          (w.isAttendant ||
            (w.role || '').toLowerCase().includes('cashier') ||
            (w.role || '').toLowerCase().includes('manager') ||
            (w.role || '').toLowerCase().includes('attendant') ||
            (w.role || '').toLowerCase().includes('reception') ||
            Boolean(w.orderPermissions?.completePayments) ||
            Boolean(w.orderPermissions?.recordPayments))
      ),
    [workers]
  );

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageWorkers || !branchName.trim()) return;
    const now = new Date().toISOString();
    const branch: BusinessBranch = {
      id: `br-${Date.now()}`,
      name: branchName.trim(),
      location: branchLocation.trim() || undefined,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    StorageService.saveBranch(branch);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveBranchToD1(branch);
    }
    setBranches(StorageService.getBranches());
    setBranchName('');
    setBranchLocation('');
    setShowBranchForm(false);
    onDataChanged();
    showToast(`Added branch "${branch.name}"`);
  };

  const handleDeleteBranch = async (b: BusinessBranch) => {
    if (!canManageWorkers || !StorageService.canDeleteRecord('deleteStaff')) {
      showToast('Permission required: Delete branches or staff');
      return;
    }
    StorageService.deleteBranch(b.id);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.deleteBranchInD1(b.id);
    }
    setBranches(StorageService.getBranches());
    onDataChanged();
    showToast(`Removed branch "${b.name}"`);
  };

  const resetWorkerForm = () => {
    setEditingWorkerId(null);
    setName('');
    setPhone('');
    setEmail('');
    setRole('Waiter');
    setBranchId('');
    setDepartmentIds([]);
    setDefaultAttendantId('');
    setIsAttendant(false);
    setIsActive(true);
    setPasswordInput('');
    setPinInput('');
    setPermsDraft(getRolePresetPermissions('Waiter'));
    setAllowedPagesDraft({ ...DEFAULT_WORKER_ALLOWED_PAGES });
    setQrPermissionsDraft({ ...DEFAULT_WORKER_QR_PERMISSIONS });
    setShowWorkerForm(false);
  };

  const openEditWorker = (w: BusinessWorker) => {
    setEditingWorkerId(w.id);
    setName(w.name);
    setPhone(w.phone || '');
    setEmail(w.email || '');
    setRole(w.role || 'Waiter');
    setBranchId(w.branchId || '');
    setDepartmentIds(Array.isArray(w.departmentIds) ? w.departmentIds : []);
    setDefaultAttendantId(w.defaultAttendantId || '');
    setIsAttendant(Boolean(w.isAttendant));
    setIsActive(w.isActive !== false);
    setPasswordInput('');
    setPinInput('');
    setPermsDraft({
      ...DEFAULT_STAFF_ORDER_PERMISSIONS,
      ...(w.orderPermissions || getRolePresetPermissions(w.role)),
    });
    const resolvedPages = resolveWorkerAllowedPages(w);
    setAllowedPagesDraft(resolvedPages);
    setQrPermissionsDraft(resolveWorkerQrPermissions({ ...w, allowedPages: resolvedPages }));
    setShowWorkerForm(true);
  };

  const handleRoleChange = (newRole: string) => {
    setRole(newRole);
    const preset = getRolePresetPermissions(newRole);
    setPermsDraft(preset);
    const lower = newRole.toLowerCase();
    if (lower.includes('cashier') || lower.includes('attendant') || lower.includes('reception') || lower.includes('manager')) {
      setIsAttendant(true);
    }
  };

  const handleSaveWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageWorkers || !name.trim()) return;
    const trimmedPw = passwordInput.trim();
    const trimmedPin = pinInput.trim();
    if (trimmedPw && trimmedPw.length < 4) {
      showToast('Device login password must be at least 4 characters.');
      return;
    }
    if (trimmedPin && !/^\d{4,8}$/.test(trimmedPin)) {
      showToast('Quick Staff PIN must be 4 to 8 digits.');
      return;
    }
    const existingWorker = editingWorkerId ? workers.find((w) => w.id === editingWorkerId) : undefined;
    setIsSaving(true);
    try {
      const selectedBranch = branches.find((b) => b.id === branchId);
      const resolvedQrPerms = resolveWorkerQrPermissions({
        allowedPages: allowedPagesDraft,
        qrPermissions: qrPermissionsDraft,
      });
      const patch = {
        name: name.trim(),
        phone: phone.trim() || 'N/A',
        email: email.trim().toLowerCase() || undefined,
        salary: existingWorker?.salary ?? 0,
        role: role.trim() || 'Waiter',
        branchId: branchId || undefined,
        branchName: selectedBranch?.name || undefined,
        departmentIds,
        defaultAttendantId: defaultAttendantId || undefined,
        isAttendant,
        isActive,
        orderPermissions: permsDraft,
        allowedPages: allowedPagesDraft,
        qrPermissions: resolvedQrPerms,
        passwordConfigured: Boolean(trimmedPw || existingWorker?.passwordConfigured),
        hasPinConfigured: Boolean(trimmedPin || existingWorker?.hasPinConfigured),
      };

      let savedWorker: BusinessWorker;
      if (editingWorkerId) {
        StorageService.updateWorker(editingWorkerId, patch);
        savedWorker = StorageService.getWorkers().find((w) => w.id === editingWorkerId)!;
      } else {
        savedWorker = StorageService.addWorker(patch);
      }

      let syncedToCloud = false;
      if (StorageService.getAuthSession()?.sessionToken && savedWorker) {
        const res = await CloudflareService.saveWorkerToD1(savedWorker, {
          password: trimmedPw || undefined,
          pin: trimmedPin || undefined,
        });
        if (!res.success) {
          showToast(res.message || 'Worker saved locally, but failed to sync credentials to Cloudflare D1.');
          onDataChanged();
          return;
        }
        syncedToCloud = true;
        if (res.worker) {
          StorageService.updateWorker(savedWorker.id, res.worker);
        }
      }

      onDataChanged();
      resetWorkerForm();
      if (trimmedPw || trimmedPin) {
        showToast(
          syncedToCloud
            ? `${savedWorker.name} & login credentials saved to Cloudflare D1!`
            : `${savedWorker.name} saved locally (sign in to sync password/PIN to Cloudflare).`
        );
      } else {
        showToast(editingWorkerId ? `Updated ${savedWorker.name}` : `Added worker ${savedWorker.name}`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (w: BusinessWorker) => {
    if (!canManageWorkers) return;
    const nextActive = w.isActive === false;
    StorageService.updateWorker(w.id, { isActive: nextActive });
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.toggleWorkerActiveInD1(w.id, nextActive);
    }
    onDataChanged();
    showToast(`${w.name}: ${nextActive ? 'Activated' : 'Deactivated (Device Sessions Revoked)'}`);
  };

  const handleQuickAssignAttendant = async (w: BusinessWorker, attId: string) => {
    if (!canManageWorkers) return;
    StorageService.updateWorker(w.id, { defaultAttendantId: attId || undefined });
    const updated = StorageService.getWorkers().find((x) => x.id === w.id);
    if (updated && StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.saveWorkerToD1(updated);
    }
    onDataChanged();
    const attName = workers.find((a) => a.id === attId)?.name;
    showToast(attName ? `${w.name} → Designated Attendant: ${attName}` : `Cleared attendant for ${w.name}`);
  };

  const canDeleteWorkers = StorageService.canDeleteRecord('deleteStaff');

  const handleDeleteWorker = async (w: BusinessWorker) => {
    if (!canManageWorkers || !canDeleteWorkers) {
      showToast('Permission required: Delete Staff Members');
      return;
    }
    StorageService.deleteWorker(w.id);
    if (StorageService.getAuthSession()?.sessionToken) {
      await CloudflareService.deleteWorkerInD1(w.id);
    }
    onDataChanged();
    showToast(`Removed worker ${w.name}`);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0E6A33]" />
            <span>Workers, Permissions & Designated Cashiers</span>
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Invite workers, set Worker Mode login password/PIN, map designated cashiers (e.g. Waiter 1 → Cashier 1), and enforce branch isolation.
          </p>
        </div>
        {canManageWorkers && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowBranchForm((p) => !p)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Branches ({branches.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetWorkerForm();
                setShowWorkerForm(true);
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add / Invite Worker</span>
            </button>
          </div>
        )}
      </div>

      {/* Branches Management Drawer */}
      {showBranchForm && canManageWorkers && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800 dark:text-white">Business Branches</span>
            <button type="button" onClick={() => setShowBranchForm(false)} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleSaveBranch} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={branchName}
              onChange={(e) => setBranchName(e.target.value)}
              placeholder="Branch Name (e.g. Main Hotel, Rooftop Bar)"
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
            />
            <input
              type="text"
              value={branchLocation}
              onChange={(e) => setBranchLocation(e.target.value)}
              placeholder="Location / Floor (Optional)"
              className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <button
              type="submit"
              className="min-h-[36px] px-3 rounded-xl bg-[#0E6A33] text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Branch</span>
            </button>
          </form>
          {branches.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {branches.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <span>
                    {b.name}
                    {b.location ? ` (${b.location})` : ''}
                  </span>
                  {canDeleteWorkers && (
                    <button
                      type="button"
                      onClick={() => handleDeleteBranch(b)}
                      className="text-rose-500 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Worker Form */}
      {showWorkerForm && canManageWorkers && (
        <form
          onSubmit={handleSaveWorker}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-300 dark:border-emerald-800 p-4 space-y-3.5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
              {editingWorkerId ? `Edit Worker: ${name}` : 'Add / Invite Worker'}
            </h4>
            <button type="button" onClick={resetWorkerForm} className="text-slate-400 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Worker Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Waiter 1 - Grace"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Email (for Worker Device Login)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="grace@hotel.com"
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              />
            </div>

            <div>
              <PhoneInputField
                label="Phone Number"
                value={phone}
                onChange={setPhone}
                placeholder="772 123 456"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Role Preset
              </label>
              <select
                value={role}
                onChange={(e) => handleRoleChange(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              >
                {WORKER_ROLE_PRESETS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Assigned Branch
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              >
                <option value="">All Branches (Unrestricted)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                Designated Cashier / Attendant
              </label>
              <select
                value={defaultAttendantId}
                onChange={(e) => setDefaultAttendantId(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
              >
                <option value="">None (Use Broadcast or Admin)</option>
                {attendantCandidates
                  .filter((c) => c.id !== editingWorkerId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.role || 'Attendant'})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  <span>{editingWorkerId ? 'Device Login Password' : 'Set Login Password'}</span>
                </span>
                {editingWorkerId && workers.find((w) => w.id === editingWorkerId)?.passwordConfigured && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[9.5px] font-extrabold">
                    ✓ Saved in Cloudflare
                  </span>
                )}
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder={
                  editingWorkerId && workers.find((w) => w.id === editingWorkerId)?.passwordConfigured
                    ? '•••••• (Saved — enter new to change)'
                    : 'Min 4 chars for email + password login'
                }
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1">
                  <KeyRound className="w-3 h-3" />
                  <span>Quick Staff PIN (4-8 digits)</span>
                </span>
                {editingWorkerId && workers.find((w) => w.id === editingWorkerId)?.hasPinConfigured && (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 text-[9.5px] font-extrabold">
                    ✓ Saved in Cloudflare
                  </span>
                )}
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                placeholder={
                  editingWorkerId && workers.find((w) => w.id === editingWorkerId)?.hasPinConfigured
                    ? '•••• (Saved — enter new to change)'
                    : 'e.g. 1234'
                }
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isAttendant}
                onChange={(e) => setIsAttendant(e.target.checked)}
              />
              <span>Mark as Attendant / Cashier (can be assigned waiter/reception orders)</span>
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Account Active</span>
            </label>
          </div>

          {/* Departments Multi-Select */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 block">
              Workstation Departments
            </span>
            <div className="flex flex-wrap gap-1.5">
              {departments.map((d) => {
                const selected = departmentIds.includes(d.id);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      setDepartmentIds((prev) =>
                        prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      selected
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {d.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visible Pages When Worker Logs In */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[11px] font-extrabold text-slate-800 dark:text-white block">
                  Visible Pages After Login
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Choose which pages this worker can see on their device (e.g. Orders, Sales, Stock, QR Code).
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAllowedPagesDraft({ ...DEFAULT_WORKER_ALLOWED_PAGES });
                    setQrPermissionsDraft({ ...DEFAULT_WORKER_QR_PERMISSIONS });
                  }}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Orders Only
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAllowedPagesDraft({ ...FULL_OWNER_ALLOWED_PAGES });
                    setQrPermissionsDraft({ ...FULL_QR_ACCESS_PERMISSIONS });
                  }}
                  className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-[#0E6A33] dark:text-emerald-300 cursor-pointer"
                >
                  Allow All
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {WORKER_PAGE_OPTIONS.map((pageOpt) => {
                const enabled = Boolean(allowedPagesDraft[pageOpt.key]);
                return (
                  <button
                    key={pageOpt.key}
                    type="button"
                    onClick={() => {
                      const nextEnabled = !enabled;
                      setAllowedPagesDraft((prev) => ({
                        ...prev,
                        [pageOpt.key]: nextEnabled,
                      }));
                      if (pageOpt.key === 'qrHosting') {
                        setQrPermissionsDraft(
                          nextEnabled ? { ...FULL_QR_ACCESS_PERMISSIONS } : { ...DEFAULT_WORKER_QR_PERMISSIONS }
                        );
                      }
                    }}
                    className={`p-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition ${
                      enabled
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {pageOpt.label}
                      </div>
                      <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                        {pageOpt.description}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                        enabled ? 'bg-[#0E6A33] text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600'
                      }`}
                    >
                      {enabled ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>

            {allowedPagesDraft.qrHosting && (
              <div className="pt-2.5 mt-1 border-t border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-extrabold text-slate-800 dark:text-white block">
                      QR Code Permissions (Upload, Edit & Delete)
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      Choose whether this worker can upload photos/items, edit details, or delete QR items/photos.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setQrPermissionsDraft({ ...FULL_QR_ACCESS_PERMISSIONS })}
                      className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-[#0E6A33] dark:text-emerald-300 cursor-pointer"
                    >
                      Full QR Access
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQrPermissionsDraft({
                          viewQrSection: true,
                          uploadQrPhotosAndItems: true,
                          editQrPhotosAndItems: true,
                          deleteQrPhotosAndItems: false,
                        })
                      }
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Upload & Edit (No Delete)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setQrPermissionsDraft({
                          viewQrSection: true,
                          uploadQrPhotosAndItems: true,
                          editQrPhotosAndItems: false,
                          deleteQrPhotosAndItems: false,
                        })
                      }
                      className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      Upload Only
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {QR_PERMISSION_OPTIONS.map((opt) => {
                    const enabled = Boolean(qrPermissionsDraft[opt.key]);
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() =>
                          setQrPermissionsDraft((prev) => ({
                            ...prev,
                            [opt.key]: opt.key === 'viewQrSection' ? true : !prev[opt.key],
                          }))
                        }
                        className={`p-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                          enabled
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-75'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                            {opt.label}
                          </div>
                          <div className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                            {opt.description}
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                            enabled ? 'bg-[#0E6A33] text-white' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {enabled ? 'ALLOW' : 'DENY'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Granular Permissions */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold text-slate-800 dark:text-white">
                Granular Permissions ({ORDER_PERMISSION_OPTIONS.length})
              </span>
              <button
                type="button"
                onClick={() => setPermsDraft(getRolePresetPermissions(role))}
                className="text-[11px] font-bold text-[#0E6A33] hover:underline cursor-pointer"
              >
                Reset to {role} Preset
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
              {ORDER_PERMISSION_OPTIONS.map((opt) => {
                const on = Boolean(permsDraft[opt.key]);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setPermsDraft((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))}
                    className={`p-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                      on
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {opt.label}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        {opt.description}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                        on ? 'bg-[#0E6A33] text-white' : 'bg-slate-200 dark:bg-slate-700 text-slate-600'
                      }`}
                    >
                      {on ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetWorkerForm}
              className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="min-h-[38px] px-5 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingWorkerId ? 'Update Worker' : 'Save & Sync Worker'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Workers List */}
      {workers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
          <UserCheck className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-xs font-extrabold text-slate-800 dark:text-white">No Workers Configured</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Add waiters, cashiers, receptionists, bartenders, or chefs and link each to their designated cashier.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {workers.map((w) => {
            const designated = w.defaultAttendantId
              ? workers.find((x) => x.id === w.defaultAttendantId)
              : undefined;
            const branchObj = w.branchId ? branches.find((b) => b.id === w.branchId) : undefined;
            const deptLabels = (w.departmentIds || [])
              .map((did) => departments.find((d) => d.id === did)?.name)
              .filter(Boolean);

            return (
              <div
                key={w.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-3.5 space-y-2.5 ${
                  w.isActive === false
                    ? 'border-rose-200 dark:border-rose-900/60 opacity-75'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-slate-900 dark:text-white">{w.name}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                        {w.role || 'Staff'}
                      </span>
                      {w.isAttendant && (
                        <span className="px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-[10px] font-bold text-sky-700 dark:text-sky-300">
                          Attendant / Cashier
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                          w.isActive === false
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-emerald-50 text-[#0E6A33] dark:bg-emerald-950/60 dark:text-emerald-300'
                        }`}
                      >
                        {w.isActive === false ? 'Deactivated' : 'Active'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-x-2">
                      {w.email && <span>{w.email}</span>}
                      {branchObj && <span>· Branch: {branchObj.name}</span>}
                      {deptLabels.length > 0 && <span>· Depts: {deptLabels.join(', ')}</span>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 mt-1.5">
                      {(w.passwordConfigured || w.hasPinConfigured) && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 border border-sky-200/70 dark:border-sky-800/60 text-[9.5px] font-bold text-sky-700 dark:text-sky-300">
                          {w.passwordConfigured && w.hasPinConfigured
                            ? '✓ Password & PIN Saved'
                            : w.passwordConfigured
                            ? '✓ Password Saved'
                            : '✓ PIN Saved'}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        Visible Pages:
                      </span>
                      {WORKER_PAGE_OPTIONS.filter((opt) => resolveWorkerAllowedPages(w)[opt.key]).map((opt) => (
                        <span
                          key={opt.key}
                          className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/70 dark:border-emerald-800/60 text-[9.5px] font-bold text-[#0E6A33] dark:text-emerald-300"
                        >
                          {opt.label}
                        </span>
                      ))}
                    </div>
                  </div>

                  {canManageWorkers && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(w)}
                        className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                          w.isActive === false
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-rose-200 text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        {w.isActive === false ? 'Activate' : 'Deactivate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditWorker(w)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 cursor-pointer"
                        title="Edit permissions & credentials"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {canDeleteWorkers && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWorker(w)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete worker"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Quick Designated Attendant Mapping Row */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
                    <span>Designated Cashier / Attendant</span>
                    <ArrowRight className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-slate-900 dark:text-white">
                      {designated ? `${designated.name} (${designated.role || 'Attendant'})` : 'Unassigned'}
                    </span>
                  </div>
                  {canManageWorkers && (
                    <select
                      aria-label={`Designated attendant for ${w.name}`}
                      value={w.defaultAttendantId || ''}
                      onChange={(e) => handleQuickAssignAttendant(w, e.target.value)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-bold"
                    >
                      <option value="">No Default Attendant</option>
                      {attendantCandidates
                        .filter((c) => c.id !== w.id)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            Assign → {c.name} ({c.role || 'Attendant'})
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
