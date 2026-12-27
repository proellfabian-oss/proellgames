import { addTexts } from '@spiele/game-sdk/i18n';
import { gameClients } from '@spiele/games/registry.client';
import { codeSchema } from '@spiele/shared';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { getMe } from './lib/api.ts';
import { applyLang, applyTheme, useLang } from './lib/prefs.ts';
import { usePath } from './lib/router.ts';
import { unlockSound } from './lib/sound.ts';
import { appTexts } from './lib/texts.ts';
import { trackViewport } from './lib/viewport.ts';
import { Home } from './pages/Home.tsx';
import { RoomPage } from './pages/RoomPage.tsx';
import './styles.css';

addTexts(appTexts);
for (const game of Object.values(gameClients)) addTexts(game.texts);
applyLang();
applyTheme();
trackViewport();
unlockSound();

function App() {
  useLang(); // zeichnet bei einem Sprachwechsel alles neu
  const path = usePath();
  const [name, setName] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    getMe().then((me) => setName(me.name), () => setName(null));
  }, []);
  if (name === undefined) return null;

  const code = codeSchema.safeParse(path.match(/^\/raum\/([^/]+)/)?.[1] ?? '').data;
  if (code && name) return <RoomPage key={code} code={code} onSessionLost={() => setName(null)} />;
  return <Home key={code ?? ''} name={name ?? ''} invite={code} onName={setName} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
