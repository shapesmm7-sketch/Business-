import React, { useRef, useState } from 'react';
import {
  FileText,
  Users,
  Plus,
  Pencil,
  Trash2,
  X,
  Upload,
  Check,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Loader2,
  Image as ImageIcon,
  Phone,
} from 'lucide-react';
import {
  QRCodeHostedPage,
  QRCustomPage,
  QRCustomPagePlacement,
  QRStaffMember,
  QRStaffPlacement,
} from '../types';
import { CloudflareService } from '../services/cloudflareService';
import { compressImageFile } from '../utils/imageCompressor';

interface BusinessPagesAndStaffEditorProps {
  mode: 'pages' | 'staff';
  activePage: QRCodeHostedPage;
  canUpload: boolean;
  canEdit: boolean;
  canDelete: boolean;
  requireLoggedIn: () => boolean;
  onUpdatePage: (updates: Partial<QRCodeHostedPage>, immediate?: boolean) => void;
  showToast: (msg: string) => void;
}

const PLACEMENT_OPTIONS: Array<{ id: QRCustomPagePlacement; label: string; hint: string }> = [
  { id: 'top_nav', label: 'Top Navigation Bar', hint: 'Link in the website header menu' },
  { id: 'homepage_top', label: 'Top of Homepage', hint: 'Right below the hero banner' },
  { id: 'homepage_after_products', label: 'After Products', hint: 'Below the products & services list' },
  { id: 'homepage_bottom', label: 'Above About & Contact', hint: 'Near the bottom of the homepage' },
  { id: 'footer', label: 'Footer Links', hint: 'Link at the bottom footer bar' },
];

const STAFF_PLACEMENT_OPTIONS: Array<{ id: QRStaffPlacement; label: string }> = [
  { id: 'after_hero', label: 'Top (After Hero)' },
  { id: 'after_products', label: 'After Products' },
  { id: 'above_about', label: 'Above About & Contact' },
];

const ROLE_PRESETS = [
  'Director',
  'Manager',
  'Assistant Manager',
  'Operations Lead',
  'Sales Lead',
  'Accountant',
  'Supervisor',
  'Cashier',
  'Receptionist',
  'Head Chef',
  'Technician',
];

