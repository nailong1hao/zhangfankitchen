import type {
  AdminAuditLog,
  AdminChallenge,
  AdminCreative,
  AdminMember,
  AdminPost,
  AdminSeasonalDish,
  AdminUser,
  ModerationStatus,
  ModerationSummary,
  OverviewResponse,
  SiteAnnouncement,
} from './types';

const TOKEN_STORAGE_KEY = 'zhangfan_admin_token_v1';

let unauthorizedHandler: (() => void) | null = null;

export function setAdminUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function getAdminToken(): string {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token: string): void {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class AdminApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; skipAuth?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (!options.skipAuth) {
    const token = getAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text.slice(0, 200) };
    }
  }

  if (!res.ok) {
    if (res.status === 401 && !options.skipAuth) {
      unauthorizedHandler?.();
    }
    const message =
      typeof data.error === 'string' && data.error.trim()
        ? data.error.trim()
        : `请求失败（HTTP ${res.status}）`;
    throw new AdminApiError(res.status, message);
  }

  return data as T;
}

export const adminApi = {
  login(username: string, password: string) {
    return request<{ token: string; admin: AdminUser }>('/api/admin/login', {
      method: 'POST',
      body: { username, password },
      skipAuth: true,
    });
  },

  me() {
    return request<{ admin: AdminUser; aiConfigured: boolean; aiModerationModel: string }>(
      '/api/admin/me'
    );
  },

  overview() {
    return request<OverviewResponse>('/api/admin/overview');
  },

  listPosts(params?: { status?: string; source?: string; q?: string }) {
    const search = new URLSearchParams();
    if (params?.status && params.status !== 'all') search.set('status', params.status);
    if (params?.source && params.source !== 'all') search.set('source', params.source);
    if (params?.q?.trim()) search.set('q', params.q.trim());
    const qs = search.toString();
    return request<{
      posts: AdminPost[];
      counts: {
        all: number;
        pending: number;
        approved: number;
        rejected: number;
        pendingComments: number;
      };
    }>(`/api/admin/posts${qs ? `?${qs}` : ''}`);
  },

  reviewPost(id: string, payload: { status: ModerationStatus; reason?: string; notifyAuthor?: boolean }) {
    return request<{ post: AdminPost }>(`/api/admin/posts/${encodeURIComponent(id)}/review`, {
      method: 'POST',
      body: payload,
    });
  },

  aiRecheckPost(id: string) {
    return request<{ post: AdminPost; moderation?: ModerationSummary }>(
      `/api/admin/posts/${encodeURIComponent(id)}/ai-review`,
      {
        method: 'POST',
        body: {},
      }
    );
  },

  pinPost(id: string, pinned: boolean) {
    return request<{ post: AdminPost }>(`/api/admin/posts/${encodeURIComponent(id)}/pin`, {
      method: 'PATCH',
      body: { pinned },
    });
  },

  deletePost(id: string, reason?: string) {
    return request<{ ok: boolean; id?: string }>(`/api/admin/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: reason ? { reason } : {},
    });
  },

  reviewComment(postId: string, commentId: string, payload: { status: 'approved' | 'rejected'; reason?: string }) {
    return request<{ post: AdminPost }>(
      `/api/admin/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/review`,
      { method: 'POST', body: payload }
    );
  },

  deleteComment(postId: string, commentId: string) {
    return request<{ post: AdminPost }>(
      `/api/admin/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}`,
      { method: 'DELETE' }
    );
  },

  listChallenges() {
    return request<{ challenges: AdminChallenge[] }>('/api/admin/challenges');
  },

  createChallenge(payload: {
    title: string;
    subtitle: string;
    description: string;
    rules: string;
    isOfficial: boolean;
    author: string;
    prizes: string[];
    art: string;
    tag: string;
    endDate: string;
    status: 'active' | 'offline';
    pushNow: boolean;
    pushMessage?: string;
  }) {
    return request<{ challenge: AdminChallenge; recipientCount: number }>('/api/admin/challenges', {
      method: 'POST',
      body: payload,
    });
  },

  updateChallenge(id: string, payload: Partial<AdminChallenge>) {
    return request<{ challenge: AdminChallenge }>(`/api/admin/challenges/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  pushChallenge(id: string, message?: string) {
    return request<{
      recipientCount: number;
      challenge: AdminChallenge;
      announcement: SiteAnnouncement;
    }>(`/api/admin/challenges/${encodeURIComponent(id)}/push`, {
      method: 'POST',
      body: { message: message || '' },
    });
  },

  deleteChallenge(id: string) {
    return request<{ ok: boolean; id?: string }>(`/api/admin/challenges/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listUsers(params?: { q?: string; status?: string }) {
    const search = new URLSearchParams();
    if (params?.q?.trim()) search.set('q', params.q.trim());
    if (params?.status && params.status !== 'all') search.set('status', params.status);
    const qs = search.toString();
    return request<{ users: AdminMember[] }>(`/api/admin/users${qs ? `?${qs}` : ''}`);
  },

  banUser(id: string, banned: boolean, reason?: string) {
    return request<{ user: { id: string; username?: string; isBanned: boolean; banReason: string } }>(
      `/api/admin/users/${encodeURIComponent(id)}/ban`,
      { method: 'PATCH', body: { banned, reason: reason || '' } }
    );
  },

  resetUserPassword(id: string, password: string) {
    return request<{ ok: boolean; id?: string; username?: string }>(
      `/api/admin/users/${encodeURIComponent(id)}/reset-password`,
      {
        method: 'POST',
        body: { password },
      }
    );
  },

  listCreatives() {
    return request<{ creatives: AdminCreative[] }>('/api/admin/creatives');
  },

  deleteCreative(id: string) {
    return request<{ ok: boolean; id?: string }>(`/api/admin/creatives/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listSeasonal() {
    return request<{ seasonalDishes: AdminSeasonalDish[] }>('/api/admin/seasonal');
  },

  deleteSeasonal(id: string) {
    return request<{ ok: boolean; id?: string }>(`/api/admin/seasonal/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listAnnouncements() {
    return request<{ announcements: SiteAnnouncement[] }>('/api/admin/announcements');
  },

  broadcastAnnouncement(title: string, content: string) {
    return request<{ announcement: SiteAnnouncement }>('/api/admin/announcements', {
      method: 'POST',
      body: { title, content },
    });
  },

  listAuditLogs() {
    return request<{ logs: AdminAuditLog[] }>('/api/admin/audit-logs');
  },
};
