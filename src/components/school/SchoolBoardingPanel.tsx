import React, { useMemo, useState } from 'react';
import {
  BedDouble,
  Building,
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { SectorRecord } from '../../types';
import { ConfirmActionModal } from '../ConfirmActionModal';
import {
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolStudents,
  makeSchoolRecordId,
  saveSchoolRecord,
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

type BoardingTab = 'dorms' | 'allocations' | 'records';

interface DormRoom {
  id: string;
  name: string;
  beds: number;
}

const BOARDING_RECORD_TYPES = [
  'Roll Call',
  'Exeat / Leave',
  'Sickbay / Medical',
  'Inspection',
  'Discipline',
  'Maintenance',
];

export const SchoolBoardingPanel: React.FC<SchoolModuleProps> = ({
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<BoardingTab>('dorms');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const dorms = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.BD_DORMS), [tick]);
  const allocations = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.BD_ALLOCATIONS), [tick]);
  const records = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.BD_RECORDS), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staff = useMemo(() => getSchoolStaff(), [tick]);

  // Dorm modal
  const [dormOpen, setDormOpen] = useState(false);
  const [editDorm, setEditDorm] = useState<SectorRecord | null>(null);
  const [dormName, setDormName] = useState('');
  const [dormGender, setDormGender] = useState('Mixed');
  const [dormWardenId, setDormWardenId] = useState('');
  const [dormWardenName, setDormWardenName] = useState('');
  const [dormRoomsText, setDormRoomsText] = useState('');
  const [dormNotes, setDormNotes] = useState('');

  // Allocation modal
  const [allocOpen, setAllocOpen] = useState(false);
  const [allocStudentId, setAllocStudentId] = useState('');
  const [allocDormId, setAllocDormId] = useState('');
  const [allocRoomName, setAllocRoomName] = useState('');
  const [allocBedNo, setAllocBedNo] = useState('');
  const [allocCheckIn, setAllocCheckIn] = useState(todayIsoDate());
  const [allocNotes, setAllocNotes] = useState('');

  // Boarding record modal
  const [recOpen, setRecOpen] = useState(false);
  const [recType, setRecType] = useState(BOARDING_RECORD_TYPES[0]);
  const [recTitle, setRecTitle] = useState('');
  const [recDormId, setRecDormId] = useState('');
  const [recStudentId, setRecStudentId] = useState('');
  const [recDate, setRecDate] = useState(todayIsoDate());
  const [recStatus, setRecStatus] = useState('Open');
  const [recNotes, setRecNotes] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const parseRooms = (d: SectorRecord): DormRoom[] => {
    const raw = d.schoolMeta?.rooms;
    if (Array.isArray(raw)) {
      return raw.filter((r) => r && r.name && Number(r.beds) > 0);
    }
    return [];
  };

  const occupiedByDorm = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of allocations) {
      if (a.status === 'Checked Out') continue;
      const dId = String(a.schoolMeta?.dormId || '');
      if (dId) map.set(dId, (map.get(dId) || 0) + 1);
    }
    return map;
  }, [allocations]);

  const occupiedByRoom = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of allocations) {
      if (a.status === 'Checked Out') continue;
      const key = `${a.schoolMeta?.dormId || ''}::${a.schoolMeta?.roomName || ''}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [allocations]);

  const stats = useMemo(() => {
    let totalBeds = 0;
    let totalRooms = 0;
    for (const d of dorms) {
      const rooms = parseRooms(d);
      totalRooms += rooms.length;
      for (const r of rooms) totalBeds += Math.max(0, Number(r.beds) || 0);
    }
    const occupied = allocations.filter((a) => a.status !== 'Checked Out').length;
    const available = Math.max(0, totalBeds - occupied);
    const pct = totalBeds > 0 ? Math.min(100, Math.round((occupied / totalBeds) * 100)) : 0;
    return { dorms: dorms.length, totalRooms, totalBeds, occupied, available, pct };
  }, [dorms, allocations]);

  const openDormForm = (d?: SectorRecord) => {
    setEditDorm(d || null);
    setDormName(d?.title || '');
    setDormGender(d?.category || 'Mixed');
    setDormWardenId(String(d?.schoolMeta?.wardenWorkerId || ''));
    setDormWardenName(d?.partyName || '');
    if (d) {
      const rooms = parseRooms(d);
      setDormRoomsText(rooms.map((r) => `${r.name}:${r.beds}`).join(', '));
    } else {
      setDormRoomsText('');
    }
    setDormNotes(d?.notes || '');
    setDormOpen(true);
  };

  const handleSaveDorm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dormName.trim()) {
      showToast('Enter dormitory name.');
      return;
    }
    const rawChunks = dormRoomsText
      .split(',')
      .map((chunk) => chunk.trim())
      .filter(Boolean);
    const rooms: DormRoom[] = [];
    for (let idx = 0; idx < rawChunks.length; idx++) {
      const chunk = rawChunks[idx];
      const [namePart, bedsPart] = chunk.split(':');
      const name = (namePart || '').trim();
      const beds = Number((bedsPart || '').trim());
      if (!name || !Number.isFinite(beds) || beds < 1) {
        showToast('Use Name:Beds format for each room (e.g. Room 1:8, Room 2:10).');
        return;
      }
      rooms.push({
        id: `rm-${idx + 1}`,
        name,
        beds: Math.floor(beds),
      });
    }
    const totalBeds = rooms.reduce((sum, r) => sum + r.beds, 0);

    saveSchoolRecord(
      {
        id: editDorm?.id || makeSchoolRecordId('dorm'),
        sectionKey: SCHOOL_SECTION_KEYS.BD_DORMS,
        title: dormName.trim(),
        subtitle: `${rooms.length} room${rooms.length === 1 ? '' : 's'} · ${totalBeds} beds`,
        category: dormGender,
        partyName: dormWardenName.trim() || undefined,
        quantity: totalBeds,
        unit: 'beds',
        status: 'Active',
        notes: dormNotes.trim() || undefined,
        schoolMeta: {
          rooms,
          wardenWorkerId: dormWardenId || undefined,
        },
        createdAt: editDorm?.createdAt,
      },
      {
        module: 'Boarding Management',
        action: editDorm ? 'edited' : 'added',
        summary: `${editDorm ? 'Updated' : 'Created'} dormitory "${dormName.trim()}" (${totalBeds} beds)`,
      }
    );
    setDormOpen(false);
    showToast(editDorm ? 'Dormitory updated.' : 'Dormitory created.');
    reload();
  };

  const openAllocForm = (defaultDorm?: SectorRecord) => {
    const dorm = defaultDorm || dorms[0];
    setAllocStudentId(students[0]?.id || '');
    setAllocDormId(dorm?.id || '');
    const rooms = dorm ? parseRooms(dorm) : [];
    setAllocRoomName(rooms[0]?.name || '');
    setAllocBedNo('');
    setAllocCheckIn(todayIsoDate());
    setAllocNotes('');
    setAllocOpen(true);
  };

  const handleSaveAllocation = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === allocStudentId);
    const dorm = dorms.find((d) => d.id === allocDormId);
    if (!stu || !dorm) {
      showToast('Select both a student and a dormitory.');
      return;
    }
    const rooms = parseRooms(dorm);
    if (rooms.length === 0) {
      showToast(`Add rooms and bed counts to "${dorm.title}" first before assigning beds.`);
      return;
    }
    const chosenRoom = rooms.find((r) => r.name === allocRoomName) || rooms[0];
    const roomOccupied = occupiedByRoom.get(`${dorm.id}::${chosenRoom.name}`) || 0;
    if (roomOccupied >= chosenRoom.beds) {
      showToast(`${chosenRoom.name} in ${dorm.title} is full (${chosenRoom.beds}/${chosenRoom.beds} beds).`);
      return;
    }

    // Prevent duplicate active allocation for the same student
    const existing = allocations.find(
      (a) => a.status !== 'Checked Out' && a.schoolMeta?.studentId === stu.id
    );
    if (existing) {
      showToast(`${stu.title} is already assigned to ${existing.subtitle}. Check out first to reassign.`);
      return;
    }

    saveSchoolRecord(
      {
        id: makeSchoolRecordId('bdalloc'),
        sectionKey: SCHOOL_SECTION_KEYS.BD_ALLOCATIONS,
        title: stu.title,
        subtitle: `${dorm.title} · ${chosenRoom.name}${allocBedNo.trim() ? ` · Bed ${allocBedNo.trim()}` : ''}`,
        category: stu.subtitle || 'Student',
        partyName: stu.partyName || undefined,
        partyPhone: stu.partyPhone || undefined,
        date: allocCheckIn,
        status: 'Boarded',
        notes: allocNotes.trim() || undefined,
        schoolMeta: {
          studentId: stu.id,
          dormId: dorm.id,
          dormName: dorm.title,
          roomName: chosenRoom.name,
          bedNo: allocBedNo.trim() || undefined,
        },
      },
      {
        module: 'Boarding Management',
        action: 'added',
        summary: `Assigned ${stu.title} to ${dorm.title} (${chosenRoom.name})`,
      }
    );
    setAllocOpen(false);
    setTab('allocations');
    showToast(`${stu.title} allocated to ${chosenRoom.name}.`);
    reload();
  };

  const handleToggleCheckout = (a: SectorRecord) => {
    const nextStatus = a.status === 'Checked Out' ? 'Boarded' : 'Checked Out';
    saveSchoolRecord(
      { ...a, status: nextStatus },
      {
        module: 'Boarding Management',
        action: 'edited',
        summary: `${nextStatus === 'Checked Out' ? 'Checked out' : 'Re-admitted'} ${a.title} (${a.subtitle})`,
      }
    );
    showToast(`${a.title} marked as ${nextStatus}.`);
    reload();
  };

  const handleSaveRecord = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) {
      showToast('Enter a short title or summary.');
      return;
    }
    const dorm = dorms.find((d) => d.id === recDormId);
    const stu = students.find((s) => s.id === recStudentId);
    saveSchoolRecord(
      {
        id: makeSchoolRecordId('bdrec'),
        sectionKey: SCHOOL_SECTION_KEYS.BD_RECORDS,
        title: recTitle.trim(),
        subtitle: [dorm?.title, stu?.title].filter(Boolean).join(' · ') || undefined,
        category: recType,
        date: recDate,
        status: recStatus,
        notes: recNotes.trim() || undefined,
        schoolMeta: {
          dormId: dorm?.id || undefined,
          studentId: stu?.id || undefined,
        },
      },
      {
        module: 'Boarding Management',
        action: 'added',
        summary: `Boarding ${recType}: ${recTitle.trim()}`,
      }
    );
    setRecOpen(false);
    setRecTitle('');
    setRecNotes('');
    showToast('Boarding record saved.');
    reload();
  };

  const filteredAllocations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allocations.filter((a) => {
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.subtitle || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
      );
    });
  }, [allocations, search]);

  const selectedAllocDorm = dorms.find((d) => d.id === allocDormId);
  const selectedAllocRooms = selectedAllocDorm ? parseRooms(selectedAllocDorm) : [];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Dormitories" value={stats.dorms} sub={`${stats.totalRooms} rooms`} tone="slate" />
        <SchoolStatCard label="Occupied Beds" value={stats.occupied} sub={`${stats.pct}% full`} tone="blue" />
        <SchoolStatCard label="Available Beds" value={stats.available} sub={`of ${stats.totalBeds} total`} tone="emerald" />
        <SchoolStatCard label="Boarding Logs" value={records.length} sub="Exeat, roll call & more" tone="indigo" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs
          tabs={[
            { key: 'dorms', label: 'Dormitories & Rooms', count: dorms.length },
            { key: 'allocations', label: 'Bed Allocations', count: allocations.length },
            { key: 'records', label: 'Boarding Records', count: records.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {adminPerms.add && (
          <button
            type="button"
            disabled={tab === 'allocations' && (dorms.length === 0 || students.length === 0)}
            onClick={() =>
              tab === 'dorms'
                ? openDormForm()
                : tab === 'allocations'
                ? openAllocForm()
                : setRecOpen(true)
            }
            className={schoolPrimaryBtnCls}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {tab === 'dorms' ? 'Add Dormitory' : tab === 'allocations' ? 'Assign Bed' : 'Add Log'}
            </span>
          </button>
        )}
      </div>

      {/* DORMITORIES TAB */}
      {tab === 'dorms' && (
        <div className="space-y-2.5">
          {dorms.length === 0 ? (
            <SchoolEmptyState
              icon={Building}
              title="No Dormitories Created"
              description="Add boarding houses, dormitories, rooms, and bed capacities to track live occupancy and allocate students."
              actionLabel={adminPerms.add ? 'Create First Dormitory' : undefined}
              onAction={adminPerms.add ? () => openDormForm() : undefined}
            />
          ) : (
            dorms.map((d) => {
              const rooms = parseRooms(d);
              const totalBeds = rooms.reduce((s, r) => s + r.beds, 0);
              const occ = occupiedByDorm.get(d.id) || 0;
              const pct = totalBeds > 0 ? Math.min(100, Math.round((occ / totalBeds) * 100)) : 0;
              return (
                <div key={d.id} className={`${schoolCardCls} space-y-3`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{d.title}</h4>
                        <SchoolBadge label={d.category || 'Mixed'} tone="indigo" />
                        <SchoolBadge
                          label={totalBeds > 0 ? `${occ}/${totalBeds} occupied` : 'No rooms/beds set'}
                          tone={totalBeds === 0 ? 'slate' : occ >= totalBeds ? 'rose' : 'emerald'}
                        />
                      </div>
                      {d.partyName && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Matron / Warden: {d.partyName}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {adminPerms.add && students.length > 0 && occ < totalBeds && (
                        <button
                          type="button"
                          onClick={() => openAllocForm(d)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold cursor-pointer"
                        >
                          Assign
                        </button>
                      )}
                      {adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => openDormForm(d)}
                          className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: d.id, label: `dormitory "${d.title}"` })}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Occupancy bar */}
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-[#0E6A33]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {rooms.map((r) => {
                        const rOcc = occupiedByRoom.get(`${d.id}::${r.name}`) || 0;
                        return (
                          <span
                            key={r.id}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-700 dark:text-slate-200"
                          >
                            <BedDouble className="w-3 h-3 text-[#0E6A33]" />
                            {r.name}: {rOcc}/{r.beds}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ALLOCATIONS TAB */}
      {tab === 'allocations' && (
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, dormitory, room, or class..."
              className={`${schoolInputCls} pl-9`}
            />
          </div>
          {filteredAllocations.length === 0 ? (
            <SchoolEmptyState
              icon={Users}
              title="No Bed Allocations Yet"
              description="Assign registered students to dormitories, rooms, and beds to track occupancy automatically."
              actionLabel={adminPerms.add && dorms.length > 0 && students.length > 0 ? 'Assign Student' : undefined}
              onAction={() => openAllocForm()}
            />
          ) : (
            filteredAllocations.map((a) => (
              <div key={a.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{a.title}</h4>
                    <SchoolBadge label={a.category || 'Student'} tone="slate" />
                    <SchoolBadge
                      label={a.status || 'Boarded'}
                      tone={a.status === 'Checked Out' ? 'slate' : 'emerald'}
                    />
                  </div>
                  <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {a.subtitle} {a.date ? `· Since ${a.date}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => handleToggleCheckout(a)}
                      className={schoolSecondaryBtnCls}
                    >
                      {a.status === 'Checked Out' ? 'Re-admit' : 'Check Out'}
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: a.id, label: `allocation for "${a.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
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

      {/* BOARDING RECORDS TAB */}
      {tab === 'records' && (
        <div className="space-y-2.5">
          {records.length === 0 ? (
            <SchoolEmptyState
              icon={ClipboardList}
              title="No Boarding Logs Yet"
              description="Record exeat/leave passes, night roll calls, sickbay visits, room inspections, and maintenance logs."
              actionLabel={adminPerms.add ? 'Add Boarding Log' : undefined}
              onAction={() => setRecOpen(true)}
            />
          ) : (
            records.map((r) => (
              <div key={r.id} className={`${schoolCardCls} flex items-start justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.title}</h4>
                    <SchoolBadge label={r.category || 'Record'} tone="indigo" />
                    <SchoolBadge
                      label={r.status || 'Open'}
                      tone={r.status === 'Closed' ? 'emerald' : 'amber'}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {[r.date, r.subtitle].filter(Boolean).join(' · ')}
                  </p>
                  {r.notes && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{r.notes}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {adminPerms.edit && r.status !== 'Closed' && (
                    <button
                      type="button"
                      onClick={() => {
                        saveSchoolRecord(
                          { ...r, status: 'Closed' },
                          { module: 'Boarding Management', action: 'edited', summary: `Closed log "${r.title}"` }
                        );
                        reload();
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#0E6A33] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-extrabold cursor-pointer"
                    >
                      Close
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: r.id, label: `boarding log "${r.title}"` })}
                      className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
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

      {/* Dorm Modal */}
      <SchoolModal
        open={dormOpen}
        title={editDorm ? 'Edit Dormitory' : 'Create Dormitory'}
        subtitle="Define rooms and bed counts using Name:Beds format"
        onClose={() => setDormOpen(false)}
      >
        <form onSubmit={handleSaveDorm} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Dormitory Name *</label>
              <input
                type="text"
                value={dormName}
                onChange={(e) => setDormName(e.target.value)}
                placeholder="e.g. Victoria House"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Wing / Gender</label>
              <select value={dormGender} onChange={(e) => setDormGender(e.target.value)} className={schoolInputCls}>
                <option value="Boys">Boys</option>
                <option value="Girls">Girls</option>
                <option value="Mixed">Mixed</option>
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Rooms &amp; Beds (optional, e.g. Room 1:8, Room 2:10)</label>
            <input
              type="text"
              value={dormRoomsText}
              onChange={(e) => setDormRoomsText(e.target.value)}
              placeholder="e.g. Room 1:8, Room 2:10"
              className={schoolInputCls}
            />
          </div>
          {staff.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Select Matron / Warden from Staff</label>
              <select
                value={dormWardenId}
                onChange={(e) => {
                  const id = e.target.value;
                  setDormWardenId(id);
                  const w = staff.find((s) => s.id === id);
                  if (w) setDormWardenName(w.name);
                }}
                className={schoolInputCls}
              >
                <option value="">Manual entry below</option>
                {staff.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role || 'Staff'})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={schoolLabelCls}>Matron / Warden Name</label>
            <input
              type="text"
              value={dormWardenName}
              onChange={(e) => setDormWardenName(e.target.value)}
              placeholder="e.g. Ms. Grace Namuli"
              className={schoolInputCls}
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={dormNotes}
              onChange={(e) => setDormNotes(e.target.value)}
              placeholder="Floor, facility rules, curfew notes..."
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setDormOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Dormitory
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Assign Bed Modal */}
      <SchoolModal
        open={allocOpen}
        title="Assign Student Bed"
        onClose={() => setAllocOpen(false)}
      >
        <form onSubmit={handleSaveAllocation} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Student *</label>
            <select value={allocStudentId} onChange={(e) => setAllocStudentId(e.target.value)} className={schoolInputCls} required>
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} {s.subtitle ? `· ${s.subtitle}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Dormitory *</label>
              <select
                value={allocDormId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAllocDormId(id);
                  const d = dorms.find((x) => x.id === id);
                  const r = d ? parseRooms(d) : [];
                  setAllocRoomName(r[0]?.name || '');
                }}
                className={schoolInputCls}
                required
              >
                {dorms.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Room *</label>
              <select value={allocRoomName} onChange={(e) => setAllocRoomName(e.target.value)} className={schoolInputCls} required>
                {selectedAllocRooms.map((r) => {
                  const rOcc = occupiedByRoom.get(`${allocDormId}::${r.name}`) || 0;
                  return (
                    <option key={r.id} value={r.name}>
                      {r.name} ({rOcc}/{r.beds} used)
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Bed / Bunk Label</label>
              <input
                type="text"
                value={allocBedNo}
                onChange={(e) => setAllocBedNo(e.target.value)}
                placeholder="e.g. B-04 (Lower)"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Check-in Date</label>
              <input type="date" value={allocCheckIn} onChange={(e) => setAllocCheckIn(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={allocNotes}
              onChange={(e) => setAllocNotes(e.target.value)}
              placeholder="Medical or locker notes..."
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setAllocOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Allocate Bed
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Boarding Log Modal */}
      <SchoolModal
        open={recOpen}
        title="Add Boarding Record"
        onClose={() => setRecOpen(false)}
      >
        <form onSubmit={handleSaveRecord} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Record Type</label>
              <select value={recType} onChange={(e) => setRecType(e.target.value)} className={schoolInputCls}>
                {BOARDING_RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select value={recStatus} onChange={(e) => setRecStatus(e.target.value)} className={schoolInputCls}>
                <option value="Open">Open</option>
                <option value="Closed">Closed</option>
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Summary / Title *</label>
            <input
              type="text"
              value={recTitle}
              onChange={(e) => setRecTitle(e.target.value)}
              placeholder="e.g. Weekend exeat pass / Broken bunk bed"
              className={schoolInputCls}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Dormitory (optional)</label>
              <select value={recDormId} onChange={(e) => setRecDormId(e.target.value)} className={schoolInputCls}>
                <option value="">All / None</option>
                {dorms.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Student (optional)</label>
              <select value={recStudentId} onChange={(e) => setRecStudentId(e.target.value)} className={schoolInputCls}>
                <option value="">None</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Date</label>
            <input type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} className={schoolInputCls} />
          </div>
          <div>
            <label className={schoolLabelCls}>Details / Notes</label>
            <textarea
              rows={2}
              value={recNotes}
              onChange={(e) => setRecNotes(e.target.value)}
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setRecOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Record
            </button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Boarding Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Boarding Management',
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
