import { Check, Globe, Images, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { Toolbar } from './parts.jsx';
import {
  isDark,
  language,
  name,
  parentDoc,
  subscribeTheme,
  t,
  title,
  usePortfolio,
  wallpapers
} from './session.js';

export function Settings() {
  const { setWallpaper, wallpaper, open } = usePortfolio();
  const dark = React.useSyncExternalStore(subscribeTheme, isDark);
  const [at, go] = useState(0);
  const labels = [t('Tampilan', 'Appearance'), t('Bahasa', 'Language'), 'Wallpaper'];
  const press = (id) => parentDoc.getElementById(id).click();
  return (
    <div className="prefs split">
      <Toolbar>
        <strong>{labels[at]}</strong>
      </Toolbar>
      <div className="side scroll">
        <button className="profile" onClick={() => open('about')}>
          <img src="../assets/ilmi-ub.webp" alt="" />
          <span>
            <b>{name}</b>
            <small>{title('about')}</small>
          </span>
        </button>
        {[
          [dark ? Moon : Sun, '#1d1d1f'],
          [Globe, '#0a7aff'],
          [Images, '#2aa7c9']
        ].map(([Glyph, color], i) => (
          <button key={labels[i]} aria-pressed={at === i} onClick={() => go(i)}>
            <span className="tile" style={{ '--tile': color }}>
              <Glyph />
            </span>
            {labels[i]}
          </button>
        ))}
      </div>
      <div className="scroll">
        <section className="pane options" data-current={at === 0}>
          <h3>{labels[0]}</h3>
          <div className="thumbs">
            {[t('Terang', 'Light'), t('Gelap', 'Dark')].map((label, i) => (
              <button
                key={label}
                className={i ? 'dim' : undefined}
                aria-pressed={dark === !!i}
                onClick={() => dark === !!i || press('theme')}
              >
                <img src={'media/' + wallpaper + '.webp'} alt="" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
        <section className="pane options" data-current={at === 1}>
          <h3>{labels[1]}</h3>
          <div className="group">
            {['Indonesia', 'English'].map((label, i) => (
              <button
                key={label}
                aria-pressed={!!language() === !!i}
                onClick={() => !!language() === !!i || press('language')}
              >
                {label}
                {!!language() === !!i && <Check />}
              </button>
            ))}
          </div>
        </section>
        <section className="pane options" data-current={at === 2}>
          <h3>{labels[2]}</h3>
          <div className="thumbs">
            {Object.entries(wallpapers).map(([v, label]) => (
              <button key={v} aria-pressed={wallpaper === v} onClick={() => setWallpaper(v)}>
                <img src={'media/' + v + '.webp'} alt="" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
