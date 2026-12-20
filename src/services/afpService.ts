import {
  AfpAdminDashboard,
  AfpCreatorDashboard,
  AfpPublicAdConfig,
  AfpSiteSetupKit,
  AfpSiteType,
} from '../types';
import { StorageService } from './storage';
import { BrivuAuthService } from './brivuAuthService';

function getWorkerBaseUrl(): string {
  const cfg = StorageService.getCloudflareConfig();
  let base = String(cfg?.workerUrl || 'https://briivu.com').trim().replace(/\/+$/, '');
  if (
    !base ||
    /localhost|127\.0\.0\.1|brivu\.shapesmm7\.workers\.dev|brivu\.shapesmm\.com/i.test(base)
  ) {
    base = 'https://briivu.com';
  }
  return base;
}

function getAuthHeaders(): Record<string, string> {
  const session = StorageService.getAuthSession();
  const user = BrivuAuthService.getCurrentUser();
  const email = String(
    session?.businessOwnerEmail ||
      user?.businessOwnerEmail ||
      session?.userEmail ||
      user?.email ||
      StorageService.getProfile().email ||
      ''
  )
    .toLowerCase()
    .trim();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (session?.sessionToken) {
    headers.Authorization = `Bearer ${session.sessionToken}`;
    headers['X-Brivu-Session'] = session.sessionToken;
  }
  if (email) {
    headers['X-User-Email'] = email;
  }
  return headers;
}

export const AfpService = {
  async fetchPublicAdConfig(ownerEmail?: string, pageId?: string): Promise<AfpPublicAdConfig> {
    if (!ownerEmail) return { enabled: false, reason: 'owner_not_specified' };
    try {
      const qs = new URLSearchParams({ email: ownerEmail.toLowerCase().trim() });
      if (pageId) qs.set('pageId', pageId);
      const res = await fetch(`${getWorkerBaseUrl()}/api/afp/public-config?${qs.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return { enabled: false, reason: 'request_failed' };
      const data = (await res.json()) as AfpPublicAdConfig;
      return data?.enabled ? data : { enabled: false, reason: data?.reason || 'disabled' };
    } catch {
      return { enabled: false, reason: 'network_error' };
    }
  },

  async fetchStatus(range: '30d' | '90d' | '12m' = '30d'): Promise<AfpCreatorDashboard> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/status?range=${range}`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not load AFP monetization status.');
    }
    return data as AfpCreatorDashboard;
  },

  async register(input: {
    displayName: string;
    countryCode: string;
    timeZone: string;
    siteType: AfpSiteType;
    domain: string;
    publicPageId?: string;
    pageTitle?: string;
    policyAccepted: boolean;
  }): Promise<{ ok: boolean; message?: string; error?: string; platformApproved?: boolean }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/register`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok
      ? { ok: true, message: data.message, platformApproved: data.platformApproved }
      : { ok: false, error: data?.error || 'Registration failed.' };
  },

  async addSite(input: {
    siteType: AfpSiteType;
    domain: string;
    publicPageId?: string;
    pageTitle?: string;
  }): Promise<{ ok: boolean; siteId?: string; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/sites`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok
      ? { ok: true, siteId: data.siteId }
      : { ok: false, error: data?.error || 'Could not add site.' };
  },

  async fetchSetupKit(siteId: string): Promise<AfpSiteSetupKit> {
    const res = await fetch(
      `${getWorkerBaseUrl()}/api/afp/sites/setup-kit?siteId=${encodeURIComponent(siteId)}`,
      {
        method: 'GET',
        headers: getAuthHeaders(),
      }
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Could not load setup kit.');
    }
    return data as AfpSiteSetupKit;
  },

  async verifyAdsTxt(siteId: string): Promise<{
    ok: boolean;
    verified?: boolean;
    message?: string;
    error?: string;
  }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/sites/verify-ads-txt`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ siteId }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: Boolean(res.ok && data?.ok),
      verified: Boolean(data?.verified),
      message: data?.message,
      error: data?.error,
    };
  },

  async requestSiteReview(siteId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/sites/request-review`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ siteId }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok ? { ok: true } : { ok: false, error: data?.error || 'Review request failed.' };
  },

  async toggleSiteAds(siteId: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/sites/toggle`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ siteId, enabled }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok ? { ok: true } : { ok: false, error: data?.error || 'Could not update ad setting.' };
  },

  async toggleAccountAds(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/account/toggle-ads`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ enabled }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok ? { ok: true } : { ok: false, error: data?.error || 'Could not update account ads.' };
  },

  async closeAccount(): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/account/close`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok ? { ok: true } : { ok: false, error: data?.error || 'Could not close publisher account.' };
  },

  async syncCreator(): Promise<{ ok: boolean; syncedRows?: number; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/sync`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok
      ? { ok: true, syncedRows: data.syncedRows }
      : { ok: false, error: data?.error || 'Sync unavailable.' };
  },

  async downloadCreatorCsv(range: '30d' | '90d' | '12m'): Promise<void> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/reports/export?range=${range}`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Could not export revenue report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brivu-afp-earnings-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  async fetchAdminOverview(): Promise<AfpAdminDashboard> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/admin/overview`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'Admin access required.');
    }
    return data as AfpAdminDashboard;
  },

  async syncAdminAll(): Promise<{ ok: boolean; syncedAccounts?: number; syncedRows?: number; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/admin/sync`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({}),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok
      ? { ok: true, syncedAccounts: data.syncedAccounts, syncedRows: data.syncedRows }
      : { ok: false, error: data?.error || 'Admin sync failed.' };
  },

  async updateAdminCompliance(
    accountId: string,
    action: 'note' | 'suspend' | 'restore',
    complianceNotes: string
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/admin/accounts/compliance`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ accountId, action, complianceNotes }),
    });
    const data = await res.json().catch(() => ({}));
    return res.ok && data?.ok ? { ok: true } : { ok: false, error: data?.error || 'Compliance update failed.' };
  },

  async downloadAdminCsv(): Promise<void> {
    const res = await fetch(`${getWorkerBaseUrl()}/api/afp/admin/export`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new Error('Could not export admin ledger.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'brivu-afp-admin-revenue-ledger.csv';
    a.click();
    URL.revokeObjectURL(url);
  },
};
