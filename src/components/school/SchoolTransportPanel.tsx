import React, { useMemo, useState } from 'react';
import {
  Bus,
  Edit3,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import { PaymentMethod, SectorRecord } from '../../types';
import { formatCurrency } from '../../utils/currencies';
import { ConfirmActionModal } from '../ConfirmActionModal';
import {
  SCHOOL_PAYMENT_METHODS,
  SCHOOL_SECTION_KEYS,
  SchoolModuleProps,
  deleteSchoolRecord,
  getSchoolRecords,
  getSchoolStaff,
  getSchoolStudents,
  makeSchoolRecordId,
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

type TransportTab = 'assignments' | 'routes' | 'vehicles';

export const SchoolTransportPanel: React.FC<SchoolModuleProps> = ({
  currency,
  adminPerms,
  onDataChanged,
  showToast,
}) => {
  const [tab, setTab] = useState<TransportTab>('assignments');
  const [search, setSearch] = useState('');
  const [tick, setTick] = useState(0);

  const reload = () => {
    setTick((t) => t + 1);
    onDataChanged();
  };

  const vehicles = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TR_VEHICLES), [tick]);
  const routes = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TR_ROUTES), [tick]);
  const assignments = useMemo(() => getSchoolRecords(SCHOOL_SECTION_KEYS.TR_ASSIGNMENTS), [tick]);
  const students = useMemo(() => getSchoolStudents(), [tick]);
  const staff = useMemo(() => getSchoolStaff(), [tick]);

  // Vehicle modal
  const [vehOpen, setVehOpen] = useState(false);
  const [editVeh, setEditVeh] = useState<SectorRecord | null>(null);
  const [vehName, setVehName] = useState('');
  const [vehPlate, setVehPlate] = useState('');
  const [vehCapacity, setVehCapacity] = useState('30');
  const [vehDriverWorkerId, setVehDriverWorkerId] = useState('');
  const [vehDriverName, setVehDriverName] = useState('');
  const [vehDriverPhone, setVehDriverPhone] = useState('');
  const [vehStatus, setVehStatus] = useState('Active');
  const [vehNotes, setVehNotes] = useState('');

  // Route modal
  const [routeOpen, setRouteOpen] = useState(false);
  const [editRoute, setEditRoute] = useState<SectorRecord | null>(null);
  const [routeName, setRouteName] = useState('');
  const [routeStops, setRouteStops] = useState('');
  const [routeFee, setRouteFee] = useState('');
  const [routeVehicleId, setRouteVehicleId] = useState('');
  const [routeNotes, setRouteNotes] = useState('');

  // Assignment modal
  const [asgOpen, setAsgOpen] = useState(false);
  const [asgStudentId, setAsgStudentId] = useState('');
  const [asgRouteId, setAsgRouteId] = useState('');
  const [asgStop, setAsgStop] = useState('');
  const [asgFee, setAsgFee] = useState('');
  const [asgPaid, setAsgPaid] = useState('0');
  const [asgDueDate, setAsgDueDate] = useState('');
  const [asgMethod, setAsgMethod] = useState<PaymentMethod>('Cash');
  const [asgSyncFinance, setAsgSyncFinance] = useState(true);

  // Payment modal
  const [payTarget, setPayTarget] = useState<SectorRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payDate, setPayDate] = useState(todayIsoDate());

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);

  const stats = useMemo(() => {
    let billed = 0;
    let collected = 0;
    for (const a of assignments) {
      billed += Number(a.amount) || 0;
      collected += Number(a.amountPaid) || 0;
    }
    return {
      vehicles: vehicles.length,
      routes: routes.length,
      students: assignments.length,
      billed,
      collected,
      balance: Math.max(0, billed - collected),
    };
  }, [vehicles, routes, assignments]);

  const filteredAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assignments.filter((a) => {
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        (a.subtitle || '').toLowerCase().includes(q) ||
        (a.category || '').toLowerCase().includes(q)
      );
    });
  }, [assignments, search]);

  const openVehicleForm = (v?: SectorRecord) => {
    setEditVeh(v || null);
    setVehName(v?.title || '');
    setVehPlate(v?.codeOrRef || '');
    setVehCapacity(String(v?.quantity ?? 30));
    setVehDriverWorkerId(String(v?.schoolMeta?.driverWorkerId || ''));
    setVehDriverName(v?.partyName || '');
    setVehDriverPhone(v?.partyPhone || '');
    setVehStatus(v?.status || 'Active');
    setVehNotes(v?.notes || '');
    setVehOpen(true);
  };

  const handleSaveVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vehName.trim()) {
      showToast('Enter vehicle name or model.');
      return;
    }
    saveSchoolRecord(
      {
        id: editVeh?.id || makeSchoolRecordId('veh'),
        sectionKey: SCHOOL_SECTION_KEYS.TR_VEHICLES,
        title: vehName.trim(),
        codeOrRef: vehPlate.trim() || undefined,
        quantity: Math.max(1, Number(vehCapacity) || 1),
        unit: 'seats',
        partyName: vehDriverName.trim() || undefined,
        partyPhone: vehDriverPhone.trim() || undefined,
        status: vehStatus,
        notes: vehNotes.trim() || undefined,
        schoolMeta: {
          driverWorkerId: vehDriverWorkerId || undefined,
        },
        createdAt: editVeh?.createdAt,
      },
      {
        module: 'Transport Management',
        action: editVeh ? 'edited' : 'added',
        summary: `${editVeh ? 'Updated' : 'Added'} vehicle "${vehName.trim()}" (${vehPlate.trim() || 'no plate'})`,
      }
    );
    setVehOpen(false);
    showToast(editVeh ? 'Vehicle updated.' : 'Vehicle added.');
    reload();
  };

  const openRouteForm = (r?: SectorRecord) => {
    setEditRoute(r || null);
    setRouteName(r?.title || '');
    setRouteStops(Array.isArray(r?.schoolMeta?.stops) ? r!.schoolMeta!.stops.join(', ') : r?.subtitle || '');
    setRouteFee(r?.amount !== undefined ? String(r.amount) : '');
    setRouteVehicleId(String(r?.schoolMeta?.vehicleId || vehicles[0]?.id || ''));
    setRouteNotes(r?.notes || '');
    setRouteOpen(true);
  };

  const handleSaveRoute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!routeName.trim()) {
      showToast('Enter route name.');
      return;
    }
    const stops = routeStops
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const vehicle = vehicles.find((v) => v.id === routeVehicleId);
    saveSchoolRecord(
      {
        id: editRoute?.id || makeSchoolRecordId('route'),
        sectionKey: SCHOOL_SECTION_KEYS.TR_ROUTES,
        title: routeName.trim(),
        subtitle: stops.join(' → ') || undefined,
        partyName: vehicle?.title || undefined,
        amount: Math.max(0, Number(routeFee) || 0),
        status: 'Active',
        notes: routeNotes.trim() || undefined,
        schoolMeta: {
          stops,
          vehicleId: routeVehicleId || undefined,
        },
        createdAt: editRoute?.createdAt,
      },
      {
        module: 'Transport Management',
        action: editRoute ? 'edited' : 'added',
        summary: `${editRoute ? 'Updated' : 'Added'} transport route "${routeName.trim()}"`,
      }
    );
    setRouteOpen(false);
    showToast(editRoute ? 'Route updated.' : 'Transport route created.');
    reload();
  };

  const openAssignForm = () => {
    const firstRoute = routes[0];
    setAsgStudentId(students[0]?.id || '');
    setAsgRouteId(firstRoute?.id || '');
    const stops: string[] = Array.isArray(firstRoute?.schoolMeta?.stops) ? firstRoute.schoolMeta.stops : [];
    setAsgStop(stops[0] || '');
    setAsgFee(firstRoute?.amount ? String(firstRoute.amount) : '');
    setAsgPaid('0');
    setAsgDueDate('');
    setAsgMethod('Cash');
    setAsgSyncFinance(true);
    setAsgOpen(true);
  };

  const handleSaveAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.id === asgStudentId);
    const route = routes.find((r) => r.id === asgRouteId);
    if (!student || !route) {
      showToast('Select both a student and a route.');
      return;
    }
    const fee = Math.max(0, Number(asgFee) || 0);
    const paid = Math.min(fee, Math.max(0, Number(asgPaid) || 0));
    const id = makeSchoolRecordId('trasg');
    const status = fee === 0 || paid >= fee ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';

    if (asgSyncFinance && fee > 0) {
      syncSchoolFeeToFinance({
        sourceRefId: id,
        categoryLabel: 'Transport Fee',
        studentName: student.title,
        parentPhone: student.partyPhone,
        itemLabel: `${route.title}${asgStop ? ` (${asgStop})` : ''}`,
        totalAmount: fee,
        totalPaid: paid,
        paymentDelta: paid,
        paymentMethod: asgMethod,
        date: todayIsoDate(),
        dueDate: asgDueDate || undefined,
        syncDebt: true,
        syncMoneyTx: paid > 0,
      });
    }

    saveSchoolRecord(
      {
        id,
        sectionKey: SCHOOL_SECTION_KEYS.TR_ASSIGNMENTS,
        title: student.title,
        subtitle: `${route.title}${asgStop ? ` · ${asgStop}` : ''}`,
        category: student.subtitle || 'Student',
        partyName: student.partyName || undefined,
        partyPhone: student.partyPhone || undefined,
        amount: fee,
        amountPaid: paid,
        date: todayIsoDate(),
        dueOrExpiryDate: asgDueDate || undefined,
        status,
        schoolMeta: {
          studentId: student.id,
          routeId: route.id,
          routeName: route.title,
          stop: asgStop.trim() || undefined,
          syncedToFinance: asgSyncFinance,
        },
      },
      {
        module: 'Transport Management',
        action: 'added',
        summary: `Assigned ${student.title} to route "${route.title}"`,
      }
    );
    setAsgOpen(false);
    showToast(`${student.title} assigned to ${route.title}.`);
    reload();
  };

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const add = Math.max(0, Number(payAmount) || 0);
    if (add <= 0) {
      showToast('Enter a payment amount greater than 0.');
      return;
    }
    const total = Number(payTarget.amount) || 0;
    const nextPaid = Math.min(total, (Number(payTarget.amountPaid) || 0) + add);
    const status = nextPaid >= total ? 'Paid' : 'Partial';

    if (payTarget.schoolMeta?.syncedToFinance !== false) {
      syncSchoolFeeToFinance({
        sourceRefId: payTarget.id,
        categoryLabel: 'Transport Fee',
        studentName: payTarget.title,
        parentPhone: payTarget.partyPhone,
        itemLabel: payTarget.subtitle || 'School Transport',
        totalAmount: total,
        totalPaid: nextPaid,
        paymentDelta: add,
        paymentMethod: payMethod,
        date: payDate,
        dueDate: payTarget.dueOrExpiryDate,
        syncDebt: true,
        syncMoneyTx: true,
      });
    }

    saveSchoolRecord(
      {
        ...payTarget,
        amountPaid: nextPaid,
        status,
      },
      {
        module: 'Transport Management',
        action: 'edited',
        summary: `Transport payment ${formatCurrency(add, currency)} from ${payTarget.title}`,
      }
    );
    setPayTarget(null);
    setPayAmount('');
    showToast('Transport payment recorded.');
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <SchoolStatCard label="Vehicles" value={stats.vehicles} sub={`${stats.routes} routes`} tone="slate" />
        <SchoolStatCard label="Riders" value={stats.students} sub="Assigned students" tone="blue" />
        <SchoolStatCard label="Collected" value={formatCurrency(stats.collected, currency)} sub="Transport fees" tone="emerald" />
        <SchoolStatCard
          label="Balance Due"
          value={formatCurrency(stats.balance, currency)}
          sub={stats.balance > 0 ? 'Outstanding' : 'All settled'}
          tone={stats.balance > 0 ? 'amber' : 'emerald'}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <SchoolSubTabs
          tabs={[
            { key: 'assignments', label: 'Students & Fees', count: assignments.length },
            { key: 'routes', label: 'Routes & Stops', count: routes.length },
            { key: 'vehicles', label: 'Vehicles & Drivers', count: vehicles.length },
          ]}
          active={tab}
          onChange={setTab}
        />

        {adminPerms.add && (
          <button
            type="button"
            onClick={() =>
              tab === 'vehicles'
                ? openVehicleForm()
                : tab === 'routes'
                ? openRouteForm()
                : openAssignForm()
            }
            disabled={tab === 'assignments' && (routes.length === 0 || students.length === 0)}
            className={schoolPrimaryBtnCls}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>
              {tab === 'vehicles' ? 'Add Vehicle' : tab === 'routes' ? 'Add Route' : 'Assign Student'}
            </span>
          </button>
        )}
      </div>

      {tab === 'assignments' && (
        <>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, route, stop, or class..."
              className={`${schoolInputCls} pl-9`}
            />
          </div>

          {filteredAssignments.length === 0 ? (
            <SchoolEmptyState
              icon={Users}
              title="No Students Assigned to Routes"
              description={
                routes.length === 0
                  ? 'Create a transport route first, then assign students and track transport fees.'
                  : 'Assign students from your existing Students list to routes and track payments automatically in Fees & Money Transactions.'
              }
              actionLabel={
                adminPerms.add
                  ? routes.length === 0
                    ? 'Add First Route'
                    : students.length > 0
                    ? 'Assign Student'
                    : undefined
                  : undefined
              }
              onAction={() => (routes.length === 0 ? openRouteForm() : openAssignForm())}
            />
          ) : (
            <div className="space-y-2.5">
              {filteredAssignments.map((a) => {
                const fee = Number(a.amount) || 0;
                const paid = Number(a.amountPaid) || 0;
                const bal = Math.max(0, fee - paid);
                return (
                  <div key={a.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h4 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {a.title}
                        </h4>
                        <SchoolBadge label={a.category || 'Student'} tone="slate" />
                        <SchoolBadge
                          label={bal === 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid'}
                          tone={bal === 0 ? 'emerald' : paid > 0 ? 'amber' : 'rose'}
                        />
                      </div>
                      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#0E6A33] shrink-0" />
                        <span className="truncate">{a.subtitle}</span>
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        Fee: {formatCurrency(fee, currency)} · Paid: {formatCurrency(paid, currency)} · Bal:{' '}
                        <span className={bal > 0 ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-emerald-600 font-bold'}>
                          {formatCurrency(bal, currency)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {bal > 0 && adminPerms.edit && (
                        <button
                          type="button"
                          onClick={() => {
                            setPayTarget(a);
                            setPayAmount(String(bal));
                            setPayMethod('Cash');
                            setPayDate(todayIsoDate());
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0E6A33] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Pay</span>
                        </button>
                      )}
                      {adminPerms.delete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ id: a.id, label: `assignment for "${a.title}"` })}
                          className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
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
        </>
      )}

      {tab === 'routes' && (
        <div className="space-y-2.5">
          {routes.length === 0 ? (
            <SchoolEmptyState
              icon={MapPin}
              title="No Transport Routes Yet"
              description="Create bus routes, list pickup/drop-off stops, assign a vehicle, and set the term transport fee."
              actionLabel={adminPerms.add ? 'Create Route' : undefined}
              onAction={adminPerms.add ? () => openRouteForm() : undefined}
            />
          ) : (
            routes.map((r) => {
              const riders = assignments.filter((a) => a.schoolMeta?.routeId === r.id).length;
              return (
                <div key={r.id} className={`${schoolCardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.title}</h4>
                      <SchoolBadge label={formatCurrency(r.amount || 0, currency)} tone="emerald" />
                      <SchoolBadge label={`${riders} student${riders === 1 ? '' : 's'}`} tone="blue" />
                    </div>
                    {r.subtitle && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">Stops: {r.subtitle}</p>
                    )}
                    {r.partyName && (
                      <p className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                        Vehicle: {r.partyName}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {adminPerms.edit && (
                      <button
                        type="button"
                        onClick={() => openRouteForm(r)}
                        className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {adminPerms.delete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ id: r.id, label: `route "${r.title}"` })}
                        className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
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

      {tab === 'vehicles' && (
        <div className="space-y-2.5">
          {vehicles.length === 0 ? (
            <SchoolEmptyState
              icon={Bus}
              title="No School Vehicles Registered"
              description="Add school buses, vans, and drivers (linked to your existing Staff directory)."
              actionLabel={adminPerms.add ? 'Add Vehicle' : undefined}
              onAction={adminPerms.add ? () => openVehicleForm() : undefined}
            />
          ) : (
            vehicles.map((v) => (
              <div key={v.id} className={`${schoolCardCls} flex items-center justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">{v.title}</h4>
                    {v.codeOrRef && <SchoolBadge label={v.codeOrRef} tone="slate" />}
                    <SchoolBadge
                      label={v.status || 'Active'}
                      tone={v.status === 'Active' ? 'emerald' : 'amber'}
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Capacity: {v.quantity || 0} seats
                    {v.partyName ? ` · Driver: ${v.partyName}` : ''}
                    {v.partyPhone ? ` (${v.partyPhone})` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {adminPerms.edit && (
                    <button
                      type="button"
                      onClick={() => openVehicleForm(v)}
                      className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {adminPerms.delete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ id: v.id, label: `vehicle "${v.title}"` })}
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

      {/* Vehicle Modal */}
      <SchoolModal
        open={vehOpen}
        title={editVeh ? 'Edit Vehicle' : 'Add School Vehicle'}
        onClose={() => setVehOpen(false)}
      >
        <form onSubmit={handleSaveVehicle} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Vehicle Name / Model *</label>
              <input
                type="text"
                value={vehName}
                onChange={(e) => setVehName(e.target.value)}
                placeholder="e.g. Isuzu School Bus 1"
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Plate Number</label>
              <input
                type="text"
                value={vehPlate}
                onChange={(e) => setVehPlate(e.target.value)}
                placeholder="e.g. UBA 123K"
                className={schoolInputCls}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Seat Capacity</label>
              <input
                type="number"
                min={1}
                value={vehCapacity}
                onChange={(e) => setVehCapacity(e.target.value)}
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Status</label>
              <select value={vehStatus} onChange={(e) => setVehStatus(e.target.value)} className={schoolInputCls}>
                <option value="Active">Active</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
          {staff.length > 0 && (
            <div>
              <label className={schoolLabelCls}>Pick Driver from Staff (optional)</label>
              <select
                value={vehDriverWorkerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setVehDriverWorkerId(id);
                  const w = staff.find((s) => s.id === id);
                  if (w) {
                    setVehDriverName(w.name);
                    setVehDriverPhone(w.phone || '');
                  }
                }}
                className={schoolInputCls}
              >
                <option value="">Enter manually below</option>
                {staff.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.role || 'Staff'})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Driver Name</label>
              <input
                type="text"
                value={vehDriverName}
                onChange={(e) => setVehDriverName(e.target.value)}
                placeholder="e.g. Mr. James Okello"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Driver Phone</label>
              <input
                type="text"
                value={vehDriverPhone}
                onChange={(e) => setVehDriverPhone(e.target.value)}
                placeholder="+256..."
                className={schoolInputCls}
              />
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Notes</label>
            <input
              type="text"
              value={vehNotes}
              onChange={(e) => setVehNotes(e.target.value)}
              placeholder="Insurance expiry, service notes..."
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setVehOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Vehicle
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Route Modal */}
      <SchoolModal
        open={routeOpen}
        title={editRoute ? 'Edit Route' : 'Add Transport Route'}
        onClose={() => setRouteOpen(false)}
      >
        <form onSubmit={handleSaveRoute} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Route Name *</label>
            <input
              type="text"
              value={routeName}
              onChange={(e) => setRouteName(e.target.value)}
              placeholder="e.g. Ntinda – Bukoto – School"
              className={schoolInputCls}
              required
            />
          </div>
          <div>
            <label className={schoolLabelCls}>Stops (comma separated)</label>
            <input
              type="text"
              value={routeStops}
              onChange={(e) => setRouteStops(e.target.value)}
              placeholder="e.g. Ntinda Stage, Kira Rd, Bukoto"
              className={schoolInputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Transport Fee ({currency})</label>
              <input
                type="number"
                min={0}
                value={routeFee}
                onChange={(e) => setRouteFee(e.target.value)}
                placeholder="e.g. 250000"
                className={schoolInputCls}
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Assigned Vehicle</label>
              <select
                value={routeVehicleId}
                onChange={(e) => setRouteVehicleId(e.target.value)}
                className={schoolInputCls}
              >
                <option value="">Unassigned</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.title} {v.codeOrRef ? `(${v.codeOrRef})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Pickup Schedule / Notes</label>
            <input
              type="text"
              value={routeNotes}
              onChange={(e) => setRouteNotes(e.target.value)}
              placeholder="e.g. Departs 6:30 AM, returns 5:00 PM"
              className={schoolInputCls}
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setRouteOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Route
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Assign Student Modal */}
      <SchoolModal
        open={asgOpen}
        title="Assign Student to Route"
        subtitle="Uses existing Students & syncs fees with Fees/Money Transactions"
        onClose={() => setAsgOpen(false)}
      >
        <form onSubmit={handleSaveAssignment} className="space-y-3">
          <div>
            <label className={schoolLabelCls}>Student *</label>
            <select value={asgStudentId} onChange={(e) => setAsgStudentId(e.target.value)} className={schoolInputCls} required>
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title} {s.subtitle ? `· ${s.subtitle}` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={schoolLabelCls}>Route *</label>
            <select
              value={asgRouteId}
              onChange={(e) => {
                const id = e.target.value;
                setAsgRouteId(id);
                const r = routes.find((rt) => rt.id === id);
                if (r) {
                  setAsgFee(String(r.amount || 0));
                  const stops: string[] = Array.isArray(r.schoolMeta?.stops) ? r.schoolMeta.stops : [];
                  setAsgStop(stops[0] || '');
                }
              }}
              className={schoolInputCls}
              required
            >
              <option value="">Select route...</option>
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title} ({formatCurrency(r.amount || 0, currency)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={schoolLabelCls}>Pickup Stop</label>
            <input
              type="text"
              value={asgStop}
              onChange={(e) => setAsgStop(e.target.value)}
              placeholder="e.g. Bukoto Stage"
              className={schoolInputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Transport Fee ({currency})</label>
              <input type="number" min={0} value={asgFee} onChange={(e) => setAsgFee(e.target.value)} className={schoolInputCls} />
            </div>
            <div>
              <label className={schoolLabelCls}>Amount Paid Now</label>
              <input type="number" min={0} value={asgPaid} onChange={(e) => setAsgPaid(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Payment Method</label>
              <select value={asgMethod} onChange={(e) => setAsgMethod(e.target.value as PaymentMethod)} className={schoolInputCls}>
                {SCHOOL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={schoolLabelCls}>Due Date</label>
              <input type="date" value={asgDueDate} onChange={(e) => setAsgDueDate(e.target.value)} className={schoolInputCls} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={asgSyncFinance}
              onChange={(e) => setAsgSyncFinance(e.target.checked)}
              className="rounded-sm accent-[#0E6A33]"
            />
            <span>Sync balance to Fees &amp; payment to Money Transactions</span>
          </label>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setAsgOpen(false)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Assign Student
            </button>
          </div>
        </form>
      </SchoolModal>

      {/* Record Payment Modal */}
      <SchoolModal
        open={Boolean(payTarget)}
        title="Record Transport Payment"
        subtitle={payTarget ? `${payTarget.title} · ${payTarget.subtitle || ''}` : ''}
        onClose={() => setPayTarget(null)}
      >
        <form onSubmit={handleRecordPayment} className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className={schoolLabelCls}>Amount ({currency}) *</label>
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className={schoolInputCls}
                required
              />
            </div>
            <div>
              <label className={schoolLabelCls}>Method</label>
              <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className={schoolInputCls}>
                {SCHOOL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className={schoolLabelCls}>Date</label>
            <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className={schoolInputCls} />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setPayTarget(null)} className={`${schoolSecondaryBtnCls} flex-1`}>
              Cancel
            </button>
            <button type="submit" className={`${schoolPrimaryBtnCls} flex-1`}>
              Save Payment
            </button>
          </div>
        </form>
      </SchoolModal>

      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        title="Delete Transport Record?"
        message={`This will permanently remove ${deleteTarget?.label || 'this record'}.`}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteSchoolRecord(deleteTarget.id, {
            module: 'Transport Management',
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
