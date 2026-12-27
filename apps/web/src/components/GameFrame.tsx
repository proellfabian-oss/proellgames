import { t, tMessage } from '@spiele/game-sdk/i18n';
import type { GameMeta, RoomView } from '@spiele/shared';
import { gameClients } from '@spiele/games/registry.client';
import { Component, lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { playSound } from '../lib/sound.ts';
import type { Act } from '../lib/useRoom.ts';
import { Icon } from './Icon.tsx';
import { Modal } from './Modal.tsx';

// Jedes Spiel wird erst geladen, wenn es gebraucht wird.
const boards = Object.fromEntries(Object.entries(gameClients).map(([id, c]) => [id, lazy(c.load)]));

interface Props {
  room: RoomView & { game: NonNullable<RoomView['game']> };
  meta: GameMeta | undefined;
  act: Act;
  serverNow(): number;
}

export function GameFrame({ room, meta, act, serverNow }: Props) {
  const { game, you } = room;
  const isHost = you === room.hostId;
  const playing = game.players.some((p) => p.id === you);
  const [dialog, setDialog] = useState<'rules' | 'end' | null>(null);
  const Board = boards[game.gameId];

  const sendMove = useCallback(
    async (move: unknown) => {
      if (!(await act('game:move', { move }))) playSound('error');
    },
    [act],
  );

  const wasOver = useRef(!!game.result);
  useEffect(() => {
    const over = !!game.result;
    if (over && !wasOver.current) {
      const { winners } = game.result!;
      playSound(winners.length === 0 ? 'draw' : playing && !winners.includes(you) ? 'lose' : 'win');
    }
    wasOver.current = over;
  }, [game.result, playing, you]);

  const missing = game.result ? [] : room.members.filter((m) => !m.online && game.players.some((p) => p.id === m.id));
  const names = game.result?.winners.map((id) => (id === you ? t('Du') : game.players.find((p) => p.id === id)?.name));
  const headline = !names
    ? ''
    : names.length === 0
      ? t('Unentschieden')
      : names.length > 1
        ? t('{names} gewinnen', { names: names.join(t(' und ')) })
        : game.result!.winners[0] === you
          ? t('Du hast gewonnen!')
          : t('{names} gewinnt', { names: names[0]! });

  return (
    <div className="flex min-h-full flex-col px-3 pb-3 md:px-6">
      <div className={`order-first flex items-center gap-1 py-1.5 short:py-0 ${game.result ? 'short:hidden' : ''}`}>
        <h1 className="min-w-0 flex-1 truncate text-lg">{meta && tMessage(meta.name)}</h1>
        {!playing && <span className="text-sm text-muted">{t('Du schaust zu')}</span>}
        <button type="button" className="icon-btn" aria-label={t('Spielregeln')} onClick={() => setDialog('rules')}>
          <Icon name="help" />
        </button>
        {isHost && !game.result && (
          <button type="button" className="min-h-11 rounded-xl px-2 font-semibold text-muted" onClick={() => setDialog('end')}>
            {t('Beenden')}
          </button>
        )}
      </div>

      {missing.length > 0 && (
        <p role="status" className="mb-2 rounded-xl border border-line bg-surface px-3 py-2 text-center">
          {t(missing.length > 1 ? '{names} sind gerade offline.' : '{names} ist gerade offline.', { names: missing.map((m) => m.name).join(', ') })}
        </p>
      )}

      <Boundary key={`${game.gameId}-${game.round}`}>
        <Suspense fallback={<p className="py-10 text-center text-muted">{t('Spiel wird geladen …')}</p>}>
          {Board ? (
            <Board view={game.view} players={game.players} you={playing ? you : null} result={game.result} sendMove={sendMove} playSound={playSound} serverNow={serverNow} />
          ) : (
            <p className="py-10 text-center">{t('Lade die Seite neu, um dieses Spiel zu sehen.')}</p>
          )}
        </Suspense>
      </Boundary>

      {game.result && (
        <div role="status" className={`${game.result.ranking ? 'order-first' : ''} mx-auto mt-4 w-full max-w-md text-center short:order-first short:my-1 short:flex short:max-w-none short:items-center short:gap-4`}>
          <p className="font-display text-2xl font-bold short:flex-1 short:text-left short:text-xl">{headline}</p>
          {isHost ? (
            <div className="mt-3 flex gap-2 short:mt-0 short:flex-1">
              <button type="button" className="btn flex-1" onClick={() => void act('game:end', {})}>{t('Zur Lobby')}</button>
              <button type="button" className="btn btn-primary flex-1" onClick={() => void act('game:restart', {})}>{t('Revanche')}</button>
            </div>
          ) : (
            <p className="mt-1 text-muted">{t('Der Gastgeber startet die nächste Runde.')}</p>
          )}
        </div>
      )}

      {game.result?.ranking && (
        <ol className="order-first mx-auto my-2 w-full max-w-md divide-y divide-line rounded-xl border border-line bg-surface px-4">
          {game.result.ranking.map((r) => (
            <li key={r.playerId} className="flex min-h-11 items-center gap-3">
              {/* Gleiche Punkte, gleicher Platz */}
              <span className="w-6 text-muted">{game.result!.ranking!.findIndex((x) => x.score === r.score) + 1}.</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{r.playerId === you ? t('Du') : game.players.find((p) => p.id === r.playerId)?.name}</span>
              <span className="font-display text-lg font-bold tabular-nums">{r.score}</span>
            </li>
          ))}
        </ol>
      )}

      {dialog === 'rules' && meta && (
        <Modal title={t('So geht {game}', { game: tMessage(meta.name) })} onClose={() => setDialog(null)}>
          <ul className="mb-5 list-disc space-y-2 pl-5">{meta.rules.map((r) => <li key={r}>{tMessage(r)}</li>)}</ul>
          <button type="button" className="btn w-full" onClick={() => setDialog(null)}>{t('Schließen')}</button>
        </Modal>
      )}
      {dialog === 'end' && (
        <Modal title={t('Spiel beenden?')} onClose={() => setDialog(null)}>
          <p className="mb-5 text-muted">{t('Die Runde wird ohne Ergebnis abgebrochen, und alle kommen zurück in die Lobby.')}</p>
          <div className="flex gap-2">
            <button type="button" className="btn flex-1" onClick={() => setDialog(null)}>{t('Weiterspielen')}</button>
            <button type="button" className="btn btn-danger flex-1" onClick={() => void act('game:end', {})}>{t('Beenden')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/** Ein fehlerhaftes Spiel darf Chat und Raum nicht mitreißen. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? (
      <p className="py-10 text-center">{t('Dieses Spiel lässt sich gerade nicht anzeigen. Lade die Seite neu.')}</p>
    ) : (
      this.props.children
    );
  }
}
