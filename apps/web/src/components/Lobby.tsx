import { t, tMessage } from '@spiele/game-sdk/i18n';
import type { GameInfo, MemberView, RoomView } from '@spiele/shared';
import { BOT_LEVELS, MAX_MEMBERS, splitTeams, type Teams } from '@spiele/shared';
import { gameClients } from '@spiele/games/registry.client';
import { useState } from 'react';
import { copyText, roomLink } from '../lib/share.ts';
import type { Act } from '../lib/useRoom.ts';
import { Icon } from './Icon.tsx';
import { Modal } from './Modal.tsx';
import { Scores } from './Scores.tsx';

interface Props {
  room: RoomView;
  games: GameInfo[];
  act: Act;
}
type Question = { title: string; text: string; yes: string; run(): void };

const range = (g: GameInfo) =>
  t('{n} Personen', { n: g.minPlayers === g.maxPlayers ? g.minPlayers : `${g.minPlayers}–${g.maxPlayers}` });

export function Lobby({ room, games, act }: Props) {
  const isHost = room.you === room.hostId;
  const host = room.members.find((m) => m.id === room.hostId);
  const game = games.find((g) => g.id === room.selectedGameId);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);

  // Menschen zuerst, damit ein Bot niemandem den Platz wegnimmt
  const online = room.members.filter((m) => m.online).sort((a, b) => Number(a.bot) - Number(b.bot)).map((m) => m.id);
  const chosen = picked ? picked.filter((id) => online.includes(id)) : online.slice(0, game?.maxPlayers);
  // Gleiche Reihenfolge wie auf dem Server, damit beide gleich auffüllen
  const playing = room.members.filter((m) => chosen.includes(m.id));
  const teams = game?.teams && splitTeams(playing.map((m) => m.id), room.teams);
  const teamsFull = !teams || [0, 1].every((n) => Object.values(teams).filter((x) => x === n).length >= game!.teams!.min);
  const enough = !!game && chosen.length >= game.minPlayers && chosen.length <= game.maxPlayers && teamsFull;
  const canChoose = isHost && !!game && online.length > game.minPlayers;
  const canAddBot = isHost && !!game?.bots && room.members.length < MAX_MEMBERS;
  const addBot = () => void act('room:add-bot', {});

  const hint = !game
    ? t('Wählt ein Spiel aus.')
    : chosen.length < game.minPlayers
      ? online.length < game.minPlayers
        ? game.minPlayers - online.length === 1
          ? t('Es fehlt noch eine Person. Teile den Code oder füge Bots hinzu.')
          : t('Es fehlen noch {n} Personen. Teile den Code oder füge Bots hinzu.', { n: game.minPlayers - online.length })
        : t('Wähle mindestens {n} Personen aus.', { n: game.minPlayers })
      : chosen.length > game.maxPlayers
        ? t('Höchstens {n} Personen können mitspielen.', { n: game.maxPlayers })
        : !teamsFull ? t('Jedes Team braucht mindestens {n} Personen.', { n: game.teams!.min }) : t('{names} spielen.', { names: room.members.filter((m) => chosen.includes(m.id)).map((m) => m.name).join(', ') });

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-7 p-4 pb-6 md:grid-cols-2 md:p-6">
      <Invite code={room.code} />

      <section className="md:row-span-2">
        <h2 className="mb-3 text-xl">{t('Spiel')}</h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-2 short:grid-cols-4" role={isHost ? 'radiogroup' : undefined} aria-label={t('Spiel auswählen')}>
          {games.map((g) => {
            const active = g.id === room.selectedGameId;
            const content = (
              <>
                <img src={gameClients[g.id]?.thumbnail} alt="" className="aspect-[2/1] w-full rounded-lg object-cover" />
                <span className="font-display mt-1.5 block leading-tight font-bold">{tMessage(g.name)}</span>
                <span className="block text-sm text-muted">{range(g)}</span>
              </>
            );
            const look = `rounded-2xl border-2 bg-surface p-2 text-left ${active ? 'border-accent' : 'border-line'}`;
            return isHost ? (
              <button key={g.id} type="button" role="radio" aria-checked={active} className={look} onClick={() => void act('game:select', { gameId: g.id })}>
                {content}
              </button>
            ) : (
              <div key={g.id} className={look} aria-current={active || undefined}>{content}</div>
            );
          })}
        </div>
        {game && <p className="mt-3 text-center text-muted">{tMessage(game.description)}</p>}
        {room.members.some((m) => m.bot) && game?.bots && (
          <div className="mt-3 flex items-center gap-3">
            <span id="bot-level" className="font-semibold">{t('Bots')}</span>
            {isHost ? (
              <div role="radiogroup" aria-labelledby="bot-level" className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-line bg-surface p-1">
                {BOT_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    role="radio"
                    aria-checked={room.botLevel === level}
                    className={`min-h-11 rounded-lg font-semibold capitalize ${room.botLevel === level ? 'bg-accent text-on-accent' : ''}`}
                    onClick={() => void act('room:bot-level', { level })}
                  >
                    {t(level)}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-muted capitalize">{t(room.botLevel)}</span>
            )}
          </div>
        )}
        {teams && <TeamPicker names={game.teams!.names} teams={teams} members={playing} you={room.you} onChange={isHost ? (next) => void act('room:teams', { teams: { ...room.teams, ...next } }) : undefined} />}
        {/* Bleibt beim Scrollen durch die Spiele erreichbar */}
        <div className="sticky bottom-0 mt-1 bg-bg py-2">
          {isHost && (
            <div className="flex gap-2">
              {canAddBot && online.length < game!.maxPlayers && (
                <button type="button" className="btn" onClick={addBot}>+ Bot</button>
              )}
              <button type="button" className="btn btn-primary flex-1 text-lg" disabled={!enough} onClick={() => void act('game:start', { playerIds: chosen })}>
                {t('Spiel starten')}
              </button>
            </div>
          )}
          <p className="mt-1.5 text-center text-sm text-muted" aria-live="polite">
            {isHost ? hint : t('{name} wählt das Spiel und startet.', { name: host?.name ?? t('Der Gastgeber') })}
          </p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xl">{t('Im Raum')}</h2>
        <ul className="divide-y divide-line">
          {room.members.map((m) => (
            <li key={m.id} className="flex min-h-14 items-center gap-3">
              <span className={`size-2.5 flex-none rounded-full ${m.online ? 'bg-accent' : 'border-2 border-muted'}`} />
              <MemberText m={m} room={room} />
              {canChoose && m.online && (
                <label className="flex min-h-11 items-center gap-2 px-1 text-sm">
                  <input
                    type="checkbox"
                    className="size-5 accent-accent"
                    checked={chosen.includes(m.id)}
                    aria-label={t('{name} spielt mit', { name: m.name })}
                    onChange={(e) => setPicked(e.target.checked ? [...chosen, m.id] : chosen.filter((id) => id !== m.id))}
                  />
                  {t('spielt')}
                </label>
              )}
              {isHost && m.id !== room.you && (
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={t('{name} entfernen', { name: m.name })}
                  onClick={() =>
                    m.bot ? void act('room:kick', { playerId: m.id }) : setQuestion({
                      title: t('{name} entfernen?', { name: m.name }),
                      text: t('Die Person kann diesem Raum danach nicht mehr beitreten.'),
                      yes: t('Entfernen'),
                      run: () => void act('room:kick', { playerId: m.id }),
                    })
                  }
                >
                  <Icon name="close" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {room.scores.length > 0 && (
          <>
            <h2 className="mt-6 mb-2 text-xl">{t('Rangliste')}</h2>
            <Scores room={room} act={act} />
          </>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" className="btn flex-1" onClick={() => void act('room:leave', {})}>
            {t('Raum verlassen')}
          </button>
          {isHost && (
            <button
              type="button"
              className="btn btn-danger flex-1"
              onClick={() =>
                setQuestion({
                  title: t('Raum schließen?'),
                  text: t('Alle werden getrennt, und der Chat wird gelöscht.'),
                  yes: t('Raum schließen'),
                  run: () => void act('room:close', {}),
                })
              }
            >
              {t('Raum schließen')}
            </button>
          )}
        </div>
      </section>

      {question && (
        <Modal title={question.title} onClose={() => setQuestion(null)}>
          <p className="mb-5 text-muted">{question.text}</p>
          <div className="flex gap-2">
            <button type="button" className="btn flex-1" onClick={() => setQuestion(null)}>{t('Abbrechen')}</button>
            <button
              type="button"
              className="btn btn-danger flex-1"
              onClick={() => {
                question.run();
                setQuestion(null);
              }}
            >
              {question.yes}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

const TEAM_COLORS = ['#c8402f', '#2f73c0'];

/** Zwei Spalten. Der Gastgeber tippt jemanden an, um das Team zu wechseln. */
function TeamPicker({ names, teams, members, you, onChange }: { names: [string, string]; teams: Teams; members: MemberView[]; you: string; onChange?(teams: Teams): void }) {
  function shuffle() {
    const ids = members.map((m) => ({ id: m.id, at: Math.random() })).sort((a, b) => a.at - b.at);
    onChange!(Object.fromEntries(ids.map(({ id }, i) => [id, (i % 2) as 0 | 1])));
  }
  return (
    <div className="mt-3">
      <div className="mb-1.5 flex min-h-11 items-center justify-between gap-2">
        <h3 className="text-base">{t('Teams')}</h3>
        {onChange && <button type="button" className="min-h-11 px-2 font-semibold text-accent" onClick={shuffle}>{t('Teams mischen')}</button>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {([0, 1] as const).map((team) => (
          <div key={team} role="group" aria-label={t(names[team])} className="min-w-0 rounded-2xl border-2 bg-surface p-2" style={{ borderColor: TEAM_COLORS[team] }}>
            <p className="mb-1 text-center font-bold">{t(names[team])}</p>
            <ul className="grid gap-1">
              {members.filter((m) => teams[m.id] === team).map((m) => {
                const label = <span className="truncate">{m.name}{m.id === you && ` (${t('du')})`}</span>;
                return (
                  <li key={m.id} className="min-w-0">
                    {onChange ? (
                      <button type="button" aria-label={t('{name} ins andere Team', { name: m.name })} className="flex min-h-11 w-full items-center justify-between gap-1 rounded-xl border border-line bg-bg px-2.5 font-semibold" onClick={() => onChange({ ...teams, [m.id]: team === 0 ? 1 : 0 })}>
                        {label}<span aria-hidden="true" className="text-muted">{team === 0 ? '→' : '←'}</span>
                      </button>
                    ) : <span className="flex min-h-9 items-center px-2.5 font-semibold">{label}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {onChange && <p className="mt-1.5 text-center text-sm text-muted">{t('Tippe auf einen Namen, um das Team zu wechseln.')}</p>}
    </div>
  );
}

function MemberText({ m, room }: { m: MemberView; room: RoomView }) {
  const notes = [
    m.id === room.you && t('du'),
    m.id === room.hostId && t('Gastgeber'),
    m.bot && t('Computer'),
    !m.online && t('offline'),
  ].filter(Boolean);
  return (
    <span className="min-w-0 flex-1">
      <span className={`block truncate font-semibold ${m.online ? '' : 'text-muted'}`}>{m.name}</span>
      {notes.length > 0 && <span className="block text-sm text-muted">{notes.join(', ')}</span>}
    </span>
  );
}

function Invite({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy(text: string) {
    if (!(await copyText(text))) return;
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  async function share() {
    if (!navigator.share) return copy(roomLink(code));
    // Abbrechen im Teilen-Menü ist kein Fehler.
    await navigator.share({ title: t('Spielabend'), text: t('Komm in meinen Spielraum: {code}', { code }), url: roomLink(code) }).catch(() => {});
  }
  return (
    <section>
      <h2 className="mb-3 text-xl">{t('Einladen')}</h2>
      <p className="grid max-w-sm grid-cols-6 gap-1.5" aria-label={t('Raumcode {code}', { code: code.split('').join(' ') })}>
        {code.split('').map((c, i) => (
          <span key={i} aria-hidden="true" className="font-display grid aspect-[4/5] place-items-center rounded-xl border-b-4 border-line bg-surface text-3xl font-bold">
            {c}
          </span>
        ))}
      </p>
      <div className="mt-3 flex max-w-sm gap-2">
        <button type="button" className="btn flex-1" onClick={() => void copy(code)}>
          <Icon name="copy" /> {t(copied ? 'Kopiert' : 'Code')}
        </button>
        <button type="button" className="btn btn-primary flex-1" onClick={() => void share()}>
          <Icon name="share" /> {t('Link teilen')}
        </button>
      </div>
    </section>
  );
}
