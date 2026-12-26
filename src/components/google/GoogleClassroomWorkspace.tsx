import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  ExternalLink,
  FilePlus2,
  GraduationCap,
  Loader2,
  RefreshCw,
  Users,
} from 'lucide-react';
import { StorageService } from '../../services/storage';
import { IntegrationsService } from '../../services/integrationsService';
import { Receipt } from '../../types';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  descriptionHeading?: string;
  courseState?: string;
  alternateLink?: string;
}

interface ClassroomStudent {
  userId: string;
  fullName: string;
  emailAddress?: string;
}

interface ClassroomWork {
  id: string;
  title: string;
  description?: string;
  state?: string;
  maxPoints?: number;
  alternateLink?: string;
}

export const GoogleClassroomWorkspace: React.FC<GoogleWorkspaceProps> = ({
  business,
  connection,
  onBack,
  onRefreshStatus,
  onBanner,
  onOAuthConnect,
  onDisconnect,
  isConnecting,
}) => {
  const currency = business.currency || 'UGX';
  const [courses, setCourses] = useState<ClassroomCourse[]>(
    Array.isArray(connection?.lastSummary?.courses) ? connection.lastSummary.courses : []
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');
  const [students, setStudents] = useState<ClassroomStudent[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomWork[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [scopeWarning, setScopeWarning] = useState<string>('');
  const [detailTab, setDetailTab] = useState<'students' | 'classwork' | 'store'>('students');
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  // School Store & Fees Invoice Builder state
  const products = useMemo(() => StorageService.getInventoryProducts().slice(0, 40), []);
  const schoolTerms = useMemo(() => StorageService.getSchoolTerms(), []);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [customRecipient, setCustomRecipient] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>(products[0]?.id || '');
  const [itemTitle, setItemTitle] = useState<string>(products[0]?.name || 'School Books & Supplies');
  const [itemQty, setItemQty] = useState<number>(1);
  const [itemPrice, setItemPrice] = useState<number>(products[0]?.sellingPrice || 0);
  const [recentOrders, setRecentOrders] = useState<Receipt[]>(() =>
    StorageService.getReceipts()
      .filter((r) => (r.notes || '').includes('[Google Classroom:'))
      .slice(0, 10)
  );

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  const handleLoadCourses = async () => {
    setBusy('courses');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'fetch');
    setBusy(null);
    if (res.ok && res.result) {
      const list: ClassroomCourse[] = Array.isArray(res.result.courses) ? res.result.courses : [];
      setCourses(list);
      if (list[0] && !selectedCourseId) {
        setSelectedCourseId(list[0].id);
      }
      await onRefreshStatus();
      onBanner('success', `Loaded ${list.length} Google Classroom course(s).`);
    } else {
      setErrorMsg(res.error || 'Could not load Google Classroom courses.');
    }
  };

  const handleSelectCourse = async (course: ClassroomCourse) => {
    setSelectedCourseId(course.id);
    setBusy('details');
    setErrorMsg('');
    setScopeWarning('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'course_details', {
      courseId: course.id,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setStudents(Array.isArray(res.result.students) ? res.result.students : []);
      setCourseWork(Array.isArray(res.result.courseWork) ? res.result.courseWork : []);
      setAnnouncements(Array.isArray(res.result.announcements) ? res.result.announcements : []);
      setScopeWarning(res.result.scopeWarning || '');
      if (res.result.students?.[0]?.userId) {
        setSelectedStudentId(res.result.students[0].userId);
      }
    } else {
      setErrorMsg(res.error || 'Could not load course details.');
    }
  };

  const handleProductPick = (prodId: string) => {
    setSelectedProductId(prodId);
    const p = products.find((item) => item.id === prodId);
    if (p) {
      setItemTitle(p.name);
      setItemPrice(Number(p.sellingPrice || 0));
    }
  };

  const handleCreateSchoolInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    const student = students.find((s) => s.userId === selectedStudentId);
    const customerName =
      student?.fullName ||
      customRecipient.trim() ||
      (selectedCourse ? `${selectedCourse.name}${selectedCourse.section ? ` (${selectedCourse.section})` : ''}` : 'Class Order');
    const cleanTitle = itemTitle.trim() || 'School Store / Fee Item';
    const qty = Math.max(1, Number(itemQty) || 1);
    const unitPrice = Math.max(0, Number(itemPrice) || 0);
    const total = qty * unitPrice;

    const invNumber = StorageService.generateInvoiceNumber();
    const receipt: Receipt = {
      id: `cls_inv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      documentType: 'invoice',
      receiptNumber: invNumber,
      createdAt: new Date().toISOString(),
      customerName,
      customerEmail: student?.emailAddress || undefined,
      items: [
        {
          id: `item_${Date.now()}`,
          name: cleanTitle,
          quantity: qty,
          unitPrice,
          subtotal: total,
          inventoryProductId: selectedProductId || undefined,
        },
      ],
      subtotal: total,
      discount: 0,
      discountType: 'fixed',
      discountAmount: 0,
      total,
      amountPaid: 0,
      balance: -total,
      paymentStatus: 'unpaid',
      paymentMethod: 'Cash',
      notes: `[Google Classroom: ${selectedCourse?.name || 'School'}]`,
      template: 'modern',
      businessSnapshot: business,
    };

    const ok = StorageService.saveReceipt(receipt, { skipStockDeduction: true });
    if (ok) {
      StorageService.advanceInvoiceSequence();
      setRecentOrders((prev) => [receipt, ...prev].slice(0, 10));
      onBanner('success', `Created school invoice ${invNumber} for ${customerName}.`);
    } else {
      onBanner('error', 'Could not save school invoice.');
    }
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Classroom"
        subtitle="Load school classes, student rosters, coursework & create school store/fee invoices"
        icon={GraduationCap}
        accentBg="bg-lime-600 text-white"
        connection={connection}
        isConnecting={isConnecting}
        onBack={onBack}
        onOAuthConnect={onOAuthConnect}
        onDisconnect={onDisconnect}
      />

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {scopeWarning && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
          <span>{scopeWarning}</span>
          <button
            type="button"
            onClick={onOAuthConnect}
            className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
          >
            Reconnect Classroom
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Courses List */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Classes ({courses.length})
              </h3>
              {schoolTerms.length > 0 && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {schoolTerms.find((t) => t.status === 'active')?.name || schoolTerms[0]?.name}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={handleLoadCourses}
              className="px-3 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              {busy === 'courses' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Load Classes</span>
            </button>
          </div>

          {courses.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
              Click Load Classes to fetch your Google Classroom courses.
            </div>
          ) : (
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {courses.map((course) => {
                const active = selectedCourse?.id === course.id;
                return (
                  <button
                    key={course.id}
                    type="button"
                    onClick={() => handleSelectCourse(course)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                      active
                        ? 'border-lime-600 bg-lime-50/70 dark:bg-lime-950/30 dark:border-lime-500'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{course.name}</div>
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                        {course.courseState}
                      </span>
                    </div>
                    {(course.section || course.room) && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {[course.section, course.room ? `Room ${course.room}` : ''].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Course Roster, Classwork & School Store Invoices */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setDetailTab('students')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  detailTab === 'students'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Students ({students.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('classwork')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  detailTab === 'classwork'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Classwork ({courseWork.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailTab('store')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                  detailTab === 'store'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                <span>School Store &amp; Fees</span>
              </button>
            </div>

            {selectedCourse?.alternateLink && (
              <a
                href={selectedCourse.alternateLink}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-lime-700 dark:text-lime-400 inline-flex items-center gap-1 hover:underline"
              >
                <span>Open in Classroom</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>

          {busy === 'details' ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading class roster &amp; coursework...</span>
            </div>
          ) : detailTab === 'students' ? (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Student Name</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Email</th>
                    <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Quick Action</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                        Select a class on the left to load its enrolled student roster.
                      </td>
                    </tr>
                  ) : (
                    students.map((st) => (
                      <tr key={st.userId} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70">
                        <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{st.fullName}</td>
                        <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{st.emailAddress || '—'}</td>
                        <td className="py-2 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedStudentId(st.userId);
                              setDetailTab('store');
                            }}
                            className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Bill / Book Order
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : detailTab === 'classwork' ? (
            <div className="space-y-3">
              {courseWork.length === 0 && announcements.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No coursework or announcements found for this course.
                </div>
              ) : (
                <>
                  {courseWork.map((w) => (
                    <div key={w.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{w.title}</div>
                        {w.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">{w.description}</p>
                        )}
                      </div>
                      <div className="text-right shrink-0 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {w.maxPoints ? `${w.maxPoints} pts` : w.state}
                      </div>
                    </div>
                  ))}
                  {announcements.map((a) => (
                    <div key={a.id} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
                      {a.text}
                    </div>
                  ))}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <form onSubmit={handleCreateSchoolInvoice} className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Student or Class Section
                  </label>
                  {students.length > 0 ? (
                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    >
                      {students.map((st) => (
                        <option key={st.userId} value={st.userId}>
                          {st.fullName}
                        </option>
                      ))}
                      <option value="">Whole Class ({selectedCourse?.name || 'Custom'})</option>
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={customRecipient}
                      onChange={(e) => setCustomRecipient(e.target.value)}
                      placeholder={selectedCourse?.name || 'Student or Class Name'}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    School Store Item (from Inventory)
                  </label>
                  <select
                    value={selectedProductId}
                    onChange={(e) => handleProductPick(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">Custom Fee / Book Item</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({Number(p.sellingPrice || 0).toLocaleString()} {currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Item / Fee Description
                  </label>
                  <input
                    type="text"
                    value={itemTitle}
                    onChange={(e) => setItemTitle(e.target.value)}
                    placeholder="Textbooks / Uniform / Term Fees"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Qty
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={itemQty}
                      onChange={(e) => setItemQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Unit Price ({currency})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={itemPrice}
                      onChange={(e) => setItemPrice(Math.max(0, Number(e.target.value) || 0))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 flex items-center justify-between pt-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                    Total: {(itemQty * itemPrice).toLocaleString()} {currency}
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                    <span>Create School Invoice</span>
                  </button>
                </div>
              </form>

              {recentOrders.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    Recent Classroom Orders &amp; Fee Invoices
                  </div>
                  {recentOrders.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {inv.receiptNumber} · {inv.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {inv.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                        </div>
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {Number(inv.total || 0).toLocaleString()} {currency}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
