import React, { useMemo, useState } from 'react';
import {
  Check,
  GraduationCap,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { AdminCrudPermissions, SectorRecord } from '../../../types';
import { StorageService } from '../../../services/storage';
import { SchoolBadge, schoolInputCls, schoolPrimaryBtnCls } from '../SchoolUi';

export type HealthTab =
  | 'profiles'
  | 'visits'
  | 'diagnoses'
  | 'medications'
  | 'emergencies'
  | 'referrals'
  | 'inventory'
  | 'reports'
  | 'staff';

export type HealthRoleName =
  | 'Head Nurse'
  | 'School Nurse'
  | 'Clinical Officer / Doctor'
  | 'First Aid Attendant'
  | 'Health Administrator';

export interface HealthPermissions {
  viewMedicalProfiles: boolean;
  editMedicalProfiles: boolean;
  recordVisitsAndDiagnosis: boolean;
  administerMedication: boolean;
  manageEmergenciesAndReferrals: boolean;
  manageMedicineInventory: boolean;
  viewReports: boolean;
  managePermissions: boolean;
}

export interface HealthPrivacyConfig {
  requireExplicitAuthorizationForStaff: boolean;
  restrictOwnerUnlessAuthorized: boolean;
  hideConfidentialFromNonHealthAdmins: boolean;
}

export const DEFAULT_HEALTH_PRIVACY_CONFIG: HealthPrivacyConfig = {
  requireExplicitAuthorizationForStaff: true,
  restrictOwnerUnlessAuthorized: false,
  hideConfidentialFromNonHealthAdmins: true,
};

export const HEALTH_ROLE_PRESETS: Record<HealthRoleName, HealthPermissions> = {
  'Head Nurse': {
    viewMedicalProfiles: true,
    editMedicalProfiles: true,
    recordVisitsAndDiagnosis: true,
    administerMedication: true,
    manageEmergenciesAndReferrals: true,
    manageMedicineInventory: true,
    viewReports: true,
    managePermissions: false,
  },
  'School Nurse': {
    viewMedicalProfiles: true,
    editMedicalProfiles: true,
    recordVisitsAndDiagnosis: true,
    administerMedication: true,
    manageEmergenciesAndReferrals: true,
    manageMedicineInventory: true,
    viewReports: true,
    managePermissions: false,
  },
  'Clinical Officer / Doctor': {
    viewMedicalProfiles: true,
    editMedicalProfiles: true,
    recordVisitsAndDiagnosis: true,
    administerMedication: true,
    manageEmergenciesAndReferrals: true,
    manageMedicineInventory: false,
    viewReports: true,
    managePermissions: false,
  },
  'First Aid Attendant': {
    viewMedicalProfiles: true,
    editMedicalProfiles: false,
    recordVisitsAndDiagnosis: false,
    administerMedication: false,
    manageEmergenciesAndReferrals: true,
    manageMedicineInventory: false,
    viewReports: false,
    managePermissions: false,
  },
  'Health Administrator': {
    viewMedicalProfiles: true,
    editMedicalProfiles: true,
    recordVisitsAndDiagnosis: true,
    administerMedication: true,
    manageEmergenciesAndReferrals: true,
    manageMedicineInventory: true,
    viewReports: true,
    managePermissions: true,
  },
};

export const HEALTH_PERMISSION_LABELS: {
  key: keyof HealthPermissions;
  label: string;
  desc: string;
}[] = [
  {
    key: 'viewMedicalProfiles',
    label: 'View Confidential Medical Profiles',
    desc: 'Read student medical history, allergies, conditions, and clinic history',
  },
  {
    key: 'editMedicalProfiles',
    label: 'Edit Medical Profiles',
    desc: 'Update allergies, blood group, chronic conditions, and emergency contacts',
  },
  {
    key: 'recordVisitsAndDiagnosis',
    label: 'Clinic Visits & Diagnosis',
    desc: 'Record clinic visits, symptoms, nurse assessments, and treatments',
  },
  {
    key: 'administerMedication',
    label: 'Administer Medication',
    desc: 'Record doses administered and dispense medicines from clinic stock',
  },
  {
    key: 'manageEmergenciesAndReferrals',
    label: 'First Aid & Referrals',
    desc: 'Document accidents/emergencies, parent notices, and hospital referrals',
  },
  {
    key: 'manageMedicineInventory',
    label: 'Medicine & Supplies Stock',
    desc: 'Add, restock, adjust, and track expiry for clinic medicines',
  },
  {
    key: 'viewReports',
    label: 'View & Export Health Reports',
    desc: 'Generate, print, and download clinic analytics and PDF reports',
  },
  {
    key: 'managePermissions',
    label: 'Configure Health Staff & Privacy',
    desc: 'Assign nurses, health roles, and medical access permissions',
  },
];

export const FULL_HEALTH_PERMS: HealthPermissions = {
  viewMedicalProfiles: true,
  editMedicalProfiles: true,
  recordVisitsAndDiagnosis: true,
  administerMedication: true,
  manageEmergenciesAndReferrals: true,
  manageMedicineInventory: true,
  viewReports: true,
  managePermissions: true,
};

export const NO_HEALTH_PERMS: HealthPermissions = {
  viewMedicalProfiles: false,
  editMedicalProfiles: false,
  recordVisitsAndDiagnosis: false,
  administerMedication: false,
  manageEmergenciesAndReferrals: false,
  manageMedicineInventory: false,
  viewReports: false,
  managePermissions: false,
};

export interface ResolvedHealthAccess {
  isOwner: boolean;
  isAuthorizedHealthPersonnel: boolean;
  canAccessDepartment: boolean;
  canViewConfidentialRecords: boolean;
  canConfigurePermissions: boolean;
  actorName: string;
  actorRoleLabel: string;
  healthProfile?: SectorRecord;
  perms: HealthPermissions;
  blockReason?: string;
}

export function resolveHealthPrivacyConfig(settingsRecords: SectorRecord[]): HealthPrivacyConfig {
  const rec = settingsRecords[0];
  if (!rec?.schoolMeta) return DEFAULT_HEALTH_PRIVACY_CONFIG;
  return {
    requireExplicitAuthorizationForStaff:
      rec.schoolMeta.requireExplicitAuthorizationForStaff !== false,
    restrictOwnerUnlessAuthorized: Boolean(rec.schoolMeta.restrictOwnerUnlessAuthorized),
    hideConfidentialFromNonHealthAdmins:
      rec.schoolMeta.hideConfidentialFromNonHealthAdmins !== false,
  };
}

export function resolveActiveHealthAccess(
  healthStaffRecords: SectorRecord[],
  privacyConfig: HealthPrivacyConfig,
  adminPerms: AdminCrudPermissions
): ResolvedHealthAccess {
  const adminAccess = StorageService.getActiveAdminAccess();
  const authUser = StorageService.getAuthUser();
  const userEmail = String(authUser?.email || '').trim().toLowerCase();
  const workerId = String(authUser?.workerId || '').trim();
  const adminMemberId = String(authUser?.adminMember?.id || adminAccess.adminMember?.id || '').trim();
  const actorName = authUser?.name || adminAccess.adminMember?.name || 'School Staff';

  const activeProfiles = healthStaffRecords.filter((r) => r.status !== 'Suspended');
  const matchedProfile = activeProfiles.find((p) => {
    const pEmail = String(p.schoolMeta?.email || '').trim().toLowerCase();
    const pWorkerId = String(p.schoolMeta?.workerId || '').trim();
    const pAdminId = String(p.schoolMeta?.adminMemberId || '').trim();
    if (workerId && pWorkerId && workerId === pWorkerId) return true;
    if (adminMemberId && pAdminId && adminMemberId === pAdminId) return true;
    if (userEmail && pEmail && userEmail === pEmail) return true;
    return false;
  });

  if (matchedProfile) {
    const rawPerms: Partial<HealthPermissions> = matchedProfile.schoolMeta?.permissions || {};
    const rolePreset =
      HEALTH_ROLE_PRESETS[matchedProfile.category as HealthRoleName] ||
      HEALTH_ROLE_PRESETS['School Nurse'];
    const perms: HealthPermissions = {
      viewMedicalProfiles: Boolean(rawPerms.viewMedicalProfiles ?? rolePreset.viewMedicalProfiles) && adminPerms.view,
      editMedicalProfiles: Boolean(rawPerms.editMedicalProfiles ?? rolePreset.editMedicalProfiles) && (adminPerms.edit || adminPerms.add),
      recordVisitsAndDiagnosis: Boolean(rawPerms.recordVisitsAndDiagnosis ?? rolePreset.recordVisitsAndDiagnosis) && (adminPerms.add || adminPerms.edit),
      administerMedication: Boolean(rawPerms.administerMedication ?? rolePreset.administerMedication) && (adminPerms.add || adminPerms.edit),
      manageEmergenciesAndReferrals: Boolean(rawPerms.manageEmergenciesAndReferrals ?? rolePreset.manageEmergenciesAndReferrals) && (adminPerms.add || adminPerms.edit),
      manageMedicineInventory: Boolean(rawPerms.manageMedicineInventory ?? rolePreset.manageMedicineInventory) && (adminPerms.add || adminPerms.edit),
      viewReports: Boolean(rawPerms.viewReports ?? rolePreset.viewReports) && adminPerms.view,
      managePermissions: Boolean(rawPerms.managePermissions ?? rolePreset.managePermissions) || adminAccess.isOwner,
    };
    return {
      isOwner: adminAccess.isOwner,
      isAuthorizedHealthPersonnel: true,
      canAccessDepartment: true,
      canViewConfidentialRecords: perms.viewMedicalProfiles,
      canConfigurePermissions: perms.managePermissions || adminAccess.isOwner,
      actorName: matchedProfile.title || actorName,
      actorRoleLabel: matchedProfile.category || 'Health Personnel',
      healthProfile: matchedProfile,
      perms,
    };
  }

  // Owner always retains Admin control for Health Department configuration;
  // clinical records follow restrictOwnerUnlessAuthorized setting.
  if (adminAccess.isOwner) {
    const restrictedClinical = privacyConfig.restrictOwnerUnlessAuthorized;
    const perms: HealthPermissions = restrictedClinical
      ? { ...NO_HEALTH_PERMS, managePermissions: true }
      : { ...FULL_HEALTH_PERMS };
    return {
      isOwner: true,
      isAuthorizedHealthPersonnel: !restrictedClinical,
      canAccessDepartment: true,
      canViewConfidentialRecords: !restrictedClinical,
      canConfigurePermissions: true,
      actorName: actorName || 'School Administrator',
      actorRoleLabel: 'School Owner / Administrator',
      perms,
      blockReason: restrictedClinical
        ? 'Strict Nurse-Only Confidentiality is enabled. Add yourself as an authorized Health Personnel profile in Staff & Permissions to view clinical student files.'
        : undefined,
    };
  }

  // Non-owner session without an explicit Health Staff profile:
  // Check if they have a clinical role title AND strict explicit auth is disabled
  const roleTitle = String(
    adminAccess.adminRole?.name || authUser?.adminRole?.name || ''
  ).toLowerCase();
  const isClinicalRoleName =
    roleTitle.includes('nurse') ||
    roleTitle.includes('health') ||
    roleTitle.includes('medical') ||
    roleTitle.includes('doctor') ||
    roleTitle.includes('clinic') ||
    roleTitle.includes('sanatorium');

  if (!privacyConfig.requireExplicitAuthorizationForStaff && isClinicalRoleName && adminPerms.view) {
    return {
      isOwner: false,
      isAuthorizedHealthPersonnel: true,
      canAccessDepartment: true,
      canViewConfidentialRecords: true,
      canConfigurePermissions: false,
      actorName,
      actorRoleLabel: adminAccess.adminRole?.name || 'Health Staff',
      perms: {
        viewMedicalProfiles: adminPerms.view,
        editMedicalProfiles: adminPerms.edit,
        recordVisitsAndDiagnosis: adminPerms.add || adminPerms.edit,
        administerMedication: adminPerms.add || adminPerms.edit,
        manageEmergenciesAndReferrals: adminPerms.add || adminPerms.edit,
        manageMedicineInventory: adminPerms.add || adminPerms.edit,
        viewReports: adminPerms.view,
        managePermissions: false,
      },
    };
  }

  return {
    isOwner: false,
    isAuthorizedHealthPersonnel: false,
    canAccessDepartment: false,
    canViewConfidentialRecords: false,
    canConfigurePermissions: false,
    actorName,
    actorRoleLabel: adminAccess.adminRole?.name || 'Non-Health Staff',
    perms: { ...NO_HEALTH_PERMS },
    blockReason:
      'Confidential student medical records are restricted strictly to authorized School Nurses and Health Personnel. Ask a School Administrator to authorize your profile in Health Department → Staff & Permissions.',
  };
}

interface StudentSearchPickerProps {
  students: SectorRecord[];
  selectedStudentId: string;
  onSelect: (student: SectorRecord | null) => void;
  onOpenStudentRegistration?: () => void;
  label?: string;
  compact?: boolean;
}

export const StudentSearchPicker: React.FC<StudentSearchPickerProps> = ({
  students,
  selectedStudentId,
  onSelect,
  onOpenStudentRegistration,
  label = 'Select Registered Student (Existing Briivu Student Database)',
  compact = false,
}) => {
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) || null,
    [students, selectedStudentId]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return students.slice(0, 40);
    return students
      .filter((s) => {
        const name = (s.title || '').toLowerCase();
        const adm = (s.codeOrRef || '').toLowerCase();
        const cls = (s.subtitle || '').toLowerCase();
        const parent = (s.partyName || '').toLowerCase();
        return name.includes(q) || adm.includes(q) || cls.includes(q) || parent.includes(q);
      })
      .slice(0, 50);
  }, [students, query]);

  return (
    <div className="space-y-2">
      {label && (
        <label className="block text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
          {label}
        </label>
      )}

      {selectedStudent && !dropdownOpen ? (
        <div className="p-3 rounded-2xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/80 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  {selectedStudent.title}
                </span>
                {selectedStudent.codeOrRef && (
                  <SchoolBadge label={selectedStudent.codeOrRef} tone="indigo" />
                )}
                {selectedStudent.subtitle && (
                  <SchoolBadge label={selectedStudent.subtitle} tone="emerald" />
                )}
              </div>
              {!compact && (
                <p className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  {selectedStudent.category && <span>Program: {selectedStudent.category}</span>}
                  {selectedStudent.partyName && <span>Guardian: {selectedStudent.partyName}</span>}
                  {selectedStudent.partyPhone && (
                    <span className="inline-flex items-center gap-0.5 font-bold">
                      <Phone className="w-3 h-3" />
                      {selectedStudent.partyPhone}
                    </span>
                  )}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                setDropdownOpen(true);
                setQuery('');
              }}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-extrabold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
            >
              Change
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search student by name, admission no, or class..."
              className={`${schoolInputCls} pl-9 pr-8`}
            />
            {(query || selectedStudent) && (
              <button
                type="button"
                onClick={() => {
                  if (query) {
                    setQuery('');
                  } else {
                    setDropdownOpen(false);
                  }
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {students.length === 0 ? (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 space-y-2">
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                No students are registered yet in the main Student Profiles database. Register students first before adding medical records.
              </p>
              {onOpenStudentRegistration && (
                <button
                  type="button"
                  onClick={onOpenStudentRegistration}
                  className={schoolPrimaryBtnCls}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Go to Student Registration</span>
                </button>
              )}
            </div>
          ) : matches.length === 0 ? (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                No registered student matched "{query}". To prevent duplicate student accounts, register new students in the main Student Registration section first.
              </p>
              {onOpenStudentRegistration && (
                <button
                  type="button"
                  onClick={onOpenStudentRegistration}
                  className={schoolPrimaryBtnCls}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Go to Student Registration</span>
                </button>
              )}
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
              {matches.map((s) => {
                const isSelected = s.id === selectedStudentId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      onSelect(s);
                      setDropdownOpen(false);
                      setQuery('');
                    }}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 transition cursor-pointer ${
                      isSelected ? 'bg-emerald-50/80 dark:bg-emerald-950/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-[#0E6A33] shrink-0" />
                        <span>{s.title}</span>
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {[s.codeOrRef, s.subtitle, s.partyName ? `Guardian: ${s.partyName}` : '']
                          .filter(Boolean)
                          .join(' · ') || 'Registered Student'}
                      </p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-[#0E6A33] shrink-0" />}
                  </button>
                );
              })}
              {onOpenStudentRegistration && (
                <div className="p-2 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                  <span className="text-[10.5px] text-slate-500">Student missing from list?</span>
                  <button
                    type="button"
                    onClick={onOpenStudentRegistration}
                    className="text-[10.5px] font-extrabold text-[#0E6A33] dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>Register Student</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
