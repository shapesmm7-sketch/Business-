import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  Edit3,
  FileHeart,
  FileText,
  Hospital,
  Pill,
  Plus,
  Search,
  Siren,
  Stethoscope,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { SectorRecord } from '../../../types';
import { ConfirmActionModal } from '../../ConfirmActionModal';
import {
  SCHOOL_SECTION_KEYS,
  deleteSchoolRecord,
  makeSchoolRecordId,
  nowTimeHHMM,
  saveSchoolRecord,
  todayIsoDate,
} from '../schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from '../SchoolUi';
import {
  HealthTab,
  ResolvedHealthAccess,
  StudentSearchPicker,
} from './healthTypes';

export interface HealthClinicalProps {
  tab: Extract<
    HealthTab,
    'profiles' | 'visits' | 'diagnoses' | 'medications' | 'emergencies' | 'referrals'
  >;
  students: SectorRecord[];
  profiles: SectorRecord[];
  visits: SectorRecord[];
  diagnoses: SectorRecord[];
  medications: SectorRecord[];
  emergencies: SectorRecord[];
  referrals: SectorRecord[];
  medicineInventory: SectorRecord[];
  healthStaff: SectorRecord[];
  access: ResolvedHealthAccess;
  onOpenStudentRegistration?: () => void;
  onNavigateTab: (tab: HealthTab) => void;
  onReload: () => void;
  showToast: (msg: string) => void;
}

const COMMON_SYMPTOMS = [
  'Fever',
  'Headache',
  'Stomach Ache',
  'Cough / Flu',
  'Malaria Symptoms',
  'Asthma / Breathing',
  'Dizziness',
  'Injury / Wound',
  'Allergic Reaction',
  'Eye / Ear Pain',
];

