import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Download,
  Edit3,
  Lock,
  Minus,
  PackagePlus,
  Pill,
  Plus,
  Printer,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  BusinessAdminMember,
  BusinessProfile,
  BusinessWorker,
  InventoryProduct,
  SectorRecord,
} from '../../../types';
import { StorageService } from '../../../services/storage';
import { saveJsPdf } from '../../../services/fileSaver';
import { ConfirmActionModal } from '../../ConfirmActionModal';
import {
  SCHOOL_SECTION_KEYS,
  deleteSchoolRecord,
  isDatePast,
  makeSchoolRecordId,
  normalizeClassName,
  saveSchoolRecord,
  todayIsoDate,
} from '../schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  SchoolStatCard,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from '../SchoolUi';
import {
  HEALTH_PERMISSION_LABELS,
  HEALTH_ROLE_PRESETS,
  HealthPermissions,
  HealthPrivacyConfig,
  HealthRoleName,
  HealthTab,
  ResolvedHealthAccess,
} from './healthTypes';

export interface HealthOperationsProps {
  tab: Extract<HealthTab, 'inventory' | 'reports' | 'staff'>;
  business: BusinessProfile;
  students: SectorRecord[];
  classes: SectorRecord[];
  products: InventoryProduct[];
  workers: BusinessWorker[];
  adminMembers: BusinessAdminMember[];
  visits: SectorRecord[];
  diagnoses: SectorRecord[];
  medications: SectorRecord[];
  emergencies: SectorRecord[];
  referrals: SectorRecord[];
  medicineInventory: SectorRecord[];
  healthStaff: SectorRecord[];
  privacySettingsRecord: SectorRecord | null;
  privacyConfig: HealthPrivacyConfig;
  access: ResolvedHealthAccess;
  onReload: () => void;
  showToast: (msg: string) => void;
}

const MED_CATEGORIES = [
  'Pain Relief & Fever',
  'Antimalarial',
  'Antibiotic',
  'First Aid & Bandages',
  'Allergy / Asthma',
  'ORS & Hydration',
  'Antiseptic / PPE',
  'Other',
];

const HEALTH_ROLES: HealthRoleName[] = [
  'Head Nurse',
  'School Nurse',
  'Clinical Officer / Doctor',
  'First Aid Attendant',
  'Health Administrator',
];

function isExpiringSoon(dateStr?: string): boolean {
  if (!dateStr) return false;
  const clean = dateStr.slice(0, 10);
  const today = todayIsoDate();
  if (clean < today) return false;
  const tMs = Date.parse(today);
  const dMs = Date.parse(clean);
  return Number.isFinite(dMs) && dMs - tMs <= 30 * 86400000;
}

