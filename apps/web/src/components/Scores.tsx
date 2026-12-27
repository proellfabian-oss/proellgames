import { t } from '@spiele/game-sdk/i18n';
import { ROOM_POINTS, type RoomView } from '@spiele/shared';
import { useState } from 'react';
import type { Act } from '../lib/useRoom.ts';
import { Icon } from './Icon.tsx';
import { Modal } from './Modal.tsx';

interface Props {
  room: RoomView;
  act: Act;
}

/** Öffnet die Rangliste von überall im Raum, auch mitten im Spiel. */
export function ScoresButton({ className = 'icon-btn', ...props }: Props & { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} aria-label={t('Rangliste')} onClick={() => setOpen(true)}>
        <Icon name="trophy" />
      </button>
      {open && (
        <Modal title={t('Rangliste')} onClose={() => setOpen(false)}>
          <Scores {...props} />
          <button type="button" className="btn mt-4 w-full" onClick={() => setOpen(false)}>{t('Schließen')}</button>
        </Modal>
      )}
    </>
  );
}

export function Scores({ room, act }: Props) {
  const [asking, setAsking] = useState(false);
  const { scores, you } = room;
  if (!scores.length) return <p className="text-muted">{t('Noch kein Spiel beendet.')}</p>;
  const name = (s: (typeof scores)[number]) => (s.id === you ? t('Du') : s.name);
  const best = scores[0]!.points;
  return (
    <div>
      {best > 0 && (
        <p className="mb-2 font-semibold">{t('In Führung: {names}', { names: scores.filter((s) => s.points === best).map(name).join(', ') })}</p>
      )}
      <table className="w-full table-fixed text-right tabular-nums">
        <thead className="text-sm text-muted">
          <tr>
            <th className="w-7"><span className="sr-only">{t('Platz')}</span></th>
            <th className="text-left font-normal"><span className="sr-only">{t('Name')}</span></th>
            <th className="w-14 font-normal">{t('Spiele')}</th>
            <th className="w-20 font-normal">{t('Siege')}</th>
            <th className="w-16 font-normal">{t('Punkte')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {scores.map((s) => (
            <tr key={s.id} className="h-11">
              {/* Gleiche Punkte, gleicher Platz */}
              <td className="text-left text-muted">{scores.findIndex((x) => x.points === s.points) + 1}.</td>
              <th scope="row" className="truncate text-left font-semibold">{name(s)}</th>
              <td className="text-muted">{s.games}</td>
              <td className="text-muted">{s.wins}</td>
              <td className="font-display text-lg font-bold">{s.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-muted">{t('Sieg: {n} Punkte, Unentschieden: {m} Punkt.', { n: ROOM_POINTS.win, m: ROOM_POINTS.draw })}</p>
      {you === room.hostId &&
        (asking ? (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="flex-1 font-semibold">{t('Alle Punkte löschen?')}</span>
            <button type="button" className="btn" onClick={() => setAsking(false)}>{t('Abbrechen')}</button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setAsking(false);
                void act('room:reset-scores', {});
              }}
            >
              {t('Löschen')}
            </button>
          </div>
        ) : (
          <button type="button" className="min-h-11 text-sm font-semibold text-muted underline" onClick={() => setAsking(true)}>{t('Rangliste zurücksetzen')}</button>
        ))}
    </div>
  );
}