const BLOOD_GROUPS = ['Unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const SchoolHealthClinicalSections: React.FC<HealthClinicalProps> = ({
  tab,
  students,
  profiles,
  visits,
  diagnoses,
  medications,
  emergencies,
  referrals,
  medicineInventory,
  healthStaff,
  access,
  onOpenStudentRegistration,
  onNavigateTab,
  onReload,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [selectedProfileStudentId, setSelectedProfileStudentId] = useState<string>('');
  const [historyStudentId, setHistoryStudentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const studentById = useMemo(() => {
    const m = new Map<string, SectorRecord>();
    for (const s of students) m.set(s.id, s);
    return m;
  }, [students]);

  const nurseChoices = useMemo(() => {
    const names = new Set<string>();
    if (access.actorName) names.add(access.actorName);
    for (const st of healthStaff) {
      if (st.status !== 'Suspended' && st.title) names.add(st.title);
    }
    return Array.from(names);
  }, [access.actorName, healthStaff]);

  // 1. MEDICAL PROFILE FORM MODAL
  const [profOpen, setProfOpen] = useState(false);
  const [profStudentId, setProfStudentId] = useState('');
  const [profBlood, setProfBlood] = useState('Unknown');
  const [profGenotype, setProfGenotype] = useState('');
  const [profAllergies, setProfAllergies] = useState('');
  const [profConditions, setProfConditions] = useState('');
  const [profHistory, setProfHistory] = useState('');
  const [profEmergName, setProfEmergName] = useState('');
  const [profEmergPhone, setProfEmergPhone] = useState('');
  const [profImmunizations, setProfImmunizations] = useState('');

  // 2. CLINIC VISIT MODAL
  const [visitOpen, setVisitOpen] = useState(false);
  const [editVisit, setEditVisit] = useState<SectorRecord | null>(null);
  const [vStudentId, setVStudentId] = useState('');
  const [vDate, setVDate] = useState(todayIsoDate());
  const [vTime, setVTime] = useState(nowTimeHHMM());
  const [vComplaint, setVComplaint] = useState('');
  const [vSymptoms, setVSymptoms] = useState('');
  const [vTemp, setVTemp] = useState('');
  const [vObs, setVObs] = useState('');
  const [vNurse, setVNurse] = useState(access.actorName);
  const [vStatus, setVStatus] = useState('Under Observation');

  // 3. DIAGNOSIS & TREATMENT MODAL
  const [diagOpen, setDiagOpen] = useState(false);
  const [editDiag, setEditDiag] = useState<SectorRecord | null>(null);
  const [dStudentId, setDStudentId] = useState('');
  const [dVisitId, setDVisitId] = useState('');
  const [dAssessment, setDAssessment] = useState('');
  const [dTreatment, setDTreatment] = useState('');
  const [dFollowUp, setDFollowUp] = useState('');
  const [dReviewDate, setDReviewDate] = useState('');
  const [dDate, setDDate] = useState(todayIsoDate());
  const [dNurse, setDNurse] = useState(access.actorName);

  // 4. MEDICATION ADMIN MODAL
  const [medOpen, setMedOpen] = useState(false);
  const [mStudentId, setMStudentId] = useState('');
  const [mVisitId, setMVisitId] = useState('');
  const [mInvId, setMInvId] = useState('');
  const [mMedName, setMMedName] = useState('');
  const [mDosage, setMDosage] = useState('');
  const [mQtyUsed, setMQtyUsed] = useState('1');
  const [mDate, setMDate] = useState(todayIsoDate());
  const [mTime, setMTime] = useState(nowTimeHHMM());
  const [mNurse, setMNurse] = useState(access.actorName);
  const [mNotes, setMNotes] = useState('');

  // 5. FIRST AID & EMERGENCY MODAL
  const [emgOpen, setEmgOpen] = useState(false);
  const [eStudentId, setEStudentId] = useState('');
  const [eDate, setEDate] = useState(todayIsoDate());
  const [eTime, setETime] = useState(nowTimeHHMM());
  const [eLocation, setELocation] = useState('');
  const [eSeverity, setESeverity] = useState<'Minor' | 'Moderate' | 'Emergency'>('Moderate');
  const [eIncident, setEIncident] = useState('');
  const [eFirstAid, setEFirstAid] = useState('');
  const [eParentNotified, setEParentNotified] = useState(true);
  const [eNotifyDetails, setENotifyDetails] = useState('');
  const [eNurse, setENurse] = useState(access.actorName);

  // 6. MEDICAL REFERRAL MODAL
  const [refOpen, setRefOpen] = useState(false);
  const [editRef, setEditRef] = useState<SectorRecord | null>(null);
  const [rStudentId, setRStudentId] = useState('');
  const [rVisitId, setRVisitId] = useState('');
  const [rFacility, setRFacility] = useState('');
  const [rFacilityPhone, setRFacilityPhone] = useState('');
  const [rReason, setRReason] = useState('');
  const [rAccompaniedBy, setRAccompaniedBy] = useState('');
  const [rDate, setRDate] = useState(todayIsoDate());
  const [rStatus, setRStatus] = useState('Pending Follow-up');
  const [rFollowUpNotes, setRFollowUpNotes] = useState('');

  const openMedicalProfileForm = (studentId?: string) => {
    const sid = studentId || selectedProfileStudentId || students[0]?.id || '';
    const stu = studentById.get(sid);
    const existing = profiles.find((p) => p.schoolMeta?.studentId === sid);
    setProfStudentId(sid);
    setProfBlood(String(existing?.schoolMeta?.bloodGroup || 'Unknown'));
    setProfGenotype(String(existing?.schoolMeta?.genotype || ''));
    setProfAllergies(String(existing?.schoolMeta?.allergies || ''));
    setProfConditions(String(existing?.schoolMeta?.conditions || ''));
    setProfHistory(String(existing?.schoolMeta?.medicalHistory || ''));
    setProfEmergName(String(existing?.partyName || stu?.partyName || ''));
    setProfEmergPhone(String(existing?.partyPhone || stu?.partyPhone || ''));
    setProfImmunizations(String(existing?.schoolMeta?.immunizations || ''));
    setProfOpen(true);
  };

  const handleSaveMedicalProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(profStudentId);
    if (!stu) {
      showToast('Select a registered student first.');
      return;
    }
    const existing = profiles.find((p) => p.schoolMeta?.studentId === stu.id);
    saveSchoolRecord(
      {
        id: existing?.id || makeSchoolRecordId('hlprof'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_PROFILES,
        title: stu.title,
        subtitle: stu.subtitle || 'Student',
        codeOrRef: stu.codeOrRef || undefined,
        category: profAllergies.trim() ? 'Allergy Alert' : 'Medical Profile',
        partyName: profEmergName.trim() || stu.partyName || undefined,
        partyPhone: profEmergPhone.trim() || stu.partyPhone || undefined,
        status: profConditions.trim() ? 'Special Care' : 'Active',
        notes: profHistory.trim() || undefined,
        schoolMeta: {
          ...(existing?.schoolMeta || {}),
          studentId: stu.id,
          bloodGroup: profBlood,
          genotype: profGenotype.trim() || undefined,
          allergies: profAllergies.trim() || undefined,
          conditions: profConditions.trim() || undefined,
          medicalHistory: profHistory.trim() || undefined,
          immunizations: profImmunizations.trim() || undefined,
          updatedBy: access.actorName,
        },
        createdAt: existing?.createdAt,
      },
      {
        module: 'Health Department',
        action: existing ? 'edited' : 'added',
        summary: `${existing ? 'Updated' : 'Created'} medical profile for ${stu.title}`,
      }
    );
    setProfOpen(false);
    setSelectedProfileStudentId(stu.id);
    showToast(`Medical profile saved for ${stu.title}.`);
    onReload();
  };

  const openVisitForm = (presetStudentId?: string, existing?: SectorRecord) => {
    setEditVisit(existing || null);
    setVStudentId(existing?.schoolMeta?.studentId || presetStudentId || students[0]?.id || '');
    setVDate(existing?.date || todayIsoDate());
    setVTime(String(existing?.schoolMeta?.time || nowTimeHHMM()));
    setVComplaint(existing?.title || '');
    setVSymptoms(String(existing?.schoolMeta?.symptoms || ''));
    setVTemp(String(existing?.schoolMeta?.temperature || ''));
    setVObs(existing?.notes || '');
    setVNurse(String(existing?.schoolMeta?.nurseName || access.actorName));
    setVStatus(existing?.status || 'Under Observation');
    setVisitOpen(true);
  };

  const handleSaveVisit = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(vStudentId);
    if (!stu) {
      showToast('Select a registered student.');
      return;
    }
    if (!vComplaint.trim()) {
      showToast('Enter chief complaint or reason for visit.');
      return;
    }
    saveSchoolRecord(
      {
        id: editVisit?.id || makeSchoolRecordId('hlvis'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_VISITS,
        title: vComplaint.trim(),
        subtitle: `${stu.title}${stu.subtitle ? ` · ${stu.subtitle}` : ''}`,
        codeOrRef: stu.codeOrRef || undefined,
        category: stu.subtitle || 'Student',
        partyName: stu.title,
        partyPhone: stu.partyPhone || undefined,
        date: vDate,
        status: vStatus,
        notes: vObs.trim() || undefined,
        schoolMeta: {
          ...(editVisit?.schoolMeta || {}),
          studentId: stu.id,
          time: vTime,
          symptoms: vSymptoms.trim() || undefined,
          temperature: vTemp.trim() || undefined,
          nurseName: vNurse.trim() || access.actorName,
        },
        createdAt: editVisit?.createdAt,
      },
      {
        module: 'Health Department',
        action: editVisit ? 'edited' : 'added',
        summary: `Clinic visit for ${stu.title}: ${vComplaint.trim()}`,
      }
    );
    setVisitOpen(false);
    showToast(editVisit ? 'Clinic visit updated.' : 'Clinic visit recorded.');
    onReload();
  };

  const openDiagnosisForm = (presetStudentId?: string, presetVisitId?: string, existing?: SectorRecord) => {
    setEditDiag(existing || null);
    const sid = existing?.schoolMeta?.studentId || presetStudentId || students[0]?.id || '';
    setDStudentId(sid);
    setDVisitId(String(existing?.schoolMeta?.visitId || presetVisitId || ''));
    setDAssessment(existing?.title || '');
    setDTreatment(String(existing?.schoolMeta?.treatment || ''));
    setDFollowUp(existing?.notes || '');
    setDReviewDate(existing?.dueOrExpiryDate || '');
    setDDate(existing?.date || todayIsoDate());
    setDNurse(String(existing?.schoolMeta?.nurseName || access.actorName));
    setDiagOpen(true);
  };

  const handleSaveDiagnosis = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(dStudentId);
    if (!stu) {
      showToast('Select a registered student.');
      return;
    }
    if (!dAssessment.trim() || !dTreatment.trim()) {
      showToast('Enter diagnosis/assessment and treatment provided.');
      return;
    }
    const linkedVisit = visits.find((v) => v.id === dVisitId);
    saveSchoolRecord(
      {
        id: editDiag?.id || makeSchoolRecordId('hldiag'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_DIAGNOSES,
        title: dAssessment.trim(),
        subtitle: `${stu.title}${stu.subtitle ? ` · ${stu.subtitle}` : ''}`,
        codeOrRef: stu.codeOrRef || undefined,
        category: stu.subtitle || 'Student',
        partyName: stu.title,
        date: dDate,
        dueOrExpiryDate: dReviewDate || undefined,
        status: dReviewDate ? 'Follow-up Scheduled' : 'Treated',
        notes: dFollowUp.trim() || undefined,
        schoolMeta: {
          ...(editDiag?.schoolMeta || {}),
          studentId: stu.id,
          visitId: linkedVisit?.id || undefined,
          visitTitle: linkedVisit?.title || undefined,
          treatment: dTreatment.trim(),
          nurseName: dNurse.trim() || access.actorName,
        },
        createdAt: editDiag?.createdAt,
      },
      {
        module: 'Health Department',
        action: editDiag ? 'edited' : 'added',
        summary: `Diagnosis & treatment for ${stu.title}: ${dAssessment.trim()}`,
      }
    );
    if (linkedVisit && linkedVisit.status === 'Under Observation') {
      saveSchoolRecord({ ...linkedVisit, status: 'Treated' });
    }
    setDiagOpen(false);
    showToast('Diagnosis & treatment saved.');
    onReload();
  };

  const openMedicationForm = (presetStudentId?: string, presetVisitId?: string) => {
    setMStudentId(presetStudentId || students[0]?.id || '');
    setMVisitId(presetVisitId || '');
    setMInvId('');
    setMMedName('');
    setMDosage('');
    setMQtyUsed('1');
    setMDate(todayIsoDate());
    setMTime(nowTimeHHMM());
    setMNurse(access.actorName);
    setMNotes('');
    setMedOpen(true);
  };

  const handleSaveMedication = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(mStudentId);
    if (!stu) {
      showToast('Select a registered student.');
      return;
    }
    if (!mMedName.trim() || !mDosage.trim()) {
      showToast('Enter medicine name and dosage.');
      return;
    }
    const qtyUsed = Math.max(0, Number(mQtyUsed) || 0);
    const invItem = medicineInventory.find((i) => i.id === mInvId);
    if (invItem && qtyUsed > 0) {
      const curr = Math.max(0, Number(invItem.quantity) || 0);
      if (qtyUsed > curr) {
        showToast(`Only ${curr} ${invItem.unit || 'units'} of ${invItem.title} in clinic stock.`);
        return;
      }
      const nextQty = Math.max(0, curr - qtyUsed);
      const min = Number(invItem.schoolMeta?.reorderLevel) || 0;
      saveSchoolRecord({
        ...invItem,
        quantity: nextQty,
        status: nextQty === 0 ? 'Out of Stock' : min > 0 && nextQty <= min ? 'Low Stock' : 'In Stock',
      });
    }

    const linkedVisit = visits.find((v) => v.id === mVisitId);
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('hlmed'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_MEDICATIONS,
        title: `${mMedName.trim()} (${mDosage.trim()})`,
        subtitle: `${stu.title}${stu.subtitle ? ` · ${stu.subtitle}` : ''}`,
        codeOrRef: stu.codeOrRef || undefined,
        category: stu.subtitle || 'Student',
        partyName: stu.title,
        quantity: qtyUsed || 1,
        unit: invItem?.unit || 'dose',
        date: mDate,
        status: 'Administered',
        notes: mNotes.trim() || undefined,
        schoolMeta: {
          studentId: stu.id,
          visitId: linkedVisit?.id || undefined,
          medicineItemId: invItem?.id || undefined,
          medicineName: mMedName.trim(),
          dosage: mDosage.trim(),
          time: mTime,
          nurseName: mNurse.trim() || access.actorName,
        },
      },
      {
        module: 'Health Department',
        action: 'added',
        summary: `Administered ${mMedName.trim()} (${mDosage.trim()}) to ${stu.title}`,
      }
    );
    setMedOpen(false);
    showToast(`Medication recorded for ${stu.title}.`);
    onReload();
  };

  const openEmergencyForm = (presetStudentId?: string) => {
    const sid = presetStudentId || students[0]?.id || '';
    const stu = studentById.get(sid);
    setEStudentId(sid);
    setEDate(todayIsoDate());
    setETime(nowTimeHHMM());
    setELocation('');
    setESeverity('Moderate');
    setEIncident('');
    setEFirstAid('');
    setEParentNotified(true);
    setENotifyDetails(stu?.partyPhone ? `Called guardian at ${stu.partyPhone}` : '');
    setENurse(access.actorName);
    setEmgOpen(true);
  };

  const handleSaveEmergency = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(eStudentId);
    if (!stu) {
      showToast('Select a registered student.');
      return;
    }
    if (!eIncident.trim() || !eFirstAid.trim()) {
      showToast('Describe the incident and first aid provided.');
      return;
    }
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('hlemerg'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_EMERGENCIES,
        title: eIncident.trim(),
        subtitle: `${stu.title}${stu.subtitle ? ` · ${stu.subtitle}` : ''}`,
        codeOrRef: stu.codeOrRef || undefined,
        category: eSeverity,
        partyName: stu.title,
        partyPhone: stu.partyPhone || undefined,
        date: eDate,
        status: eParentNotified ? 'Parent Notified' : 'Notification Pending',
        notes: eFirstAid.trim(),
        schoolMeta: {
          studentId: stu.id,
          time: eTime,
          location: eLocation.trim() || undefined,
          parentNotified: eParentNotified,
          notifyDetails: eNotifyDetails.trim() || undefined,
          nurseName: eNurse.trim() || access.actorName,
        },
      },
      {
        module: 'Health Department',
        action: 'added',
        summary: `First Aid (${eSeverity}) for ${stu.title}: ${eIncident.trim()}`,
      }
    );
    setEmgOpen(false);
    showToast('First aid / emergency case documented.');
    onReload();
  };

  const openReferralForm = (presetStudentId?: string, presetVisitId?: string, existing?: SectorRecord) => {
    setEditRef(existing || null);
    setRStudentId(existing?.schoolMeta?.studentId || presetStudentId || students[0]?.id || '');
    setRVisitId(String(existing?.schoolMeta?.visitId || presetVisitId || ''));
    setRFacility(existing?.title || '');
    setRFacilityPhone(existing?.partyPhone || '');
    setRReason(String(existing?.schoolMeta?.reason || ''));
    setRAccompaniedBy(String(existing?.schoolMeta?.accompaniedBy || ''));
    setRDate(existing?.date || todayIsoDate());
    setRStatus(existing?.status || 'Pending Follow-up');
    setRFollowUpNotes(existing?.notes || '');
    setRefOpen(true);
  };

  const handleSaveReferral = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = studentById.get(rStudentId);
    if (!stu) {
      showToast('Select a registered student.');
      return;
    }
    if (!rFacility.trim() || !rReason.trim()) {
      showToast('Enter referred hospital/clinic and referral reason.');
      return;
    }
    saveSchoolRecord(
      {
        id: editRef?.id || makeSchoolRecordId('hlref'),
        sectionKey: SCHOOL_SECTION_KEYS.HL_REFERRALS,
        title: rFacility.trim(),
        subtitle: `${stu.title}${stu.subtitle ? ` · ${stu.subtitle}` : ''}`,
        codeOrRef: stu.codeOrRef || undefined,
        category: stu.subtitle || 'Student',
        partyName: stu.title,
        partyPhone: rFacilityPhone.trim() || undefined,
        date: rDate,
        status: rStatus,
        notes: rFollowUpNotes.trim() || undefined,
        schoolMeta: {
          ...(editRef?.schoolMeta || {}),
          studentId: stu.id,
          visitId: rVisitId || undefined,
          reason: rReason.trim(),
          accompaniedBy: rAccompaniedBy.trim() || undefined,
          nurseName: access.actorName,
        },
        createdAt: editRef?.createdAt,
      },
      {
        module: 'Health Department',
        action: editRef ? 'edited' : 'added',
        summary: `Medical referral for ${stu.title} to ${rFacility.trim()}`,
      }
    );
    setRefOpen(false);
    showToast(editRef ? 'Referral updated.' : 'Medical referral saved.');
    onReload();
  };

  const selectedStudentObj = selectedProfileStudentId ? studentById.get(selectedProfileStudentId) || null : null;
  const selectedStudentMedicalProfile = selectedStudentObj
    ? profiles.find((p) => p.schoolMeta?.studentId === selectedStudentObj.id) || null
    : null;

  const historyStudent = historyStudentId ? studentById.get(historyStudentId) || null : null;
  const historyTimeline = useMemo(() => {
    if (!historyStudentId) return [];
    const items: { id: string; kind: string; date: string; title: string; detail: string; tone: 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose' }[] = [];
    for (const v of visits) {
      if (v.schoolMeta?.studentId === historyStudentId) {
        items.push({
          id: v.id,
          kind: 'Clinic Visit',
          date: `${v.date || ''} ${v.schoolMeta?.time || ''}`.trim(),
          title: v.title,
          detail: [v.schoolMeta?.symptoms, v.schoolMeta?.temperature ? `Temp: ${v.schoolMeta.temperature}°C` : '', v.notes, v.status].filter(Boolean).join(' · '),
          tone: 'blue',
        });
      }
    }
    for (const d of diagnoses) {
      if (d.schoolMeta?.studentId === historyStudentId) {
        items.push({
          id: d.id,
          kind: 'Diagnosis & Treatment',
          date: d.date || '',
          title: d.title,
          detail: [d.schoolMeta?.treatment ? `Tx: ${d.schoolMeta.treatment}` : '', d.notes].filter(Boolean).join(' · '),
          tone: 'indigo',
        });
      }
    }
    for (const m of medications) {
      if (m.schoolMeta?.studentId === historyStudentId) {
        items.push({
          id: m.id,
          kind: 'Medication',
          date: `${m.date || ''} ${m.schoolMeta?.time || ''}`.trim(),
          title: m.title,
          detail: [`Nurse: ${m.schoolMeta?.nurseName || '—'}`, m.notes].filter(Boolean).join(' · '),
          tone: 'emerald',
        });
      }
    }
    for (const em of emergencies) {
      if (em.schoolMeta?.studentId === historyStudentId) {
        items.push({
          id: em.id,
          kind: `First Aid (${em.category || 'Case'})`,
          date: `${em.date || ''} ${em.schoolMeta?.time || ''}`.trim(),
          title: em.title,
          detail: [em.notes, em.status].filter(Boolean).join(' · '),
          tone: 'amber',
        });
      }
    }
    for (const r of referrals) {
      if (r.schoolMeta?.studentId === historyStudentId) {
        items.push({
          id: r.id,
          kind: 'Medical Referral',
          date: r.date || '',
          title: `${r.title} · ${r.schoolMeta?.reason || ''}`,
          detail: [r.status, r.notes].filter(Boolean).join(' · '),
          tone: 'rose',
        });
      }
    }
    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [historyStudentId, visits, diagnoses, medications, emergencies, referrals]);

  const filterList = (list: SectorRecord[]) => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.subtitle || '').toLowerCase().includes(q) ||
        (r.partyName || '').toLowerCase().includes(q) ||
        (r.codeOrRef || '').toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
    );
  };

  const studentVisitsForSelect = (sid: string) =>
    visits.filter((v) => v.schoolMeta?.studentId === sid);

  return (
    <div className="space-y-4">
      {/* Search bar (for list tabs) */}
      {tab !== 'profiles' && (
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, class, symptoms, medicine, hospital..."
              className={`${schoolInputCls} pl-9`}
            />
          </div>
          {tab === 'visits' && access.perms.recordVisitsAndDiagnosis && (
            <button type="button" onClick={() => openVisitForm()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Record Clinic Visit</span>
            </button>
          )}
          {tab === 'diagnoses' && access.perms.recordVisitsAndDiagnosis && (
            <button type="button" onClick={() => openDiagnosisForm()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add Diagnosis &amp; Treatment</span>
            </button>
          )}
          {tab === 'medications' && access.perms.administerMedication && (
            <button type="button" onClick={() => openMedicationForm()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Log Medication</span>
            </button>
          )}
          {tab === 'emergencies' && access.perms.manageEmergenciesAndReferrals && (
            <button type="button" onClick={() => openEmergencyForm()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Log First Aid / Emergency</span>
            </button>
          )}
          {tab === 'referrals' && access.perms.manageEmergenciesAndReferrals && (
            <button type="button" onClick={() => openReferralForm()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Add Medical Referral</span>
            </button>
          )}
        </div>
      )}

      {/* 1. STUDENT MEDICAL PROFILES */}
      {tab === 'profiles' && (
        <div className="space-y-4">
          <div className={schoolCardCls}>
            <StudentSearchPicker
              students={students}
              selectedStudentId={selectedProfileStudentId}
              onSelect={(s) => setSelectedProfileStudentId(s?.id || '')}
              onOpenStudentRegistration={onOpenStudentRegistration}
            />

            {selectedStudentObj && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SchoolBadge
                      label={`Blood: ${selectedStudentMedicalProfile?.schoolMeta?.bloodGroup || 'Not Set'}`}
                      tone="rose"
                    />
                    {selectedStudentMedicalProfile?.schoolMeta?.genotype && (
                      <SchoolBadge label={`Genotype: ${selectedStudentMedicalProfile.schoolMeta.genotype}`} tone="indigo" />
                    )}
                    {selectedStudentMedicalProfile?.schoolMeta?.allergies ? (
                      <SchoolBadge label={`Allergy: ${selectedStudentMedicalProfile.schoolMeta.allergies}`} tone="amber" />
                    ) : (
                      <SchoolBadge label="No Allergies Recorded" tone="emerald" />
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHistoryStudentId(selectedStudentObj.id)}
                      className={schoolSecondaryBtnCls}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Full History</span>
                    </button>
                    {access.perms.editMedicalProfiles && (
                      <button
                        type="button"
                        onClick={() => openMedicalProfileForm(selectedStudentObj.id)}
                        className={schoolPrimaryBtnCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{selectedStudentMedicalProfile ? 'Edit Medical Profile' : 'Setup Medical Profile'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {selectedStudentMedicalProfile && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Existing Conditions</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                        {selectedStudentMedicalProfile.schoolMeta?.conditions || 'None recorded'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Emergency Contact</span>
                      <p className="font-bold text-slate-800 dark:text-slate-200 mt-0.5">
                        {[selectedStudentMedicalProfile.partyName, selectedStudentMedicalProfile.partyPhone]
                          .filter(Boolean)
                          .join(' · ') || 'From student guardian record'}
                      </p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 sm:col-span-2">
                      <span className="text-[10px] font-bold uppercase text-slate-400">Medical History &amp; Immunizations</span>
                      <p className="font-semibold text-slate-700 dark:text-slate-300 mt-0.5">
                        {[selectedStudentMedicalProfile.notes, selectedStudentMedicalProfile.schoolMeta?.immunizations]
                          .filter(Boolean)
                          .join(' · ') || 'No past medical history notes'}
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {access.perms.recordVisitsAndDiagnosis && (
                    <button
                      type="button"
                      onClick={() => openVisitForm(selectedStudentObj.id)}
                      className={schoolSecondaryBtnCls}
                    >
                      <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
                      <span>+ Clinic Visit</span>
                    </button>
                  )}
                  {access.perms.administerMedication && (
                    <button
                      type="button"
                      onClick={() => openMedicationForm(selectedStudentObj.id)}
                      className={schoolSecondaryBtnCls}
                    >
                      <Pill className="w-3.5 h-3.5 text-indigo-600" />
                      <span>+ Medication</span>
                    </button>
                  )}
                  {access.perms.manageEmergenciesAndReferrals && (
                    <button
                      type="button"
                      onClick={() => openEmergencyForm(selectedStudentObj.id)}
                      className={schoolSecondaryBtnCls}
                    >
                      <Siren className="w-3.5 h-3.5 text-rose-600" />
                      <span>+ First Aid</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 px-1">
              Registered Student Medical Profiles ({profiles.length})
            </h4>
            {profiles.length === 0 ? (
              <SchoolEmptyState
                icon={FileHeart}
                title="No Student Medical Profiles Created Yet"
                description="Select a registered student above to record blood group, allergies, chronic conditions, and emergency contacts linked directly to their Student Profile."
                actionLabel={
                  students.length === 0 && onOpenStudentRegistration
                    ? 'Go to Student Registration'
                    : access.perms.editMedicalProfiles && students.length > 0
                    ? 'Create First Medical Profile'
                    : undefined
                }
                onAction={() =>
                  students.length === 0 && onOpenStudentRegistration
                    ? onOpenStudentRegistration()
                    : openMedicalProfileForm()
                }
              />
            ) : (
              profiles.map((p) => {
                const sid = String(p.schoolMeta?.studentId || '');
                const stu = studentById.get(sid);
                const allergies = p.schoolMeta?.allergies;
                return (
                  <div key={p.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h5 className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {stu?.title || p.title}
                        </h5>
                        <SchoolBadge label={stu?.subtitle || p.subtitle || 'Student'} tone="slate" />
                        {p.schoolMeta?.bloodGroup && p.schoolMeta.bloodGroup !== 'Unknown' && (
                          <SchoolBadge label={p.schoolMeta.bloodGroup} tone="rose" />
                        )}
                        {allergies && <SchoolBadge label={`Allergy: ${allergies}`} tone="amber" />}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {[
                          p.schoolMeta?.conditions ? `Conditions: ${p.schoolMeta.conditions}` : '',
                          p.partyName ? `Emergency: ${p.partyName}` : '',
                          p.partyPhone || '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'No conditions recorded'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setHistoryStudentId(sid || p.id)}
                        className={schoolSecondaryBtnCls}
                      >
                        History
                      </button>
                      {access.perms.editMedicalProfiles && (
                        <button
                          type="button"
                          onClick={() => openMedicalProfileForm(sid)}
                          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* 2. CLINIC VISITS */}
      {tab === 'visits' && (
        <div className="space-y-2.5">
          {filterList(visits).length === 0 ? (
            <SchoolEmptyState
              icon={Stethoscope}
              title="No Clinic Visits Recorded"
              description="Log students visiting the school clinic with symptoms, temperature/vitals, complaints, and nurse observations."
              actionLabel={access.perms.recordVisitsAndDiagnosis && students.length > 0 ? 'Record Clinic Visit' : undefined}
              onAction={() => openVisitForm()}
            />
          ) : (
            filterList(visits).map((v) => {
              const sid = String(v.schoolMeta?.studentId || '');
              return (
                <div key={v.id} className={`${schoolCardCls} space-y-2`}>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{v.partyName}</h4>
                        <SchoolBadge label={v.category || 'Student'} tone="slate" />
                        <SchoolBadge
                          label={v.status || 'Under Observation'}
                          tone={v.status === 'Treated' ? 'emerald' : v.status === 'Referred' ? 'rose' : 'amber'}
                        />
                      </div>
                      <p className="text-xs font-bold text-teal-700 dark:text-teal-400">
                        Complaint: {v.title}
                        {v.schoolMeta?.temperature ? ` · Temp: ${v.schoolMeta.temperature}°C` : ''}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {v.date} {v.schoolMeta?.time || ''} · Nurse: {v.schoolMeta?.nurseName || '—'}
                        {v.schoolMeta?.symptoms ? ` · Symptoms: ${v.schoolMeta.symptoms}` : ''}
                      </p>
                      {v.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300">{v.notes}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {access.perms.recordVisitsAndDiagnosis && (
                        <button
                          type="button"
                          onClick={() => openDiagnosisForm(sid, v.id)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10.5px] font-extrabold cursor-pointer"
                        >
                          + Diagnosis
                        </button>
                      )}
                      {access.perms.administerMedication && (
                        <button
                          type="button"
                          onClick={() => openMedicationForm(sid, v.id)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10.5px] font-extrabold cursor-pointer"
                        >
                          + Meds
                        </button>
                      )}
                      {access.perms.manageEmergenciesAndReferrals && (
                        <button
                          type="button"
                          onClick={() => openReferralForm(sid, v.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[10.5px] font-extrabold cursor-pointer"
                        >
                          Refer
                        </button>
                      )}
                      {access.perms.recordVisitsAndDiagnosis && (
                        <button
                          type="button"
                          onClick={() => openVisitForm(sid, v)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 3. DIAGNOSIS & TREATMENT */}
      {tab === 'diagnoses' && (
        <div className="space-y-2.5">
          {filterList(diagnoses).length === 0 ? (
            <SchoolEmptyState
              icon={ClipboardPlus}
              title="No Diagnosis & Treatment Records"
              description="Document clinical assessments, treatment plans, and follow-up instructions linked directly to student profiles and clinic visits."
              actionLabel={access.perms.recordVisitsAndDiagnosis && students.length > 0 ? 'Add Diagnosis & Treatment' : undefined}
              onAction={() => openDiagnosisForm()}
            />
          ) : (
            filterList(diagnoses).map((d) => (
              <div key={d.id} className={`${schoolCardCls} flex items-start justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{d.partyName}</h4>
                    <SchoolBadge label={d.title} tone="indigo" />
                    <SchoolBadge label={d.status || 'Treated'} tone="emerald" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Treatment: {d.schoolMeta?.treatment || '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {d.date} · Nurse: {d.schoolMeta?.nurseName || '—'}
                    {d.schoolMeta?.visitTitle ? ` · Visit: ${d.schoolMeta.visitTitle}` : ''}
                    {d.dueOrExpiryDate ? ` · Review: ${d.dueOrExpiryDate}` : ''}
                  </p>
                  {d.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300">Follow-up: {d.notes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {access.perms.recordVisitsAndDiagnosis && (
                    <button
                      type="button"
                      onClick={() => openDiagnosisForm(d.schoolMeta?.studentId, d.schoolMeta?.visitId, d)}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {access.isOwner && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: d.id, label: `diagnosis "${d.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* 4. MEDICATION ADMINISTRATION */}
      {tab === 'medications' && (
        <div className="space-y-2.5">
          {filterList(medications).length === 0 ? (
            <SchoolEmptyState
              icon={Pill}
              title="No Medication Logs Yet"
              description="Record medicines administered to students with dosage, exact date & time, responsible nurse, and automatic clinic stock deduction."
              actionLabel={access.perms.administerMedication && students.length > 0 ? 'Log Medication' : undefined}
              onAction={() => openMedicationForm()}
            />
          ) : (
            filterList(medications).map((m) => (
              <div key={m.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{m.title}</h4>
                    <SchoolBadge label={m.partyName || 'Student'} tone="emerald" />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {m.date} {m.schoolMeta?.time || ''} · {m.category || 'Student'} · Nurse:{' '}
                    {m.schoolMeta?.nurseName || '—'}
                  </p>
                  {m.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300">{m.notes}</p>}
                </div>
                {access.isOwner && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: m.id, label: `medication log "${m.title}"` })}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 5. FIRST AID & EMERGENCY */}
      {tab === 'emergencies' && (
        <div className="space-y-2.5">
          {filterList(emergencies).length === 0 ? (
            <SchoolEmptyState
              icon={Siren}
              title="No First Aid or Emergency Cases"
              description="Document school accidents, injuries, first aid provided, and guardian notifications."
              actionLabel={access.perms.manageEmergenciesAndReferrals && students.length > 0 ? 'Document Emergency' : undefined}
              onAction={() => openEmergencyForm()}
            />
          ) : (
            filterList(emergencies).map((em) => (
              <div key={em.id} className={`${schoolCardCls} flex items-start justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{em.title}</h4>
                    <SchoolBadge
                      label={em.category || 'Moderate'}
                      tone={em.category === 'Emergency' ? 'rose' : em.category === 'Moderate' ? 'amber' : 'blue'}
                    />
                    <SchoolBadge
                      label={em.status || 'Recorded'}
                      tone={em.schoolMeta?.parentNotified ? 'emerald' : 'amber'}
                    />
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {em.subtitle}
                    {em.schoolMeta?.location ? ` · Location: ${em.schoolMeta.location}` : ''}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">First Aid: {em.notes}</p>
                  <p className="text-[10.5px] text-slate-400">
                    {em.date} {em.schoolMeta?.time || ''} · Nurse: {em.schoolMeta?.nurseName || '—'}
                    {em.schoolMeta?.notifyDetails ? ` · Notice: ${em.schoolMeta.notifyDetails}` : ''}
                  </p>
                </div>
                {access.isOwner && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ id: em.id, label: `first aid case "${em.title}"` })}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* 6. MEDICAL REFERRALS */}
      {tab === 'referrals' && (
        <div className="space-y-2.5">
          {filterList(referrals).length === 0 ? (
            <SchoolEmptyState
              icon={Hospital}
              title="No Hospital Referrals Yet"
              description="Track students referred to hospitals or clinics, referral reasons, facility contacts, and follow-up outcomes."
              actionLabel={access.perms.manageEmergenciesAndReferrals && students.length > 0 ? 'Add Medical Referral' : undefined}
              onAction={() => openReferralForm()}
            />
          ) : (
            filterList(referrals).map((r) => (
              <div key={r.id} className={`${schoolCardCls} flex items-start justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.partyName}</h4>
                    <SchoolBadge label={r.title} tone="indigo" />
                    <SchoolBadge
                      label={r.status || 'Pending Follow-up'}
                      tone={r.status === 'Follow-up Complete' || r.status === 'Discharged' ? 'emerald' : 'rose'}
                    />
                  </div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Reason: {r.schoolMeta?.reason || '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {[
                      r.date,
                      r.partyPhone ? `Facility Tel: ${r.partyPhone}` : '',
                      r.schoolMeta?.accompaniedBy ? `Accompanied by: ${r.schoolMeta.accompaniedBy}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {r.notes && <p className="text-[11px] text-slate-600 dark:text-slate-300">Follow-up: {r.notes}</p>}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {access.perms.manageEmergenciesAndReferrals && (
                    <button
                      type="button"
                      onClick={() => openReferralForm(r.schoolMeta?.studentId, r.schoolMeta?.visitId, r)}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {access.isOwner && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: r.id, label: `referral to "${r.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MEDICAL PROFILE MODAL */}
      <SchoolModal
        open={profOpen}
        title="Student Medical Profile"
        subtitle="Linked directly to existing Briivu Student Profile"
        onClose={() => setProfOpen(false)}
      >
        <form onSubmit={handleSaveMedicalProfile} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={profStudentId}
            onSelect={(s) => {
              const sid = s?.id || '';
              setProfStudentId(sid);
              const existing = profiles.find((p) => p.schoolMeta?.studentId === sid);
              if (s) {
                setProfEmergName(String(existing?.partyName || s.partyName || ''));
                setProfEmergPhone(String(existing?.partyPhone || s.partyPhone || ''));
                setProfBlood(String(existing?.schoolMeta?.bloodGroup || 'Unknown'));
                setProfGenotype(String(existing?.schoolMeta?.genotype || ''));
                setProfAllergies(String(existing?.schoolMeta?.allergies || ''));
                setProfConditions(String(existing?.schoolMeta?.conditions || ''));
                setProfHistory(String(existing?.schoolMeta?.medicalHistory || ''));
                setProfImmunizations(String(existing?.schoolMeta?.immunizations || ''));
              }
            }}
            onOpenStudentRegistration={onOpenStudentRegistration}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Blood Group</label>
              <select value={profBlood} onChange={(e) => setProfBlood(e.target.value)} className={schoolInputCls}>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Genotype / Sickle Status</label>
              <input type="text" value={profGenotype} onChange={(e) => setProfGenotype(e.target.value)} placeholder="e.g. AA, AS" className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Known Allergies (Food, Medicine, Dust...)</label>
            <input type="text" value={profAllergies} onChange={(e) => setProfAllergies(e.target.value)} placeholder="e.g. Penicillin, Peanuts" className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Existing Medical Conditions</label>
            <input type="text" value={profConditions} onChange={(e) => setProfConditions(e.target.value)} placeholder="e.g. Asthma, Diabetes, Epilepsy" className={schoolInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Emergency Contact Name</label>
              <input type="text" value={profEmergName} onChange={(e) => setProfEmergName(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Emergency Phone</label>
              <input type="text" value={profEmergPhone} onChange={(e) => setProfEmergPhone(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Immunizations</label>
            <input type="text" value={profImmunizations} onChange={(e) => setProfImmunizations(e.target.value)} placeholder="e.g. Tetanus 2025, Yellow Fever" className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Past Medical History</label>
            <textarea rows={2} value={profHistory} onChange={(e) => setProfHistory(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setProfOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Medical Profile</button>
          </div>
        </form>
      </SchoolModal>

      {/* CLINIC VISIT MODAL */}
      <SchoolModal open={visitOpen} title={editVisit ? 'Edit Clinic Visit' : 'Record Clinic Visit'} onClose={() => setVisitOpen(false)}>
        <form onSubmit={handleSaveVisit} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={vStudentId}
            onSelect={(s) => setVStudentId(s?.id || '')}
            onOpenStudentRegistration={onOpenStudentRegistration}
            compact
          />
          <div>
            <label className={schoolLabelCls}>Chief Complaint *</label>
            <input type="text" value={vComplaint} onChange={(e) => setVComplaint(e.target.value)} placeholder="e.g. High fever & headache" className={schoolInputCls} required />
          </div>
          <div className="flex flex-wrap gap-1">
            {COMMON_SYMPTOMS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() =>
                  setVSymptoms((prev) =>
                    prev.toLowerCase().includes(sym.toLowerCase())
                      ? prev
                      : prev
                      ? `${prev}, ${sym}`
                      : sym
                  )
                }
                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:bg-emerald-50 hover:text-[#0E6A33] cursor-pointer"
              >
                + {sym}
              </button>
            ))}
          </div>
          <div>
            <label className={schoolLabelCls}>Symptoms</label>
            <input type="text" value={vSymptoms} onChange={(e) => setVSymptoms(e.target.value)} placeholder="e.g. Fever, Chills, Fatigue" className={schoolInputCls} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Visit Date</label>
              <input type="date" value={vDate} onChange={(e) => setVDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Time</label>
              <input type="time" value={vTime} onChange={(e) => setVTime(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Temp (°C)</label>
              <input type="text" value={vTemp} onChange={(e) => setVTemp(e.target.value)} placeholder="37.5" className={schoolInputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Attending Nurse</label>
              <input type="text" list="hl-nurses-list" value={vNurse} onChange={(e) => setVNurse(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select value={vStatus} onChange={(e) => setVStatus(e.target.value)} className={schoolInputCls}>
                <option value="Under Observation">Under Observation</option>
                <option value="Treated">Treated</option>
                <option value="Referred">Referred</option>
                <option value="Sent Home">Sent Home</option>
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Clinical Observations</label>
            <textarea rows={2} value={vObs} onChange={(e) => setVObs(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setVisitOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Clinic Visit</button>
          </div>
        </form>
      </SchoolModal>

      {/* DIAGNOSIS & TREATMENT MODAL */}
      <SchoolModal open={diagOpen} title={editDiag ? 'Edit Diagnosis & Treatment' : 'Add Diagnosis & Treatment'} onClose={() => setDiagOpen(false)}>
        <form onSubmit={handleSaveDiagnosis} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={dStudentId}
            onSelect={(s) => {
              setDStudentId(s?.id || '');
              setDVisitId('');
            }}
            onOpenStudentRegistration={onOpenStudentRegistration}
            compact
          />
          <div>
            <label className={schoolLabelCls}>Link Clinic Visit (optional)</label>
            <select value={dVisitId} onChange={(e) => setDVisitId(e.target.value)} className={schoolInputCls}>
              <option value="">Standalone record / No specific visit</option>
              {studentVisitsForSelect(dStudentId).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.date} · {v.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={schoolLabelCls}>Nurse Assessment / Diagnosis *</label>
            <input type="text" value={dAssessment} onChange={(e) => setDAssessment(e.target.value)} placeholder="e.g. Malaria / Acute Tonsillitis / Minor Abrasion" className={schoolInputCls} required />
          </div>
          <div>
            <label className={schoolLabelCls}>Treatment Provided *</label>
            <textarea rows={2} value={dTreatment} onChange={(e) => setDTreatment(e.target.value)} placeholder="e.g. Coartem starter dose, Paracetamol, oral fluids & bed rest" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={dDate} onChange={(e) => setDDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Follow-up Review Date</label>
              <input type="date" value={dReviewDate} onChange={(e) => setDReviewDate(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Follow-up Instructions</label>
            <input type="text" value={dFollowUp} onChange={(e) => setDFollowUp(e.target.value)} placeholder="e.g. Review temperature after 6 hours" className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setDiagOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Diagnosis</button>
          </div>
        </form>
      </SchoolModal>

      {/* MEDICATION ADMIN MODAL */}
      <SchoolModal open={medOpen} title="Administer Medication" subtitle="Logs dose & deducts clinic inventory if linked" onClose={() => setMedOpen(false)}>
        <form onSubmit={handleSaveMedication} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={mStudentId}
            onSelect={(s) => {
              setMStudentId(s?.id || '');
              setMVisitId('');
            }}
            onOpenStudentRegistration={onOpenStudentRegistration}
            compact
          />
          {studentVisitsForSelect(mStudentId).length > 0 && (
            <div>
              <label className={schoolLabelCls}>Link Clinic Visit (optional)</label>
              <select value={mVisitId} onChange={(e) => setMVisitId(e.target.value)} className={schoolInputCls}>
                <option value="">None</option>
                {studentVisitsForSelect(mStudentId).map((v) => (
                  <option key={v.id} value={v.id}>{v.date} · {v.title}</option>
                ))}
              </select>
            </div>
          )}
          {medicineInventory.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Pick from Clinic Medicine Inventory</label>
              <select
                value={mInvId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMInvId(id);
                  const item = medicineInventory.find((x) => x.id === id);
                  if (item) setMMedName(item.title);
                }}
                className={schoolInputCls}
              >
                <option value="">Enter manually below</option>
                {medicineInventory.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.quantity || 0} {item.unit || 'units'} left)
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Medicine Name *</label>
              <input type="text" value={mMedName} onChange={(e) => setMMedName(e.target.value)} placeholder="e.g. Paracetamol 500mg" className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Dosage *</label>
              <input type="text" value={mDosage} onChange={(e) => setMDosage(e.target.value)} placeholder="e.g. 1 tab / 5ml" className={schoolInputCls} required />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Qty Dispensed</label>
              <input type="number" min={1} value={mQtyUsed} onChange={(e) => setMQtyUsed(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Time</label>
              <input type="time" value={mTime} onChange={(e) => setMTime(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Responsible Nurse</label>
            <input type="text" list="hl-nurses-list" value={mNurse} onChange={(e) => setMNurse(e.target.value)} className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input type="text" value={mNotes} onChange={(e) => setMNotes(e.target.value)} placeholder="After meal, parent consent confirmed..." className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setMedOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Record Dose</button>
          </div>
        </form>
      </SchoolModal>

      {/* FIRST AID & EMERGENCY MODAL */}
      <SchoolModal open={emgOpen} title="First Aid & Emergency Case" onClose={() => setEmgOpen(false)}>
        <form onSubmit={handleSaveEmergency} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={eStudentId}
            onSelect={(s) => {
              setEStudentId(s?.id || '');
              if (s?.partyPhone) setENotifyDetails(`Called guardian at ${s.partyPhone}`);
            }}
            onOpenStudentRegistration={onOpenStudentRegistration}
            compact
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Severity *</label>
              <select value={eSeverity} onChange={(e) => setESeverity(e.target.value as any)} className={schoolInputCls}>
                <option value="Minor">Minor Injury</option>
                <option value="Moderate">Moderate</option>
                <option value="Emergency">Urgent Emergency</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Incident Location</label>
              <input type="text" value={eLocation} onChange={(e) => setELocation(e.target.value)} placeholder="e.g. Sports Field" className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Accident / Injury / Emergency Description *</label>
            <input type="text" value={eIncident} onChange={(e) => setEIncident(e.target.value)} placeholder="e.g. Sprained ankle during football" className={schoolInputCls} required />
          </div>
          <div>
            <label className={schoolLabelCls}>First Aid Provided &amp; Actions Taken *</label>
            <textarea rows={2} value={eFirstAid} onChange={(e) => setEFirstAid(e.target.value)} placeholder="e.g. Ice pack, compression bandage, elevated leg" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={eDate} onChange={(e) => setEDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Time</label>
              <input type="time" value={eTime} onChange={(e) => setETime(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={eParentNotified}
              onChange={(e) => setEParentNotified(e.target.checked)}
              className="rounded-sm accent-[#0E6A33]"
            />
            <span>Parent / Guardian Notified</span>
          </label>
          <div>
            <label className={schoolLabelCls}>Notification Details</label>
            <input type="text" value={eNotifyDetails} onChange={(e) => setENotifyDetails(e.target.value)} placeholder="Time called, person spoken to..." className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setEmgOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Case</button>
          </div>
        </form>
      </SchoolModal>

      {/* MEDICAL REFERRAL MODAL */}
      <SchoolModal open={refOpen} title={editRef ? 'Edit Medical Referral' : 'Add Medical Referral'} onClose={() => setRefOpen(false)}>
        <form onSubmit={handleSaveReferral} className="space-y-3">
          <StudentSearchPicker
            students={students}
            selectedStudentId={rStudentId}
            onSelect={(s) => setRStudentId(s?.id || '')}
            onOpenStudentRegistration={onOpenStudentRegistration}
            compact
          />
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Hospital / Healthcare Facility *</label>
              <input type="text" value={rFacility} onChange={(e) => setRFacility(e.target.value)} placeholder="e.g. Mulago / Mengo Hospital" className={schoolInputCls} required />
            </div>
            <div>
              <label className={schoolLabelCls}>Facility Phone</label>
              <input type="text" value={rFacilityPhone} onChange={(e) => setRFacilityPhone(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Reason for Referral *</label>
            <input type="text" value={rReason} onChange={(e) => setRReason(e.target.value)} placeholder="e.g. Suspected fracture requiring X-ray" className={schoolInputCls} required />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input type="date" value={rDate} onChange={(e) => setRDate(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Accompanied By</label>
              <input type="text" value={rAccompaniedBy} onChange={(e) => setRAccompaniedBy(e.target.value)} placeholder="Nurse / Parent" className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select value={rStatus} onChange={(e) => setRStatus(e.target.value)} className={schoolInputCls}>
                <option value="Pending Follow-up">Pending Follow-up</option>
                <option value="Admitted">Admitted</option>
                <option value="Discharged">Discharged</option>
                <option value="Follow-up Complete">Follow-up Complete</option>
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Follow-up Notes / Outcome</label>
            <textarea rows={2} value={rFollowUpNotes} onChange={(e) => setRFollowUpNotes(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setRefOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>Cancel</button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>Save Referral</button>
          </div>
        </form>
      </SchoolModal>

      {/* COMPLETE STUDENT MEDICAL HISTORY MODAL */}
      <SchoolModal
        open={Boolean(historyStudentId)}
        title="Complete Student Medical History"
        subtitle={historyStudent ? `${historyStudent.title} · ${historyStudent.subtitle || 'Student'}` : ''}
        maxWidthClass="max-w-xl"
        onClose={() => setHistoryStudentId(null)}
      >
        {historyTimeline.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-6">
            No clinic visits, diagnoses, medications, emergencies, or referrals recorded for this student yet.
          </p>
        ) : (
          <div className="space-y-2">
            {historyTimeline.map((item) => (
              <div key={item.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <SchoolBadge label={item.kind} tone={item.tone} />
                  <span className="text-[10.5px] font-bold text-slate-400">{item.date || '—'}</span>
                </div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">{item.title}</p>
                {item.detail && <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.detail}</p>}
              </div>
            ))}
          </div>
        )}
      </SchoolModal>

      <datalist id="hl-nurses-list">
        {nurseChoices.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Health Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Health Department',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Deleted.');
          onReload();
        }}
      />
    </div>
  );
};
