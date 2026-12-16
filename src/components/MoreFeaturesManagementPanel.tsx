import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  KeyRound,
  Mail,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AdminCrudPermissions,
  AdminRole,
  BusinessAdminMember,
  BusinessBranch,
  BusinessWorker,
} from '../types';
import { StorageService } from '../services/storage';
import { CloudflareService } from '../services/cloudflareService';

interface MoreFeaturesManagementPanelProps {
  adminPerms: AdminCrudPermissions;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

const CRUD_KEYS: { key: keyof AdminCrudPermissions; label: string; desc: string }[] = [
  { key: 'view', label: 'View', desc: 'Open and inspect records across Management & More Features' },
  { key: 'add', label: 'Add', desc: 'Create new records, purchases, transfers, leads, or admins' },
  { key: 'edit', label: 'Edit', desc: 'Update existing records, thresholds, statuses, & settings' },
  { key: 'delete', label: 'Delete', desc: 'Remove records, roles, sessions, or clear activity logs' },
];

export const MoreFeaturesManagementPanel: React.FC<MoreFeaturesManagementPanelProps> = ({
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [subTab, setSubTab] = useState<'admins' | 'roles'>('admins');
  const [admins, setAdmins] = useState<BusinessAdminMember[]>(() => StorageService.getAdminMembers());
  const [roles, setRoles] = useState<AdminRole[]>(() => StorageService.getAdminRoles());
  const [workers, setWorkers] = useState<BusinessWorker[]>(() => StorageService.getWorkers());
  const [branches, setBranches] = useState<BusinessBranch[]>(() => StorageService.getBranches());

  // Admin Member Form
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [editingAdminId, setEditingAdminId] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<'email' | 'staff'>('email');
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [isSavingAdmin, setIsSavingAdmin] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState<string>(() => StorageService.getAdminRoles()[0]?.id || '');
  const [branchId, setBranchId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');
  const [useCustomPerms, setUseCustomPerms] = useState(false);
  const [customPerms, setCustomPerms] = useState<AdminCrudPermissions>({
    view: true,
    add: true,
    edit: true,
    delete: false,
  });

  // Admin Role Form
  const [showRoleForm, setShowRoleForm] = useState(false);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<AdminCrudPermissions>({
    view: true,
    add: true,
    edit: true,
    delete: false,
  });

  useEffect(() => {
    const syncState = () => {
      setAdmins(StorageService.getAdminMembers());
      setRoles(StorageService.getAdminRoles());
      setWorkers(StorageService.getWorkers());
      setBranches(StorageService.getBranches());
    };
    window.addEventListener('brivu_more_features_changed', syncState);
    window.addEventListener('brivu_data_refreshed', syncState);
    window.addEventListener('brivu_auth_changed', syncState);
    return () => {
      window.removeEventListener('brivu_more_features_changed', syncState);
      window.removeEventListener('brivu_data_refreshed', syncState);
      window.removeEventListener('brivu_auth_changed', syncState);
    };
  }, []);

  const reloadLocal = () => {
    setAdmins(StorageService.getAdminMembers());
    setRoles(StorageService.getAdminRoles());
    onDataChanged();
  };

  const selectedStaff = useMemo(
    () => workers.find((w) => w.id === selectedStaffId) || null,
    [workers, selectedStaffId]
  );

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || roles[0] || null,
    [roles, selectedRoleId]
  );

  const openNewAdminForm = (mode: 'email' | 'staff' = 'email') => {
    setEditingAdminId(null);
    setSourceMode(mode);
    setSelectedStaffId('');
    setAdminName('');
    setAdminEmail('');
    setAdminPassword('');
    setAdminPin('');
    const firstRole = roles[0];
    setSelectedRoleId(firstRole?.id || '');
    setBranchId('');
    setIsActive(true);
    setNotes('');
    setUseCustomPerms(false);
    setCustomPerms(firstRole ? { ...firstRole.permissions } : { view: true, add: false, edit: false, delete: false });
    setShowAdminForm(true);
  };

  const openEditAdminForm = (member: BusinessAdminMember) => {
    setEditingAdminId(member.id);
    setSourceMode(member.source);
    setSelectedStaffId(member.staffWorkerId || '');
    setAdminName(member.name);
    setAdminEmail(member.email);
    setAdminPassword('');
    setAdminPin('');
    setSelectedRoleId(member.adminRoleId);
    setBranchId(member.branchId || '');
    setIsActive(member.isActive !== false);
    setNotes(member.notes || '');
    if (member.customPermissions) {
      setUseCustomPerms(true);
      setCustomPerms({ ...member.customPermissions });
    } else {
      const r = roles.find((item) => item.id === member.adminRoleId);
      setUseCustomPerms(false);
      setCustomPerms(r ? { ...r.permissions } : { view: true, add: false, edit: false, delete: false });
    }
    setShowAdminForm(true);
  };

  const handleSelectStaff = (workerId: string) => {
    setSelectedStaffId(workerId);
    const w = workers.find((item) => item.id === workerId);
    if (w) {
      setAdminName(w.name);
      setAdminEmail(w.email || '');
      if (w.branchId) setBranchId(w.branchId);
    }
  };

  const handleSaveAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingAdmin) return;
    if (editingAdminId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not permit this action.');
      return;
    }
    if (sourceMode === 'staff' && !selectedStaffId && !editingAdminId) {
      showToast('Please select a staff member.');
      return;
    }
    const cleanName = adminName.trim() || selectedStaff?.name || '';
    const cleanEmail = adminEmail.trim().toLowerCase();
    if (!cleanName) {
      showToast('Admin name is required.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      showToast('Please enter a valid admin email address.');
      return;
    }
    if (adminPassword && adminPassword.length < 6) {
      showToast('Optional Staff Login password must be at least 6 characters.');
      return;
    }
    if (adminPin.trim() && !/^\d{4,8}$/.test(adminPin.trim())) {
      showToast('Optional Staff Quick PIN must be 4-8 digits.');
      return;
    }
    const chosenRole = roles.find((r) => r.id === selectedRoleId);
    if (!chosenRole) {
      showToast('Please select an Admin Role.');
      return;
    }
    const branchObj = branches.find((b) => b.id === branchId);

    setIsSavingAdmin(true);
    try {
      const saved = StorageService.saveAdminMember({
        id: editingAdminId || undefined,
        name: cleanName,
        email: cleanEmail,
        source: sourceMode,
        staffWorkerId: sourceMode === 'staff' ? (selectedStaffId || undefined) : undefined,
        staffRoleSnapshot: sourceMode === 'staff' ? selectedStaff?.role : undefined,
        adminRoleId: chosenRole.id,
        adminRoleName: chosenRole.name,
        customPermissions: useCustomPerms ? { ...customPerms } : undefined,
        branchId: branchObj?.id || undefined,
        branchName: branchObj?.name || undefined,
        isActive,
        notes: notes.trim() || undefined,
      });

      const hasSession = Boolean(StorageService.getAuthSession()?.sessionToken);
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      let syncWarning: string | null = null;

      if (hasSession && isOnline) {
        const d1Res = await CloudflareService.saveAdminMemberToD1(
          {
            ...saved,
            customPermissions: saved.customPermissions || chosenRole.permissions,
          },
          {
            password: adminPassword || undefined,
            pin: adminPin.trim() || undefined,
          }
        );
        if (d1Res.success && d1Res.member) {
          StorageService.saveAdminMember(d1Res.member);
        } else if (d1Res.message) {
          syncWarning = d1Res.message;
        }
        await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
      }

      setShowAdminForm(false);
      setEditingAdminId(null);
      setAdminPassword('');
      setAdminPin('');
      reloadLocal();
      showToast(
        syncWarning
          ? `Saved locally, cloud sync note: ${syncWarning}`
          : editingAdminId
          ? 'Admin updated and synced for immediate access.'
          : 'Admin assigned! They can now sign in with their email to manage this account.'
      );
    } finally {
      setIsSavingAdmin(false);
    }
  };

  const handleToggleAdminActive = async (member: BusinessAdminMember) => {
    if (!adminPerms.edit) {
      showToast('Your admin role does not allow editing admins.');
      return;
    }
    const activeAccess = StorageService.getActiveAdminAccess();
    if (activeAccess.isAssignedAdmin && activeAccess.adminMember?.id === member.id) {
      showToast('You cannot pause your own active admin access.');
      return;
    }
    const updated = StorageService.saveAdminMember({
      ...member,
      isActive: !(member.isActive !== false),
    });
    reloadLocal();
    if (StorageService.getAuthSession()?.sessionToken && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const roleObj = roles.find((r) => r.id === updated.adminRoleId);
      await CloudflareService.saveAdminMemberToD1({
        ...updated,
        customPermissions: updated.customPermissions || roleObj?.permissions,
      }).catch(() => {});
      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    }
  };

  const handleDeleteAdmin = async (member: BusinessAdminMember) => {
    if (!adminPerms.delete) {
      showToast('Your admin role does not allow deleting admins.');
      return;
    }
    const activeAccess = StorageService.getActiveAdminAccess();
    if (activeAccess.isAssignedAdmin && activeAccess.adminMember?.id === member.id) {
      showToast('You cannot remove your own active admin account.');
      return;
    }
    StorageService.deleteAdminMember(member.id);
    reloadLocal();
    if (StorageService.getAuthSession()?.sessionToken && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      await CloudflareService.deleteAdminMemberFromD1(member.id).catch(() => {});
      await CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    }
    showToast(`Removed admin "${member.name}".`);
  };

  // Role Handlers
  const openNewRoleForm = () => {
    setEditingRoleId(null);
    setRoleName('');
    setRoleDesc('');
    setRolePerms({ view: true, add: true, edit: false, delete: false });
    setShowRoleForm(true);
  };

  const openEditRoleForm = (role: AdminRole) => {
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRoleDesc(role.description || '');
    setRolePerms({ ...role.permissions });
    setShowRoleForm(true);
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingRoleId ? !adminPerms.edit : !adminPerms.add) {
      showToast('Your admin role does not permit this action.');
      return;
    }
    if (!roleName.trim()) {
      showToast('Role name is required.');
      return;
    }
    const savedRole = StorageService.saveAdminRole({
      id: editingRoleId || undefined,
      name: roleName.trim(),
      description: roleDesc.trim() || undefined,
      permissions: { ...rolePerms },
    });
    setShowRoleForm(false);
    setEditingRoleId(null);
    reloadLocal();
    if (StorageService.getAuthSession()?.sessionToken && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      const affectedAdmins = StorageService.getAdminMembers().filter((a) => a.adminRoleId === savedRole.id);
      for (const a of affectedAdmins) {
        if (!a.customPermissions) {
          CloudflareService.saveAdminMemberToD1({ ...a, customPermissions: savedRole.permissions }).catch(() => {});
        }
      }
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    }
    showToast(editingRoleId ? 'Admin role updated.' : 'Admin role created.');
  };

