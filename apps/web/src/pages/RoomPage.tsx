import type { GameInfo } from '@spiele/shared';
import { useEffect, useRef, useState } from 'react';
import { Chat } from '../components/Chat.tsx';
import { GameFrame } from '../components/GameFrame.tsx';
import { Icon } from '../components/Icon.tsx';
import { Lobby } from '../components/Lobby.tsx';
import { Toggles } from '../components/Toggles.tsx';
import { getGames } from '../lib/api.ts';
import { navigate } from '../lib/router.ts';
import { useRoom } from '../lib/useRoom.ts';

/** Ab dieser Breite steht der Chat neben dem Spiel (Tablet quer, PC). Entspricht "lg" in Tailwind. */
const wide = matchMedia('(min-width: 1024px)');

export function RoomPage({ code, onSessionLost }: { code: string; onSessionLost(): void }) {
  const { status, room, messages: loaded, error, act, serverNow } = useRoom(code);
  const messages = loaded ?? [];
  const [games, setGames] = useState<GameInfo[]>([]);
  const [tab, setTab] = useState<'room' | 'chat'>('room');
  const [isWide, setIsWide] = useState(wide.matches);
  const [readUpTo, setReadUpTo] = useState<number | null>(null);
  const main = useRef<HTMLElement>(null);

  const joined = status.kind === 'joined';
  useEffect(() => {
    if (joined) getGames().then(setGames, () => {});
  }, [joined]);
  useEffect(() => {
    const update = () => setIsWide(wide.matches);
    wide.addEventListener('change', update);
    return () => wide.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (status.kind === 'no-session') onSessionLost();
  }, [status.kind, onSessionLost]);

  // Startet ein Spiel, sollen es auch die sehen, die gerade chatten.
  const round = room?.game ? `${room.game.gameId}-${room.game.round}` : null;
  useEffect(() => {
    if (round) setTab('room');
    main.current?.scrollTo(0, 0);
  }, [round]);

  const chatVisible = isWide || tab === 'chat';
  const newest = messages.at(-1)?.at ?? 0;
  useEffect(() => {
    // Beim Betreten gilt der bisherige Verlauf als gelesen.
    if (loaded && (chatVisible || readUpTo === null)) setReadUpTo(newest);
  }, [chatVisible, newest, readUpTo, loaded]);
  const unread = chatVisible ? 0 : messages.filter((m) => m.at > (readUpTo ?? 0) && m.playerId !== room?.you).length;

  if (status.kind === 'gone') {
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <h1 className="mb-5 text-2xl">{status.reason}</h1>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Zur Startseite</button>
        </div>
      </div>
    );
  }
  if (!room) {
    return <p className="grid min-h-dvh place-items-center text-muted">Verbindung wird hergestellt …</p>;
  }

  const tabs = [
    { id: 'room', label: room.game ? 'Spiel' : 'Lobby', icon: 'play' },
    { id: 'chat', label: 'Chat', icon: 'chat' },
  ] as const;

  return (
    <div className="app-height safe-x safe-top flex flex-col overflow-hidden short:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex items-center border-b border-line pr-1 pl-4 short:hidden">
          <span className="font-display flex-1 text-lg font-bold">
            Raum <span className="tracking-widest">{room.code}</span>
          </span>
          <Toggles />
        </header>
        {status.kind === 'reconnecting' && (
          <p role="status" className="bg-danger px-4 py-1.5 text-center font-semibold text-bg">Verbindung unterbrochen. Neuer Versuch …</p>
        )}
        <div className="flex min-h-0 flex-1">
          <main ref={main} className={`min-w-0 flex-1 overflow-y-auto overscroll-contain ${tab === 'chat' ? 'hidden lg:block' : ''}`}>
            {room.game ? (
              <GameFrame room={{ ...room, game: room.game }} meta={games.find((g) => g.id === room.game?.gameId)} act={act} serverNow={serverNow} />
            ) : (
              <Lobby room={room} games={games} act={act} />
            )}
          </main>
          <aside className={`min-w-0 flex-1 flex-col border-line lg:flex lg:max-w-80 lg:border-l ${tab === 'chat' ? 'flex' : 'hidden'}`}>
            <Chat messages={messages} you={room.you} act={act} visible={chatVisible} />
          </aside>
        </div>
      </div>

      <nav className="safe-bottom flex border-t border-line bg-surface lg:hidden short:w-18 short:flex-col short:border-t-0 short:border-l" aria-label="Ansicht">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => setTab(t.id)}
            className={`relative flex min-h-14 flex-1 items-center justify-center gap-2 font-semibold short:flex-col short:gap-0.5 short:text-sm ${tab === t.id ? 'text-accent' : 'text-muted'}`}
          >
            <Icon name={t.icon} />
            {t.label}
            {t.id === 'chat' && unread > 0 && (
              <span className="grid h-6 min-w-6 place-items-center rounded-full bg-accent px-1.5 text-sm text-on-accent" aria-label={`${unread} ungelesen`}>
                {unread}
              </span>
            )}
          </button>
        ))}
      </nav>

      {error && (
        <p role="alert" className="pointer-events-none fixed inset-x-4 bottom-20 z-20 mx-auto w-fit max-w-sm rounded-xl bg-text px-4 py-2.5 text-center font-semibold text-bg">
          {error}
        </p>
      )}
    </div>
  );
}