export const SchoolHealthOperationsSections: React.FC<HealthOperationsProps> = ({
  tab,
  business,
  students,
  classes,
  products,
  workers,
  adminMembers,
  visits,
  diagnoses,
  medications,
  emergencies,
  referrals,
  medicineInventory,
  healthStaff,
  privacySettingsRecord,
  privacyConfig,
  access,
  onReload,
  showToast,
}) => {
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  // 7. MEDICINE INVENTORY STATE
  const [invOpen, setInvOpen] = useState(false);
  const [editInv, setEditInv] = useState<SectorRecord | null>(null);
  const [invName, setInvName] = useState('');
  const [invCat, setInvCat] = useState(MED_CATEGORIES[0]);
  const [invQty, setInvQty] = useState('10');
  const [invUnit, setInvUnit] = useState('tablets');
  const [invReorder, setInvReorder] = useState('5');
  const [invExpiry, setInvExpiry] = useState('');
  const [invBatch, setInvBatch] = useState('');
  const [invLinkedProductId, setInvLinkedProductId] = useState('');
  const [invNotes, setInvNotes] = useState('');

  const [adjustModal, setAdjustModal] = useState<{ item: SectorRecord; mode: 'add' | 'use' } | null>(null);
  const [adjustQty, setAdjustQty] = useState('1');
  const [adjustReason, setAdjustReason] = useState('');

  // 8. REPORTS STATE
  const [repStart, setRepStart] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [repEnd, setRepEnd] = useState(todayIsoDate());
  const [repClass, setRepClass] = useState('all');
  const [repStudentId, setRepStudentId] = useState('all');

  // 9. STAFF & PERMISSIONS STATE
  const [staffModalOpen, setStaffModalOpen] = useState(false);
  const [editStaffRec, setEditStaffRec] = useState<SectorRecord | null>(null);
  const [staffLinkMode, setStaffLinkMode] = useState<'existing_worker' | 'existing_admin' | 'new_worker'>('existing_worker');
  const [selectedWorkerId, setSelectedWorkerId] = useState('');
  const [selectedAdminId, setSelectedAdminId] = useState('');
  const [newNurseName, setNewNurseName] = useState('');
  const [newNursePhone, setNewNursePhone] = useState('');
  const [newNurseEmail, setNewNurseEmail] = useState('');
  const [staffHealthRole, setStaffHealthRole] = useState<HealthRoleName>('School Nurse');
  const [staffLicense, setStaffLicense] = useState('');
  const [staffStatus, setStaffStatus] = useState<'Active' | 'Suspended'>('Active');
  const [staffPerms, setStaffPerms] = useState<HealthPermissions>({
    ...HEALTH_ROLE_PRESETS['School Nurse'],
  });

  // 7. MEDICINE INVENTORY HANDLERS
  const openInvForm = (item?: SectorRecord) => {
    setEditInv(item || null);
    setInvName(item?.title || '');
    setInvCat(item?.category || MED_CATEGORIES[0]);
    setInvQty(String(item?.quantity ?? 10));
    setInvUnit(item?.unit || 'tablets');
    setInvReorder(String(item?.schoolMeta?.reorderLevel ?? 5));
    setInvExpiry(item?.dueOrExpiryDate || '');
    setInvBatch(item?.codeOrRef || '');
    setInvLinkedProductId(String(item?.schoolMeta?.inventoryProductId || ''));
    setInvNotes(item?.notes || '');
    setInvOpen(true);
  };

  const handleSaveInv = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invName.trim()) {
      showToast('Enter medicine or supply name.');
      return;
    }
    const qty = Math.max(0, Number(invQty) || 0);
    const min = Math.max(0, Number(invReorder) || 0);
    saveSchoolRecord(
      {
        id: editInv?.id || makeSchoolRecordId('hlmedinv'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_INVENTORY,
        title: invName.trim(),
        subtitle: invBatch.trim() ? `Batch ${invBatch.trim()}` : undefined,
        codeOrRef: invBatch.trim() || undefined,
        category: invCat,
        quantity: qty,
        unit: invUnit.trim() || 'units',
        dueOrExpiryDate: invExpiry || undefined,
        status: qty === 0 ? 'Out of Stock' : min > 0 && qty <= min ? 'Low Stock' : 'In Stock',
        notes: invNotes.trim() || undefined,
        schoolMeta: {
          reorderLevel: min,
          inventoryProductId: invLinkedProductId || undefined,
        },
        createdAt: editInv?.createdAt,
      },
      {
        module: 'Health Department',
        action: editInv ? 'edited' : 'added',
        summary: `${editInv ? 'Updated' : 'Added'} clinic stock "${invName.trim()}" (${qty} ${invUnit})`,
      }
    );
    setInvOpen(false);
    showToast(editInv ? 'Medicine stock updated.' : 'Medicine added to clinic inventory.');
    onReload();
  };

  const handleConfirmStockAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal) return;
    const delta = Math.max(1, Number(adjustQty) || 0);
    const curr = Math.max(0, Number(adjustModal.item.quantity) || 0);
    const nextQty = adjustModal.mode === 'add' ? curr + delta : Math.max(0, curr - delta);
    const min = Number(adjustModal.item.schoolMeta?.reorderLevel) || 0;
    saveSchoolRecord(
      {
        ...adjustModal.item,
        quantity: nextQty,
        status: nextQty === 0 ? 'Out of Stock' : min > 0 && nextQty <= min ? 'Low Stock' : 'In Stock',
      },
      {
        module: 'Health Department',
        action: 'adjusted',
        summary: `${adjustModal.mode === 'add' ? 'Restocked' : 'Used'} ${delta} ${adjustModal.item.unit || ''} of ${adjustModal.item.title}${adjustReason ? ` (${adjustReason})` : ''}`,
      }
    );
    setAdjustModal(null);
    setAdjustQty('1');
    setAdjustReason('');
    showToast('Clinic inventory updated.');
    onReload();
  };

  // 8. REPORTS FILTERING & AGGREGATION
  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const c of classes) set.add(normalizeClassName(c));
    for (const s of students) if (s.subtitle?.trim()) set.add(s.subtitle.trim());
    return Array.from(set).sort();
  }, [classes, students]);

  const matchesReportFilter = (rec: SectorRecord): boolean => {
    const d = (rec.date || '').slice(0, 10);
    if (repStart && d && d < repStart) return false;
    if (repEnd && d && d > repEnd) return false;
    if (repStudentId !== 'all' && rec.schoolMeta?.studentId !== repStudentId) return false;
    if (repClass !== 'all') {
      const cat = (rec.category || '').toLowerCase();
      const sub = (rec.subtitle || '').toLowerCase();
      const clsLower = repClass.toLowerCase();
      if (!cat.includes(clsLower) && !sub.includes(clsLower)) return false;
    }
    return true;
  };

  const reportData = useMemo(() => {
    const rVisits = visits.filter(matchesReportFilter);
    const rDiagnoses = diagnoses.filter(matchesReportFilter);
    const rMeds = medications.filter(matchesReportFilter);
    const rEmerg = emergencies.filter(matchesReportFilter);
    const rRefs = referrals.filter(matchesReportFilter);

    const illnessMap = new Map<string, number>();
    for (const v of rVisits) {
      const syms = String(v.schoolMeta?.symptoms || '').split(',').map((s) => s.trim()).filter(Boolean);
      const keys = syms.length > 0 ? syms : [v.title];
      for (const k of keys) {
        illnessMap.set(k, (illnessMap.get(k) || 0) + 1);
      }
    }
    for (const d of rDiagnoses) {
      illnessMap.set(d.title, (illnessMap.get(d.title) || 0) + 1);
    }
    const commonIllnesses = Array.from(illnessMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const medMap = new Map<string, { name: string; count: number; doses: number }>();
    for (const m of rMeds) {
      const key = String(m.schoolMeta?.medicineName || m.title);
      const prev = medMap.get(key) || { name: key, count: 0, doses: 0 };
      prev.count += 1;
      prev.doses += Math.max(1, Number(m.quantity) || 1);
      medMap.set(key, prev);
    }
    const medUsage = Array.from(medMap.values()).sort((a, b) => b.doses - a.doses).slice(0, 8);

    return { rVisits, rDiagnoses, rMeds, rEmerg, rRefs, commonIllnesses, medUsage };
  }, [visits, diagnoses, medications, emergencies, referrals, repStart, repEnd, repClass, repStudentId]);

  const handleDownloadHealthReportPdf = async () => {
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();
    let y = 18;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(14, 106, 51);
    doc.text(`${business.name || 'Briivu School'} · Health Department`, pageW / 2, y, { align: 'center' });
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `Health Summary Report (${repStart || 'All'} to ${repEnd || 'Present'})${repClass !== 'all' ? ` · ${repClass}` : ''}`,
      pageW / 2,
      y,
      { align: 'center' }
    );
    y += 9;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(20, 20, 20);
    doc.text(
      `Visits: ${reportData.rVisits.length}   |   Diagnoses: ${reportData.rDiagnoses.length}   |   Meds Given: ${reportData.rMeds.length}   |   First Aid: ${reportData.rEmerg.length}   |   Referrals: ${reportData.rRefs.length}`,
      pageW / 2,
      y,
      { align: 'center' }
    );
    y += 10;

    const writeSection = (heading: string, rows: string[]) => {
      if (y > 265) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(14, 106, 51);
      doc.text(heading, 16, y);
      y += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(35, 35, 35);
      if (rows.length === 0) {
        doc.text('No records in selected filter.', 18, y);
        y += 7;
        return;
      }
      for (const line of rows.slice(0, 15)) {
        if (y > 275) {
          doc.addPage();
          y = 18;
        }
        doc.text(line.slice(0, 95), 18, y);
        y += 5.5;
      }
      y += 4;
    };

    writeSection(
      'Common Illnesses & Complaints',
      reportData.commonIllnesses.map((c) => `• ${c.name}: ${c.count} case(s)`)
    );
    writeSection(
      'Medication Usage',
      reportData.medUsage.map((m) => `• ${m.name}: ${m.doses} unit(s) across ${m.count} administration(s)`)
    );
    writeSection(
      'First Aid & Emergencies',
      reportData.rEmerg.map((e) => `• ${e.date} · ${e.partyName} (${e.category}): ${e.title} [${e.status}]`)
    );
    writeSection(
      'Medical Referrals',
      reportData.rRefs.map((r) => `• ${r.date} · ${r.partyName} → ${r.title}: ${r.schoolMeta?.reason || ''} [${r.status}]`)
    );

    const res = await saveJsPdf(
      doc,
      `Health_Department_Report_${todayIsoDate()}.pdf`,
      'Health Department Report'
    );
    showToast(res.success ? 'Health report PDF saved!' : res.message || 'Could not save PDF.');
  };

  // 9. STAFF & PERMISSIONS HANDLERS
  const openStaffForm = (existing?: SectorRecord) => {
    setEditStaffRec(existing || null);
    if (existing) {
      setStaffLinkMode(existing.schoolMeta?.adminMemberId ? 'existing_admin' : 'existing_worker');
      setSelectedWorkerId(String(existing.schoolMeta?.workerId || ''));
      setSelectedAdminId(String(existing.schoolMeta?.adminMemberId || ''));
      const r = (existing.category as HealthRoleName) || 'School Nurse';
      setStaffHealthRole(r);
      setStaffLicense(String(existing.codeOrRef || ''));
      setStaffStatus(existing.status === 'Suspended' ? 'Suspended' : 'Active');
      setStaffPerms({
        ...(HEALTH_ROLE_PRESETS[r] || HEALTH_ROLE_PRESETS['School Nurse']),
        ...(existing.schoolMeta?.permissions || {}),
      });
    } else {
      setStaffLinkMode(workers.length > 0 ? 'existing_worker' : adminMembers.length > 0 ? 'existing_admin' : 'new_worker');
      setSelectedWorkerId(workers[0]?.id || '');
      setSelectedAdminId(adminMembers[0]?.id || '');
      setNewNurseName('');
      setNewNursePhone('');
      setNewNurseEmail('');
      setStaffHealthRole('School Nurse');
      setStaffLicense('');
      setStaffStatus('Active');
      setStaffPerms({ ...HEALTH_ROLE_PRESETS['School Nurse'] });
    }
    setStaffModalOpen(true);
  };

  const handleSaveHealthStaff = (e: React.FormEvent) => {
    e.preventDefault();
    let name = editStaffRec?.title || '';
    let phone = editStaffRec?.partyPhone || '';
    let email = String(editStaffRec?.schoolMeta?.email || '');
    let workerId = String(editStaffRec?.schoolMeta?.workerId || '');
    let adminMemberId = String(editStaffRec?.schoolMeta?.adminMemberId || '');

    if (!editStaffRec) {
      if (staffLinkMode === 'existing_worker') {
        const w = workers.find((x) => x.id === selectedWorkerId);
        if (!w) {
          showToast('Select an existing staff member.');
          return;
        }
        name = w.name;
        phone = w.phone || '';
        email = w.email || '';
        workerId = w.id;
      } else if (staffLinkMode === 'existing_admin') {
        const a = adminMembers.find((x) => x.id === selectedAdminId);
        if (!a) {
          showToast('Select an existing admin member.');
          return;
        }
        name = a.name;
        email = a.email || '';
        adminMemberId = a.id;
        workerId = a.staffWorkerId || '';
      } else {
        if (!newNurseName.trim() || !newNursePhone.trim()) {
          showToast('Enter staff name and phone number.');
          return;
        }
        const createdWorker = StorageService.addWorker({
          name: newNurseName.trim(),
          phone: newNursePhone.trim(),
          email: newNurseEmail.trim() || undefined,
          role: staffHealthRole,
          salary: 0,
          isActive: true,
        });
        name = createdWorker.name;
        phone = createdWorker.phone;
        email = createdWorker.email || '';
        workerId = createdWorker.id;
      }
    }

    saveSchoolRecord(
      {
        id: editStaffRec?.id || makeSchoolRecordId('hlstaff'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_STAFF,
        title: name,
        subtitle: email || phone || staffHealthRole,
        codeOrRef: staffLicense.trim() || undefined,
        category: staffHealthRole,
        partyPhone: phone || undefined,
        status: staffStatus,
        schoolMeta: {
          workerId: workerId || undefined,
          adminMemberId: adminMemberId || undefined,
          email: email || undefined,
          permissions: staffPerms,
        },
        createdAt: editStaffRec?.createdAt,
      },
      {
        module: 'Health Department',
        action: editStaffRec ? 'edited' : 'added',
        summary: `${editStaffRec ? 'Updated' : 'Authorized'} Health Personnel "${name}" (${staffHealthRole})`,
      }
    );
    setStaffModalOpen(false);
    showToast(`${name} saved as ${staffHealthRole}.`);
    onReload();
  };

  const handleUpdatePrivacy = (patch: Partial<HealthPrivacyConfig>) => {
    const nextConfig: HealthPrivacyConfig = { ...privacyConfig, ...patch };
    saveSchoolRecord(
      {
        id: privacySettingsRecord?.id || makeSchoolRecordId('hlcfg'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_SETTINGS,
        title: 'Health Department Privacy Settings',
        status: 'Active',
        schoolMeta: nextConfig,
        createdAt: privacySettingsRecord?.createdAt,
      },
      {
        module: 'Health Department',
        action: 'edited',
        summary: 'Updated Health Department medical confidentiality settings',
      }
    );
    showToast('Privacy settings updated.');
    onReload();
  };

  return (
    <div className="space-y-4">
      {/* 7. MEDICINE & SUPPLIES INVENTORY */}
      {tab === 'inventory' && (
        <div className="space-y-3">
          {access.perms.manageMedicineInventory && (
            <div className="flex justify-end">
              <button type="button" onClick={() => openInvForm()} className={schoolPrimaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Medicine / Supply</span>
              </button>
            </div>
          )}

          {medicineInventory.length === 0 ? (
            <SchoolEmptyState
              icon={Pill}
              title="No Clinic Medicines or First Aid Supplies"
              description="Track paracetamol, antibiotics, bandages, inhalers, quantities, low stock alerts, and expiry dates."
              actionLabel={access.perms.manageMedicineInventory ? 'Add First Medicine / Supply' : undefined}
              onAction={() => openInvForm()}
            />
          ) : (
            <div className="space-y-2.5">
              {medicineInventory.map((item) => {
                const qty = Math.max(0, Number(item.quantity) || 0);
                const min = Number(item.schoolMeta?.reorderLevel) || 0;
                const expired = isDatePast(item.dueOrExpiryDate);
                const expSoon = !expired && isExpiringSoon(item.dueOrExpiryDate);
                const low = qty === 0 || (min > 0 && qty <= min);
                return (
                  <div key={item.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{item.title}</h4>
                        <SchoolBadge label={item.category || 'Medical'} tone="indigo" />
                        <SchoolBadge
                          label={`${qty} ${item.unit || 'units'}`}
                          tone={qty === 0 ? 'rose' : low ? 'amber' : 'emerald'}
                        />
                        {expired && <SchoolBadge label={`Expired ${item.dueOrExpiryDate}`} tone="rose" />}
                        {expSoon && <SchoolBadge label={`Exp Soon ${item.dueOrExpiryDate}`} tone="amber" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {[
                          item.codeOrRef ? `Batch: ${item.codeOrRef}` : '',
                          item.dueOrExpiryDate ? `Exp: ${item.dueOrExpiryDate}` : '',
                          min > 0 ? `Reorder ≤ ${min}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'No batch/expiry notes'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {access.perms.manageMedicineInventory && (
                        <>
                          <button
                            type="button"
                            onClick={() => setAdjustModal({ item, mode: 'add' })}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <PackagePlus className="w-3.5 h-3.5" />
                            <span>Restock</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAdjustModal({ item, mode: 'use' })}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                            <span>Use</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openInvForm(item)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {access.isOwner && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: item.id, label: `stock item "${item.title}"` })}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 8. HEALTH REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className={`${schoolCardCls} space-y-3 print:hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Report Filters
              </h4>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => window.print()} className={schoolSecondaryBtnCls}>
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button type="button" onClick={() => void handleDownloadHealthReportPdf()} className={schoolPrimaryBtnCls}>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className={schoolLabelCls}>From Date</label>
                <input type="date" value={repStart} onChange={(e) => setRepStart(e.target.value)} className={schoolInputCls} />
              </div>
              <div>
                <label className={schoolLabelCls}>To Date</label>
                <input type="date" value={repEnd} onChange={(e) => setRepEnd(e.target.value)} className={schoolInputCls} />
              </div>
              <div>
                <label className={schoolLabelCls}>Class Filter</label>
                <select value={repClass} onChange={(e) => setRepClass(e.target.value)} className={schoolInputCls}>
                  <option value="all">All Classes</option>
                  {classOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={schoolLabelCls}>Student Filter</label>
                <select value={repStudentId} onChange={(e) => setRepStudentId(e.target.value)} className={schoolInputCls}>
                  <option value="all">All Students</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>{s.title}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <SchoolStatCard label="Clinic Visits" value={reportData.rVisits.length} tone="blue" />
            <SchoolStatCard label="Diagnoses" value={reportData.rDiagnoses.length} tone="indigo" />
            <SchoolStatCard label="Medications" value={reportData.rMeds.length} tone="emerald" />
            <SchoolStatCard label="Emergencies" value={reportData.rEmerg.length} tone="amber" />
            <SchoolStatCard label="Referrals" value={reportData.rRefs.length} tone="rose" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className={schoolCardCls}>
              <h4 className="text-xs font-black text-slate-900 dark:text-white mb-2.5">
                Common Illnesses &amp; Symptoms
              </h4>
              {reportData.commonIllnesses.length === 0 ? (
                <p className="text-xs text-slate-400">No illness records in selected period.</p>
              ) : (
                <div className="space-y-2">
                  {reportData.commonIllnesses.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{item.name}</span>
                      <SchoolBadge label={`${item.count} case${item.count === 1 ? '' : 's'}`} tone="blue" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className={schoolCardCls}>
              <h4 className="text-xs font-black text-slate-900 dark:text-white mb-2.5">
                Medication Usage Summary
              </h4>
              {reportData.medUsage.length === 0 ? (
                <p className="text-xs text-slate-400">No medication administrations in selected period.</p>
              ) : (
                <div className="space-y-2">
                  {reportData.medUsage.map((m) => (
                    <div key={m.name} className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{m.name}</span>
                      <SchoolBadge label={`${m.doses} unit(s) · ${m.count}×`} tone="emerald" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 9. STAFF & PERMISSIONS */}
      {tab === 'staff' && (
        <div className="space-y-4">
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0E6A33]" />
                  <span>Medical Confidentiality &amp; Access Control</span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Signed in as <strong>{access.actorName}</strong> ({access.actorRoleLabel})
                </p>
              </div>
              {access.canConfigurePermissions && (
                <button type="button" onClick={() => openStaffForm()} className={schoolPrimaryBtnCls}>
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Authorize Nurse / Staff</span>
                </button>
              )}
            </div>

            {access.canConfigurePermissions && (
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={privacyConfig.requireExplicitAuthorizationForStaff}
                    onChange={(e) =>
                      handleUpdatePrivacy({ requireExplicitAuthorizationForStaff: e.target.checked })
                    }
                    className="mt-0.5 rounded-sm accent-[#0E6A33]"
                  />
                  <span>
                    <strong>Strict Staff Authorization:</strong> Only staff explicitly listed below can open Health Department confidential medical records.
                  </span>
                </label>
                {access.isOwner && (
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={privacyConfig.restrictOwnerUnlessAuthorized}
                      onChange={(e) =>
                        handleUpdatePrivacy({ restrictOwnerUnlessAuthorized: e.target.checked })
                      }
                      className="mt-0.5 rounded-sm accent-[#0E6A33]"
                    />
                    <span>
                      <strong>Nurse-Only Clinical Privacy Lock:</strong> Require School Owner/General Admins to also be listed below before viewing student medical records.
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            {healthStaff.length === 0 ? (
              <SchoolEmptyState
                icon={UserCheck}
                title="No Authorized Health Personnel Profiles Yet"
                description="Link an existing Nurse or Staff account (or add a Nurse to your Staff directory) and assign their exact medical record permissions."
                actionLabel={access.canConfigurePermissions ? 'Authorize First Nurse / Health Staff' : undefined}
                onAction={() => openStaffForm()}
              />
            ) : (
              healthStaff.map((st) => {
                const perms: Partial<HealthPermissions> = st.schoolMeta?.permissions || {};
                const activePerms = HEALTH_PERMISSION_LABELS.filter((p) => perms[p.key]).map((p) => p.label);
                return (
                  <div key={st.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{st.title}</h4>
                        <SchoolBadge label={st.category || 'School Nurse'} tone="indigo" />
                        <SchoolBadge
                          label={st.status === 'Suspended' ? 'Suspended' : 'Authorized'}
                          tone={st.status === 'Suspended' ? 'rose' : 'emerald'}
                        />
                        {st.codeOrRef && <SchoolBadge label={`Lic: ${st.codeOrRef}`} tone="slate" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {st.subtitle || 'Staff Profile'}
                      </p>
                      <p className="text-[10.5px] text-slate-500">
                        Permissions: {activePerms.length > 0 ? activePerms.join(', ') : 'View Only'}
                      </p>
                    </div>
                    {access.canConfigurePermissions && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openStaffForm(st)}
                          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: st.id, label: `health authorization for "${st.title}"` })}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* MEDICINE INVENTORY MODAL */}
      <SchoolModal open={invOpen} title={editInv ? 'Edit Medicine / Supply' : 'Add Medicine / Medical Supply'} onClose={() => setInvOpen(false)}>
        <form onSubmit={handleSaveInv} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Medicine / Supply Name *</label>
            <input type="text" value={invName} onChange={(e) => setInvName(e.target.value)} placeholder="e.g. Paracetamol 500mg / Cotton Wool" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Category</label>
              <select value={invCat} onChange={(e) => setInvCat(e.target.value)} className={schoolInputCls}>
                {MED_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Batch / Lot No.</label>
              <input type="text" value={invBatch} onChange={(e) => setInvBatch(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Quantity *</label>
              <input type="number" min={0} step="any" value={invQty} onChange={(e) => setInvQty(e.target.value)} className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Unit</label>
              <input type="text" value={invUnit} onChange={(e) => setInvUnit(e.target.value)} placeholder="tablets / bottles" className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Low Stock Alert</label>
              <input type="number" min={0} value={invReorder} onChange={(e) => setInvReorder(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Expiry Date</label>
            <input type="date" value={invExpiry} onChange={(e) => setInvExpiry(e.target.value)} className={schoolInputCls} />
          </div>
          {products.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Link Existing Main Inventory Item (optional)</label>
              <select value={invLinkedProductId} onChange={(e) => setInvLinkedProductId(e.target.value)} className={schoolInputCls}>
                <option value="">None (Clinic-only supply)</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.quantity} in store)</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={schoolLabelCls}>Storage / Notes</label>
            <input type="text" value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setInvOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Item</button>
          </div>
        </form>
      </SchoolModal>

      {/* ADJUST / RESTOCK / USE STOCK MODAL */}
      <SchoolModal
        open={Boolean(adjustModal)}
        title={adjustModal?.mode === 'add' ? 'Restock Medicine' : 'Record Stock Usage'}
        subtitle={adjustModal ? `${adjustModal.item.title} (Current: ${adjustModal.item.quantity || 0} ${adjustModal.item.unit || ''})` : ''}
        onClose={() => setAdjustModal(null)}
      >
        <form onSubmit={handleConfirmStockAdjust} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Quantity *</label>
            <input type="number" min={1} value={adjustQty} onChange={(e) => setAdjustQty(e.target.value)} className={schoolInputCls} required />
          </div>
          <div>
            <label className={schoolLabelCls}>Reason / Supplier Note</label>
            <input type="text" value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="e.g. Term 2 delivery / First aid kit refill" className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setAdjustModal(null)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Update Stock</button>
          </div>
        </form>
      </SchoolModal>

      {/* STAFF & PERMISSIONS MODAL */}
      <SchoolModal
        open={staffModalOpen}
        title={editStaffRec ? `Edit Access · ${editStaffRec.title}` : 'Authorize Nurse / Health Personnel'}
        subtitle="Uses existing Briivu Staff & Admin profiles (no duplicate accounts)"
        maxWidthClass="max-w-xl"
        onClose={() => setStaffModalOpen(false)}
      >
        <form onSubmit={handleSaveHealthStaff} className="space-y-3">
          {!editStaffRec && (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { key: 'existing_worker', label: `Staff (${workers.length})` },
                  { key: 'existing_admin', label: `Admins (${adminMembers.length})` },
                  { key: 'new_worker', label: '+ New Staff' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setStaffLinkMode(opt.key as any)}
                    className={`py-2 rounded-xl border text-[11px] font-extrabold cursor-pointer ${
                      staffLinkMode === opt.key
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {staffLinkMode === 'existing_worker' && (
                <div>
                  <label className={schoolLabelCls}>Select Existing Staff Member *</label>
                  <select value={selectedWorkerId} onChange={(e) => setSelectedWorkerId(e.target.value)} className={schoolInputCls} required>
                    <option value="">Choose staff...</option>
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>{w.name} ({w.role || 'Staff'})</option>
                    ))}
                  </select>
                </div>
              )}

              {staffLinkMode === 'existing_admin' && (
                <div>
                  <label className={schoolLabelCls}>Select Existing Admin Member *</label>
                  <select value={selectedAdminId} onChange={(e) => setSelectedAdminId(e.target.value)} className={schoolInputCls} required>
                    <option value="">Choose admin...</option>
                    {adminMembers.map((a) => (
                      <option key={a.id} value={a.id}>{a.name} ({a.email})</option>
                    ))}
                  </select>
                </div>
              )}

              {staffLinkMode === 'new_worker' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className={schoolLabelCls}>Full Name *</label>
                    <input type="text" value={newNurseName} onChange={(e) => setNewNurseName(e.target.value)} placeholder="Nurse Sarah" className={schoolInputCls} required />
                  </div>
                  <div>
                    <label className={schoolLabelCls}>Phone *</label>
                    <input type="text" value={newNursePhone} onChange={(e) => setNewNursePhone(e.target.value)} placeholder="+256..." className={schoolInputCls} required />
                  </div>
                  <div>
                    <label className={schoolLabelCls}>Email (optional)</label>
                    <input type="email" value={newNurseEmail} onChange={(e) => setNewNurseEmail(e.target.value)} placeholder="nurse@school..." className={schoolInputCls} />
                  </div>
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Health Role</label>
              <select
                value={staffHealthRole}
                onChange={(e) => {
                  const r = e.target.value as HealthRoleName;
                  setStaffHealthRole(r);
                  setStaffPerms({ ...HEALTH_ROLE_PRESETS[r] });
                }}
                className={schoolInputCls}
              >
                {HEALTH_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Medical License / ID</label>
              <input type="text" value={staffLicense} onChange={(e) => setStaffLicense(e.target.value)} placeholder="e.g. NMT-4021" className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Access Status</label>
              <select value={staffStatus} onChange={(e) => setStaffStatus(e.target.value as any)} className={schoolInputCls}>
                <option value="Active">Authorized (Active)</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5 pt-1">
            <label className={schoolLabelCls}>Strict Role-Based Permissions</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {HEALTH_PERMISSION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(staffPerms[item.key])}
                    onChange={(e) =>
                      setStaffPerms((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    className="mt-0.5 rounded-sm accent-[#0E6A33]"
                  />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-extrabold text-slate-800 dark:text-slate-200">
                      {item.label}
                    </span>
                    <span className="block text-[10px] text-slate-500">{item.desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setStaffModalOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Health Staff</button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Remove Health Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Health Department',
            action: 'deleted',
            summary: `Removed ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Removed.');
          onReload();
        }}
      />
    </div>
  );
};
