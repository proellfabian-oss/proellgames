import type { Ack, ClientEvent, ClientPayload, ServerEvents } from '@spiele/shared';
import { io, type Socket } from 'socket.io-client';

export type AppSocket = Socket<ServerEvents, Record<string, (...args: unknown[]) => void>>;

export const openSocket = (): AppSocket => io({ reconnectionDelay: 500, reconnectionDelayMax: 4000 });

export async function call<E extends ClientEvent, T = null>(
  socket: AppSocket,
  event: E,
  payload: ClientPayload<E>,
): Promise<Ack<T>> {
  // Reißt die Verbindung ab, kommt keine Antwort mehr. Dann gleich Bescheid geben; ob der Zug ankam, zeigt der nächste Raumstand.
  let dropped = () => {};
  const lost = new Promise<Ack<T>>((done) => {
    dropped = () => done({ ok: false, error: 'Kurz keine Verbindung. Bitte noch einmal versuchen.', temporary: true });
    socket.once('disconnect', dropped);
  });
  try {
    return await Promise.race([socket.timeout(8000).emitWithAck(event, payload) as Promise<Ack<T>>, lost]);
  } catch {
    return { ok: false, error: 'Keine Antwort vom Server.', temporary: true };
  } finally {
    socket.off('disconnect', dropped);
  }
}

/** Kurze Verbindung, nur um einen Raum anzulegen. */
export async function createRoom(withBot = false): Promise<string> {
  const socket = openSocket();
  try {
    await new Promise<void>((ok, fail) => {
      socket.on('connect', ok);
      socket.on('connect_error', () => fail(new Error('Keine Verbindung zum Server.')));
    });
    const res = await call<'room:create', { code: string }>(socket, 'room:create', { withBot });
    if (!res.ok) throw new Error(res.error);
    return res.data.code;
  } finally {
    socket.disconnect();
  }
}
