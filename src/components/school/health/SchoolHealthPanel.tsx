import React, { useMemo, useState } from 'react';
import { Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AdminCrudPermissions, BusinessProfile } from '../../../types';
import {
  SCHOOL_SECTION_KEYS,
  getSchoolAdminMembers,
  getSchoolAllWorkers,
  getSchoolClasses,
  getSchoolProducts,
  getSchoolRecords,
  getSchoolStudents,
  isDatePast,
} from '../schoolShared';
import { SchoolStatCard, SchoolSubTabs } from '../SchoolUi';
import {
  HealthTab,
  resolveActiveHealthAccess,
  resolveHealthPrivacyConfig,
} from './healthTypes';
import { SchoolHealthClinicalSections } from './SchoolHealthClinicalSections';
import { SchoolHealthOperationsSections } from './SchoolHealthOperationsSections';

interface SchoolHealthPanelProps {
  business: BusinessProfile;
  adminPerms: AdminCrudPermissions;
  onOpenStudentRegistration?: () => void;
  onDataChanged: () => void;
  showToast: (msg: string) => void;
}

export const SchoolHealthPanel: React.FC<SchoolHealthPanelProps> = ({
  business,
  adminPerms,
  onOpenStudentRegistration,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<HealthTab>('profiles');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  // Existing Briivu databases (never duplicated)
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const classes = useMemo(() => getSchoolClasses(), [tick]);
  const products = useMemo(() => getSchoolProducts(), [tick]);
  const workers = useMemo(() => getSchoolAllWorkers(), [tick]);
  const adminMembers = useMemo(() => getSchoolAdminMembers(), [tick]);

  // Health Department data collections
  const profiles = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_PROFILES), [tick]);
  const visits = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_VISITS), [tick]);
  const diagnoses = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_DIAGNOSES), [tick]);
  const medications = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_MEDICATIONS), [tick]);
  const emergencies = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_EMERGENCIES), [tick]);
  const referrals = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_REFERRALS), [tick]);
  const medicineInventory = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_INVENTORY), [tick]);
  const healthStaff = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_STAFF), [tick]);
  const settingsRecords = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.HL_SETTINGS), [tick]);

  const privacyConfig = useMemo(
    () => resolveHealthPrivacyConfig(settingsRecords),
    [settingsRecords]
  );

  const access = useMemo(
    () => resolveActiveHealthAccess(healthStaff, privacyConfig, adminPerms),
    [healthStaff, privacyConfig, adminPerms]
  );

  const lowOrExpiredCount = useMemo(
    () =>
      medicineInventory.filter((item) => {
        const qty = Number(item.quantity) || 0;
        const min = Number(item.schoolMeta?.reorderLevel) || 0;
        return qty === 0 || (min > 0 && qty <= min) || isDatePast(item.dueOrExpiryDate);
      }).length,
    [medicineInventory]
  );

  // Strict privacy gate when non-authorized user opens Health Department
  if (!access.canAccessDepartment) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-3xl p-6 text-center space-y-3 shadow-xs">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-black text-slate-900 dark:text-white">
          Health Department · Restricted Access
        </h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
          {access.blockReason}
        </p>
        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
          <span>Current role: {access.actorRoleLabel}</span>
        </div>
      </div>
    );
  }

  const effectiveTab: HealthTab =
    !access.canViewConfidentialRecords && tab !== 'staff' ? 'staff' : tab;

  const visibleTabs = [
    ...(access.canViewConfidentialRecords
      ? [
          { key: 'profiles' as const, label: 'Medical Profiles', count: profiles.length },
          { key: 'visits' as const, label: 'Clinic Visits', count: visits.length },
          { key: 'diagnoses' as const, label: 'Diagnosis & Treatment', count: diagnoses.length },
          { key: 'medications' as const, label: 'Medication Admin', count: medications.length },
          { key: 'emergencies' as const, label: 'First Aid & Emergency', count: emergencies.length },
          { key: 'referrals' as const, label: 'Medical Referrals', count: referrals.length },
          { key: 'inventory' as const, label: 'Medicine Inventory', count: medicineInventory.length },
        ]
      : []),
    ...(access.perms.viewReports ? [{ key: 'reports' as const, label: 'Health Reports' }] : []),
    ...(access.canConfigurePermissions
      ? [{ key: 'staff' as const, label: 'Staff & Permissions', count: healthStaff.length }]
      : []),
  ];

  return (
    <div className="space-y-4">
      {/* Privacy status strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/80 dark:border-teal-800/70 text-[11px]">
        <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300 font-bold">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>
            Health Department · Confidential Records · Signed in as {access.actorName} ({access.actorRoleLabel})
          </span>
        </div>
        <span className="text-[10px] font-extrabold text-teal-700 dark:text-teal-400">
          {students.length} Existing Students Linked
        </span>
      </div>

      {/* Summary KPIs */}
      {access.canViewConfidentialRecords && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <SchoolStatCard
            label="Medical Profiles"
            value={profiles.length}
            sub={`of ${students.length} students`}
            tone="slate"
          />
          <SchoolStatCard
            label="Clinic Visits"
            value={visits.length}
            sub={`${diagnoses.length} treated`}
            tone="blue"
          />
          <SchoolStatCard
            label="Emergencies & Referrals"
            value={emergencies.length + referrals.length}
            sub={`${referrals.length} hospital referrals`}
            tone={referrals.length > 0 ? 'rose' : 'emerald'}
          />
          <SchoolStatCard
            label="Medicine Alerts"
            value={lowOrExpiredCount}
            sub={`${medicineInventory.length} items tracked`}
            tone={lowOrExpiredCount > 0 ? 'amber' : 'emerald'}
          />
        </div>
      )}

      <SchoolSubTabs tabs={visibleTabs} active={effectiveTab} onChange={setTab} />

      {!access.canViewConfidentialRecords && access.blockReason && (
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs font-semibold text-amber-800 dark:text-amber-300">
          {access.blockReason}
        </div>
      )}

      {(effectiveTab === 'profiles' ||
        effectiveTab === 'visits' ||
        effectiveTab === 'diagnoses' ||
        effectiveTab === 'medications' ||
        effectiveTab === 'emergencies' ||
        effectiveTab === 'referrals') && (
        <SchoolHealthClinicalSections
          tab={effectiveTab}
          students={students}
          profiles={profiles}
          visits={visits}
          diagnoses={diagnoses}
          medications={medications}
          emergencies={emergencies}
          referrals={referrals}
          medicineInventory={medicineInventory}
          healthStaff={healthStaff}
          access={access}
          onOpenStudentRegistration={onOpenStudentRegistration}
          onNavigateTab={setTab}
          onReload={reload}
          showToast={showToast}
        />
      )}

      {(effectiveTab === 'inventory' ||
        effectiveTab === 'reports' ||
        effectiveTab === 'staff') && (
        <SchoolHealthOperationsSections
          tab={effectiveTab}
          business={business}
          students={students}
          classes={classes}
          products={products}
          workers={workers}
          adminMembers={adminMembers}
          visits={visits}
          diagnoses={diagnoses}
          medications={medications}
          emergencies={emergencies}
          referrals={referrals}
          medicineInventory={medicineInventory}
          healthStaff={healthStaff}
          privacySettingsRecord={settingsRecords[0] || null}
          privacyConfig={privacyConfig}
          access={access}
          onReload={reload}
          showToast={showToast}
        />
      )}
    </div>
  );
};
