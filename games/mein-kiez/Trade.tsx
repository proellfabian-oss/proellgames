import { t } from '@spiele/game-sdk/i18n';
import { useState } from 'react';
import { Clock } from './Board.tsx';
import { FIELDS, STREETS } from './board-data.ts';
import { alive, canTrade, type Move, ownedBy, type Side, validTrade, type View } from './logic.ts';

export const groupColor = (f: number) => {
  const at = FIELDS[f]!;
  return at.kind === 'street' ? STREETS[at.street]!.color : at.kind === 'station' ? '#3a4441' : '#8d9792';
};
const empty: Side = { fields: [], money: 0, passes: 0 };

/** Eine Seite des Tauschs zusammenstellen */
function Pick({ view, owner, side, onChange, title }: { view: View; owner: string; side: Side; onChange(side: Side): void; title: string }) {
  const lots = ownedBy(view, owner);
  return (
    <fieldset className="min-w-0 rounded-xl border border-line p-2">
      <legend className="px-1 font-semibold">{title}</legend>
      <div className="flex flex-wrap gap-1.5">
        {lots.map((f) => {
          const on = side.fields.includes(f);
          return (
            <button key={f} type="button" className="mk-chip" aria-pressed={on} disabled={!canTrade(view, owner, f)} onClick={() => onChange({ ...side, fields: on ? side.fields.filter((x) => x !== f) : [...side.fields, f] })}>
              <i style={{ background: groupColor(f) }} />{t(FIELDS[f]!.name)}{view.lots[f]!.mortgaged && ' (H)'}
            </button>
          );
        })}
        {view.passes[owner]!.length > 0 && <button type="button" className="mk-chip" aria-pressed={side.passes > 0} onClick={() => onChange({ ...side, passes: side.passes ? 0 : 1 })}>🎟️ {t('Freikarte')}</button>}
        <label className="flex items-center gap-1.5 text-sm">
          {t('Geld')}
          <input
            className="field w-24" inputMode="numeric" value={side.money || ''} placeholder="0" aria-label={`${title}: ${t('Geld')}`}
            onChange={(e) => onChange({ ...side, money: Math.min(view.money[owner]!, Number(e.target.value.replace(/\D/g, '').slice(0, 6))) })}
          />
          <span className="text-muted">{t('von {n}', { n: view.money[owner]! })}</span>
        </label>
      </div>
    </fieldset>
  );
}

export function TradeEditor({ view, you, name, onCancel, onOffer }: { view: View; you: string; name(id: string): string; onCancel(): void; onOffer(move: Move): void }) {
  const others = alive(view).filter((id) => id !== you);
  const [chosen, setTo] = useState(others[0]!);
  const to = others.includes(chosen) ? chosen : others[0]!;
  const [give, setGive] = useState(empty);
  const [take, setTake] = useState(empty);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('Handeln mit')}>
        <span className="font-semibold">{t('Handeln mit')}</span>
        {others.map((id) => <button key={id} type="button" className="mk-chip" aria-pressed={id === to} onClick={() => { setTo(id); setTake(empty); }}>{name(id)}</button>)}
      </div>
      <Pick view={view} owner={you} side={give} onChange={setGive} title={t('Du gibst')} />
      <Pick key={to} view={view} owner={to} side={take} onChange={setTake} title={t('Du bekommst')} />
      <div className="flex gap-2 [&>*]:flex-1">
        <button type="button" className="btn" onClick={onCancel}>{t('Abbrechen')}</button>
        <button type="button" className="btn btn-primary" disabled={!validTrade(view, you, to, give, take)} onClick={() => onOffer({ type: 'offer', to, give, take })}>{t('Anbieten')}</button>
      </div>
    </div>
  );
}

function Goods({ side }: { side: Side }) {
  return (
    <ul className="text-sm">
      {side.fields.map((f) => <li key={f} className="flex items-center gap-1.5"><i className="mk-dot" style={{ background: groupColor(f) }} />{t(FIELDS[f]!.name)}</li>)}
      {side.passes > 0 && <li>🎟️ {t('Freikarte')}</li>}
      {side.money > 0 && <li><b>{t('{n} Schilira', { n: side.money })}</b></li>}
      {side.fields.length + side.passes + side.money === 0 && <li>–</li>}
    </ul>
  );
}

export function TradeOffer({ trade, you, name, send, now }: { trade: NonNullable<View['trade']>; you: string | null; name(id: string): string; send(move: Move): void; now(): number }) {
  const { from, to, give, take } = trade;
  const gives = (id: string) => (id === you ? t('Du gibst') : t('{name} gibt', { name: name(id) }));
  return (
    <div className="grid gap-2" aria-live="polite">
      <p className="text-center font-semibold">{to === you ? t('{name} will mit dir tauschen', { name: name(from) }) : t('Angebot an {name}', { name: name(to) })} <Clock until={trade.until} now={now} /></p>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-line p-2"><span className="text-sm text-muted">{gives(from)}</span><Goods side={give} /></div>
        <div className="rounded-xl border border-line p-2"><span className="text-sm text-muted">{gives(to)}</span><Goods side={take} /></div>
      </div>
      {to === you ? (
        <div className="flex gap-2 [&>*]:flex-1">
          <button type="button" className="btn" onClick={() => send({ type: 'decline' })}>{t('Ablehnen')}</button>
          <button type="button" className="btn btn-primary" onClick={() => send({ type: 'accept' })}>{t('Annehmen')}</button>
        </div>
      ) : from === you && <button type="button" className="btn" onClick={() => send({ type: 'decline' })}>{t('Angebot zurückziehen')}</button>}
    </div>
  );
}
