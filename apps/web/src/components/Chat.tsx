import { getLang, t } from '@spiele/game-sdk/i18n';
import { type ChatMessage, MAX_MESSAGE_LENGTH } from '@spiele/shared';
import { type FormEvent, useLayoutEffect, useRef, useState } from 'react';
import type { Act } from '../lib/useRoom.ts';
import { Icon } from './Icon.tsx';

const time = (at: number) => new Intl.DateTimeFormat(getLang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);

export function Chat({ messages, you, act, visible }: { messages: ChatMessage[]; you: string; act: Act; visible: boolean }) {
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const atEnd = useRef(true);

  useLayoutEffect(() => {
    // Nur mitscrollen, wenn man nicht gerade ältere Nachrichten liest.
    if (visible && atEnd.current) list.current?.scrollTo(0, list.current.scrollHeight);
  }, [messages, visible]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    atEnd.current = true;
    if (!(await act('chat:send', { text: value }))) setText((now) => now || value);
  }

  return (
    <section aria-label={t('Chat')} className="flex min-h-0 flex-1 flex-col">
      <ol
        ref={list}
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget;
          if (el.clientHeight) atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
        className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-4 py-3"
      >
        {messages.length === 0 && <li className="pt-6 text-center text-muted">{t('Noch keine Nachrichten. Sag Hallo!')}</li>}
        {messages.map((m, i) => {
          const mine = m.playerId === you;
          const prev = messages[i - 1];
          const grouped = prev?.playerId === m.playerId && m.at - prev.at < 120_000;
          return (
            <li key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${grouped ? '' : 'pt-2'}`}>
              {!grouped && (
                <span className="mb-0.5 px-1 text-sm text-muted">
                  {mine ? t('Du') : m.name}, {time(m.at)}
                </span>
              )}
              <span className={`max-w-[85%] rounded-2xl px-3.5 py-2 [overflow-wrap:anywhere] ${mine ? 'bg-accent text-on-accent' : 'border border-line bg-surface'}`}>
                {m.text}
              </span>
            </li>
          );
        })}
      </ol>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3 short:py-1.5">
        <input
          className="field"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder={t('Nachricht')}
          aria-label={t('Nachricht')}
          autoComplete="off"
          enterKeyHint="send"
        />
        {/* Verhindert, dass die Handytastatur beim Senden zuklappt. */}
        <button className="btn btn-primary !px-3.5" aria-label={t('Senden')} onPointerDown={(e) => e.preventDefault()}>
          <Icon name="send" />
        </button>
      </form>
    </section>
  );
}
