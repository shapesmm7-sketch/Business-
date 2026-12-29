import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Copy,
  CornerDownRight,
  ExternalLink,
  FilePlus2,
  FolderPlus,
  GraduationCap,
  HelpCircle,
  ImagePlus,
  Link2,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Repeat,
  Send,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { CloudflareService } from '../../services/cloudflareService';
import { IntegrationsService } from '../../services/integrationsService';
import { GoogleWorkspaceHeader, GoogleWorkspaceProps } from './GoogleWorkspaceHeader';

interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  room?: string;
  descriptionHeading?: string;
  description?: string;
  courseState?: string;
  enrollmentCode?: string;
  alternateLink?: string;
  updateTime?: string;
}

interface ClassroomPerson {
  userId: string;
  fullName: string;
  emailAddress?: string;
  photoUrl?: string;
}

interface ClassroomMaterialLink {
  link?: { url?: string; title?: string; thumbnailUrl?: string };
  driveFile?: {
    driveFile?: { id?: string; title?: string; alternateLink?: string; thumbnailUrl?: string };
    shareMode?: string;
  };
  youtubeVideo?: { id?: string; title?: string; alternateLink?: string; thumbnailUrl?: string };
}

interface ClassroomTopic {
  topicId: string;
  name: string;
}

interface ClassroomWork {
  id: string;
  title: string;
  description?: string;
  workType?: string;
  state?: string;
  maxPoints?: number;
  topicId?: string;
  dueDate?: { year?: number; month?: number; day?: number };
  alternateLink?: string;
  materials?: ClassroomMaterialLink[];
}

interface ClassroomStudyMaterial {
  id: string;
  title: string;
  description?: string;
  state?: string;
  topicId?: string;
  alternateLink?: string;
  materials?: ClassroomMaterialLink[];
}

interface ClassroomAnnouncement {
  id: string;
  text: string;
  state?: string;
  creatorUserId?: string;
  creationTime?: string;
  updateTime?: string;
  alternateLink?: string;
  materials?: ClassroomMaterialLink[];
}

interface ClassroomSubmission {
  id: string;
  userId: string;
  state: string;
  late?: boolean;
  draftGrade?: number;
  assignedGrade?: number;
  alternateLink?: string;
  shortAnswer?: string;
  choiceAnswer?: string;
  attachments?: any[];
}

interface PendingInvite {
  id: string;
  courseId?: string;
  userId?: string;
  role: string;
}

interface ClassroomComment {
  id: string;
  courseId: string;
  itemType: 'announcement' | 'coursework' | 'submission';
  itemId: string;
  parentCommentId?: string;
  authorName: string;
  authorRole: string;
  authorEmail?: string;
  authorPhoto?: string;
  body: string;
  createdAt: string;
}

interface PendingUploadedMedia {
  localId: string;
  filename: string;
  mimeType: string;
  previewDataUrl: string;
  attachment: {
    type: 'drive' | 'link';
    fileId?: string;
    url?: string;
    title: string;
  };
}

type DetailTab = 'stream' | 'classwork' | 'people' | 'grades';
type CreateWorkMode = 'none' | 'ASSIGNMENT' | 'QUIZ' | 'SHORT_ANSWER' | 'MULTIPLE_CHOICE' | 'MATERIAL' | 'TOPIC';

async function compressClassroomImageFile(file: File): Promise<{
  filename: string;
  mimeType: string;
  dataUrl: string;
}> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const isGif = file.type === 'image/gif';
  if (isGif && file.size < 3 * 1024 * 1024) {
    return {
      filename: file.name || `classroom_${Date.now()}.gif`,
      mimeType: 'image/gif',
      dataUrl: rawDataUrl,
    };
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format.'));
    image.src = rawDataUrl;
  });

  const maxSide = 1600;
  let w = img.naturalWidth || img.width || 1200;
  let h = img.naturalHeight || img.height || 1200;
  if (w > maxSide || h > maxSide) {
    const scale = maxSide / Math.max(w, h);
    w = Math.max(1, Math.round(w * scale));
    h = Math.max(1, Math.round(h * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      filename: file.name || `classroom_${Date.now()}.jpg`,
      mimeType: file.type || 'image/jpeg',
      dataUrl: rawDataUrl,
    };
  }
  const keepPng = file.type === 'image/png';
  if (!keepPng) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, 0, 0, w, h);
  const outMime = keepPng ? 'image/png' : 'image/jpeg';
  let outDataUrl = canvas.toDataURL(outMime, keepPng ? undefined : 0.85);
  if (outDataUrl.length > 2_500_000 && !keepPng) {
    outDataUrl = canvas.toDataURL('image/jpeg', 0.72);
  }
  const safeBase =
    (file.name || 'classroom_photo')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .slice(0, 60) || 'classroom_photo';
  return {
    filename: `${safeBase}.${keepPng ? 'png' : 'jpg'}`,
    mimeType: outMime,
    dataUrl: outDataUrl,
  };
}

function isLikelyImageAttachment(mat: ClassroomMaterialLink): boolean {
  const driveTitle = String(mat.driveFile?.driveFile?.title || '').toLowerCase();
  const driveThumb = String(mat.driveFile?.driveFile?.thumbnailUrl || '');
  const linkUrl = String(mat.link?.url || '').toLowerCase();
  const linkTitle = String(mat.link?.title || '').toLowerCase();
  const linkThumb = String(mat.link?.thumbnailUrl || '');
  const imgExtRe = /\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/i;

  if (driveThumb || imgExtRe.test(driveTitle)) return true;
  if (linkUrl.includes('/api/files/') || imgExtRe.test(linkUrl) || imgExtRe.test(linkTitle) || Boolean(linkThumb)) {
    return true;
  }
  return false;
}

