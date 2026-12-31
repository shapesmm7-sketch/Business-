import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Eye,
  EyeOff,
  FolderPlus,
  Inbox,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BAND_LABELS,
  EduAssetRecord,
  EducationBand,
  INSTITUTION_LABELS,
  InstitutionTypeTag,
  MissingIllustrationRequest,
} from './eduAssets/eduLibraryTypes';
import { getEducationalCoverageReport } from './educationalImageLibrary';
import {
  createAdminEduAsset,
  deleteAdminEduAsset,
  fetchAdminEduAssets,
  fetchAdminEduRequests,
  mapRemoteRecordToLibraryItem,
  updateAdminEduAsset,
  updateAdminEduRequestStatus,
} from '../../services/eduLibraryService';
import { StorageService } from '../../services/storage';
import { SchoolModal, schoolInputCls, schoolPrimaryBtnCls, schoolSecondaryBtnCls } from './SchoolUi';

type ManagerTab = 'coverage' | 'manage' | 'requests';

interface EduLibraryManagerModalProps {
  open: boolean;
  initialTab?: ManagerTab;
  onClose: () => void;
  onLibraryChanged?: () => void;
  showToast: (msg: string) => void;
}

const BAND_KEYS: EducationBand[] = ['nursery', 'primary', 'secondary', 'tertiary'];
const INST_KEYS: InstitutionTypeTag[] = [
  'nursery_kg',
  'primary_school',
  'secondary_school',
  'university',
  'technical_college',
  'vocational_institute',
  'professional_training',
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export const EduLibraryManagerModal: React.FC<EduLibraryManagerModalProps> = ({
  open,
  initialTab = 'coverage',
  onClose,
  onLibraryChanged,
  showToast,
}) => {
  const isAdmin = useMemo(() => StorageService.isCurrentUserAdmin(), [open]);
  const [tab, setTab] = useState<ManagerTab>(initialTab);
  const [gapFilter, setGapFilter] = useState<'missing' | 'partial' | 'all'>('missing');

  // Admin state
  const [assets, setAssets] = useState<EduAssetRecord[]>([]);
  const [requests, setRequests] = useState<MissingIllustrationRequest[]>([]);
  const [loadingAdmin, setLoadingAdmin] = useState(false);

  // Upload form state
  const [fulfillingReqId, setFulfillingReqId] = useState<string | undefined>(undefined);
  const [name, setName] = useState('');
  const [altNames, setAltNames] = useState('');
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [subtopic, setSubtopic] = useState('');
  const [selectedBands, setSelectedBands] = useState<EducationBand[]>(['primary', 'secondary']);
  const [classesText, setClassesText] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [caption, setCaption] = useState('');
  const [diagramType, setDiagramType] = useState('diagram');
  const [unlabelledData, setUnlabelledData] = useState('');
  const [labelledData, setLabelledData] = useState('');
  const [letterData, setLetterData] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(!isAdmin && initialTab !== 'coverage' ? 'coverage' : initialTab);
    if (isAdmin) {
      void loadAdminData();
    }
  }, [open, initialTab, isAdmin]);

  const loadAdminData = async () => {
    setLoadingAdmin(true);
    const [assetsRes, reqRes] = await Promise.all([fetchAdminEduAssets(), fetchAdminEduRequests()]);
    if (assetsRes.ok) setAssets(assetsRes.items);
    if (reqRes.ok) setRequests(reqRes.requests);
    setLoadingAdmin(false);
  };

  const report = useMemo(() => {
    const remoteItems = assets.filter((a) => a.isActive).map(mapRemoteRecordToLibraryItem);
    return getEducationalCoverageReport(remoteItems);
  }, [assets]);

  const visibleGaps = useMemo(() => {
    if (gapFilter === 'all') return report.gaps;
    return report.gaps.filter((g) => g.status === gapFilter);
  }, [report.gaps, gapFilter]);

  const handleBandToggle = (b: EducationBand) => {
    setSelectedBands((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const handleFilePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (v: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('File exceeds 2 MB limit.');
      e.target.value = '';
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setter(dataUrl);
    } catch {
      showToast('Could not read the selected file.');
    } finally {
      e.target.value = '';
    }
  };

  const resetUploadForm = () => {
    setFulfillingReqId(undefined);
    setName('');
    setAltNames('');
    setSubject('');
    setTopic('');
    setSubtopic('');
    setClassesText('');
    setKeywordsText('');
    setCaption('');
    setUnlabelledData('');
    setLabelledData('');
    setLetterData('');
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !subject.trim() || !topic.trim() || !unlabelledData) {
      showToast('Please enter name, subject, topic, and attach an unlabelled image/SVG.');
      return;
    }
    if (selectedBands.length === 0) {
      showToast('Select at least one education level.');
      return;
    }
    setSubmitting(true);
    const res = await createAdminEduAsset({
      name: name.trim(),
      altNames: altNames.split(',').map((s) => s.trim()).filter(Boolean),
      subject: subject.trim(),
      topic: topic.trim(),
      subtopic: subtopic.trim() || undefined,
      educationalLevels: selectedBands,
      classes: classesText.split(',').map((s) => s.trim()).filter(Boolean),
      keywords: keywordsText.split(',').map((s) => s.trim()).filter(Boolean),
      diagramType,
      caption: caption.trim() || `Fig: ${name.trim()}`,
      unlabelledData,
      labelledData: labelledData || undefined,
      letterData: letterData || undefined,
      requestId: fulfillingReqId,
    });
    setSubmitting(false);
    if (!res.ok) {
      showToast(res.error || 'Upload failed.');
      return;
    }
    showToast(`Added "${name.trim()}" to the Educational Library.`);
    resetUploadForm();
    await loadAdminData();
    onLibraryChanged?.();
  };

  const handleToggleActive = async (asset: EduAssetRecord) => {
    const res = await updateAdminEduAsset(asset.id, { isActive: !asset.isActive });
    if (!res.ok) {
      showToast(res.error || 'Could not update asset.');
      return;
    }
    await loadAdminData();
    onLibraryChanged?.();
  };

  const handleDeleteAsset = async (asset: EduAssetRecord) => {
    const res = await deleteAdminEduAsset(asset.id);
    if (!res.ok) {
      showToast(res.error || 'Could not delete asset.');
      return;
    }
    showToast(`Removed "${asset.name}".`);
    await loadAdminData();
    onLibraryChanged?.();
  };

  const handleUpdateReqStatus = async (
    req: MissingIllustrationRequest,
    status: 'open' | 'fulfilled' | 'dismissed'
  ) => {
    const res = await updateAdminEduRequestStatus(req.id, status);
    if (!res.ok) {
      showToast(res.error || 'Could not update request.');
      return;
    }
    await loadAdminData();
  };

  const handleFulfillFromRequest = (req: MissingIllustrationRequest) => {
    setFulfillingReqId(req.id);
    setName(req.requestedName);
    setSubject(req.subject || '');
    setTopic(req.topic || '');
    setClassesText(req.className || '');
    setCaption(`Fig: ${req.requestedName}`);
    setTab('manage');
  };

  const openRequestsCount = requests.filter((r) => r.status === 'open').length;

  return (
    <SchoolModal
      open={open}
      title={isAdmin ? 'Educational Library Manager & Coverage' : 'Educational Library Coverage Report'}
      subtitle="See which levels, subjects, and topics have illustrations and where more content is still needed"
      maxWidthClass="max-w-3xl"
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className={`grid gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 ${isAdmin ? 'grid-cols-3' : 'grid-cols-1'}`}>
          <button
            type="button"
            onClick={() => setTab('coverage')}
            className={`py-2 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'coverage'
                ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>Coverage Report</span>
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => setTab('manage')}
                className={`py-2 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'manage'
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Manage Assets ({assets.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('requests')}
                className={`py-2 px-2 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === 'requests'
                    ? 'bg-white dark:bg-slate-900 text-[#0E6A33] dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Inbox className="w-3.5 h-3.5" />
                <span>Missing Requests{openRequestsCount > 0 ? ` (${openRequestsCount})` : ''}</span>
              </button>
            </>
          )}
        </div>

        {/* TAB 1: HONEST COVERAGE REPORT */}
        {tab === 'coverage' && (
          <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-900">
                <div className="text-[10px] font-bold text-slate-500">Total Illustrations</div>
                <div className="text-lg font-black text-slate-900 dark:text-white">{report.totalIllustrations}</div>
                <div className="text-[9.5px] text-slate-400">
                  {report.builtinCount} built-in · {report.remoteCount} uploaded
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-900">
                <div className="text-[10px] font-bold text-slate-500">Labelled &amp; A/B/C</div>
                <div className="text-lg font-black text-[#0E6A33]">{report.labelSupportedCount}</div>
                <div className="text-[9.5px] text-slate-400">Default insert: unlabelled</div>
              </div>
              <div className="rounded-xl border border-amber-200 dark:border-amber-800 p-2.5 bg-amber-50/70 dark:bg-amber-950/30">
                <div className="text-[10px] font-bold text-amber-700 dark:text-amber-300">Partial Topics (1)</div>
                <div className="text-lg font-black text-amber-700 dark:text-amber-300">{report.partialCount}</div>
                <div className="text-[9.5px] text-amber-600">of {report.totalExpectedTopics} expected</div>
              </div>
              <div className="rounded-xl border border-rose-200 dark:border-rose-800 p-2.5 bg-rose-50/70 dark:bg-rose-950/30">
                <div className="text-[10px] font-bold text-rose-700 dark:text-rose-300">Missing Topics (0)</div>
                <div className="text-lg font-black text-rose-700 dark:text-rose-300">{report.missingCount}</div>
                <div className="text-[9.5px] text-rose-600">{report.coveredTopicCount} well covered (2+)</div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-900 space-y-1.5">
                <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">By Education Level</div>
                {BAND_KEYS.map((b) => (
                  <div key={b} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300">{BAND_LABELS[b]}</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{report.byBand[b]}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-900 space-y-1">
                <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">By Institution Type</div>
                {INST_KEYS.map((k) => (
                  <div key={k} className="flex items-center justify-between text-[10.5px]">
                    <span className="text-slate-600 dark:text-slate-300">{INSTITUTION_LABELS[k]}</span>
                    <span className="font-extrabold text-slate-900 dark:text-white">{report.byInstitution[k]}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-900 space-y-2">
              <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100">Coverage by Subject</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5">
                {report.bySubject.map((s) => {
                  const pct = s.expectedTopics > 0 ? Math.round((s.coveredTopics / s.expectedTopics) * 100) : 0;
                  return (
                    <div key={s.subject} className="space-y-0.5">
                      <div className="flex justify-between text-[10.5px]">
                        <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{s.subject}</span>
                        <span className="text-slate-500 whitespace-nowrap ml-2">
                          {s.count} imgs · {s.coveredTopics}/{s.expectedTopics} topics
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full bg-[#0E6A33]" style={{ width: `${Math.min(100, pct)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-white dark:bg-slate-900 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  <span>Topic Gaps &amp; Incomplete Areas</span>
                </div>
                <div className="flex gap-1">
                  {(['missing', 'partial', 'all'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setGapFilter(f)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold capitalize cursor-pointer ${
                        gapFilter === f ? 'bg-[#0E6A33] text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                {visibleGaps.map((g) => (
                  <div
                    key={`${g.subject}-${g.topic}`}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-[10.5px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-100 truncate">{g.topic}</div>
                      <div className="text-[9.5px] text-slate-500 truncate">{g.subject}</div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-extrabold whitespace-nowrap ${
                        g.status === 'covered'
                          ? 'bg-emerald-100 text-emerald-700'
                          : g.status === 'partial'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {g.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ADMIN MANAGE ASSETS (CLOUDFLARE R2 + D1) */}
        {tab === 'manage' && isAdmin && (
          <div className="space-y-3 max-h-[62vh] overflow-y-auto pr-1">
            <form
              onSubmit={handleUploadSubmit}
              className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-[#0E6A33]" />
                  <span>{fulfillingReqId ? 'Fulfill Teacher Request' : 'Add New Illustration (R2 + D1)'}</span>
                </div>
                {fulfillingReqId && (
                  <button
                    type="button"
                    onClick={resetUploadForm}
                    className="text-[10.5px] font-bold text-slate-500 underline cursor-pointer"
                  >
                    Clear request link
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Illustration name *"
                  className={schoolInputCls}
                />
                <input
                  value={altNames}
                  onChange={(e) => setAltNames(e.target.value)}
                  placeholder="Alternative names (comma-separated)"
                  className={schoolInputCls}
                />
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Subject (e.g. Biology, Physics) *"
                  className={schoolInputCls}
                />
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Topic (e.g. Cell Structure) *"
                  className={schoolInputCls}
                />
                <input
                  value={subtopic}
                  onChange={(e) => setSubtopic(e.target.value)}
                  placeholder="Subtopic (optional)"
                  className={schoolInputCls}
                />
                <input
                  value={classesText}
                  onChange={(e) => setClassesText(e.target.value)}
                  placeholder="Classes (e.g. P4, P5, S1, S2)"
                  className={schoolInputCls}
                />
                <input
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="Search keywords (comma-separated)"
                  className={schoolInputCls}
                />
                <select
                  value={diagramType}
                  onChange={(e) => setDiagramType(e.target.value)}
                  className={schoolInputCls}
                >
                  <option value="diagram">Diagram</option>
                  <option value="illustration">Illustration</option>
                  <option value="chart">Chart</option>
                  <option value="graph">Graph</option>
                  <option value="map">Map</option>
                  <option value="schematic">Schematic</option>
                  <option value="technical_drawing">Technical Drawing</option>
                  <option value="geometry">Geometry</option>
                  <option value="apparatus">Laboratory Apparatus</option>
                  <option value="symbol_chart">Symbol Chart</option>
                </select>
              </div>
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Default caption (e.g. Fig: Human Kidney)"
                className={schoolInputCls}
              />
              <div className="flex flex-wrap gap-1.5 items-center text-[10.5px]">
                <span className="font-bold text-slate-600 dark:text-slate-300">Levels:</span>
                {BAND_KEYS.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => handleBandToggle(b)}
                    className={`px-2 py-1 rounded-lg font-bold capitalize cursor-pointer ${
                      selectedBands.includes(b)
                        ? 'bg-[#0E6A33] text-white'
                        : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[10.5px]">
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 p-2 bg-white dark:bg-slate-900 cursor-pointer text-center">
                  <div className="font-bold text-slate-700 dark:text-slate-200">
                    {unlabelledData ? 'Unlabelled Ready' : 'Unlabelled * (SVG/PNG)'}
                  </div>
                  <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleFilePick(e, setUnlabelledData)} />
                </label>
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 p-2 bg-white dark:bg-slate-900 cursor-pointer text-center">
                  <div className="font-bold text-slate-600 dark:text-slate-300">
                    {labelledData ? 'Labelled Ready' : 'Labelled (Optional)'}
                  </div>
                  <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleFilePick(e, setLabelledData)} />
                </label>
                <label className="rounded-lg border border-dashed border-slate-300 dark:border-slate-600 p-2 bg-white dark:bg-slate-900 cursor-pointer text-center">
                  <div className="font-bold text-slate-600 dark:text-slate-300">
                    {letterData ? 'A, B, C Ready' : 'Letter A/B/C (Optional)'}
                  </div>
                  <input type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void handleFilePick(e, setLetterData)} />
                </label>
              </div>
              <button type="submit" disabled={submitting} className={schoolPrimaryBtnCls}>
                <Upload className="w-3.5 h-3.5" />
                <span>{submitting ? 'Uploading...' : 'Save Illustration to Library'}</span>
              </button>
            </form>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                  Uploaded Library Assets ({assets.length})
                </span>
                <button
                  type="button"
                  onClick={() => void loadAdminData()}
                  className="text-[10.5px] font-bold text-[#0E6A33] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingAdmin ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>
              {assets.length === 0 && (
                <div className="py-5 text-center text-xs text-slate-400">
                  No custom R2 assets uploaded yet. Built-in SVG library remains active.
                </div>
              )}
              {assets.map((asset) => (
                <div
                  key={asset.id}
                  className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {asset.urlUnlabelled && (
                    <img src={asset.urlUnlabelled} alt={asset.name} className="w-12 h-10 object-contain rounded border border-slate-100 bg-white" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate">{asset.name}</div>
                    <div className="text-[10px] text-slate-500 truncate">
                      {asset.subject} · {asset.topic}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleActive(asset)}
                    className={schoolSecondaryBtnCls}
                    title={asset.isActive ? 'Hide from teachers' : 'Show to teachers'}
                  >
                    {asset.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAsset(asset)}
                    className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 cursor-pointer"
                    title="Delete asset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: ADMIN MISSING ILLUSTRATION REQUESTS */}
        {tab === 'requests' && isAdmin && (
          <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
            {requests.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-400">
                No missing illustration requests yet.
              </div>
            )}
            {requests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-white dark:bg-slate-900 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">{req.requestedName}</div>
                    <div className="text-[10.5px] text-slate-500">
                      {[req.className, req.subject, req.topic].filter(Boolean).join(' · ') || 'General request'}
                    </div>
                    {req.notes && <div className="text-[10.5px] text-slate-600 dark:text-slate-300 mt-0.5">{req.notes}</div>}
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[9.5px] font-extrabold capitalize ${
                      req.status === 'fulfilled'
                        ? 'bg-emerald-100 text-emerald-700'
                        : req.status === 'dismissed'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {req.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {req.status !== 'fulfilled' && (
                    <button
                      type="button"
                      onClick={() => handleFulfillFromRequest(req)}
                      className="px-2.5 py-1 rounded-lg bg-[#0E6A33] text-white text-[10px] font-extrabold cursor-pointer inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Upload &amp; Fulfill
                    </button>
                  )}
                  {req.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateReqStatus(req, 'dismissed')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                  {req.status !== 'open' && (
                    <button
                      type="button"
                      onClick={() => void handleUpdateReqStatus(req, 'open')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold cursor-pointer"
                    >
                      Reopen
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SchoolModal>
  );
};
