/**
 * Cliente API para comunicarse con el backend MEP Design
 * Copiar este archivo al frontend: src/api/client.ts
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// ─── Almacenamiento de tokens ───
let accessToken: string | null = null;
let refreshToken: string | null = null;

try {
  accessToken = sessionStorage.getItem('mep_access_token');
  refreshToken = sessionStorage.getItem('mep_refresh_token');
} catch {}

function saveTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  try {
    sessionStorage.setItem('mep_access_token', access);
    sessionStorage.setItem('mep_refresh_token', refresh);
  } catch {}
}

function clearTokens() {
  accessToken = null;
  refreshToken = null;
  try {
    sessionStorage.removeItem('mep_access_token');
    sessionStorage.removeItem('mep_refresh_token');
  } catch {}
}

export function getAccessToken() {
  return accessToken;
}

export function isAuthenticated() {
  return !!accessToken;
}

// ─── Fetch wrapper con auto-refresh ───
async function apiFetch(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<any> {
  const url = `${API_BASE}${path}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (response.status === 401 && retry && refreshToken) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      return apiFetch(path, options, false);
    }
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const error: any = new Error(data?.error || data?.message || 'Error del servidor');
    error.status = response.status;
    error.code = data?.code;
    error.data = data;
    throw error;
  }

  return data;
}

async function tryRefreshToken(): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (response.ok) {
      const data = await response.json();
      saveTokens(data.accessToken, data.refreshToken);
      return true;
    }
  } catch {}

  clearTokens();
  window.dispatchEvent(new Event('auth:session-expired'));
  return false;
}

// ════════════════════════════════════════
//  AUTH API
// ════════════════════════════════════════

export const authApi = {
  async register(email: string, password: string, name: string) {
    const data = await apiFetch('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
    saveTokens(data.accessToken, data.refreshToken);
    return data;
  },

  async login(email: string, password: string) {
    const data = await apiFetch('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    saveTokens(data.accessToken, data.refreshToken);
    return data;
  },

  async logout() {
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refreshToken }),
      });
    } catch {}
    clearTokens();
  },

  async getProfile() {
    return apiFetch('/auth/me');
  },

  async updateProfile(data: { name?: string; avatar_url?: string }) {
    return apiFetch('/auth/me', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async changePassword(currentPassword: string, newPassword: string) {
    return apiFetch('/auth/change-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },
};

// ════════════════════════════════════════
//  DESIGNS API
// ════════════════════════════════════════

export const designsApi = {
  async create(data: {
    name?: string;
    description?: string;
    model_id: string;
    image_base64: string;
    design_data?: any;
    status?: string;
  }) {
    return apiFetch('/designs', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getMyDesigns(page = 1, limit = 10) {
    return apiFetch(`/designs?page=${page}&limit=${limit}`);
  },

  async getCount() {
    return apiFetch('/designs/count');
  },

  async getById(id: string) {
    return apiFetch(`/designs/${id}`);
  },

  async getByShareLink(shareLink: string) {
    return apiFetch(`/designs/shared/${shareLink}`);
  },

  async update(id: string, data: { name?: string; description?: string; status?: string; is_public?: boolean }) {
    return apiFetch(`/designs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async delete(id: string) {
    return apiFetch(`/designs/${id}`, { method: 'DELETE' });
  },
};

// ════════════════════════════════════════
//  GALLERY API
// ════════════════════════════════════════

export const galleryApi = {
  async getTrending(page = 1, limit = 20) {
    return apiFetch(`/gallery/trending?page=${page}&limit=${limit}`);
  },

  async getInspirate(page = 1, limit = 20) {
    return apiFetch(`/gallery/inspirate?page=${page}&limit=${limit}`);
  },

  async getAll(category?: string, page = 1, limit = 50) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (category) params.set('category', category);
    return apiFetch(`/gallery/admin/all?${params}`);
  },

  async create(data: {
    title: string;
    description?: string;
    image_base64: string;
    category: 'trending' | 'inspirate';
    sort_order?: number;
    design_id?: string;
  }) {
    return apiFetch('/gallery/admin', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async update(id: string, data: {
    title?: string;
    description?: string;
    category?: string;
    sort_order?: number;
    is_active?: boolean;
  }) {
    return apiFetch(`/gallery/admin/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async replaceImage(id: string, image_base64: string) {
    return apiFetch(`/gallery/admin/${id}/image`, {
      method: 'PUT',
      body: JSON.stringify({ image_base64 }),
    });
  },

  async reorder(items: { id: string; sort_order: number }[]) {
    return apiFetch('/gallery/admin/reorder', {
      method: 'PUT',
      body: JSON.stringify({ items }),
    });
  },

  async delete(id: string) {
    return apiFetch(`/gallery/admin/${id}`, { method: 'DELETE' });
  },
};

// ════════════════════════════════════════
//  ADMIN API
// ════════════════════════════════════════

export const adminApi = {
  async getDashboard() {
    return apiFetch('/admin/dashboard');
  },

  async getUsers(page = 1, limit = 20, filters?: { role?: string; search?: string; is_active?: boolean }) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (filters?.role) params.set('role', filters.role);
    if (filters?.search) params.set('search', filters.search);
    if (filters?.is_active !== undefined) params.set('is_active', String(filters.is_active));
    return apiFetch(`/admin/users?${params}`);
  },

  async changeUserRole(userId: string, role: 'user' | 'admin') {
    return apiFetch(`/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  },

  async toggleUserActive(userId: string) {
    return apiFetch(`/admin/users/${userId}/toggle-active`, { method: 'PUT' });
  },

  async getAllDesigns(page = 1, limit = 20, filters?: { status?: string; model_id?: string; search?: string }) {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (filters?.status) params.set('status', filters.status);
    if (filters?.model_id) params.set('model_id', filters.model_id);
    if (filters?.search) params.set('search', filters.search);
    return apiFetch(`/admin/designs?${params}`);
  },
};
