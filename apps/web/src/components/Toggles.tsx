import { toggleSound, toggleTheme, useSoundOn, useTheme } from '../lib/prefs.ts';
import { Icon } from './Icon.tsx';

export function Toggles() {
  const dark = useTheme() === 'dark';
  const sound = useSoundOn();
  return (
    <>
      <button type="button" className="icon-btn" onClick={toggleSound} aria-label={sound ? 'Ton ausschalten' : 'Ton einschalten'}>
        <Icon name={sound ? 'sound' : 'mute'} />
      </button>
      <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={dark ? 'Helles Design' : 'Dunkles Design'}>
        <Icon name={dark ? 'sun' : 'moon'} />
      </button>
    </>
  );
}
