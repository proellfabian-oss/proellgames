import type { AdminStats, GameInfo } from '@spiele/shared';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error('Keine Verbindung zum Server.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw Object.assign(new Error(body?.error ?? 'Der Server antwortet gerade nicht.'), { status: res.status });
  return body as T;
}

export const getMe = () => request<{ name: string | null }>('/api/me');
export const getGames = () => request<GameInfo[]>('/api/games');
export const saveName = (name: string) =>
  request<{ name: string }>('/api/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
export const adminLogin = (password: string) =>
  request<{ token: string }>('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
export const adminLogout = (token: string) => request('/api/admin/logout', { method: 'POST', headers: bearer(token) });
export const getAdminStats = (token: string, days: number) => request<AdminStats>(`/api/admin/stats?days=${days}`, { headers: bearer(token) });
