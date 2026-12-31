import {
  EduAssetRecord,
  EducationBand,
  EducationalImageItem,
  InstitutionTypeTag,
  MissingIllustrationRequest,
} from '../components/school/eduAssets/eduLibraryTypes';
import { StorageService } from './storage';

const CACHE_TTL_MS = 60_000;
const searchCache = new Map<string, { ts: number; items: EduAssetRecord[]; total: number }>();

function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const session = StorageService.getAuthSession();
    const token = (session as any)?.sessionToken || (session as any)?.token || '';
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['X-Brivu-Session'] = token;
    }
    const authUser = StorageService.getAuthUser();
    const email = authUser?.email || (session as any)?.userEmail || '';
    if (email) {
      headers['X-User-Email'] = email;
    }
  } catch {
    // Ignore storage read errors
  }
  return headers;
}

export function mapRemoteRecordToLibraryItem(rec: EduAssetRecord): EducationalImageItem {
  const validBands: EducationBand[] = ['nursery', 'primary', 'secondary', 'tertiary'];
  const bands = (rec.educationalLevels || [])
    .map((b) => b.toLowerCase())
    .filter((b): b is EducationBand => validBands.includes(b as EducationBand));

  return {
    id: rec.id,
    name: rec.name,
    altNames: rec.altNames || [],
    subject: rec.subject,
    topics: [rec.topic].filter(Boolean),
    subtopic: rec.subtopic || undefined,
    bands: bands.length > 0 ? bands : ['primary', 'secondary'],
    classes: rec.classes || [],
    institutionTypes: (rec.institutionTypes || []) as InstitutionTypeTag[],
    diagramType: (rec.diagramType as any) || 'diagram',
    keywords: rec.keywords || [],
    supportsLabels: Boolean(rec.supportsLabels && (rec.urlLabelled || rec.urlLetter)),
    caption: rec.caption || `Fig: ${rec.name}`,
    source: 'r2_remote',
    remoteUrls: {
      unlabelled: rec.urlUnlabelled || '',
      labelled: rec.urlLabelled,
      letter: rec.urlLetter,
    },
    renderSvg: () => '',
  };
}

export function getLibraryItemImageSrc(
  item: EducationalImageItem,
  mode: 'unlabelled' | 'letter_labelled' | 'labelled',
  svgToDataUrl: (svg: string) => string
): string {
  const effectiveMode = item.supportsLabels ? mode : 'unlabelled';
  if (item.source === 'r2_remote' && item.remoteUrls) {
    if (effectiveMode === 'labelled' && item.remoteUrls.labelled) return item.remoteUrls.labelled;
    if (effectiveMode === 'letter_labelled' && item.remoteUrls.letter) return item.remoteUrls.letter;
    return item.remoteUrls.unlabelled || '';
  }
  return svgToDataUrl(item.renderSvg(effectiveMode));
}

