import type { ChatMessage, ClientEvent, ClientPayload, RoomView } from '@spiele/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type AppSocket, call, openSocket } from './socket.ts';

export type RoomStatus =
  | { kind: 'connecting' }
  | { kind: 'joined' }
  | { kind: 'reconnecting' }
  | { kind: 'no-session' }
  | { kind: 'gone'; reason: string };

/** Hält die Verbindung zu einem Raum und kehrt nach Abbrüchen von selbst zurück. */
export function useRoom(code: string) {
  const [status, setStatus] = useState<RoomStatus>({ kind: 'connecting' });
  const [room, setRoom] = useState<RoomView | null>(null);
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<AppSocket | null>(null);
  const clockOffset = useRef(0);

  useEffect(() => {
    const socket = openSocket();
    ref.current = socket;
    let ended = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const gone = (reason: string) => {
      ended = true;
      setStatus({ kind: 'gone', reason });
      socket.disconnect();
    };

    const enter = async () => {
      const res = await call(socket, 'room:enter', { code });
      if (ended) return;
      if (res.ok) setStatus({ kind: 'joined' });
      else if (!socket.connected) return; // beim nächsten Verbinden erneut
      else if (res.temporary) retry = setTimeout(enter, 3000);
      else gone(res.error);
    };
    socket.on('connect', () => {
      clearTimeout(retry);
      void enter();
    });
    socket.on('disconnect', () => !ended && setStatus({ kind: 'reconnecting' }));
    socket.on('connect_error', (err) => {
      if (err.message === 'no-session') {
        ended = true;
        setStatus({ kind: 'no-session' });
        return;
      }
      setStatus((s) => (s.kind === 'joined' ? { kind: 'reconnecting' } : s));
      // Lehnt der Server selbst ab, versucht Socket.IO es nicht von allein erneut.
      if (!socket.active) retry = setTimeout(() => socket.connect(), 3000);
    });
    socket.on('room:state', (next) => {
      clockOffset.current = next.serverTime - Date.now();
      setRoom(next);
    });
    socket.on('room:closed', ({ reason }) => gone(reason));
    socket.on('chat:history', setMessages);
    socket.on('chat:message', (m) => setMessages((all) => (all?.some((x) => x.id === m.id) ? all : [...(all ?? []), m].slice(-500))));

    // Handys trennen im Hintergrund. Beim Zurückkehren nicht auf den nächsten Versuch warten.
    const wake = () => document.visibilityState === 'visible' && !ended && !socket.connected && socket.connect();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      ended = true;
      clearTimeout(retry);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
      socket.disconnect();
    };
  }, [code]);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 3500);
    return () => clearTimeout(t);
  }, [error]);

  const act = useCallback(async <E extends ClientEvent>(event: E, payload: ClientPayload<E>): Promise<boolean> => {
    const socket = ref.current;
    if (!socket?.connected) {
      setError('Keine Verbindung. Gleich noch einmal versuchen.');
      return false;
    }
    const res = await call(socket, event, payload);
    if (!res.ok) setError(res.error);
    return res.ok;
  }, []);

  const serverNow = useCallback(() => Date.now() + clockOffset.current, []);

  return { status, room, messages, error, act, serverNow };
}

export type Act = ReturnType<typeof useRoom>['act'];
