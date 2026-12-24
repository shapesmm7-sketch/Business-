import React, { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  ClipboardCheck,
  Edit3,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wallet,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { StorageService } from '../../services/storage';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import { SchoolTermBar, useSchoolTerms } from '../SchoolTermBar';
import {
  SCHOOL_PAYMENT_METHODS,
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolClasses,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolStudents,
  makeSchoolRecordId,
  normalizeClassName,
  recordSchoolExpense,
  saveSchoolRecord,
  syncSchoolFeeToFinance,
  todayIsoDate,
} from './schoolShared';
import {
  SchoolBadge,
  SchoolEmptyState,
  SchoolModal,
  SchoolStatCard,
  SchoolSubTabs,
  schoolCardCls,
  schoolInputCls,
  schoolLabelCls,
  schoolPrimaryBtnCls,
  schoolSecondaryBtnCls,
} from './SchoolUi';

type SportsTab = 'teams' | 'players' | 'matches' | 'competitions';

const DEFAULT_SPORTS_PRESETS: Array<{ name: string; unit: string; notes: string }> = [
  { name: 'Football', unit: 'Goals', notes: '11-a-side or 7-a-side school football' },
  { name: 'Basketball', unit: 'Points', notes: 'Court basketball (5-on-5)' },
  { name: 'Athletics', unit: 'Points / Time', notes: 'Track & field events' },
  { name: 'Volleyball', unit: 'Sets', notes: 'Best of 3 or 5 sets' },
  { name: 'Netball', unit: 'Goals', notes: '7-a-side netball' },
  { name: 'Table Tennis', unit: 'Sets', notes: 'Singles & doubles matches' },
];

interface StandingsRow {
  teamName: string;
  isInterSchoolOpponent: boolean;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export const SchoolSportsPanel: React.FC<SchoolModuleProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const { terms, activeTerm, setActiveTerm } = useSchoolTerms();
  const [tab, setTab] = useState<SportsTab>('teams');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const defaultTerm = useMemo(
    () =>
      terms.find((t) => t.id === activeTerm) ||
      terms.find((t) => t.status === 'active') ||
      terms[0] || { id: 'term1', name: 'Term 1', academicYear: String(new Date().getFullYear()) },
    [terms, activeTerm]
  );

  // Existing Briivu school records (zero duplicates)
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staff = useMemo(() => getSchoolStaff(), [tick]);
  const classes = useMemo(() => getSchoolClasses(), [tick]);

  const categories = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.SP_CATEGORIES), [tick]);
  const allTeams = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.SP_TEAMS), [tick]);
  const allPlayers = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.SP_PLAYERS), [tick]);
  const allCompetitions = useMemo(
    () => getSchoolRecords(SCHOOL_SECTION_KEYS.SP_COMPETITIONS),
    [tick]
  );
  const allMatches = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.SP_MATCHES), [tick]);

  const matchesTermFilter = (rec: SectorRecord) => {
    if (activeTerm === 'all') return true;
    const tid = rec.schoolMeta?.termId;
    return !tid || tid === activeTerm;
  };

  const teams = useMemo(() => allTeams.filter(matchesTermFilter), [allTeams, activeTerm]);
  const players = useMemo(() => allPlayers.filter(matchesTermFilter), [allPlayers, activeTerm]);
  const competitions = useMemo(
    () => allCompetitions.filter(matchesTermFilter),
    [allCompetitions, activeTerm]
  );
  const matches = useMemo(
    () =>
      allMatches
        .filter(matchesTermFilter)
        .sort((a, b) => (b.date || '').localeCompare(a.date || '')),
    [allMatches, activeTerm]
  );

  // Filters
  const [sportFilter, setSportFilter] = useState('all');
  const [playerTeamFilter, setPlayerTeamFilter] = useState('all');
  const [selectedStandingCompId, setSelectedStandingCompId] = useState('');

  // Category modal
  const [catOpen, setCatOpen] = useState(false);
  const [catName, setCatName] = useState('');
  const [catUnit, setCatUnit] = useState('Goals');
  const [catNotes, setCatNotes] = useState('');

  // Team modal
  const [teamOpen, setTeamOpen] = useState(false);
  const [editTeam, setEditTeam] = useState<SectorRecord | null>(null);
  const [teamName, setTeamName] = useState('');
  const [teamCategory, setTeamCategory] = useState('');
  const [teamScope, setTeamScope] = useState<'School Team (Inter-School)' | 'House / Intra-School'>(
    'School Team (Inter-School)'
  );
  const [teamDivision, setTeamDivision] = useState('');
  const [teamCoachId, setTeamCoachId] = useState('');
  const [teamCoachName, setTeamCoachName] = useState('');
  const [teamTermId, setTeamTermId] = useState(defaultTerm.id);

  // Player registration modal
  const [playerOpen, setPlayerOpen] = useState(false);
  const [playerStudentId, setPlayerStudentId] = useState('');
  const [playerTeamId, setPlayerTeamId] = useState('');
  const [playerJersey, setPlayerJersey] = useState('');
  const [playerPosition, setPlayerPosition] = useState('');
  const [playerMedical, setPlayerMedical] = useState('');
  const [playerFee, setPlayerFee] = useState('0');
  const [playerPaid, setPlayerPaid] = useState('0');
  const [playerPayMethod, setPlayerPayMethod] = useState<PaymentMethod>('Cash');
  const [playerTermId, setPlayerTermId] = useState(defaultTerm.id);

  // Player fee payment modal
  const [payPlayerTarget, setPayPlayerTarget] = useState<SectorRecord | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');

  // Practice attendance checklist modal
  const [attModalTeam, setAttModalTeam] = useState<SectorRecord | null>(null);
  const [attDate, setAttDate] = useState(todayIsoDate());
  const [attPresentIds, setAttPresentIds] = useState<Set<string>>(new Set());

  // Match scheduling modal
  const [matchOpen, setMatchOpen] = useState(false);
  const [editMatch, setEditMatch] = useState<SectorRecord | null>(null);
  const [matchCategory, setMatchCategory] = useState('');
  const [matchCompId, setMatchCompId] = useState('');
  const [matchType, setMatchType] = useState<'Inter-School' | 'Intra-School'>('Inter-School');
  const [matchHomeTeamId, setMatchHomeTeamId] = useState('');
  const [matchAwayTeamId, setMatchAwayTeamId] = useState('');
  const [matchOpponentSchool, setMatchOpponentSchool] = useState('');
  const [matchDate, setMatchDate] = useState(todayIsoDate());
  const [matchTime, setMatchTime] = useState('15:30');
  const [matchVenue, setMatchVenue] = useState('School Main Pitch');
  const [matchTermId, setMatchTermId] = useState(defaultTerm.id);

  // Record Score + Match Squad Attendance modal
  const [scoreMatch, setScoreMatch] = useState<SectorRecord | null>(null);
  const [scoreHome, setScoreHome] = useState('0');
  const [scoreAway, setScoreAway] = useState('0');
  const [scoreSummary, setScoreSummary] = useState('');
  const [scoreStatus, setScoreStatus] = useState<'Completed' | 'Scheduled' | 'Postponed'>('Completed');
  const [matchAttIds, setMatchAttIds] = useState<Set<string>>(new Set());

  // Competition modal
  const [compOpen, setCompOpen] = useState(false);
  const [editComp, setEditComp] = useState<SectorRecord | null>(null);
  const [compTitle, setCompTitle] = useState('');
  const [compCategory, setCompCategory] = useState('');
  const [compScope, setCompScope] = useState<'Inter-School' | 'Intra-School'>('Inter-School');
  const [compHost, setCompHost] = useState('');
  const [compStart, setCompStart] = useState(todayIsoDate());
  const [compEnd, setCompEnd] = useState('');
  const [compStatus, setCompStatus] = useState<'Upcoming' | 'Ongoing' | 'Completed'>('Ongoing');
  const [compExpense, setCompExpense] = useState('0');
  const [compTermId, setCompTermId] = useState(defaultTerm.id);

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const stats = useMemo(() => {
    const completed = matches.filter((m) => m.status === 'Completed').length;
    const interSchool = matches.filter((m) => m.schoolMeta?.matchType === 'Inter-School').length;
    return {
      categories: categories.length,
      teams: teams.length,
      players: players.length,
      matches: matches.length,
      completed,
      interSchool,
      competitions: competitions.length,
    };
  }, [categories, teams, players, matches, competitions]);

  const categoryNames = useMemo(() => {
    const set = new Set<string>(categories.map((c) => c.title));
    if (set.size === 0) {
      DEFAULT_SPORTS_PRESETS.forEach((p) => set.add(p.name));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [categories]);

  // =========================================================================
  // SEED / ADD SPORTS CATEGORY
  // =========================================================================
  const handleSeedDefaultSports = () => {
    if (!adminPerms.add) return;
    let added = 0;
    for (const preset of DEFAULT_SPORTS_PRESETS) {
      const exists = categories.some(
        (c) => c.title.toLowerCase() === preset.name.toLowerCase()
      );
      if (!exists) {
        saveSchoolRecord({
          id: makeSchoolRecordId('spcat'),
          sectionKey: SCHOOL_SECTION_KEYS.SP_CATEGORIES,
          title: preset.name,
          unit: preset.unit,
          notes: preset.notes,
          status: 'Active',
        });
        added += 1;
      }
    }
    showToast(added > 0 ? `Added ${added} sports categories.` : 'All preset sports already exist.');
    reload();
  };

  const handleSaveCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) {
      showToast('Enter a sport name.');
      return;
    }
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('spcat'),
        sectionKey: SCHOOL_SECTION_KEYS.SP_CATEGORIES,
        title: catName.trim(),
        unit: catUnit.trim() || 'Points',
        notes: catNotes.trim() || undefined,
        status: 'Active',
      },
      {
        module: 'Sports',
        action: 'added',
        summary: `Added sport category "${catName.trim()}"`,
      }
    );
    setCatName('');
    setCatNotes('');
    setCatOpen(false);
    showToast('Sport category added.');
    reload();
  };

  // =========================================================================
  // TEAMS CRUD
  // =========================================================================
  const openTeamModal = (team?: SectorRecord) => {
    setEditTeam(team || null);
    setTeamName(team?.title || '');
    setTeamCategory(team?.category || categoryNames[0] || 'Football');
    setTeamScope(
      (team?.schoolMeta?.scope as 'School Team (Inter-School)' | 'House / Intra-School') ||
        'School Team (Inter-School)'
    );
    setTeamDivision(team?.subtitle || '');
    setTeamCoachId(team?.schoolMeta?.coachWorkerId || '');
    setTeamCoachName(team?.partyName || '');
    setTeamTermId(team?.schoolMeta?.termId || defaultTerm.id);
    setTeamOpen(true);
  };

  const handleSaveTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) {
      showToast('Enter team name.');
      return;
    }
    const termObj = terms.find((t) => t.id === teamTermId) || defaultTerm;
    const coach = staff.find((w) => w.id === teamCoachId);
    const resolvedCoachName = coach?.name || teamCoachName.trim() || 'Unassigned';

    saveSchoolRecord(
      {
        id: editTeam?.id || makeSchoolRecordId('spteam'),
        sectionKey: SCHOOL_SECTION_KEYS.SP_TEAMS,
        title: teamName.trim(),
        subtitle: teamDivision.trim() || 'Open Division',
        category: teamCategory || 'Football',
        partyName: resolvedCoachName,
        partyPhone: coach?.phone,
        status: 'Active',
        schoolMeta: {
          scope: teamScope,
          coachWorkerId: coach?.id,
          termId: termObj.id,
          termName: termObj.name,
          academicYear: termObj.academicYear,
        },
        createdAt: editTeam?.createdAt,
      },
      {
        module: 'Sports',
        action: editTeam ? 'edited' : 'added',
        summary: `${editTeam ? 'Updated' : 'Created'} sports team "${teamName.trim()}" (${teamCategory})`,
      }
    );
    setTeamOpen(false);
    showToast(editTeam ? 'Team updated.' : 'Team created.');
    reload();
  };

  // =========================================================================
  // PLAYERS REGISTRATION & ATTENDANCE
  // =========================================================================
  const handleSavePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === playerStudentId);
    const tm = allTeams.find((t) => t.id === playerTeamId);
    if (!stu || !tm) {
      showToast('Select both a student and a team.');
      return;
    }
    const duplicate = allPlayers.find(
      (p) =>
        p.schoolMeta?.studentId === stu.id &&
        p.schoolMeta?.teamId === tm.id &&
        p.schoolMeta?.termId === playerTermId
    );
    if (duplicate) {
      showToast(`${stu.title} is already registered in ${tm.title} for this term.`);
      return;
    }

    const termObj = terms.find((t) => t.id === playerTermId) || defaultTerm;
    const fee = Math.max(0, Number(playerFee) || 0);
    const paid = Math.min(fee, Math.max(0, Number(playerPaid) || 0));
    const recId = makeSchoolRecordId('spplayer');

    if (fee > 0) {
      syncSchoolFeeToFinance({
        sourceRefId: recId,
        categoryLabel: 'Sports Fee',
        studentName: stu.title,
        parentPhone: stu.partyPhone,
        itemLabel: `${tm.category || 'Sports'} · ${tm.title}`,
        totalAmount: fee,
        totalPaid: paid,
        paymentDelta: paid,
        paymentMethod: playerPayMethod,
        syncDebt: true,
        syncMoneyTx: paid > 0,
      });
    }

    saveSchoolRecord(
      {
        id: recId,
        sectionKey: SCHOOL_SECTION_KEYS.SP_PLAYERS,
        title: stu.title,
        subtitle: `${tm.title} (${tm.category || 'Sport'})`,
        category: tm.category || 'Football',
        codeOrRef: playerJersey.trim() ? `#${playerJersey.trim()}` : stu.codeOrRef,
        partyName: stu.partyName,
        partyPhone: stu.partyPhone,
        amount: fee,
        amountPaid: paid,
        status:
          fee <= 0
            ? 'Active'
            : paid >= fee
            ? 'Paid'
            : paid > 0
            ? 'Partial'
            : 'Unpaid',
        date: todayIsoDate(),
        schoolMeta: {
          studentId: stu.id,
          studentClass: stu.subtitle || 'Class N/A',
          teamId: tm.id,
          teamName: tm.title,
          jerseyNumber: playerJersey.trim(),
          position: playerPosition.trim() || 'Player',
          medicalNote: playerMedical.trim(),
          termId: termObj.id,
          termName: termObj.name,
          attendanceDates: [],
        },
      },
      {
        module: 'Sports',
        action: 'added',
        summary: `Registered player ${stu.title} into ${tm.title}`,
      }
    );

    setPlayerOpen(false);
    setPlayerStudentId('');
    setPlayerJersey('');
    setPlayerPosition('');
    setPlayerMedical('');
    setPlayerFee('0');
    setPlayerPaid('0');
    showToast(`${stu.title} registered in ${tm.title}.`);
    reload();
  };

  const handleRecordPlayerPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payPlayerTarget) return;
    const total = Number(payPlayerTarget.amount) || 0;
    const prevPaid = Number(payPlayerTarget.amountPaid) || 0;
    const rem = Math.max(0, total - prevPaid);
    const delta = Math.min(rem, Math.max(0, Number(payAmt) || 0));
    if (delta <= 0) {
      showToast('Enter a valid payment amount.');
      return;
    }
    const nextPaid = prevPaid + delta;
    syncSchoolFeeToFinance({
      sourceRefId: payPlayerTarget.id,
      categoryLabel: 'Sports Fee',
      studentName: payPlayerTarget.title,
      parentPhone: payPlayerTarget.partyPhone,
      itemLabel: payPlayerTarget.subtitle || 'Sports Registration',
      totalAmount: total,
      totalPaid: nextPaid,
      paymentDelta: delta,
      paymentMethod: payMethod,
      syncDebt: true,
      syncMoneyTx: true,
    });
    saveSchoolRecord(
      {
        ...payPlayerTarget,
        amountPaid: nextPaid,
        status: nextPaid >= total ? 'Paid' : 'Partial',
      },
      {
        module: 'Sports',
        action: 'edited',
        summary: `Collected ${formatCurrency(delta, currency)} sports fee from ${payPlayerTarget.title}`,
      }
    );
    setPayPlayerTarget(null);
    setPayAmt('');
    showToast('Sports fee payment recorded.');
    reload();
  };

  const openTeamAttendanceModal = (team: SectorRecord) => {
    const teamPlayers = allPlayers.filter((p) => p.schoolMeta?.teamId === team.id);
    const dateStr = todayIsoDate();
    const initialSet = new Set<string>();
    for (const p of teamPlayers) {
      const dates: string[] = Array.isArray(p.schoolMeta?.attendanceDates)
        ? p.schoolMeta.attendanceDates
        : [];
      if (dates.includes(dateStr)) initialSet.add(p.id);
    }
    setAttDate(dateStr);
    setAttPresentIds(initialSet);
    setAttModalTeam(team);
  };

  const handleSaveTeamAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attModalTeam) return;
    const teamPlayers = allPlayers.filter((p) => p.schoolMeta?.teamId === attModalTeam.id);
    for (const p of teamPlayers) {
      const prevDates: string[] = Array.isArray(p.schoolMeta?.attendanceDates)
        ? p.schoolMeta.attendanceDates
        : [];
      const hasDate = prevDates.includes(attDate);
      const shouldHave = attPresentIds.has(p.id);
      if (hasDate === shouldHave) continue;
      const nextDates = shouldHave
        ? [...prevDates, attDate]
        : prevDates.filter((d) => d !== attDate);
      saveSchoolRecord({
        ...p,
        schoolMeta: {
          ...p.schoolMeta,
          attendanceDates: nextDates,
        },
      });
    }
    StorageService.logActivity({
      module: 'Sports',
      action: 'edited',
      summary: `Marked ${attPresentIds.size}/${teamPlayers.length} player attendance for ${attModalTeam.title} (${attDate})`,
    });
    setAttModalTeam(null);
    showToast('Sports practice attendance saved.');
    reload();
  };

  // =========================================================================
  // MATCHES & RESULTS
  // =========================================================================
  const openMatchModal = (m?: SectorRecord) => {
    setEditMatch(m || null);
    setMatchCategory(m?.category || categoryNames[0] || 'Football');
    setMatchCompId(m?.schoolMeta?.competitionId || '');
    setMatchType(
      (m?.schoolMeta?.matchType as 'Inter-School' | 'Intra-School') || 'Inter-School'
    );
    setMatchHomeTeamId(m?.schoolMeta?.homeTeamId || teams[0]?.id || '');
    setMatchAwayTeamId(m?.schoolMeta?.awayTeamId || teams[1]?.id || '');
    setMatchOpponentSchool(m?.schoolMeta?.opponentSchool || '');
    setMatchDate(m?.date || todayIsoDate());
    setMatchTime(m?.schoolMeta?.time || '15:30');
    setMatchVenue(m?.schoolMeta?.venue || 'School Main Ground');
    setMatchTermId(m?.schoolMeta?.termId || defaultTerm.id);
    setMatchOpen(true);
  };

  const handleSaveMatch = (e: React.FormEvent) => {
    e.preventDefault();
    const homeTeam = allTeams.find((t) => t.id === matchHomeTeamId);
    if (!homeTeam) {
      showToast('Select your school team first (create one under Teams tab).');
      return;
    }
    const awayTeam =
      matchType === 'Intra-School' ? allTeams.find((t) => t.id === matchAwayTeamId) : null;
    const awayLabel =
      matchType === 'Inter-School'
        ? matchOpponentSchool.trim() || 'Visiting School'
        : awayTeam?.title || 'Opponent Team';

    const termObj = terms.find((t) => t.id === matchTermId) || defaultTerm;
    const compObj = allCompetitions.find((c) => c.id === matchCompId);

    saveSchoolRecord(
      {
        id: editMatch?.id || makeSchoolRecordId('spmatch'),
        sectionKey: SCHOOL_SECTION_KEYS.SP_MATCHES,
        title: `${homeTeam.title} vs ${awayLabel}`,
        subtitle: [matchCategory, compObj?.title, matchVenue].filter(Boolean).join(' · '),
        category: matchCategory || homeTeam.category || 'Football',
        date: matchDate || todayIsoDate(),
        status: editMatch?.status || 'Scheduled',
        schoolMeta: {
          ...editMatch?.schoolMeta,
          matchType,
          competitionId: compObj?.id || '',
          competitionTitle: compObj?.title || '',
          homeTeamId: homeTeam.id,
          homeTeamName: homeTeam.title,
          awayTeamId: awayTeam?.id || '',
          awayTeamName: awayLabel,
          opponentSchool: matchType === 'Inter-School' ? awayLabel : '',
          time: matchTime,
          venue: matchVenue.trim(),
          termId: termObj.id,
          termName: termObj.name,
        },
        createdAt: editMatch?.createdAt,
      },
      {
        module: 'Sports',
        action: editMatch ? 'edited' : 'added',
        summary: `${editMatch ? 'Updated' : 'Scheduled'} ${matchType} match: ${homeTeam.title} vs ${awayLabel}`,
      }
    );
    setMatchOpen(false);
    showToast(editMatch ? 'Match updated.' : 'Match scheduled.');
    reload();
  };

  const openScoreModal = (m: SectorRecord) => {
    setScoreMatch(m);
    setScoreHome(String(m.schoolMeta?.homeScore ?? 0));
    setScoreAway(String(m.schoolMeta?.awayScore ?? 0));
    setScoreSummary(m.notes || '');
    setScoreStatus((m.status as 'Completed' | 'Scheduled' | 'Postponed') || 'Completed');
    const existingAtt: string[] = Array.isArray(m.schoolMeta?.attendedPlayerIds)
      ? m.schoolMeta.attendedPlayerIds
      : [];
    setMatchAttIds(new Set(existingAtt));
  };

  const handleSaveScore = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoreMatch) return;
    const h = Math.max(0, Number(scoreHome) || 0);
    const a = Math.max(0, Number(scoreAway) || 0);

    // Also add match date to player attendanceDates for selected squad members
    const matchDateStr = scoreMatch.date || todayIsoDate();
    for (const pid of matchAttIds) {
      const pRec = allPlayers.find((p) => p.id === pid);
      if (!pRec) continue;
      const dates: string[] = Array.isArray(pRec.schoolMeta?.attendanceDates)
        ? pRec.schoolMeta.attendanceDates
        : [];
      if (!dates.includes(matchDateStr)) {
        saveSchoolRecord({
          ...pRec,
          schoolMeta: {
            ...pRec.schoolMeta,
            attendanceDates: [...dates, matchDateStr],
          },
        });
      }
    }

    saveSchoolRecord(
      {
        ...scoreMatch,
        status: scoreStatus,
        notes: scoreSummary.trim() || undefined,
        schoolMeta: {
          ...scoreMatch.schoolMeta,
          homeScore: h,
          awayScore: a,
          attendedPlayerIds: Array.from(matchAttIds),
        },
      },
      {
        module: 'Sports',
        action: 'edited',
        summary: `Recorded score ${h}–${a} for ${scoreMatch.title} (${scoreStatus})`,
      }
    );
    setScoreMatch(null);
    showToast('Match score & squad attendance saved.');
    reload();
  };

  // =========================================================================
  // COMPETITIONS & LIVE TEAM STANDINGS
  // =========================================================================
  const openCompModal = (c?: SectorRecord) => {
    setEditComp(c || null);
    setCompTitle(c?.title || '');
    setCompCategory(c?.category || categoryNames[0] || 'Football');
    setCompScope((c?.schoolMeta?.scope as 'Inter-School' | 'Intra-School') || 'Inter-School');
    setCompHost(c?.subtitle || '');
    setCompStart(c?.date || todayIsoDate());
    setCompEnd(c?.dueOrExpiryDate || '');
    setCompStatus((c?.status as 'Upcoming' | 'Ongoing' | 'Completed') || 'Ongoing');
    setCompExpense(String(c?.amount ?? 0));
    setCompTermId(c?.schoolMeta?.termId || defaultTerm.id);
    setCompOpen(true);
  };

  const handleSaveCompetition = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compTitle.trim()) {
      showToast('Enter competition name.');
      return;
    }
    const termObj = terms.find((t) => t.id === compTermId) || defaultTerm;
    const expAmt = Math.max(0, Number(compExpense) || 0);
    const id = editComp?.id || makeSchoolRecordId('spcomp');

    if (!editComp && expAmt > 0) {
      recordSchoolExpense({
        title: `Sports Competition · ${compTitle.trim()}`,
        category: 'Sports & Activities',
        amount: expAmt,
        date: compStart || todayIsoDate(),
        notes: `${compCategory} (${compScope})`,
        referenceNumber: id,
      });
    }

    saveSchoolRecord(
      {
        id,
        sectionKey: SCHOOL_SECTION_KEYS.SP_COMPETITIONS,
        title: compTitle.trim(),
        subtitle: compHost.trim() || compScope,
        category: compCategory || 'Football',
        amount: expAmt,
        date: compStart || todayIsoDate(),
        dueOrExpiryDate: compEnd || undefined,
        status: compStatus,
        schoolMeta: {
          scope: compScope,
          termId: termObj.id,
          termName: termObj.name,
        },
        createdAt: editComp?.createdAt,
      },
      {
        module: 'Sports',
        action: editComp ? 'edited' : 'added',
        summary: `${editComp ? 'Updated' : 'Created'} competition "${compTitle.trim()}"`,
      }
    );
    setSelectedStandingCompId(id);
    setCompOpen(false);
    showToast(editComp ? 'Competition updated.' : 'Competition created.');
    reload();
  };

  const activeStandingComp = useMemo(
    () =>
      competitions.find((c) => c.id === selectedStandingCompId) ||
      competitions[0] ||
      null,
    [competitions, selectedStandingCompId]
  );

  const standingsTable = useMemo<StandingsRow[]>(() => {
    const map = new Map<string, StandingsRow>();
    const ensureRow = (name: string, isExternal: boolean): StandingsRow => {
      const key = name.trim().toLowerCase();
      const existing = map.get(key);
      if (existing) return existing;
      const fresh: StandingsRow = {
        teamName: name.trim(),
        isInterSchoolOpponent: isExternal,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
      };
      map.set(key, fresh);
      return fresh;
    };

    const relevantMatches = activeStandingComp
      ? matches.filter(
          (m) =>
            m.status === 'Completed' &&
            m.schoolMeta?.competitionId === activeStandingComp.id
        )
      : matches.filter((m) => m.status === 'Completed');

    for (const m of relevantMatches) {
      const homeName = m.schoolMeta?.homeTeamName || 'Home Team';
      const awayName = m.schoolMeta?.awayTeamName || m.schoolMeta?.opponentSchool || 'Away Team';
      const isExternal = m.schoolMeta?.matchType === 'Inter-School';
      const hs = Number(m.schoolMeta?.homeScore) || 0;
      const as = Number(m.schoolMeta?.awayScore) || 0;

      const hRow = ensureRow(homeName, false);
      const aRow = ensureRow(awayName, isExternal);

      hRow.played += 1;
      aRow.played += 1;
      hRow.gf += hs;
      hRow.ga += as;
      aRow.gf += as;
      aRow.ga += hs;

      if (hs > as) {
        hRow.won += 1;
        hRow.points += 3;
        aRow.lost += 1;
      } else if (hs < as) {
        aRow.won += 1;
        aRow.points += 3;
        hRow.lost += 1;
      } else {
        hRow.drawn += 1;
        aRow.drawn += 1;
        hRow.points += 1;
        aRow.points += 1;
      }
    }

    return Array.from(map.values())
      .map((r) => ({ ...r, gd: r.gf - r.ga }))
      .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.teamName.localeCompare(b.teamName));
  }, [matches, activeStandingComp]);

  // Filtered lists
  const qLower = search.trim().toLowerCase();
  const filteredTeams = teams.filter((t) => {
    if (sportFilter !== 'all' && (t.category || '').toLowerCase() !== sportFilter.toLowerCase()) {
      return false;
    }
    if (!qLower) return true;
    return `${t.title} ${t.category || ''} ${t.partyName || ''} ${t.subtitle || ''}`
      .toLowerCase()
      .includes(qLower);
  });

  const filteredPlayers = players.filter((p) => {
    if (sportFilter !== 'all' && (p.category || '').toLowerCase() !== sportFilter.toLowerCase()) {
      return false;
    }
    if (playerTeamFilter !== 'all' && p.schoolMeta?.teamId !== playerTeamFilter) return false;
    if (!qLower) return true;
    return `${p.title} ${p.subtitle || ''} ${p.codeOrRef || ''} ${p.schoolMeta?.position || ''}`
      .toLowerCase()
      .includes(qLower);
  });

  const filteredMatches = matches.filter((m) => {
    if (sportFilter !== 'all' && (m.category || '').toLowerCase() !== sportFilter.toLowerCase()) {
      return false;
    }
    if (!qLower) return true;
    return `${m.title} ${m.subtitle || ''} ${m.category || ''}`.toLowerCase().includes(qLower);
  });

  return (
    <div className="space-y-4">
      <SchoolTermBar terms={terms} activeTerm={activeTerm} onSelectTerm={setActiveTerm} compact />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Sports Teams" value={stats.teams} sub={`${categoryNames.length} sports`} tone="emerald" />
        <SchoolStatCard label="Players" value={stats.players} sub="Linked to Students" tone="blue" />
        <SchoolStatCard label="Matches" value={stats.matches} sub={`${stats.interSchool} inter-school`} tone="amber" />
        <SchoolStatCard label="Competitions" value={stats.competitions} sub={`${stats.completed} results logged`} tone="indigo" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs<SportsTab>
          active={tab}
          onChange={setTab}
          tabs={[
            { key: 'teams', label: 'Categories & Teams', count: teams.length },
            { key: 'players', label: 'Players', count: players.length },
            { key: 'matches', label: 'Matches & Scores', count: matches.length },
            { key: 'competitions', label: 'Competitions & Standings', count: competitions.length },
          ]}
        />

        <div className="flex flex-wrap gap-1.5">
          {tab === 'teams' && adminPerms.add && (
            <>
              <button type="button" onClick={() => setCatOpen(true)} className={schoolSecondaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>Add Sport</span>
              </button>
              <button type="button" onClick={() => openTeamModal()} className={schoolPrimaryBtnCls}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Team</span>
              </button>
            </>
          )}
          {tab === 'players' && adminPerms.add && (
            <button
              type="button"
              onClick={() => {
                setPlayerStudentId(students[0]?.id || '');
                setPlayerTeamId(teams[0]?.id || allTeams[0]?.id || '');
                setPlayerTermId(defaultTerm.id);
                setPlayerOpen(true);
              }}
              className={schoolPrimaryBtnCls}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Register Player</span>
            </button>
          )}
          {tab === 'matches' && adminPerms.add && (
            <button type="button" onClick={() => openMatchModal()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>Schedule Match</span>
            </button>
          )}
          {tab === 'competitions' && adminPerms.add && (
            <button type="button" onClick={() => openCompModal()} className={schoolPrimaryBtnCls}>
              <Plus className="w-3.5 h-3.5" />
              <span>New Competition</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Sport Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search teams, players, matches or opponents..."
            className={`${schoolInputCls} pl-8`}
          />
        </div>
        <select
          value={sportFilter}
          onChange={(e) => setSportFilter(e.target.value)}
          className={`${schoolInputCls} sm:w-44`}
        >
          <option value="all">All Sports</option>
          {categoryNames.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        {tab === 'players' && (
          <select
            value={playerTeamFilter}
            onChange={(e) => setPlayerTeamFilter(e.target.value)}
            className={`${schoolInputCls} sm:w-48`}
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: CATEGORIES & TEAMS                                           */}
      {/* =================================================================== */}
      {tab === 'teams' && (
        <div className="space-y-3">
          {/* Categories Strip */}
          <div className={`${schoolCardCls} space-y-2`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Sports Categories
              </h3>
              {categories.length === 0 && adminPerms.add && (
                <button
                  type="button"
                  onClick={handleSeedDefaultSports}
                  className="text-[11px] font-extrabold text-[#0E6A33] dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Load Common Sports (Football, Basketball, Athletics...)</span>
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categoryNames.map((name) => {
                const customRec = categories.find((c) => c.title === name);
                const count = teams.filter(
                  (t) => (t.category || '').toLowerCase() === name.toLowerCase()
                ).length;
                return (
                  <div
                    key={name}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold ${
                      sportFilter === name
                        ? 'bg-[#0E6A33] text-white border-[#0E6A33]'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSportFilter((f) => (f === name ? 'all' : name))}
                      className="cursor-pointer"
                    >
                      {name} ({count})
                    </button>
                    {customRec && adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: customRec.id, label: `sport "${customRec.title}"` })
                        }
                        className="opacity-60 hover:opacity-100 cursor-pointer"
                        title="Remove category"
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {filteredTeams.length === 0 ? (
            <SchoolEmptyState
              icon={Shield}
              title="No Sports Teams Yet"
              description="Organize school teams (Football, Basketball, Athletics, Volleyball) with coaches and term rosters."
              actionLabel={adminPerms.add ? 'Create First Team' : undefined}
              onAction={() => openTeamModal()}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredTeams.map((team) => {
                const squadCount = players.filter((p) => p.schoolMeta?.teamId === team.id).length;
                return (
                  <div
                    key={team.id}
                    className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {team.title}
                        </h4>
                        <SchoolBadge label={team.category || 'Sport'} tone="emerald" />
                        <SchoolBadge
                          label={team.schoolMeta?.scope || 'School Team'}
                          tone="indigo"
                        />
                        {team.schoolMeta?.termName && (
                          <SchoolBadge label={team.schoolMeta.termName} tone="slate" />
                        )}
                      </div>
                      <p className="text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Division: {team.subtitle || 'Open'} · Coach: {team.partyName || 'Unassigned'} ·{' '}
                        <strong className="text-slate-800 dark:text-slate-200">
                          {squadCount} player{squadCount === 1 ? '' : 's'}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openTeamAttendanceModal(team)}
                        className={schoolSecondaryBtnCls}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Attendance</span>
                      </button>
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => openTeamModal(team)}
                          className={schoolSecondaryBtnCls}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ id: team.id, label: `team "${team.title}"` })
                          }
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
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

      {/* =================================================================== */}
      {/* TAB 2: PLAYERS & ATTENDANCE                                         */}
      {/* =================================================================== */}
      {tab === 'players' && (
        <div className="space-y-2.5">
          {filteredPlayers.length === 0 ? (
            <SchoolEmptyState
              icon={Users}
              title="No Players Registered"
              description="Register students from Student Management into school teams with jersey numbers, positions, and sports fee tracking."
              actionLabel={adminPerms.add ? 'Register First Player' : undefined}
              onAction={() => {
                setPlayerStudentId(students[0]?.id || '');
                setPlayerTeamId(teams[0]?.id || allTeams[0]?.id || '');
                setPlayerTermId(defaultTerm.id);
                setPlayerOpen(true);
              }}
            />
          ) : (
            filteredPlayers.map((p) => {
              const fee = Number(p.amount) || 0;
              const paid = Number(p.amountPaid) || 0;
              const bal = Math.max(0, fee - paid);
              const attCount = Array.isArray(p.schoolMeta?.attendanceDates)
                ? p.schoolMeta.attendanceDates.length
                : 0;
              return (
                <div
                  key={p.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {p.title}
                      </h4>
                      {p.codeOrRef && <SchoolBadge label={p.codeOrRef} tone="slate" />}
                      <SchoolBadge label={p.subtitle || 'Team'} tone="indigo" />
                      {p.schoolMeta?.position && (
                        <SchoolBadge label={p.schoolMeta.position} tone="blue" />
                      )}
                      <SchoolBadge label={`${attCount} sessions`} tone="emerald" />
                      {fee > 0 && (
                        <SchoolBadge
                          label={bal === 0 ? 'Fee Paid' : `Bal: ${formatCurrency(bal, currency)}`}
                          tone={bal === 0 ? 'emerald' : 'amber'}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Class: {p.schoolMeta?.studentClass || '—'} · Guardian: {p.partyName || '—'}
                      {p.schoolMeta?.medicalNote ? ` · Note: ${p.schoolMeta.medicalNote}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {bal > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPayPlayerTarget(p);
                          setPayAmt(String(bal));
                        }}
                        className={schoolPrimaryBtnCls}
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Pay Fee</span>
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: p.id, label: `player "${p.title}"` })}
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: MATCHES & SCORES                                             */}
      {/* =================================================================== */}
      {tab === 'matches' && (
        <div className="space-y-2.5">
          {filteredMatches.length === 0 ? (
            <SchoolEmptyState
              icon={Calendar}
              title="No Matches Scheduled"
              description="Schedule intra-school fixtures or inter-school competitions and record match scores and squad attendance."
              actionLabel={adminPerms.add ? 'Schedule Match' : undefined}
              onAction={() => openMatchModal()}
            />
          ) : (
            filteredMatches.map((m) => {
              const hs = m.schoolMeta?.homeScore;
              const as = m.schoolMeta?.awayScore;
              const hasScore = hs !== undefined && as !== undefined && m.status === 'Completed';
              return (
                <div
                  key={m.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {m.title}
                      </h4>
                      <SchoolBadge
                        label={m.status || 'Scheduled'}
                        tone={
                          m.status === 'Completed'
                            ? 'emerald'
                            : m.status === 'Postponed'
                            ? 'rose'
                            : 'amber'
                        }
                      />
                      <SchoolBadge
                        label={m.schoolMeta?.matchType || 'Match'}
                        tone={m.schoolMeta?.matchType === 'Inter-School' ? 'violet' : 'blue'}
                      />
                      <SchoolBadge label={m.category || 'Sport'} tone="indigo" />
                      {hasScore && (
                        <SchoolBadge label={`Score: ${hs} – ${as}`} tone="emerald" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Date: {m.date || '—'} {m.schoolMeta?.time ? `at ${m.schoolMeta.time}` : ''} ·{' '}
                      Venue: {m.schoolMeta?.venue || '—'}
                      {m.schoolMeta?.competitionTitle ? ` · ${m.schoolMeta.competitionTitle}` : ''}
                    </p>
                    {m.notes && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{m.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {(adminPerms.add || adminPerms.edit) && (
                      <button
                        type="button"
                        onClick={() => openScoreModal(m)}
                        className={schoolPrimaryBtnCls}
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{hasScore ? 'Update Score' : 'Record Score'}</span>
                      </button>
                    )}
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openMatchModal(m)}
                        className={schoolSecondaryBtnCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: m.id, label: `match "${m.title}"` })}
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: COMPETITIONS & STANDINGS                                     */}
      {/* =================================================================== */}
      {tab === 'competitions' && (
        <div className="space-y-4">
          {competitions.length === 0 ? (
            <SchoolEmptyState
              icon={Trophy}
              title="No Competitions Yet"
              description="Create inter-school tournaments or house leagues to organize fixtures and automatically track team standings."
              actionLabel={adminPerms.add ? 'Create Competition' : undefined}
              onAction={() => openCompModal()}
            />
          ) : (
            <div className="space-y-2.5">
              {competitions.map((comp) => (
                <div
                  key={comp.id}
                  className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-2.5`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {comp.title}
                      </h4>
                      <SchoolBadge
                        label={comp.status || 'Ongoing'}
                        tone={comp.status === 'Completed' ? 'emerald' : 'blue'}
                      />
                      <SchoolBadge label={comp.category || 'Sport'} tone="indigo" />
                      <SchoolBadge
                        label={comp.schoolMeta?.scope || 'Inter-School'}
                        tone="violet"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      Host: {comp.subtitle || '—'} · Dates: {comp.date || '—'}
                      {comp.dueOrExpiryDate ? ` → ${comp.dueOrExpiryDate}` : ''}
                      {Number(comp.amount) > 0
                        ? ` · Budget/Fee: ${formatCurrency(Number(comp.amount), currency)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedStandingCompId(comp.id)}
                      className={
                        activeStandingComp?.id === comp.id
                          ? schoolPrimaryBtnCls
                          : schoolSecondaryBtnCls
                      }
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      <span>Standings</span>
                    </button>
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openCompModal(comp)}
                        className={schoolSecondaryBtnCls}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ id: comp.id, label: `competition "${comp.title}"` })
                        }
                        className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Standings Table */}
          <div className={`${schoolCardCls} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  Team Standings{' '}
                  {activeStandingComp ? `— ${activeStandingComp.title}` : '(All Completed Matches)'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Win = 3 pts · Draw = 1 pt · Ranked by Points, Goal/Score Difference &amp; Goals For.
                </p>
              </div>
              {competitions.length > 0 && (
                <select
                  value={activeStandingComp?.id || ''}
                  onChange={(e) => setSelectedStandingCompId(e.target.value)}
                  className={`${schoolInputCls} sm:w-56`}
                >
                  {competitions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {standingsTable.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-5">
                Record completed match scores to automatically populate the standings table.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-emerald-50 dark:bg-emerald-950/50 text-[#0E6A33] dark:text-emerald-300 text-[10.5px]">
                      <th className="text-left px-2.5 py-2 rounded-l-lg">#</th>
                      <th className="text-left px-2.5 py-2">Team / School</th>
                      <th className="text-center px-2 py-2">P</th>
                      <th className="text-center px-2 py-2">W</th>
                      <th className="text-center px-2 py-2">D</th>
                      <th className="text-center px-2 py-2">L</th>
                      <th className="text-center px-2 py-2">GF</th>
                      <th className="text-center px-2 py-2">GA</th>
                      <th className="text-center px-2 py-2">GD</th>
                      <th className="text-center px-2.5 py-2 rounded-r-lg">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {standingsTable.map((row, idx) => (
                      <tr key={row.teamName}>
                        <td className="px-2.5 py-2 font-black text-slate-500">{idx + 1}</td>
                        <td className="px-2.5 py-2 font-extrabold text-slate-900 dark:text-white">
                          <span>{row.teamName}</span>
                          {row.isInterSchoolOpponent && (
                            <span className="ml-1.5 text-[10px] font-bold text-violet-600 dark:text-violet-400">
                              (Visitor)
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-center">{row.played}</td>
                        <td className="px-2 py-2 text-center text-emerald-700 dark:text-emerald-400 font-bold">
                          {row.won}
                        </td>
                        <td className="px-2 py-2 text-center">{row.drawn}</td>
                        <td className="px-2 py-2 text-center text-rose-600">{row.lost}</td>
                        <td className="px-2 py-2 text-center">{row.gf}</td>
                        <td className="px-2 py-2 text-center">{row.ga}</td>
                        <td className="px-2 py-2 text-center">
                          {row.gd > 0 ? `+${row.gd}` : row.gd}
                        </td>
                        <td className="px-2.5 py-2 text-center font-black text-[#0E6A33] dark:text-emerald-400">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODALS                                                              */}
      {/* =================================================================== */}
      <SchoolModal open={catOpen} title="Add Sport Category" onClose={() => setCatOpen(false)}>
        <form onSubmit={handleSaveCategory} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Sport Name *</label>
            <input
              type="text"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Swimming, Rugby, Chess"
              className={schoolInputCls}
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Scoring Unit</label>
            <input
              type="text"
              value={catUnit}
              onChange={(e) => setCatUnit(e.target.value)}
              placeholder="Goals / Points / Sets / Time"
              className={schoolInputCls}
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={catNotes}
              onChange={(e) => setCatNotes(e.target.value)}
              placeholder="Rules or season notes"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCatOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Sport
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Team Modal */}
      <SchoolModal
        open={teamOpen}
        title={editTeam ? 'Edit Sports Team' : 'Create Sports Team'}
        onClose={() => setTeamOpen(false)}
      >
        <form onSubmit={handleSaveTeam} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Team Name *</label>
            <input
              type="text"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Senior Boys Football XI"
              className={schoolInputCls}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Sport Category</label>
              <select
                value={teamCategory}
                onChange={(e) => setTeamCategory(e.target.value)}
                className={schoolInputCls}
              >
                {categoryNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Team Type</label>
              <select
                value={teamScope}
                onChange={(e) =>
                  setTeamScope(
                    e.target.value as 'School Team (Inter-School)' | 'House / Intra-School'
                  )
                }
                className={schoolInputCls}
              >
                <option value="School Team (Inter-School)">School Team (Inter-School)</option>
                <option value="House / Intra-School">House / Intra-School</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Division / Class Scope</label>
              <input
                type="text"
                list="sports-class-divs"
                value={teamDivision}
                onChange={(e) => setTeamDivision(e.target.value)}
                placeholder="e.g. U-17, Senior"
                className={schoolInputCls}
              />
              <datalist id="sports-class-divs">
                {classes.map((c) => (
                  <option key={c.id} value={normalizeClassName(c)} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Term</label>
              <select
                value={teamTermId}
                onChange={(e) => setTeamTermId(e.target.value)}
                className={schoolInputCls}
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Coach (Staff)</label>
              <select
                value={teamCoachId}
                onChange={(e) => setTeamCoachId(e.target.value)}
                className={schoolInputCls}
              >
                <option value="">-- Select staff coach --</option>
                {staff.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.role ? `(${w.role})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {!teamCoachId && (
              <div>
                <label className={schoolLabelCls}>Or Coach Name</label>
                <input
                  type="text"
                  value={teamCoachName}
                  onChange={(e) => setTeamCoachName(e.target.value)}
                  placeholder="Coach name"
                  className={schoolInputCls}
                />
              </div>
            )}
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setTeamOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Team
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Register Player Modal */}
      <SchoolModal
        open={playerOpen}
        title="Register Player"
        subtitle="Uses existing Student Management profiles"
        onClose={() => setPlayerOpen(false)}
      >
        <form onSubmit={handleSavePlayer} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Student *</label>
            <select
              value={playerStudentId}
              onChange={(e) => setPlayerStudentId(e.target.value)}
              className={schoolInputCls}
              required
            >
              <option value="">-- Select student --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} {s.subtitle ? `(${s.subtitle})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Team *</label>
              <select
                value={playerTeamId}
                onChange={(e) => setPlayerTeamId(e.target.value)}
                className={schoolInputCls}
                required
              >
                <option value="">-- Select team --</option>
                {allTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.category})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Term</label>
              <select
                value={playerTermId}
                onChange={(e) => setPlayerTermId(e.target.value)}
                className={schoolInputCls}
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Jersey Number</label>
              <input
                type="text"
                value={playerJersey}
                onChange={(e) => setPlayerJersey(e.target.value)}
                placeholder="e.g. 10"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Position / Event</label>
              <input
                type="text"
                value={playerPosition}
                onChange={(e) => setPlayerPosition(e.target.value)}
                placeholder="e.g. Striker, 100m, Setter"
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Medical / Fitness Note (Optional)</label>
            <input
              type="text"
              value={playerMedical}
              onChange={(e) => setPlayerMedical(e.target.value)}
              placeholder="e.g. Cleared, Asthma inhaler carried"
              className={schoolInputCls}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Sports Fee ({currency})</label>
              <input
                type="number"
                min={0}
                value={playerFee}
                onChange={(e) => setPlayerFee(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Paid Now</label>
              <input
                type="number"
                min={0}
                value={playerPaid}
                onChange={(e) => setPlayerPaid(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Method</label>
              <select
                value={playerPayMethod}
                onChange={(e) => setPlayerPayMethod(e.target.value as PaymentMethod)}
                className={schoolInputCls}
              >
                {SCHOOL_PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>
                    {pm}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPlayerOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Register Player
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Player Fee Payment Modal */}
      <SchoolModal
        open={Boolean(payPlayerTarget)}
        title="Collect Sports Fee"
        subtitle={payPlayerTarget ? `${payPlayerTarget.title} · ${payPlayerTarget.subtitle}` : ''}
        onClose={() => setPayPlayerTarget(null)}
      >
        <form onSubmit={handleRecordPlayerPayment} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Amount ({currency})</label>
            <input
              type="number"
              min={1}
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value)}
              className={schoolInputCls}
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Payment Method</label>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className={schoolInputCls}
            >
              {SCHOOL_PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setPayPlayerTarget(null)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Record Payment
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Team Practice Attendance Checklist Modal */}
      <SchoolModal
        open={Boolean(attModalTeam)}
        title="Team Practice Attendance"
        subtitle={attModalTeam ? attModalTeam.title : ''}
        onClose={() => setAttModalTeam(null)}
      >
        {attModalTeam && (
          <form onSubmit={handleSaveTeamAttendance} className="space-y-3">
            <div>
              <label className={schoolLabelCls}>Session Date</label>
              <input
                type="date"
                value={attDate}
                onChange={(e) => setAttDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {allPlayers
                .filter((p) => p.schoolMeta?.teamId === attModalTeam.id)
                .map((p) => {
                  const checked = attPresentIds.has(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border cursor-pointer text-xs font-bold ${
                        checked
                          ? 'border-[#0E6A33] bg-emerald-50/50 dark:bg-emerald-950/40'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <span>
                        {p.title} {p.codeOrRef ? `(${p.codeOrRef})` : ''}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAttPresentIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(p.id)) next.delete(p.id);
                            else next.add(p.id);
                            return next;
                          })
                        }
                        className="rounded accent-[#0E6A33]"
                      />
                    </label>
                  );
                })}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAttModalTeam(null)}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                Cancel
              </button>
              <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
                Save Attendance
              </button>
            </div>
          </form>
        )}
      </SchoolModal>

      {/* Schedule Match Modal */}
      <SchoolModal
        open={matchOpen}
        title={editMatch ? 'Edit Match' : 'Schedule Match / Fixture'}
        onClose={() => setMatchOpen(false)}
      >
        <form onSubmit={handleSaveMatch} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Match Type</label>
              <select
                value={matchType}
                onChange={(e) => setMatchType(e.target.value as 'Inter-School' | 'Intra-School')}
                className={schoolInputCls}
              >
                <option value="Inter-School">Inter-School Match</option>
                <option value="Intra-School">Intra-School / Friendly</option>
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Sport Category</label>
              <select
                value={matchCategory}
                onChange={(e) => setMatchCategory(e.target.value)}
                className={schoolInputCls}
              >
                {categoryNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Home School Team *</label>
              <select
                value={matchHomeTeamId}
                onChange={(e) => setMatchHomeTeamId(e.target.value)}
                className={schoolInputCls}
                required
              >
                <option value="">-- Select team --</option>
                {allTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.category})
                  </option>
                ))}
              </select>
            </div>
            {matchType === 'Inter-School' ? (
              <div>
                <label className={schoolLabelCls}>Opponent School *</label>
                <input
                  type="text"
                  value={matchOpponentSchool}
                  onChange={(e) => setMatchOpponentSchool(e.target.value)}
                  placeholder="e.g. St. Mary's College"
                  className={schoolInputCls}
                  required
                />
              </div>
            ) : (
              <div>
                <label className={schoolLabelCls}>Away Team</label>
                <select
                  value={matchAwayTeamId}
                  onChange={(e) => setMatchAwayTeamId(e.target.value)}
                  className={schoolInputCls}
                >
                  <option value="">-- Select opponent --</option>
                  {allTeams
                    .filter((t) => t.id !== matchHomeTeamId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Competition (Optional)</label>
              <select
                value={matchCompId}
                onChange={(e) => setMatchCompId(e.target.value)}
                className={schoolInputCls}
              >
                <option value="">Friendly / Standalone</option>
                {allCompetitions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Term</label>
              <select
                value={matchTermId}
                onChange={(e) => setMatchTermId(e.target.value)}
                className={schoolInputCls}
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Date</label>
              <input
                type="date"
                value={matchDate}
                onChange={(e) => setMatchDate(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Time</label>
              <input
                type="time"
                value={matchTime}
                onChange={(e) => setMatchTime(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Venue</label>
              <input
                type="text"
                value={matchVenue}
                onChange={(e) => setMatchVenue(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setMatchOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Match
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Record Score + Match Squad Attendance Modal */}
      <SchoolModal
        open={Boolean(scoreMatch)}
        title="Record Score & Squad Attendance"
        subtitle={scoreMatch?.title || ''}
        onClose={() => setScoreMatch(null)}
      >
        {scoreMatch && (
          <form onSubmit={handleSaveScore} className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className={schoolLabelCls}>
                  {scoreMatch.schoolMeta?.homeTeamName || 'Home'} Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={scoreHome}
                  onChange={(e) => setScoreHome(e.target.value)}
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>
                  {scoreMatch.schoolMeta?.awayTeamName || 'Opponent'} Score
                </label>
                <input
                  type="number"
                  min={0}
                  value={scoreAway}
                  onChange={(e) => setScoreAway(e.target.value)}
                  className={schoolInputCls}
                />
              </div>
              <div>
                <label className={schoolLabelCls}>Status</label>
                <select
                  value={scoreStatus}
                  onChange={(e) =>
                    setScoreStatus(e.target.value as 'Completed' | 'Scheduled' | 'Postponed')
                  }
                  className={schoolInputCls}
                >
                  <option value="Completed">Completed</option>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Postponed">Postponed</option>
                </select>
              </div>
            </div>

            <div>
              <label className={schoolLabelCls}>Match Summary / Scorers / Highlights</label>
              <textarea
                rows={2}
                value={scoreSummary}
                onChange={(e) => setScoreSummary(e.target.value)}
                placeholder="e.g. Goals by Kato (12'), Mugisha (68')"
                className={schoolInputCls}
              />
            </div>

            <div>
              <label className={schoolLabelCls}>Squad Attendance ({matchAttIds.size} present)</label>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {allPlayers
                  .filter(
                    (p) =>
                      p.schoolMeta?.teamId === scoreMatch.schoolMeta?.homeTeamId ||
                      p.schoolMeta?.teamId === scoreMatch.schoolMeta?.awayTeamId
                  )
                  .map((p) => {
                    const checked = matchAttIds.has(p.id);
                    return (
                      <label
                        key={p.id}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-bold cursor-pointer"
                      >
                        <span>
                          {p.title} {p.codeOrRef ? `(${p.codeOrRef})` : ''}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setMatchAttIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(p.id)) next.delete(p.id);
                              else next.add(p.id);
                              return next;
                            })
                          }
                          className="rounded accent-[#0E6A33]"
                        />
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setScoreMatch(null)}
                className={`${schoolSecondaryBtnCls} flex-1`}
              >
                Cancel
              </button>
              <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
                <Check className="w-3.5 h-3.5" />
                <span>Save Result</span>
              </button>
            </div>
          </form>
        )}
      </SchoolModal>

      {/* Competition Modal */}
      <SchoolModal
        open={compOpen}
        title={editComp ? 'Edit Competition' : 'Create Competition'}
        onClose={() => setCompOpen(false)}
      >
        <form onSubmit={handleSaveCompetition} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Competition Title *</label>
            <input
              type="text"
              value={compTitle}
              onChange={(e) => setCompTitle(e.target.value)}
              placeholder="e.g. Regional Inter-School Cup 2026"
              className={schoolInputCls}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Sport Category</label>
              <select
                value={compCategory}
                onChange={(e) => setCompCategory(e.target.value)}
                className={schoolInputCls}
              >
                {categoryNames.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Scope</label>
              <select
                value={compScope}
                onChange={(e) => setCompScope(e.target.value as 'Inter-School' | 'Intra-School')}
                className={schoolInputCls}
              >
                <option value="Inter-School">Inter-School</option>
                <option value="Intra-School">Intra-School / House</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Host / Venue</label>
              <input
                type="text"
                value={compHost}
                onChange={(e) => setCompHost(e.target.value)}
                placeholder="e.g. District Stadium"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Academic Term</label>
              <select
                value={compTermId}
                onChange={(e) => setCompTermId(e.target.value)}
                className={schoolInputCls}
              >
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.academicYear})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={schoolLabelCls}>Start Date</label>
              <input
                type="date"
                value={compStart}
                onChange={(e) => setCompStart(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>End Date</label>
              <input
                type="date"
                value={compEnd}
                onChange={(e) => setCompEnd(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select
                value={compStatus}
                onChange={(e) =>
                  setCompStatus(e.target.value as 'Upcoming' | 'Ongoing' | 'Completed')
                }
                className={schoolInputCls}
              >
                <option value="Upcoming">Upcoming</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>
          {!editComp && (
            <div>
              <label className={schoolLabelCls}>
                Entry / Logistics Expense ({currency}, optional — syncs to Finance)
              </label>
              <input
                type="number"
                min={0}
                value={compExpense}
                onChange={(e) => setCompExpense(e.target.value)}
                className={schoolInputCls}
              />
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCompOpen(false)}
              className={`${schoolSecondaryBtnCls} flex-1`}
            >
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Competition
            </button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Sports Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Sports',
            action: 'deleted',
            summary: `Deleted ${deleteTarget.label}`,
          });
          setDeleteTarget(null);
          showToast('Deleted.');
          reload();
        }}
      />
    </div>
  );
};