  const handleDeleteRole = (role: AdminRole) => {
    if (!adminPerms.delete) {
      showToast('Your admin role does not allow deleting roles.');
      return;
    }
    const inUse = admins.some((a) => a.adminRoleId === role.id);
    if (inUse) {
      showToast('Reassign admins using this role before deleting it.');
      return;
    }
    StorageService.deleteAdminRole(role.id);
    reloadLocal();
    if (StorageService.getAuthSession()?.sessionToken && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
      CloudflareService.syncAllToCloudflare(undefined, { immediate: true }).catch(() => {});
    }
    showToast(`Deleted admin role "${role.name}".`);
  };

  const renderPermissionChips = (perms: AdminCrudPermissions) => (
    <div className="flex flex-wrap gap-1.5">
      {CRUD_KEYS.map(({ key, label }) => {
        const enabled = Boolean(perms[key]);
        return (
          <span
            key={key}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border ${
              enabled
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-50 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 line-through'
            }`}
          >
            {enabled ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
            {label}
          </span>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Distinct Separation Notice */}
      <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-2xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#0E6A33] dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          <div className="font-extrabold text-slate-900 dark:text-white text-sm">
            Management Admins &amp; Admin Roles (Separate from Staff Roles)
          </div>
          <p>
            Admin roles use <strong>View, Add, Edit, and Delete</strong> permissions strictly for administrative control.
            You can assign an Admin Role either <strong>by Email</strong> or by <strong>choosing from existing Staff</strong>—without modifying their operational Staff role (Waiter, Cashier, etc.).
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('admins')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === 'admins'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Admins ({admins.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('roles')}
          className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer ${
            subTab === 'roles'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>Admin Roles ({roles.length})</span>
        </button>
      </div>

      {/* TAB 1: ADMINS */}
      {subTab === 'admins' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Assigned Management Admins</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grant management permissions by email or select directly from staff.
              </p>
            </div>
            {adminPerms.add && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openNewAdminForm('email')}
                  className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Add by Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewAdminForm('staff')}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Choose from Staff</span>
                </button>
              </div>
            )}
          </div>

          {showAdminForm && (
            <form
              onSubmit={handleSaveAdmin}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingAdminId ? 'Edit Management Admin' : 'Assign Management Admin'}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAdminForm(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Assignment Method Switch */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSourceMode('email')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    sourceMode === 'email'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Assign by Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('staff')}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                    sourceMode === 'staff'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-[#0E6A33] text-[#0E6A33] dark:text-emerald-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Choose from Staff</span>
                </button>
              </div>

              {sourceMode === 'staff' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Select Staff Member
                  </label>
                  {workers.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
                      No staff members added yet. Add staff from the Home &rarr; Staff page or assign an admin by email above.
                    </div>
                  ) : (
                    <select
                      value={selectedStaffId}
                      onChange={(e) => handleSelectStaff(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    >
                      <option value="">-- Select a staff member --</option>
                      {workers.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} · Staff Role: {w.role} {w.email ? `(${w.email})` : '(No email yet)'}
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedStaff && (
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Operational Staff Role: <span className="text-slate-800 dark:text-slate-200 font-bold">{selectedStaff.role}</span> (stays separate from Admin Role below)
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Admin Name *</label>
                  <input
                    type="text"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    placeholder="e.g. Sarah Nakato"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Admin Email *</label>
                  <input
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="admin@business.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Admin Role *</label>
                  <select
                    value={selectedRoleId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedRoleId(nextId);
                      const r = roles.find((item) => item.id === nextId);
                      if (r && !useCustomPerms) {
                        setCustomPerms({ ...r.permissions });
                      }
                    }}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Branch Scope (Optional)</label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Preview Role Permissions + Optional Custom Override */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                    Admin Permissions ({selectedRole?.name || 'Role'})
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E6A33] dark:text-emerald-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useCustomPerms}
                      onChange={(e) => {
                        setUseCustomPerms(e.target.checked);
                        if (!e.target.checked && selectedRole) {
                          setCustomPerms({ ...selectedRole.permissions });
                        }
                      }}
                      className="rounded border-slate-300 text-[#0E6A33]"
                    />
                    <span>Customize for this admin</span>
                  </label>
                </div>

                {useCustomPerms ? (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CRUD_KEYS.map(({ key, label }) => (
                      <label
                        key={key}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-extrabold cursor-pointer ${
                          customPerms[key]
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={customPerms[key]}
                          onChange={(e) =>
                            setCustomPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                          className="rounded border-slate-300 text-[#0E6A33]"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  selectedRole && renderPermissionChips(selectedRole.permissions)
                )}
              </div>

              {/* Optional Quick Staff Login PIN / Password */}
              <div className="bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/50 rounded-xl p-3 space-y-2.5">
                <div className="flex items-start gap-2">
                  <KeyRound className="w-4 h-4 text-[#0E6A33] dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                      Instant Sign-In Access (Google, Email &amp; Password, or Staff Login)
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      The email above can sign in right away using <strong>Google</strong> or <strong>Email &amp; Password</strong>. You may also set an optional Staff Login Password or Quick PIN below.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Staff Login Password (Optional)
                    </label>
                    <input
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder={editingAdminId ? 'Leave blank to keep existing' : 'Min 6 characters'}
                      minLength={6}
                      maxLength={128}
                      autoComplete="new-password"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      Staff Quick PIN (Optional)
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 8))}
                      placeholder={editingAdminId ? 'Leave blank to keep PIN' : '4-8 digits'}
                      maxLength={8}
                      autoComplete="off"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono tracking-widest text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional notes (e.g. Regional approver)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-slate-300 text-[#0E6A33]"
                  />
                  <span>Admin access active</span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdminForm(false)}
                  disabled={isSavingAdmin}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAdmin}
                  className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {isSavingAdmin ? 'Saving & Syncing...' : editingAdminId ? 'Save Changes' : 'Assign Admin'}
                </button>
              </div>
            </form>
          )}

          {admins.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-8 text-center space-y-2">
              <UserPlus className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-extrabold text-slate-900 dark:text-white">No Admins Assigned Yet</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Assign management admins by email or promote a staff member with an Admin Role (View, Add, Edit, Delete).
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {admins.map((member) => {
                const roleObj = roles.find((r) => r.id === member.adminRoleId);
                const effectivePerms = member.customPermissions || roleObj?.permissions || {
                  view: true,
                  add: false,
                  edit: false,
                  delete: false,
                };
                return (
                  <div
                    key={member.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {member.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold bg-[#0E6A33]/10 text-[#0E6A33] dark:text-emerald-300">
                            {member.adminRoleName}
                          </span>
                          {member.source === 'staff' ? (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                              From Staff{member.staffRoleSnapshot ? ` (${member.staffRoleSnapshot})` : ''}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              By Email
                            </span>
                          )}
                          {member.isActive === false && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
                              Paused
                            </span>
                          )}
                          {(member.hasPinConfigured || member.passwordConfigured) && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
                              Staff Login Ready
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {member.email}
                          {member.branchName ? ` · Branch: ${member.branchName}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {adminPerms.edit && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleAdminActive(member)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              {member.isActive === false ? 'Activate' : 'Pause'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditAdminForm(member)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                              title="Edit admin"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {adminPerms.delete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteAdmin(member)}
                            className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            title="Remove admin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      {renderPermissionChips(effectivePerms)}
                      {member.customPermissions && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                          Custom overrides active
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ADMIN ROLES */}
      {subTab === 'roles' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Admin Roles &amp; Permissions</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Define View, Add, Edit, and Delete permissions for management roles.
              </p>
            </div>
            {adminPerms.add && (
              <button
                type="button"
                onClick={openNewRoleForm}
                className="px-3.5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Admin Role</span>
              </button>
            )}
          </div>

          {showRoleForm && (
            <form
              onSubmit={handleSaveRole}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  {editingRoleId ? 'Edit Admin Role' : 'Create Admin Role'}
                </h4>
                <button
                  type="button"
                  onClick={() => setShowRoleForm(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Role Name *</label>
                  <input
                    type="text"
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder="e.g. Inventory Controller Admin"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Description</label>
                  <input
                    type="text"
                    value={roleDesc}
                    onChange={(e) => setRoleDesc(e.target.value)}
                    placeholder="Short summary of administrative scope"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  Permissions Allowed for this Admin Role
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {CRUD_KEYS.map(({ key, label, desc }) => (
                    <label
                      key={key}
                      className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition ${
                        rolePerms[key]
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                          : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={rolePerms[key]}
                        onChange={(e) => setRolePerms((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="mt-0.5 rounded border-slate-300 text-[#0E6A33]"
                      />
                      <div>
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white">{label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRoleForm(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#0E6A33] hover:bg-[#0B5529] text-white text-xs font-extrabold cursor-pointer"
                >
                  {editingRoleId ? 'Save Role' : 'Create Role'}
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {roles.map((role) => {
              const assignedCount = admins.filter((a) => a.adminRoleId === role.id).length;
              return (
                <div
                  key={role.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-2.5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white">{role.name}</span>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          · {assignedCount} {assignedCount === 1 ? 'admin' : 'admins'}
                        </span>
                      </div>
                      {role.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{role.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => openEditRoleForm(role)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                          title="Edit role"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() => handleDeleteRole(role)}
                          className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title="Delete role"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {renderPermissionChips(role.permissions)}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