export async function fetchRemoteEduAssets(params: {
  query?: string;
  subject?: string;
  level?: string;
  browseAll?: boolean;
  page?: number;
  pageSize?: number;
}): Promise<{ items: EducationalImageItem[]; total: number }> {
  const qs = new URLSearchParams();
  if (params.query?.trim()) qs.set('q', params.query.trim());
  if (params.subject?.trim()) qs.set('subject', params.subject.trim());
  if (params.level?.trim()) qs.set('level', params.level.trim());
  if (params.browseAll) qs.set('browseAll', '1');
  qs.set('page', String(Math.max(1, params.page ?? 1)));
  qs.set('pageSize', String(Math.min(20, Math.max(1, params.pageSize ?? 20))));

  const cacheKey = qs.toString();
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return { items: cached.items.map(mapRemoteRecordToLibraryItem), total: cached.total };
  }

  try {
    const res = await fetch(`/api/edu-library/assets?${cacheKey}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return { items: [], total: 0 };
    const data: any = await res.json();
    if (!data?.ok || !Array.isArray(data.items)) return { items: [], total: 0 };
    searchCache.set(cacheKey, { ts: Date.now(), items: data.items, total: Number(data.total || 0) });
    return {
      items: data.items.map(mapRemoteRecordToLibraryItem),
      total: Number(data.total || 0),
    };
  } catch {
    return { items: [], total: 0 };
  }
}

export function clearEduLibraryCache(): void {
  searchCache.clear();
}

export async function submitMissingIllustrationRequest(payload: {
  requestedName: string;
  subject?: string;
  className?: string;
  institutionType?: string;
  topic?: string;
  notes?: string;
}): Promise<{ ok: boolean; error?: string; request?: MissingIllustrationRequest }> {
  try {
    const authUser = StorageService.getAuthUser();
    const res = await fetch('/api/edu-library/requests', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        ...payload,
        requestedByEmail: authUser?.email || undefined,
        requestedByName: authUser?.name || undefined,
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'Could not submit request right now.' };
    }
    return { ok: true, request: data.request };
  } catch {
    return { ok: false, error: 'Network error. Please check your connection and try again.' };
  }
}

export async function fetchAdminEduAssets(): Promise<{ ok: boolean; items: EduAssetRecord[]; error?: string }> {
  try {
    const res = await fetch('/api/admin/edu-library/assets', { headers: getAuthHeaders() });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, items: [], error: data?.error || 'Could not load assets.' };
    return { ok: true, items: data.items || [] };
  } catch {
    return { ok: false, items: [], error: 'Network error.' };
  }
}

export async function createAdminEduAsset(payload: {
  name: string;
  altNames?: string[];
  subject: string;
  topic: string;
  subtopic?: string;
  educationalLevels: string[];
  classes?: string[];
  institutionTypes?: string[];
  keywords?: string[];
  diagramType?: string;
  caption?: string;
  unlabelledData: string;
  labelledData?: string;
  letterData?: string;
  requestId?: string;
}): Promise<{ ok: boolean; item?: EduAssetRecord; error?: string }> {
  try {
    const res = await fetch('/api/admin/edu-library/assets', {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, error: data?.error || 'Could not upload illustration.' };
    clearEduLibraryCache();
    return { ok: true, item: data.item };
  } catch {
    return { ok: false, error: 'Network error.' };
  }
}

export async function updateAdminEduAsset(
  id: string,
  payload: Partial<{
    name: string;
    altNames: string[];
    subject: string;
    topic: string;
    subtopic: string;
    educationalLevels: string[];
    classes: string[];
    institutionTypes: string[];
    keywords: string[];
    diagramType: string;
    caption: string;
    isActive: boolean;
  }>
): Promise<{ ok: boolean; item?: EduAssetRecord; error?: string }> {
  try {
    const res = await fetch(`/api/admin/edu-library/assets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, error: data?.error || 'Could not update illustration.' };
    clearEduLibraryCache();
    return { ok: true, item: data.item };
  } catch {
    return { ok: false, error: 'Network error.' };
  }
}

export async function deleteAdminEduAsset(id: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/edu-library/assets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, error: data?.error || 'Could not remove illustration.' };
    clearEduLibraryCache();
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error.' };
  }
}

export async function fetchAdminEduRequests(
  status?: 'open' | 'fulfilled' | 'dismissed'
): Promise<{ ok: boolean; requests: MissingIllustrationRequest[]; error?: string }> {
  try {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await fetch(`/api/admin/edu-library/requests${qs}`, { headers: getAuthHeaders() });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, requests: [], error: data?.error || 'Could not load requests.' };
    return { ok: true, requests: data.requests || [] };
  } catch {
    return { ok: false, requests: [], error: 'Network error.' };
  }
}

export async function updateAdminEduRequestStatus(
  id: string,
  status: 'open' | 'fulfilled' | 'dismissed',
  fulfilledAssetId?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`/api/admin/edu-library/requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ status, fulfilledAssetId }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) return { ok: false, error: data?.error || 'Could not update request.' };
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error.' };
  }
}