function normalizePersonPhoto(raw?: string): string | undefined {
  const s = String(raw || '').trim();
  if (!s) return undefined;
  if (s.startsWith('//')) return `https:${s}`;
  return s;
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
  const isConnected = Boolean(connection?.connected);
  const autoLoadedRef = useRef(false);

  const [courses, setCourses] = useState<ClassroomCourse[]>(
    Array.isArray(connection?.lastSummary?.courses) ? connection.lastSummary.courses : []
  );
  const [myInvitations, setMyInvitations] = useState<PendingInvite[]>(
    Array.isArray(connection?.lastSummary?.pendingInvitations)
      ? connection.lastSummary.pendingInvitations
      : []
  );
  const [selectedCourseId, setSelectedCourseId] = useState<string>(courses[0]?.id || '');

  const [students, setStudents] = useState<ClassroomPerson[]>([]);
  const [teachers, setTeachers] = useState<ClassroomPerson[]>([]);
  const [courseWork, setCourseWork] = useState<ClassroomWork[]>([]);
  const [materials, setMaterials] = useState<ClassroomStudyMaterial[]>([]);
  const [topics, setTopics] = useState<ClassroomTopic[]>([]);
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [courseInvites, setCourseInvites] = useState<PendingInvite[]>([]);
  const [comments, setComments] = useState<ClassroomComment[]>([]);

  const [scopeWarning, setScopeWarning] = useState<string>('');
  const [detailTab, setDetailTab] = useState<DetailTab>('stream');
  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsgState] = useState('');
  const setErrorMsg = (msg: string) => {
    setErrorMsgState(msg);
    if (msg) onBanner('error', msg);
  };

  // Create / Edit Class forms
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassSection, setNewClassSection] = useState('');
  const [newClassRoom, setNewClassRoom] = useState('');
  const [newClassDesc, setNewClassDesc] = useState('');
  const [showClassSettings, setShowClassSettings] = useState(false);
  const [editClassName, setEditClassName] = useState('');
  const [editClassSection, setEditClassSection] = useState('');
  const [editClassRoom, setEditClassRoom] = useState('');

  // Stream Announcement composer (supports device image uploads + optional URL)
  const annFileRef = useRef<HTMLInputElement | null>(null);
  const [annText, setAnnText] = useState('');
  const [annLinkUrl, setAnnLinkUrl] = useState('');
  const [annLinkTitle, setAnnLinkTitle] = useState('');
  const [annUploads, setAnnUploads] = useState<PendingUploadedMedia[]>([]);
  const [uploadingAnnMedia, setUploadingAnnMedia] = useState(false);

  // Classwork Creator state (also supports device image uploads + optional URL)
  const cwFileRef = useRef<HTMLInputElement | null>(null);
  const [createWorkMode, setCreateWorkMode] = useState<CreateWorkMode>('none');
  const [cwTitle, setCwTitle] = useState('');
  const [cwDesc, setCwDesc] = useState('');
  const [cwTopicId, setCwTopicId] = useState('');
  const [cwPoints, setCwPoints] = useState<string>('100');
  const [cwDueDate, setCwDueDate] = useState('');
  const [cwLinkUrl, setCwLinkUrl] = useState('');
  const [cwLinkTitle, setCwLinkTitle] = useState('');
  const [cwUploads, setCwUploads] = useState<PendingUploadedMedia[]>([]);
  const [uploadingCwMedia, setUploadingCwMedia] = useState(false);
  const [cwChoicesText, setCwChoicesText] = useState('Option A, Option B, Option C');
  const [newTopicName, setNewTopicName] = useState('');

  // Media cache & lightbox for Google Classroom Drive images
  const [resolvedMediaMap, setResolvedMediaMap] = useState<Record<string, string>>({});
  const fetchingMediaKeysRef = useRef<Set<string>>(new Set());
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  // Comments & replies state
  const [openCommentsKeys, setOpenCommentsKeys] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<Record<string, ClassroomComment | null>>({});

  // People invite state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');

  // Grading state
  const [selectedWorkId, setSelectedWorkId] = useState('');
  const [submissions, setSubmissions] = useState<ClassroomSubmission[]>([]);
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, string>>({});

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  const handleLoadCourses = async (silent = false) => {
    setBusy('courses');
    if (!silent) setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'fetch');
    setBusy(null);
    if (res.ok && res.result) {
      const list: ClassroomCourse[] = Array.isArray(res.result.courses) ? res.result.courses : [];
      setCourses(list);
      setMyInvitations(
        Array.isArray(res.result.pendingInvitations) ? res.result.pendingInvitations : []
      );
      if (list[0]) {
        const target = list.find((c) => c.id === selectedCourseId) || list[0];
        setSelectedCourseId(target.id);
        void handleSelectCourse(target, true);
      }
      await onRefreshStatus();
      if (!silent) {
        onBanner('success', `Synced ${list.length} Google Classroom class(es).`);
      }
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load Google Classroom courses.');
    }
  };

  useEffect(() => {
    if (isConnected && !autoLoadedRef.current) {
      autoLoadedRef.current = true;
      if (courses.length === 0) {
        void handleLoadCourses(true);
      } else if (courses[0]) {
        void handleSelectCourse(selectedCourse || courses[0], true);
      }
    }
    if (!isConnected) {
      autoLoadedRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isConnected]);

  const prefetchClassroomImages = (
    annList: ClassroomAnnouncement[],
    workList: ClassroomWork[],
    matList: ClassroomStudyMaterial[]
  ) => {
    const allMats: ClassroomMaterialLink[] = [];
    for (const a of annList) if (Array.isArray(a.materials)) allMats.push(...a.materials);
    for (const w of workList) if (Array.isArray(w.materials)) allMats.push(...w.materials);
    for (const m of matList) if (Array.isArray(m.materials)) allMats.push(...m.materials);

    for (const m of allMats) {
      if (!isLikelyImageAttachment(m)) continue;
      const fileId = m.driveFile?.driveFile?.id;
      const thumbUrl = m.driveFile?.driveFile?.thumbnailUrl || m.link?.thumbnailUrl;
      const directUrl = m.link?.url;
      // Direct R2/public image URLs render directly without proxy
      if (
        !fileId &&
        !thumbUrl &&
        directUrl &&
        (directUrl.includes('/api/files/') || /\.(png|jpe?g|webp|gif|bmp)(\?.*)?$/i.test(directUrl))
      ) {
        continue;
      }
      const cacheKey = fileId ? `drive:${fileId}` : thumbUrl ? `thumb:${thumbUrl}` : '';
      if (!cacheKey || resolvedMediaMap[cacheKey] || fetchingMediaKeysRef.current.has(cacheKey)) {
        continue;
      }
      fetchingMediaKeysRef.current.add(cacheKey);
      void IntegrationsService.runGoogleAction('google-classroom', 'fetch_media', {
        fileId,
        thumbnailUrl: thumbUrl,
      }).then((r) => {
        if (r.ok && r.result?.dataUrl) {
          setResolvedMediaMap((prev) => ({ ...prev, [cacheKey]: String(r.result.dataUrl) }));
        }
      });
    }
  };

  const handleSelectCourse = async (course: ClassroomCourse, silent = false) => {
    setSelectedCourseId(course.id);
    setEditClassName(course.name);
    setEditClassSection(course.section || '');
    setEditClassRoom(course.room || '');
    setShowClassSettings(false);
    setSubmissions([]);
    setSelectedWorkId('');
    setBusy('details');
    if (!silent) setErrorMsg('');
    setScopeWarning('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'course_details', {
      courseId: course.id,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const loadedStudents: ClassroomPerson[] = Array.isArray(res.result.students) ? res.result.students : [];
      const loadedWork: ClassroomWork[] = Array.isArray(res.result.courseWork) ? res.result.courseWork : [];
      const loadedMats: ClassroomStudyMaterial[] = Array.isArray(res.result.materials) ? res.result.materials : [];
      const loadedAnns: ClassroomAnnouncement[] = Array.isArray(res.result.announcements) ? res.result.announcements : [];
      setStudents(loadedStudents);
      setTeachers(Array.isArray(res.result.teachers) ? res.result.teachers : []);
      setCourseWork(loadedWork);
      setMaterials(loadedMats);
      setTopics(Array.isArray(res.result.topics) ? res.result.topics : []);
      setAnnouncements(loadedAnns);
      setCourseInvites(Array.isArray(res.result.invitations) ? res.result.invitations : []);
      setComments(Array.isArray(res.result.comments) ? res.result.comments : []);
      setScopeWarning(res.result.scopeWarning || '');
      if (loadedWork[0]?.id) {
        setSelectedWorkId(loadedWork[0].id);
      }
      prefetchClassroomImages(loadedAnns, loadedWork, loadedMats);
    } else if (!silent) {
      setErrorMsg(res.error || 'Could not load class details.');
    }
  };

  // Upload one or more images directly from user's device (Google Drive primary + Briivu R2 fallback)
  const uploadDeviceImages = async (
    files: FileList | null,
    target: 'announcement' | 'coursework'
  ) => {
    if (!files || files.length === 0) return;
    if (!isConnected) {
      onOAuthConnect();
      return;
    }
    const setTargetUploading =
      target === 'announcement' ? setUploadingAnnMedia : setUploadingCwMedia;
    const setTargetUploads = target === 'announcement' ? setAnnUploads : setCwUploads;

    setTargetUploading(true);
    setErrorMsg('');
    const uploadedItems: PendingUploadedMedia[] = [];
    let usedCloudFallback = false;

    try {
      for (const file of Array.from(files).slice(0, 6)) {
        const compressed = await compressClassroomImageFile(file);
        const driveRes = await IntegrationsService.runGoogleAction('google-classroom', 'upload_media', {
          filename: compressed.filename,
          mimeType: compressed.mimeType,
          dataBase64: compressed.dataUrl,
        });

        if (driveRes.ok && driveRes.result?.uploaded && driveRes.result?.driveFileId) {
          const fid = String(driveRes.result.driveFileId);
          setResolvedMediaMap((prev) => ({ ...prev, [`drive:${fid}`]: compressed.dataUrl }));
          uploadedItems.push({
            localId: `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            filename: compressed.filename,
            mimeType: compressed.mimeType,
            previewDataUrl: compressed.dataUrl,
            attachment: {
              type: 'drive',
              fileId: fid,
              title: String(driveRes.result.title || compressed.filename),
            },
          });
          continue;
        }

        // Fallback to Briivu Cloud R2 if Drive scope wasn't granted yet so upload still succeeds immediately
        const r2Res = await CloudflareService.uploadFile({
          filename: compressed.filename,
          data: compressed.dataUrl,
          mimeType: compressed.mimeType,
          folder: 'photos',
          force: true,
        });
        if (r2Res.success && r2Res.url) {
          usedCloudFallback = true;
          uploadedItems.push({
            localId: `up_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            filename: compressed.filename,
            mimeType: compressed.mimeType,
            previewDataUrl: compressed.dataUrl,
            attachment: {
              type: 'link',
              url: r2Res.url,
              title: compressed.filename,
            },
          });
        } else {
          setErrorMsg(
            driveRes.result?.message ||
              driveRes.error ||
              r2Res.message ||
              `Could not upload "${file.name}".`
          );
        }
      }

      if (uploadedItems.length > 0) {
        setTargetUploads((prev) => [...prev, ...uploadedItems]);
        onBanner(
          usedCloudFallback ? 'info' : 'success',
          usedCloudFallback
            ? `${uploadedItems.length} photo(s) uploaded via Briivu Cloud (reconnect Classroom once to upload directly to Google Drive).`
            : `${uploadedItems.length} photo(s) uploaded & ready to post to Google Classroom!`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process selected photo.');
    } finally {
      setTargetUploading(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConnected) {
      onOAuthConnect();
      return;
    }
    if (!newClassName.trim()) {
      setErrorMsg('Enter a name for the new Google Class.');
      return;
    }
    setBusy('create-course');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'create_course', {
      name: newClassName.trim(),
      section: newClassSection.trim() || undefined,
      room: newClassRoom.trim() || undefined,
      description: newClassDesc.trim() || undefined,
    });
    setBusy(null);
    if (res.ok && res.result?.course) {
      const created: ClassroomCourse = res.result.course;
      const list: ClassroomCourse[] = Array.isArray(res.result.courses)
        ? res.result.courses
        : [created, ...courses];
      setCourses(list);
      setShowCreateClass(false);
      setNewClassName('');
      setNewClassSection('');
      setNewClassRoom('');
      setNewClassDesc('');
      await handleSelectCourse(created, true);
      await onRefreshStatus();
      onBanner('success', `Created Google Class "${created.name}"!`);
    } else {
      setErrorMsg(res.error || 'Could not create Google Class.');
    }
  };

  const handleSaveCourseSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    setBusy('edit-course');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'update_course', {
      courseId: selectedCourse.id,
      name: editClassName.trim(),
      section: editClassSection.trim(),
      room: editClassRoom.trim(),
    });
    setBusy(null);
    if (res.ok) {
      setCourses((prev) =>
        prev.map((c) =>
          c.id === selectedCourse.id
            ? { ...c, name: editClassName.trim(), section: editClassSection.trim(), room: editClassRoom.trim() }
            : c
        )
      );
      setShowClassSettings(false);
      onBanner('success', 'Updated Google Class details.');
    } else {
      setErrorMsg(res.error || 'Could not update class.');
    }
  };

  const handleAcceptInvite = async (invitationId: string) => {
    setBusy(`acc:${invitationId}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'accept_invitation', {
      invitationId,
    });
    setBusy(null);
    if (res.ok) {
      setMyInvitations((prev) => prev.filter((i) => i.id !== invitationId));
      await handleLoadCourses(true);
      onBanner('success', 'Joined Google Class!');
    } else {
      setErrorMsg(res.error || 'Could not accept class invitation.');
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || (!annText.trim() && annUploads.length === 0)) return;
    setBusy('post-ann');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'create_announcement', {
      courseId: selectedCourse.id,
      text: annText.trim(),
      attachments: annUploads.map((u) => u.attachment),
      linkUrl: annLinkUrl.trim() || undefined,
      linkTitle: annLinkTitle.trim() || undefined,
    });
    setBusy(null);
    if (res.ok && res.result?.announcement) {
      const posted: ClassroomAnnouncement = res.result.announcement;
      setAnnouncements((prev) => [posted, ...prev]);
      prefetchClassroomImages([posted], [], []);
      setAnnText('');
      setAnnLinkUrl('');
      setAnnLinkTitle('');
      setAnnUploads([]);
      onBanner('success', 'Announcement posted to Google Classroom Stream!');
    } else {
      setErrorMsg(res.error || 'Could not post announcement.');
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    if (!selectedCourse) return;
    setBusy(`del-ann:${annId}`);
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'delete_announcement', {
      courseId: selectedCourse.id,
      announcementId: annId,
    });
    setBusy(null);
    if (res.ok) {
      setAnnouncements((prev) => prev.filter((a) => a.id !== annId));
      onBanner('info', 'Announcement removed.');
    } else {
      setErrorMsg(res.error || 'Could not delete announcement.');
    }
  };

  const handleCreateTopicOrWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse) return;
    setErrorMsg('');

    if (createWorkMode === 'TOPIC') {
      if (!newTopicName.trim()) {
        setErrorMsg('Enter a topic name.');
        return;
      }
      setBusy('cw-save');
      const res = await IntegrationsService.runGoogleAction('google-classroom', 'create_topic', {
        courseId: selectedCourse.id,
        name: newTopicName.trim(),
      });
      setBusy(null);
      if (res.ok && res.result?.topic) {
        setTopics((prev) => [...prev, res.result.topic]);
        setNewTopicName('');
        setCreateWorkMode('none');
        onBanner('success', `Topic "${res.result.topic.name}" created!`);
      } else {
        setErrorMsg(res.error || 'Could not create topic.');
      }
      return;
    }

    if (!cwTitle.trim()) {
      setErrorMsg('Enter a title first.');
      return;
    }

    if (createWorkMode === 'MATERIAL') {
      setBusy('cw-save');
      const res = await IntegrationsService.runGoogleAction('google-classroom', 'create_material', {
        courseId: selectedCourse.id,
        title: cwTitle.trim(),
        description: cwDesc.trim() || undefined,
        topicId: cwTopicId || undefined,
        attachments: cwUploads.map((u) => u.attachment),
        linkUrl: cwLinkUrl.trim() || undefined,
        linkTitle: cwLinkTitle.trim() || undefined,
      });
      setBusy(null);
      if (res.ok && res.result?.material) {
        const createdMat: ClassroomStudyMaterial = res.result.material;
        setMaterials((prev) => [createdMat, ...prev]);
        prefetchClassroomImages([], [], [createdMat]);
        resetWorkForm();
        onBanner('success', 'Study material published to Classwork!');
      } else {
        setErrorMsg(res.error || 'Could not publish study material.');
      }
      return;
    }

    const mappedType =
      createWorkMode === 'SHORT_ANSWER'
        ? 'SHORT_ANSWER_QUESTION'
        : createWorkMode === 'MULTIPLE_CHOICE'
          ? 'MULTIPLE_CHOICE_QUESTION'
          : 'ASSIGNMENT';

    const choices =
      createWorkMode === 'MULTIPLE_CHOICE'
        ? cwChoicesText
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
        : undefined;

    setBusy('cw-save');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'create_coursework', {
      courseId: selectedCourse.id,
      title: cwTitle.trim(),
      description: cwDesc.trim() || undefined,
      workType: mappedType,
      topicId: cwTopicId || undefined,
      maxPoints: cwPoints !== '' ? Number(cwPoints) : undefined,
      dueDate: cwDueDate || undefined,
      choices,
      attachments: cwUploads.map((u) => u.attachment),
      linkUrl: cwLinkUrl.trim() || undefined,
      linkTitle: cwLinkTitle.trim() || undefined,
    });
    setBusy(null);
    if (res.ok && res.result?.courseWork) {
      const createdCw: ClassroomWork = res.result.courseWork;
      setCourseWork((prev) => [createdCw, ...prev]);
      prefetchClassroomImages([], [createdCw], []);
      setSelectedWorkId(createdCw.id);
      resetWorkForm();
      onBanner('success', 'Published to Google Classroom Classwork!');
    } else {
      setErrorMsg(res.error || 'Could not create classwork item.');
    }
  };

  const resetWorkForm = () => {
    setCreateWorkMode('none');
    setCwTitle('');
    setCwDesc('');
    setCwDueDate('');
    setCwLinkUrl('');
    setCwLinkTitle('');
    setCwUploads([]);
  };

  const handleDeleteCourseWork = async (workId: string) => {
    if (!selectedCourse) return;
    setBusy(`del-cw:${workId}`);
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'delete_coursework', {
      courseId: selectedCourse.id,
      workId,
    });
    setBusy(null);
    if (res.ok) {
      setCourseWork((prev) => prev.filter((w) => w.id !== workId));
      onBanner('info', 'Classwork removed.');
    } else {
      setErrorMsg(res.error || 'Could not delete classwork.');
    }
  };

  const handleDeleteMaterial = async (materialId: string) => {
    if (!selectedCourse) return;
    setBusy(`del-mat:${materialId}`);
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'delete_material', {
      courseId: selectedCourse.id,
      materialId,
    });
    setBusy(null);
    if (res.ok) {
      setMaterials((prev) => prev.filter((m) => m.id !== materialId));
      onBanner('info', 'Material removed.');
    } else {
      setErrorMsg(res.error || 'Could not delete material.');
    }
  };

  const handleAddComment = async (
    itemType: 'announcement' | 'coursework' | 'submission',
    itemId: string
  ) => {
    if (!selectedCourse) return;
    const key = `${itemType}:${itemId}`;
    const body = (commentInputs[key] || '').trim();
    if (!body) return;
    const replyTarget = replyingTo[key];
    const activeTeacher =
      teachers.find((t) => t.emailAddress?.toLowerCase() === connection?.accountEmail?.toLowerCase()) ||
      teachers[0];

    setBusy(`cmt:${key}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'add_comment', {
      courseId: selectedCourse.id,
      itemType,
      itemId,
      parentCommentId: replyTarget?.parentCommentId || replyTarget?.id || undefined,
      authorName: activeTeacher?.fullName || connection?.accountName || business.name || 'Teacher',
      authorRole: 'TEACHER',
      authorEmail: connection?.accountEmail || '',
      authorPhoto: normalizePersonPhoto(activeTeacher?.photoUrl),
      body,
    });
    setBusy(null);
    if (res.ok && res.result?.comment) {
      setComments((prev) => [...prev, res.result.comment]);
      setCommentInputs((p) => ({ ...p, [key]: '' }));
      setReplyingTo((p) => ({ ...p, [key]: null }));
      setOpenCommentsKeys((p) => ({ ...p, [key]: true }));
    } else {
      setErrorMsg(res.error || 'Could not post comment.');
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!selectedCourse) return;
    setBusy(`del-cmt:${commentId}`);
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'delete_comment', {
      courseId: selectedCourse.id,
      commentId,
    });
    setBusy(null);
    if (res.ok) {
      setComments((prev) => prev.filter((c) => c.id !== commentId && c.parentCommentId !== commentId));
    } else {
      setErrorMsg(res.error || 'Could not remove comment.');
    }
  };

  const handleInvitePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourse || !inviteEmail.trim()) return;
    setBusy('invite');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'invite_person', {
      courseId: selectedCourse.id,
      email: inviteEmail.trim(),
      role: inviteRole,
    });
    setBusy(null);
    if (res.ok && res.result?.invitation) {
      setCourseInvites((prev) => [res.result.invitation, ...prev]);
      setInviteEmail('');
      onBanner('success', `Invitation sent to ${res.result.invitation.userId} as ${inviteRole.toLowerCase()}.`);
    } else {
      setErrorMsg(res.error || 'Could not send invitation.');
    }
  };

  const handleRemovePerson = async (userId: string, role: 'STUDENT' | 'TEACHER') => {
    if (!selectedCourse) return;
    setBusy(`rm:${userId}`);
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'remove_person', {
      courseId: selectedCourse.id,
      userId,
      role,
    });
    setBusy(null);
    if (res.ok) {
      if (role === 'TEACHER') {
        setTeachers((prev) => prev.filter((t) => t.userId !== userId));
      } else {
        setStudents((prev) => prev.filter((s) => s.userId !== userId));
      }
      onBanner('info', 'Removed from class.');
    } else {
      setErrorMsg(res.error || 'Could not remove person.');
    }
  };

  const handleLoadSubmissions = async (workIdOverride?: string) => {
    const targetWorkId = workIdOverride || selectedWorkId;
    if (!selectedCourse || !targetWorkId) return;
    setSelectedWorkId(targetWorkId);
    setBusy('submissions');
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'submissions', {
      courseId: selectedCourse.id,
      courseWorkId: targetWorkId,
    });
    setBusy(null);
    if (res.ok && res.result) {
      const list: ClassroomSubmission[] = Array.isArray(res.result.submissions)
        ? res.result.submissions
        : [];
      setSubmissions(list);
      const nextDrafts: Record<string, string> = {};
      for (const s of list) {
        const g = s.assignedGrade ?? s.draftGrade;
        if (g !== undefined) nextDrafts[s.id] = String(g);
      }
      setGradeDrafts(nextDrafts);
    } else {
      setErrorMsg(res.error || 'Could not load student submissions.');
    }
  };

  const handleSaveGrade = async (subId: string, returnToStudent: boolean) => {
    if (!selectedCourse || !selectedWorkId) return;
    const raw = gradeDrafts[subId];
    const num = Number(raw);
    if (raw === undefined || raw === '' || !Number.isFinite(num) || num < 0) {
      setErrorMsg('Enter a valid score (0 or higher) before saving.');
      return;
    }
    setBusy(`grade:${subId}`);
    setErrorMsg('');
    const res = await IntegrationsService.runGoogleAction('google-classroom', 'grade_submission', {
      courseId: selectedCourse.id,
      courseWorkId: selectedWorkId,
      submissionId: subId,
      grade: num,
      returnToStudent,
    });
    setBusy(null);
    if (res.ok && res.result) {
      setSubmissions((prev) =>
        prev.map((s) =>
          s.id === subId
            ? {
                ...s,
                draftGrade: res.result.draftGrade,
                assignedGrade: res.result.assignedGrade,
                state: res.result.state || s.state,
              }
            : s
        )
      );
      onBanner(
        'success',
        returnToStudent ? 'Grade saved & returned to student!' : 'Draft grade saved on Google Classroom.'
      );
    } else {
      setErrorMsg(res.error || 'Could not save grade.');
    }
  };

  const handleCopyEnrollmentCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      onBanner('success', `Copied class join code: ${code}`);
    } catch {
      onBanner('info', `Class join code: ${code}`);
    }
  };

  const peopleById = useMemo(() => {
    const m = new Map<string, ClassroomPerson>();
    for (const tc of teachers) m.set(tc.userId, tc);
    for (const st of students) m.set(st.userId, st);
    return m;
  }, [teachers, students]);

  const studentById = useMemo(() => {
    const m = new Map<string, ClassroomPerson>();
    for (const st of students) m.set(st.userId, st);
    return m;
  }, [students]);

  // Unified Stream items (Announcements + Assignments/Materials)
  const streamFeed = useMemo(() => {
    const annItems = announcements.map((a) => ({
      kind: 'announcement' as const,
      id: a.id,
      creatorUserId: a.creatorUserId,
      title: a.creatorUserId
        ? peopleById.get(a.creatorUserId)?.fullName || 'Class Announcement'
        : 'Class Announcement',
      text: a.text,
      time: a.updateTime || a.creationTime || '',
      link: a.alternateLink,
      materials: a.materials || [],
    }));
    const workItems = courseWork.map((w) => ({
      kind: 'work' as const,
      id: w.id,
      creatorUserId: undefined as string | undefined,
      title: `Posted ${w.workType === 'ASSIGNMENT' ? 'assignment' : 'question'}: ${w.title}`,
      text: w.description || '',
      time: '',
      link: w.alternateLink,
      materials: w.materials || [],
    }));
    return [...annItems, ...workItems];
  }, [announcements, courseWork, peopleById]);

  const selectedGradingWork = courseWork.find((w) => w.id === selectedWorkId) || null;

  // Render inline images + attachment links cleanly for announcements, classwork, and materials
  const renderMaterials = (mats: ClassroomMaterialLink[]) => {
    if (!mats || mats.length === 0) return null;
    const imageCards: Array<{ key: string; src: string; title: string; openUrl?: string }> = [];
    const linkItems: Array<{ url: string; label: string }> = [];

    mats.forEach((m, idx) => {
      const fileId = m.driveFile?.driveFile?.id;
      const thumbUrl = m.driveFile?.driveFile?.thumbnailUrl || m.link?.thumbnailUrl;
      const linkUrl = m.link?.url;
      const openUrl = linkUrl || m.driveFile?.driveFile?.alternateLink || m.youtubeVideo?.alternateLink;
      const label =
        m.link?.title ||
        m.driveFile?.driveFile?.title ||
        m.youtubeVideo?.title ||
        openUrl ||
        'Attachment';

      if (isLikelyImageAttachment(m)) {
        const cacheKey = fileId ? `drive:${fileId}` : thumbUrl ? `thumb:${thumbUrl}` : '';
        const cachedSrc = cacheKey ? resolvedMediaMap[cacheKey] : undefined;
        const directSrc =
          !fileId &&
          linkUrl &&
          (linkUrl.includes('/api/files/') || /\.(png|jpe?g|webp|gif|bmp)(\?.*)?$/i.test(linkUrl))
            ? linkUrl
            : undefined;
        const src = cachedSrc || directSrc || thumbUrl || '';
        imageCards.push({
          key: cacheKey || `img-${idx}`,
          src,
          title: label,
          openUrl,
        });
      } else if (openUrl) {
        linkItems.push({ url: openUrl, label });
      }
    });

    return (
      <div className="space-y-2.5 pt-1">
        {imageCards.length > 0 && (
          <div className={`grid gap-2.5 ${imageCards.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            {imageCards.map((imgCard) => (
              <div
                key={imgCard.key}
                className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50"
              >
                {imgCard.src ? (
                  <button
                    type="button"
                    onClick={() => setLightboxImage({ src: imgCard.src, title: imgCard.title })}
                    className="relative group block w-full text-left cursor-zoom-in"
                  >
                    <img
                      src={imgCard.src}
                      alt={imgCard.title}
                      referrerPolicy="no-referrer"
                      className="w-full max-h-[420px] object-contain bg-slate-100 dark:bg-slate-950"
                    />
                    <span className="absolute bottom-2 right-2 px-2 py-1 rounded-md bg-slate-900/75 text-white text-[10px] font-semibold inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
                      <ZoomIn className="w-3 h-3" />
                      <span>Full View</span>
                    </span>
                  </button>
                ) : (
                  <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading photo {imgCard.title}...</span>
                  </div>
                )}
                <div className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                  <span className="truncate text-slate-600 dark:text-slate-300 font-medium">{imgCard.title}</span>
                  {imgCard.openUrl && (
                    <a
                      href={imgCard.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-lime-700 dark:text-lime-400 font-semibold shrink-0 hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {linkItems.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {linkItems.map((lk, idx) => (
              <a
                key={idx}
                href={lk.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-sky-600 dark:text-sky-400 inline-flex items-center gap-1.5 hover:underline"
              >
                <Link2 className="w-3 h-3" />
                <span className="truncate max-w-[220px]">{lk.label}</span>
              </a>
            ))}
          </div>
        )}
      </div>
    );
  };

  // Render inline comments & replies drawer for any announcement, assignment, or submission
  const renderCommentsSection = (
    itemType: 'announcement' | 'coursework' | 'submission',
    itemId: string,
    externalLink?: string
  ) => {
    const key = `${itemType}:${itemId}`;
    const itemComments = comments.filter((c) => c.itemType === itemType && c.itemId === itemId);
    const parentComments = itemComments.filter((c) => !c.parentCommentId);
    const repliesMap = new Map<string, ClassroomComment[]>();
    for (const c of itemComments) {
      if (c.parentCommentId) {
        const arr = repliesMap.get(c.parentCommentId) || [];
        arr.push(c);
        repliesMap.set(c.parentCommentId, arr);
      }
    }
    const isOpen = openCommentsKeys[key] ?? itemComments.length > 0;
    const replyTarget = replyingTo[key];

    return (
      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpenCommentsKeys((p) => ({ ...p, [key]: !isOpen }))}
            className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>
              {itemComments.length === 0
                ? 'Add class comment or reply'
                : `${itemComments.length} class comment${itemComments.length === 1 ? '' : 's'}`}
            </span>
          </button>
          {externalLink && (
            <a
              href={externalLink}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-slate-500 dark:text-slate-400 hover:text-lime-700 inline-flex items-center gap-1"
            >
              <span>External Google Comments</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
        </div>

        {isOpen && (
          <div className="space-y-2.5 bg-slate-50/80 dark:bg-slate-800/40 rounded-xl p-3 border border-slate-200/70 dark:border-slate-800">
            {itemComments.length === 0 ? (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                No comments in Briivu for this post yet. Post an update or reply below. (Google Classroom&apos;s API does not share comments typed directly on classroom.google.com.)
              </p>
            ) : (
              <div className="space-y-2">
                {parentComments.map((cmt) => {
                  const childReplies = repliesMap.get(cmt.id) || [];
                  return (
                    <div key={cmt.id} className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2 bg-white dark:bg-slate-900 rounded-lg p-2.5 border border-slate-200/70 dark:border-slate-800">
                        <div className="space-y-0.5 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-bold text-slate-900 dark:text-white">{cmt.authorName}</span>
                            <span className="text-[10px] text-lime-700 dark:text-lime-400 font-semibold">
                              {cmt.authorRole}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(cmt.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                            {cmt.body}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setReplyingTo((p) => ({ ...p, [key]: cmt }))}
                            className="px-2 py-0.5 rounded text-[10px] font-semibold text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                          >
                            Reply
                          </button>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => handleDeleteComment(cmt.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Delete comment"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {childReplies.length > 0 && (
                        <div className="pl-4 sm:pl-6 space-y-1.5">
                          {childReplies.map((rep) => (
                            <div
                              key={rep.id}
                              className="flex items-start justify-between gap-2 bg-white dark:bg-slate-900 rounded-lg p-2 border border-slate-200/70 dark:border-slate-800"
                            >
                              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                <CornerDownRight className="w-3 h-3 text-slate-400 mt-0.5 shrink-0" />
                                <div className="space-y-0.5 min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    <span className="font-bold text-slate-900 dark:text-white">{rep.authorName}</span>
                                    <span className="text-[10px] text-slate-400">
                                      {new Date(rep.createdAt).toLocaleString()}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">
                                    {rep.body}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => handleDeleteComment(rep.id)}
                                className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                                aria-label="Delete reply"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {replyTarget && (
              <div className="flex items-center justify-between px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950/40 text-[11px] text-sky-800 dark:text-sky-200">
                <span>Replying to <strong>{replyTarget.authorName}</strong></span>
                <button
                  type="button"
                  onClick={() => setReplyingTo((p) => ({ ...p, [key]: null }))}
                  className="text-sky-700 dark:text-sky-300 hover:underline cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={commentInputs[key] || ''}
                onChange={(e) => setCommentInputs((p) => ({ ...p, [key]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddComment(itemType, itemId);
                  }
                }}
                placeholder={replyTarget ? `Reply to ${replyTarget.authorName}...` : 'Write a class comment or reply...'}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={busy !== null || !(commentInputs[key] || '').trim()}
                onClick={() => handleAddComment(itemType, itemId)}
                className="px-3 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {busy === `cmt:${key}` ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Reply</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <GoogleWorkspaceHeader
        title="Google Classroom"
        subtitle="Connect or create Google Classes, upload device photos, view full Stream images, manage Classwork, People, Grading & Replies directly in Briivu"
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
            className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold cursor-pointer"
          >
            Grant Full Classroom Permissions
          </button>
        </div>
      )}

      {/* Pending Invitations Banner */}
      {myInvitations.length > 0 && (
        <div className="bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-sky-900 dark:text-sky-100">
            You have <strong>{myInvitations.length}</strong> pending Google Classroom invitation(s).
          </div>
          <div className="flex flex-wrap gap-2">
            {myInvitations.map((inv) => (
              <button
                key={inv.id}
                type="button"
                disabled={busy !== null}
                onClick={() => handleAcceptInvite(inv.id)}
                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Accept {inv.role === 'TEACHER' ? 'Co-Teacher' : 'Class'} Invite</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT COLUMN: Accounts, Create Class & Classes List */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Google Classes ({courses.length})
                </h3>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowCreateClass((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Class</span>
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => (isConnected ? handleLoadCourses(false) : onOAuthConnect())}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  aria-label="Sync Google Classes"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy === 'courses' ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {showCreateClass && (
              <form
                onSubmit={handleCreateCourse}
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
              >
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  Create New Google Class
                </div>
                <input
                  type="text"
                  required
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="Class name (e.g. P6 Boarding)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newClassSection}
                    onChange={(e) => setNewClassSection(e.target.value)}
                    placeholder="Section (e.g. Term 1)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newClassRoom}
                    onChange={(e) => setNewClassRoom(e.target.value)}
                    placeholder="Room (e.g. Block B)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <input
                  type="text"
                  value={newClassDesc}
                  onChange={(e) => setNewClassDesc(e.target.value)}
                  placeholder="Subject / Description (optional)"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    {busy === 'create-course' ? 'Creating...' : 'Create Class'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateClass(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {!isConnected ? (
              <div className="p-4 rounded-lg bg-lime-50 dark:bg-lime-950/30 border border-lime-200 dark:border-lime-900 space-y-2.5 text-xs">
                <p className="text-lime-900 dark:text-lime-100">
                  Sign in with your Google Classroom account to connect existing classes or create new ones.
                </p>
                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={onOAuthConnect}
                  className="w-full py-2 px-3 rounded-lg bg-lime-600 hover:bg-lime-700 text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isConnecting ? 'Connecting...' : 'Connect Classroom via OAuth'}</span>
                </button>
              </div>
            ) : courses.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                <p>No Google Classes on this account yet.</p>
                <button
                  type="button"
                  onClick={() => setShowCreateClass(true)}
                  className="px-3 py-1.5 rounded-lg bg-lime-600 text-white font-semibold cursor-pointer"
                >
                  Create Your First Class
                </button>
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
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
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

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={onOAuthConnect}
                  className="font-semibold text-lime-700 dark:text-lime-400 hover:underline cursor-pointer"
                >
                  {isConnected ? 'Switch Classroom Account' : 'Connect Existing Account'}
                </button>
                <a
                  href="https://classroom.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:underline"
                >
                  <span>New Google Classroom</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
            {selectedCourse ? (
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedCourse.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {[selectedCourse.section, selectedCourse.room ? `Room ${selectedCourse.room}` : '']
                      .filter(Boolean)
                      .join(' · ') || 'Google Classroom'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedCourse.enrollmentCode && (
                    <button
                      type="button"
                      onClick={() => handleCopyEnrollmentCode(selectedCourse.enrollmentCode || '')}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Code: {selectedCourse.enrollmentCode}</span>
                      <Copy className="w-3 h-3 text-slate-400" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowClassSettings((s) => !s)}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                    aria-label="Class settings"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  {selectedCourse.alternateLink && (
                    <a
                      href={selectedCourse.alternateLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-lime-700 dark:text-lime-400 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span>Open in Google</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Select or create a Google Class on the left to view Stream, Classwork, People, and Grades.
              </div>
            )}

            {showClassSettings && selectedCourse && (
              <form
                onSubmit={handleSaveCourseSettings}
                className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-4 gap-2"
              >
                <input
                  type="text"
                  required
                  value={editClassName}
                  onChange={(e) => setEditClassName(e.target.value)}
                  placeholder="Class Name"
                  className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={editClassSection}
                  onChange={(e) => setEditClassSection(e.target.value)}
                  placeholder="Section"
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={editClassRoom}
                    onChange={(e) => setEditClassRoom(e.target.value)}
                    placeholder="Room"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy !== null}
                    className="px-3 py-1.5 rounded-lg bg-lime-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              </form>
            )}

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 overflow-x-auto max-w-full">
              {[
                { id: 'stream' as DetailTab, label: 'Stream', icon: MessageSquare },
                { id: 'classwork' as DetailTab, label: `Classwork (${courseWork.length + materials.length})`, icon: BookOpen },
                { id: 'people' as DetailTab, label: `People (${teachers.length + students.length})`, icon: Users },
                { id: 'grades' as DetailTab, label: 'Grades', icon: Award },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                      detailTab === t.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {busy === 'details' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl py-16 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Syncing class Stream, Photos, Classwork &amp; People from Google Classroom...</span>
            </div>
          ) : !selectedCourse ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-lime-600 mx-auto" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Connect or Create a Google Class
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Click New Class or connect your Google Classroom account on the left to manage Stream announcements, photos, assignments, people, and grades.
              </p>
            </div>
          ) : detailTab === 'stream' ? (
            <div className="space-y-4">
              {/* Hidden file picker for announcement photos */}
              <input
                ref={annFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void uploadDeviceImages(e.target.files, 'announcement');
                  e.target.value = '';
                }}
              />

              {/* New Announcement Composer */}
              <form
                onSubmit={handlePostAnnouncement}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    New Announcement to Class Stream
                  </h3>
                  {announcements.length > 0 && (
                    <div className="inline-flex items-center gap-1.5">
                      <Repeat className="w-3.5 h-3.5 text-slate-400" />
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const found = announcements.find((a) => a.id === e.target.value);
                          if (found) setAnnText(found.text);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 max-w-[170px]"
                      >
                        <option value="">Repost previous...</option>
                        {announcements.slice(0, 15).map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.text.slice(0, 38)}...
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  placeholder={`Announce something to ${selectedCourse.name}...`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />

                {/* Uploaded Device Images Preview */}
                {annUploads.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {annUploads.map((up) => (
                      <div
                        key={up.localId}
                        className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <img
                          src={up.previewDataUrl}
                          alt={up.filename}
                          className="w-full h-28 object-contain"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAnnUploads((prev) => prev.filter((item) => item.localId !== up.localId))
                          }
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer hover:bg-red-600"
                          aria-label="Remove uploaded image"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        <div className="px-2 py-1 text-[10px] truncate text-slate-600 dark:text-slate-300">
                          {up.filename}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={annLinkUrl}
                    onChange={(e) => setAnnLinkUrl(e.target.value)}
                    placeholder="Optional link URL (https://...)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={annLinkTitle}
                    onChange={(e) => setAnnLinkTitle(e.target.value)}
                    placeholder="Link title (optional)"
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={uploadingAnnMedia || busy !== null}
                    onClick={() => annFileRef.current?.click()}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {uploadingAnnMedia ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-lime-600" />
                    )}
                    <span>{uploadingAnnMedia ? 'Uploading Photo...' : 'Upload Photo from Device'}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={busy !== null || uploadingAnnMedia || (!annText.trim() && annUploads.length === 0)}
                    className="px-4 py-2 rounded-lg bg-lime-600 hover:bg-lime-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {busy === 'post-ann' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Post Announcement</span>
                  </button>
                </div>
              </form>

              {/* Live Class Stream */}
              <div className="space-y-3">
                {streamFeed.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    No announcements or stream updates in {selectedCourse.name} yet.
                  </div>
                ) : (
                  streamFeed.map((item) => {
                    const author = item.creatorUserId ? peopleById.get(item.creatorUserId) : undefined;
                    const authorPhoto = normalizePersonPhoto(author?.photoUrl);
                    return (
                      <div
                        key={`${item.kind}:${item.id}`}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            {authorPhoto ? (
                              <img
                                src={authorPhoto}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 rounded-full object-contain shrink-0 border border-slate-200 dark:border-slate-700"
                              />
                            ) : (
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                  item.kind === 'announcement'
                                    ? 'bg-lime-100 dark:bg-lime-950/60 text-lime-700 dark:text-lime-400'
                                    : 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400'
                                }`}
                              >
                                {item.kind === 'announcement' ? (
                                  <MessageSquare className="w-4 h-4" />
                                ) : (
                                  <ClipboardList className="w-4 h-4" />
                                )}
                              </div>
                            )}
                            <div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                {item.title}
                              </div>
                              {item.time && (
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {new Date(item.time).toLocaleDateString()}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {item.link && (
                              <a
                                href={item.link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-semibold text-lime-700 dark:text-lime-400 hover:underline inline-flex items-center gap-1"
                              >
                                <span>View</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            {item.kind === 'announcement' && (
                              <button
                                type="button"
                                disabled={busy !== null}
                                onClick={() => handleDeleteAnnouncement(item.id)}
                                className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                                aria-label="Delete announcement"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {item.text && (
                          <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                            {item.text}
                          </p>
                        )}

                        {renderMaterials(item.materials)}

                        {renderCommentsSection(
                          item.kind === 'announcement' ? 'announcement' : 'coursework',
                          item.id,
                          item.link
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : detailTab === 'classwork' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <input
                ref={cwFileRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void uploadDeviceImages(e.target.files, 'coursework');
                  e.target.value = '';
                }}
              />

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Create Classwork
                  </h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { mode: 'ASSIGNMENT' as CreateWorkMode, label: 'Assignment', icon: ClipboardList },
                    { mode: 'QUIZ' as CreateWorkMode, label: 'Quiz Assignment', icon: FilePlus2 },
                    { mode: 'SHORT_ANSWER' as CreateWorkMode, label: 'Question (Short)', icon: HelpCircle },
                    { mode: 'MULTIPLE_CHOICE' as CreateWorkMode, label: 'Multiple Choice', icon: CheckCircle2 },
                    { mode: 'MATERIAL' as CreateWorkMode, label: 'Study Material', icon: BookOpen },
                    { mode: 'TOPIC' as CreateWorkMode, label: 'Topic', icon: FolderPlus },
                  ].map((btn) => {
                    const Icon = btn.icon;
                    const active = createWorkMode === btn.mode;
                    return (
                      <button
                        key={btn.mode}
                        type="button"
                        onClick={() => setCreateWorkMode(active ? 'none' : btn.mode)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'bg-lime-600 border-lime-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-lime-500'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>+ {btn.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {createWorkMode !== 'none' && (
                <form
                  onSubmit={handleCreateTopicOrWork}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3"
                >
                  {createWorkMode === 'TOPIC' ? (
                    <div className="space-y-2.5">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        New Classwork Topic
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={newTopicName}
                          onChange={(e) => setNewTopicName(e.target.value)}
                          placeholder="e.g. Algebra, Science Term 1"
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="submit"
                          disabled={busy !== null}
                          className="px-4 py-2 rounded-lg bg-lime-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {busy === 'cw-save' ? 'Adding...' : 'Add Topic'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        New {createWorkMode.replace(/_/g, ' ').toLowerCase()}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          required
                          value={cwTitle}
                          onChange={(e) => setCwTitle(e.target.value)}
                          placeholder="Title (e.g. Homework 1 - Fractions)"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                        <select
                          value={cwTopicId}
                          onChange={(e) => setCwTopicId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="">No Topic</option>
                          {topics.map((tp) => (
                            <option key={tp.topicId} value={tp.topicId}>
                              {tp.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <textarea
                        rows={2}
                        value={cwDesc}
                        onChange={(e) => setCwDesc(e.target.value)}
                        placeholder="Instructions or description (optional)..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      />

                      {createWorkMode === 'MULTIPLE_CHOICE' && (
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Answer Options (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={cwChoicesText}
                            onChange={(e) => setCwChoicesText(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      )}

                      {createWorkMode !== 'MATERIAL' && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Max Points
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={cwPoints}
                              onChange={(e) => setCwPoints(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Due Date (optional)
                            </label>
                            <input
                              type="date"
                              value={cwDueDate}
                              onChange={(e) => setCwDueDate(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      )}

                      {cwUploads.length > 0 && (
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          {cwUploads.map((up) => (
                            <div
                              key={up.localId}
                              className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            >
                              <img src={up.previewDataUrl} alt={up.filename} className="w-full h-24 object-contain" />
                              <button
                                type="button"
                                onClick={() =>
                                  setCwUploads((prev) => prev.filter((item) => item.localId !== up.localId))
                                }
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 text-white flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="url"
                          value={cwLinkUrl}
                          onChange={(e) => setCwLinkUrl(e.target.value)}
                          placeholder={
                            createWorkMode === 'QUIZ'
                              ? 'Google Form / Quiz URL (https://...)'
                              : 'Optional resource link URL (https://...)'
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={cwLinkTitle}
                          onChange={(e) => setCwLinkTitle(e.target.value)}
                          placeholder="Link title (optional)"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={uploadingCwMedia || busy !== null}
                          onClick={() => cwFileRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {uploadingCwMedia ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ImagePlus className="w-3.5 h-3.5 text-lime-600" />
                          )}
                          <span>{uploadingCwMedia ? 'Uploading...' : 'Upload Photo from Device'}</span>
                        </button>

                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={resetWorkForm}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={busy !== null || uploadingCwMedia}
                            className="px-4 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-bold cursor-pointer"
                          >
                            {busy === 'cw-save' ? 'Publishing...' : 'Publish to Classwork'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </form>
              )}

              {topics.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                    Topics:
                  </span>
                  {topics.map((t) => (
                    <span
                      key={t.topicId}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {t.name}
                    </span>
                  ))}
                </div>
              )}

              {courseWork.length === 0 && materials.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No assignments, questions, or materials in {selectedCourse.name} yet. Use + above to create one!
                </div>
              ) : (
                <div className="space-y-3">
                  {courseWork.map((w) => {
                    const topicName = topics.find((t) => t.topicId === w.topicId)?.name;
                    return (
                      <div
                        key={w.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">{w.title}</span>
                              {topicName && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-lime-50 dark:bg-lime-950/50 text-lime-700 dark:text-lime-300">
                                  {topicName}
                                </span>
                              )}
                            </div>
                            {w.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                                {w.description}
                              </p>
                            )}
                            <div className="text-[11px] text-slate-400 tabular-nums">
                              {w.workType?.replace(/_/g, ' ') || 'ASSIGNMENT'}
                              {w.maxPoints !== undefined ? ` · ${w.maxPoints} pts` : ''}
                              {w.dueDate?.year ? ` · Due ${w.dueDate.year}-${String(w.dueDate.month).padStart(2, '0')}-${String(w.dueDate.day).padStart(2, '0')}` : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailTab('grades');
                                void handleLoadSubmissions(w.id);
                              }}
                              className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-lime-700 dark:text-lime-400 cursor-pointer"
                            >
                              Grade Work
                            </button>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => handleDeleteCourseWork(w.id)}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Delete assignment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {renderMaterials(w.materials || [])}
                        {renderCommentsSection('coursework', w.id, w.alternateLink)}
                      </div>
                    );
                  })}

                  {materials.map((m) => {
                    const topicName = topics.find((t) => t.topicId === m.topicId)?.name;
                    return (
                      <div
                        key={m.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">{m.title}</span>
                              <span className="text-[10px] font-semibold text-slate-500">Material</span>
                              {topicName && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                                  {topicName}
                                </span>
                              )}
                            </div>
                            {m.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line">
                                {m.description}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={busy !== null}
                            onClick={() => handleDeleteMaterial(m.id)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                            aria-label="Delete material"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {renderMaterials(m.materials || [])}
                        {renderCommentsSection('coursework', m.id, m.alternateLink)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : detailTab === 'people' ? (
            <div className="space-y-4">
              <form
                onSubmit={handleInvitePerson}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-2.5"
              >
                <UserPlus className="w-4 h-4 text-lime-600 shrink-0" />
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="Invite student or teacher by Google email..."
                  className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value === 'TEACHER' ? 'TEACHER' : 'STUDENT')}
                  className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                >
                  <option value="STUDENT">Student</option>
                  <option value="TEACHER">Teacher</option>
                </select>
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="px-4 py-2 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-xs font-bold cursor-pointer"
                >
                  {busy === 'invite' ? 'Sending...' : 'Send Invite'}
                </button>
              </form>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Teachers ({teachers.length})
                </h3>
                {teachers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">No teachers listed.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {teachers.map((t) => (
                      <div key={t.userId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{t.fullName}</div>
                          {t.emailAddress && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.emailAddress}</div>
                          )}
                        </div>
                        {teachers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePerson(t.userId, 'TEACHER')}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            aria-label="Remove teacher"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Students ({students.length})
                  </h3>
                  {courseInvites.length > 0 && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {courseInvites.length} pending invite(s)
                    </span>
                  )}
                </div>
                <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Student Name</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200">Email</th>
                        <th className="py-2.5 px-3 font-semibold text-slate-700 dark:text-slate-200 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-8 px-4 text-center text-slate-500 dark:text-slate-400">
                            No students enrolled yet. Invite students above or share class code{' '}
                            {selectedCourse.enrollmentCode || ''}.
                          </td>
                        </tr>
                      ) : (
                        students.map((st) => (
                          <tr key={st.userId} className="border-b last:border-b-0 border-slate-100 dark:border-slate-800/70">
                            <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">{st.fullName}</td>
                            <td className="py-2 px-3 text-slate-500 dark:text-slate-400">{st.emailAddress || '—'}</td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleRemovePerson(st.userId, 'STUDENT')}
                                className="p-1 text-slate-400 hover:text-red-600 align-middle cursor-pointer"
                                aria-label="Remove student"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : detailTab === 'grades' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Student Grading &amp; Feedback
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick any assignment or question to grade, return marks, and leave feedback replies.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={selectedWorkId}
                    onChange={(e) => {
                      setSelectedWorkId(e.target.value);
                      if (e.target.value) void handleLoadSubmissions(e.target.value);
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white max-w-[220px]"
                  >
                    <option value="">Select Assignment...</option>
                    {courseWork.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.title} {w.maxPoints !== undefined ? `(${w.maxPoints} pts)` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy !== null || !selectedWorkId}
                    onClick={() => handleLoadSubmissions()}
                    className="px-3 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {busy === 'submissions' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                    <span>Load Work</span>
                  </button>
                </div>
              </div>

              {courseWork.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Create an assignment or question under Classwork first to grade student work.
                </div>
              ) : submissions.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  Click Load Work to inspect student submissions for{' '}
                  <strong>{selectedGradingWork?.title || 'this assignment'}</strong>.
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((sub) => {
                    const stu = studentById.get(sub.userId);
                    const maxPts = selectedGradingWork?.maxPoints;
                    return (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {stu?.fullName || `Student ${sub.userId.slice(0, 6)}`}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase ${
                                  sub.state === 'RETURNED'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : sub.state === 'TURNED_IN'
                                      ? 'text-sky-600 dark:text-sky-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {sub.state.replace(/_/g, ' ')}{sub.late ? ' (Late)' : ''}
                              </span>
                            </div>
                            {(sub.shortAnswer || sub.choiceAnswer) && (
                              <p className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded">
                                Answer: {sub.shortAnswer || sub.choiceAnswer}
                              </p>
                            )}
                            {sub.alternateLink && (
                              <a
                                href={sub.alternateLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-semibold text-lime-700 dark:text-lime-400 hover:underline inline-flex items-center gap-1"
                              >
                                <span>Inspect Submission</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={maxPts ?? 1000}
                                step="any"
                                value={gradeDrafts[sub.id] ?? ''}
                                onChange={(e) =>
                                  setGradeDrafts((p) => ({ ...p, [sub.id]: e.target.value }))
                                }
                                placeholder="Score"
                                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs tabular-nums text-slate-900 dark:text-white"
                              />
                              {maxPts !== undefined && (
                                <span className="text-[11px] text-slate-500 tabular-nums">/ {maxPts}</span>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => handleSaveGrade(sub.id, false)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              disabled={busy !== null}
                              onClick={() => handleSaveGrade(sub.id, true)}
                              className="px-3 py-1.5 rounded-lg bg-lime-600 hover:bg-lime-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Return
                            </button>
                          </div>
                        </div>

                        {renderCommentsSection('submission', sub.id, sub.alternateLink)}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Full-Screen Photo Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between pb-3 text-white">
            <span className="text-xs font-semibold truncate">{lightboxImage.title}</span>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              aria-label="Close full image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <img
            src={lightboxImage.src}
            alt={lightboxImage.title}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full object-contain rounded-xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