export function slugifyCustomPageTitle(title: string, fallbackId?: string): string {
  const base = String(title || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  if (base) return base;
  return fallbackId || `page-${Date.now().toString(36)}`;
}

function getPlacementLabel(id: QRCustomPagePlacement): string {
  return PLACEMENT_OPTIONS.find((p) => p.id === id)?.label || id;
}

export const BusinessPagesAndStaffEditor: React.FC<BusinessPagesAndStaffEditorProps> = ({
  mode,
  activePage,
  canUpload,
  canEdit,
  canDelete,
  requireLoggedIn,
  onUpdatePage,
  showToast,
}) => {
  // Upload helper directly to Cloudflare R2
  const [isUploadingImage, setIsUploadingImage] = useState(false);

  const uploadEditorImage = async (
    file: File,
    prefix: 'qr_page' | 'qr_staff',
    onDone: (url: string) => void
  ) => {
    if (!requireLoggedIn()) return;
    setIsUploadingImage(true);
    try {
      const ext = (file.type.split('/')[1] || 'webp').replace(/[^a-z0-9]/gi, '') || 'webp';
      const uploadRes = await CloudflareService.uploadFile({
        data: file,
        filename: `${prefix}_${activePage.id || 'biz'}_${Date.now()}.${ext}`,
        mimeType: file.type || 'image/jpeg',
        folder: 'photos',
      });
      if (uploadRes.success && uploadRes.url) {
        onDone(uploadRes.url);
        showToast('Image saved to Cloud');
        return;
      }
      if (uploadRes.requiresSubscription || uploadRes.storageLimitExceeded) {
        showToast(uploadRes.message || 'Upgrade plan to upload more images.');
        return;
      }
      const compressed = await compressImageFile(file, {
        maxDimension: prefix === 'qr_staff' ? 800 : 1200,
        mimeType: 'image/webp',
        maxBytes: prefix === 'qr_staff' ? 160 * 1024 : 250 * 1024,
      });
      onDone(compressed);
      showToast(uploadRes.message || 'Saved locally — will sync to Cloud');
    } catch {
      try {
        const fallback = await compressImageFile(file, {
          maxDimension: 800,
          mimeType: 'image/webp',
          maxBytes: 150 * 1024,
        });
        if (fallback) {
          onDone(fallback);
          showToast('Saved locally — will sync to Cloud');
        }
      } catch {
        showToast('Could not read image. Please try another file.');
      }
    } finally {
      setIsUploadingImage(false);
    }
  };

  // ==================== CUSTOM PAGES STATE ====================
  const customPages = Array.isArray(activePage.customPages) ? activePage.customPages : [];
  const [showPageModal, setShowPageModal] = useState(false);
  const [editingPage, setEditingPage] = useState<QRCustomPage | null>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [pageShortDesc, setPageShortDesc] = useState('');
  const [pageContent, setPageContent] = useState('');
  const [pageImageUrl, setPageImageUrl] = useState('');
  const [pagePlacements, setPagePlacements] = useState<QRCustomPagePlacement[]>([
    'top_nav',
    'homepage_bottom',
  ]);
  const [pagePublished, setPagePublished] = useState(true);
  const pageImageInputRef = useRef<HTMLInputElement>(null);

  const openAddPage = () => {
    if (!canUpload) {
      showToast('You do not have permission to add pages.');
      return;
    }
    if (!requireLoggedIn()) return;
    setEditingPage(null);
    setPageTitle('');
    setPageShortDesc('');
    setPageContent('');
    setPageImageUrl('');
    setPagePlacements(['top_nav', 'homepage_bottom']);
    setPagePublished(true);
    setShowPageModal(true);
  };

  const openEditPage = (pg: QRCustomPage) => {
    if (!canEdit) {
      showToast('You do not have permission to edit pages.');
      return;
    }
    setEditingPage(pg);
    setPageTitle(pg.title || '');
    setPageShortDesc(pg.shortDescription || '');
    setPageContent(pg.content || '');
    setPageImageUrl(pg.imageUrl || '');
    setPagePlacements(
      Array.isArray(pg.placements) && pg.placements.length > 0
        ? pg.placements
        : ['top_nav', 'homepage_bottom']
    );
    setPagePublished(pg.isPublished !== false);
    setShowPageModal(true);
  };

  const togglePlacement = (id: QRCustomPagePlacement) => {
    setPagePlacements((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleSaveCustomPage = () => {
    const cleanTitle = pageTitle.trim();
    const cleanContent = pageContent.trim();
    if (!cleanTitle) {
      showToast('Please enter a page title.');
      return;
    }
    if (pagePlacements.length === 0) {
      showToast('Choose at least one place where this page should appear.');
      return;
    }
    const nowIso = new Date().toISOString();
    const baseId = editingPage?.id || `cpage-${Date.now().toString(36)}`;
    let slug = slugifyCustomPageTitle(cleanTitle, baseId);
    const otherSlugs = new Set(
      customPages.filter((p) => p.id !== baseId).map((p) => (p.slug || '').toLowerCase())
    );
    if (otherSlugs.has(slug)) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 5)}`;
    }

    const savedPage: QRCustomPage = {
      id: baseId,
      slug,
      title: cleanTitle,
      shortDescription: pageShortDesc.trim(),
      content: cleanContent,
      imageUrl: pageImageUrl.trim() || undefined,
      placements: pagePlacements,
      isPublished: pagePublished,
      sortOrder: editingPage?.sortOrder ?? customPages.length,
      createdAt: editingPage?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    const nextPages = editingPage
      ? customPages.map((p) => (p.id === editingPage.id ? savedPage : p))
      : [...customPages, savedPage];

    onUpdatePage({ customPages: nextPages }, true);
    setShowPageModal(false);
    setEditingPage(null);
    showToast(editingPage ? 'Page updated & saved to Cloud' : 'Page created & saved to Cloud');
  };

  const handleTogglePagePublish = (pg: QRCustomPage) => {
    if (!canEdit) return;
    const nextPages = customPages.map((p) =>
      p.id === pg.id ? { ...p, isPublished: p.isPublished === false, updatedAt: new Date().toISOString() } : p
    );
    onUpdatePage({ customPages: nextPages }, true);
    showToast(pg.isPublished === false ? 'Page published to Cloud' : 'Page hidden from live site');
  };

  const handleMovePage = (idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = idx + dir;
    if (target < 0 || target >= customPages.length) return;
    const copy = [...customPages];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    const reindexed = copy.map((p, i) => ({ ...p, sortOrder: i }));
    onUpdatePage({ customPages: reindexed }, true);
    showToast('Page order saved to Cloud');
  };

  const handleDeletePage = (id: string) => {
    if (!canDelete) return;
    const target = customPages.find((p) => p.id === id);
    if (target?.imageUrl && target.imageUrl.includes('/api/files/')) {
      CloudflareService.deleteFile(target.imageUrl).catch(() => {});
    }
    const nextPages = customPages.filter((p) => p.id !== id).map((p, i) => ({ ...p, sortOrder: i }));
    onUpdatePage({ customPages: nextPages }, true);
    showToast('Page deleted from Cloud');
  };

  // ==================== STAFF STATE ====================
  const staffMembers = Array.isArray(activePage.staffMembers) ? activePage.staffMembers : [];
  const staffSectionTitle = activePage.staffSectionTitle ?? 'Our Staff';
  const staffSectionDescription = activePage.staffSectionDescription ?? '';
  const staffSectionPlacement: QRStaffPlacement = activePage.staffSectionPlacement || 'above_about';

  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<QRStaffMember | null>(null);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('');
  const [staffPhotoUrl, setStaffPhotoUrl] = useState('');
  const [staffBio, setStaffBio] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const staffImageInputRef = useRef<HTMLInputElement>(null);

  const openAddStaff = () => {
    if (!canUpload) {
      showToast('You do not have permission to add staff members.');
      return;
    }
    if (!requireLoggedIn()) return;
    setEditingStaff(null);
    setStaffName('');
    setStaffRole('');
    setStaffPhotoUrl('');
    setStaffBio('');
    setStaffPhone('');
    setShowStaffModal(true);
  };

  const openEditStaff = (st: QRStaffMember) => {
    if (!canEdit) {
      showToast('You do not have permission to edit staff members.');
      return;
    }
    setEditingStaff(st);
    setStaffName(st.name || '');
    setStaffRole(st.role || '');
    setStaffPhotoUrl(st.photoUrl || '');
    setStaffBio(st.bio || '');
    setStaffPhone(st.phone || '');
    setShowStaffModal(true);
  };

  const handleSaveStaff = () => {
    const cleanName = staffName.trim();
    const cleanRole = staffRole.trim();
    if (!cleanName) {
      showToast("Please enter the person's name.");
      return;
    }
    if (!cleanRole) {
      showToast("Please enter the person's role (e.g. Director, Manager).");
      return;
    }
    const nowIso = new Date().toISOString();
    const saved: QRStaffMember = {
      id: editingStaff?.id || `staff-${Date.now().toString(36)}`,
      name: cleanName,
      role: cleanRole,
      photoUrl: staffPhotoUrl.trim() || undefined,
      bio: staffBio.trim() || undefined,
      phone: staffPhone.trim() || undefined,
      sortOrder: editingStaff?.sortOrder ?? staffMembers.length,
      createdAt: editingStaff?.createdAt || nowIso,
    };
    const nextStaff = editingStaff
      ? staffMembers.map((s) => (s.id === editingStaff.id ? saved : s))
      : [...staffMembers, saved];

    onUpdatePage({ staffMembers: nextStaff }, true);
    setShowStaffModal(false);
    setEditingStaff(null);
    showToast(editingStaff ? 'Staff member updated & saved to Cloud' : 'Staff member saved to Cloud');
  };

  const handleMoveStaff = (idx: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = idx + dir;
    if (target < 0 || target >= staffMembers.length) return;
    const copy = [...staffMembers];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    onUpdatePage(
      { staffMembers: copy.map((s, i) => ({ ...s, sortOrder: i })) },
      true
    );
    showToast('Staff order saved to Cloud');
  };

  const handleDeleteStaff = (id: string) => {
    if (!canDelete) return;
    const target = staffMembers.find((s) => s.id === id);
    if (target?.photoUrl && target.photoUrl.includes('/api/files/')) {
      CloudflareService.deleteFile(target.photoUrl).catch(() => {});
    }
    const nextStaff = staffMembers.filter((s) => s.id !== id).map((s, i) => ({ ...s, sortOrder: i }));
    onUpdatePage({ staffMembers: nextStaff }, true);
    showToast('Staff member deleted from Cloud');
  };

  // ==================== RENDER: CUSTOM PAGES ====================
  if (mode === 'pages') {
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <h2 className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Custom Pages
              </h2>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {customPages.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add pages like About Us, Services, Policies, or FAQ and choose where they appear on your live website. Changes save to Cloud immediately.
            </p>
          </div>
          {canUpload && (
            <button
              type="button"
              onClick={openAddPage}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Custom Page</span>
            </button>
          )}
        </div>

        {customPages.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800">
            <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No custom pages yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
              Create pages with a title, short description, full content, and optional banner photo — then pick where they appear on your live business website.
            </p>
            {canUpload && (
              <button
                type="button"
                onClick={openAddPage}
                className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs active:scale-95 transition cursor-pointer"
              >
                + Create First Page
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {customPages.map((pg, idx) => {
              const isLive = pg.isPublished !== false;
              const placements = Array.isArray(pg.placements) ? pg.placements : [];
              return (
                <div
                  key={pg.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {pg.imageUrl ? (
                      <img
                        src={pg.imageUrl}
                        alt={pg.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-900 flex items-center justify-center shrink-0 text-emerald-600 dark:text-emerald-400">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                          {pg.title}
                        </h3>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            isLive
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isLive ? 'Live' : 'Hidden'}
                        </span>
                      </div>
                      {pg.shortDescription && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                          {pg.shortDescription}
                        </p>
                      )}
                      {placements.length > 0 && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                          Shown in: {placements.map(getPlacementLabel).join(' · ')}
                        </p>
                      )}
                      <p className="text-[10px] font-mono text-slate-400 mt-1">
                        /page/{pg.slug}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-start">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleMovePage(idx, -1)}
                          disabled={idx === 0}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMovePage(idx, 1)}
                          disabled={idx === customPages.length - 1}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTogglePagePublish(pg)}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                          title={isLive ? 'Hide from live website' : 'Show on live website'}
                        >
                          {isLive ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPage(pg)}
                          className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                          title="Edit page"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeletePage(pg.id)}
                        className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                        title="Delete page"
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

        {/* Custom Page Create / Edit Modal */}
        {showPageModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="w-full sm:max-w-lg max-h-[92vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                  {editingPage ? 'Edit Custom Page' : 'Add Custom Page'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPageModal(false)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Page Title *
                  </label>
                  <input
                    type="text"
                    value={pageTitle}
                    onChange={(e) => setPageTitle(e.target.value)}
                    placeholder="e.g. About Us, Our Services, Return Policy"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={pageShortDesc}
                    onChange={(e) => setPageShortDesc(e.target.value)}
                    placeholder="Brief 1-sentence summary shown on previews"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Page Content / Full Description
                  </label>
                  <textarea
                    rows={6}
                    value={pageContent}
                    onChange={(e) => setPageContent(e.target.value)}
                    placeholder="Write the full page text here. Use blank lines to separate paragraphs."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500 resize-y"
                  />
                </div>

                {/* Optional Banner Image */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    Banner Image (Optional)
                  </label>
                  <input
                    ref={pageImageInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void uploadEditorImage(file, 'qr_page', (url) => setPageImageUrl(url));
                      }
                      e.target.value = '';
                    }}
                  />
                  {pageImageUrl ? (
                    <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-[16/7] bg-slate-100 dark:bg-slate-800">
                      <img
                        src={pageImageUrl}
                        alt="Page banner"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => setPageImageUrl('')}
                        className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                        title="Remove image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isUploadingImage}
                      onClick={() => pageImageInputRef.current?.click()}
                      className="w-full py-3 px-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 bg-slate-50 dark:bg-slate-800/60 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingImage ? (
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-emerald-600" />
                      )}
                      <span>{isUploadingImage ? 'Uploading to Cloud...' : 'Upload Banner Image'}</span>
                    </button>
                  )}
                </div>

                {/* Placement Checkboxes */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    Where should this page appear? *
                  </label>
                  <div className="space-y-2">
                    {PLACEMENT_OPTIONS.map((opt) => {
                      const active = pagePlacements.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => togglePlacement(opt.id)}
                          className={`w-full px-3 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                            active
                              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                              {opt.label}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {opt.hint}
                            </div>
                          </div>
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Published toggle */}
                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Show on live website
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Turn off to keep as a private draft
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={pagePublished}
                    onChange={(e) => setPagePublished(e.target.checked)}
                    className="w-4 h-4 accent-emerald-600 rounded"
                  />
                </label>
              </div>

              <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/60 dark:bg-slate-950/40">
                <button
                  type="button"
                  onClick={() => setShowPageModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isUploadingImage}
                  onClick={handleSaveCustomPage}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm active:scale-95 transition disabled:opacity-60 cursor-pointer"
                >
                  {editingPage ? 'Save Changes' : 'Save Page'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== RENDER: OUR STAFF ====================
  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <h2 className="text-base font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              {staffSectionTitle || 'Our Staff'}
            </h2>
            <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {staffMembers.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload staff photos with their names and roles (Director, Manager, etc.). Every photo and change saves to Cloud immediately and appears on your live website.
          </p>
        </div>
        {canUpload && (
          <button
            type="button"
            onClick={openAddStaff}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        )}
      </div>

      {/* Section title & placement settings */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            Section Heading
          </label>
          <input
            type="text"
            value={staffSectionTitle}
            onChange={(e) => onUpdatePage({ staffSectionTitle: e.target.value })}
            onBlur={() => onUpdatePage({ staffSectionTitle: staffSectionTitle.trim() || 'Our Staff' }, true)}
            placeholder="Our Staff"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            Short Description (Optional)
          </label>
          <input
            type="text"
            value={staffSectionDescription}
            onChange={(e) => onUpdatePage({ staffSectionDescription: e.target.value })}
            onBlur={() => onUpdatePage({ staffSectionDescription: staffSectionDescription.trim() }, true)}
            placeholder="Meet the people serving you"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
          />
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
            Where to Show on Live Site
          </label>
          <select
            value={staffSectionPlacement}
            onChange={(e) => {
              onUpdatePage({ staffSectionPlacement: e.target.value as QRStaffPlacement }, true);
              showToast('Section position saved to Cloud');
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
          >
            {STAFF_PLACEMENT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {staffMembers.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800">
          <Users className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
            No staff members added yet
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
            Upload pictures of your team with their names and roles such as Director, Manager, Supervisor, or Cashier.
          </p>
          {canUpload && (
            <button
              type="button"
              onClick={openAddStaff}
              className="mt-4 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-xs active:scale-95 transition cursor-pointer"
            >
              + Add First Staff Member
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {staffMembers.map((st, idx) => (
            <div
              key={st.id}
              className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xs flex flex-col"
            >
              <div className="aspect-[4/4] bg-slate-100 dark:bg-slate-800 relative overflow-hidden">
                {st.photoUrl ? (
                  <img
                    src={st.photoUrl}
                    alt={st.name}
                    className="w-full h-full object-cover object-top"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-2xl font-black text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800">
                    {(st.name || 'S').slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="p-3 flex-1 flex flex-col">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate">
                  {st.name}
                </h3>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                  {st.role}
                </p>
                {st.bio && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                    {st.bio}
                  </p>
                )}
                {st.phone && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1 truncate">
                    <Phone className="w-3 h-3 shrink-0" />
                    <span className="truncate">{st.phone}</span>
                  </p>
                )}

                <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleMoveStaff(idx, -1)}
                          disabled={idx === 0}
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          title="Move earlier"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveStaff(idx, 1)}
                          disabled={idx === staffMembers.length - 1}
                          className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          title="Move later"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openEditStaff(st)}
                        className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                        title="Edit"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteStaff(st.id)}
                        className="w-7 h-7 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Staff Add / Edit Modal */}
      {showStaffModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md max-h-[92vh] bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                {editingStaff ? 'Edit Staff Member' : 'Add Staff Member'}
              </h3>
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {/* Portrait upload */}
              <div className="flex flex-col items-center gap-2">
                <input
                  ref={staffImageInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void uploadEditorImage(file, 'qr_staff', (url) => setStaffPhotoUrl(url));
                    }
                    e.target.value = '';
                  }}
                />
                <div className="relative w-28 h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                  {staffPhotoUrl ? (
                    <>
                      <img
                        src={staffPhotoUrl}
                        alt="Staff preview"
                        className="w-full h-full object-cover object-top"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => setStaffPhotoUrl('')}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                        title="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : (
                    <Users className="w-10 h-10 text-slate-300 dark:text-slate-600" />
                  )}
                </div>
                <button
                  type="button"
                  disabled={isUploadingImage}
                  onClick={() => staffImageInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isUploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-emerald-600" />
                  )}
                  <span>{isUploadingImage ? 'Uploading...' : staffPhotoUrl ? 'Change Photo' : 'Upload Picture'}</span>
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Person&apos;s Name *
                </label>
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  placeholder="e.g. John Mukasa"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Role / Position *
                </label>
                <input
                  type="text"
                  value={staffRole}
                  onChange={(e) => setStaffRole(e.target.value)}
                  placeholder="e.g. Director, Manager"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ROLE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStaffRole(preset)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        staffRole === preset
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Short Bio (Optional)
                </label>
                <textarea
                  rows={2}
                  value={staffBio}
                  onChange={(e) => setStaffBio(e.target.value)}
                  placeholder="Brief note about experience or specialty"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Phone / WhatsApp (Optional)
                </label>
                <input
                  type="tel"
                  value={staffPhone}
                  onChange={(e) => setStaffPhone(e.target.value)}
                  placeholder="e.g. +256 700 123 456"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/60 dark:bg-slate-950/40">
              <button
                type="button"
                onClick={() => setShowStaffModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUploadingImage}
                onClick={handleSaveStaff}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-sm active:scale-95 transition disabled:opacity-60 cursor-pointer"
              >
                {editingStaff ? 'Save Changes' : 'Save Staff Member'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
