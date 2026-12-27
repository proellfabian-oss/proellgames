import type { GameInfo } from '@spiele/shared';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error('Keine Verbindung zum Server.');
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? 'Der Server antwortet gerade nicht.');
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
