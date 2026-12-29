import { Check, Globe, Images, Moon, Sun } from 'lucide-react';
import React, { useState } from 'react';
import { Toolbar } from './parts.jsx';
import {
  isDark,
  language,
  name,
  PORTRAIT,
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
  const press = (id) => parentDoc.getElementById(id)?.click();
  return (
    <div className="prefs split">
      <Toolbar>
        <strong>{labels[at]}</strong>
      </Toolbar>
      <div className="side scroll">
        <button type="button" className="profile" onClick={() => open('about')}>
          <img src={PORTRAIT} alt="" decoding="async" />
          <span>
            <b>{name}</b>
            <small>{title('about')}</small>
          </span>
        </button>
        {[
          ['appearance', dark ? Moon : Sun, '#1d1d1f'],
          ['language', Globe, '#0a7aff'],
          ['wallpaper', Images, '#2aa7c9']
        ].map(([key, Glyph, color], i) => (
          <button type="button" key={key} aria-pressed={at === i} onClick={() => go(i)}>
            <span className="tile" style={{ '--tile': color }}>
              <Glyph aria-hidden="true" />
            </span>
            {labels[i]}
          </button>
        ))}
      </div>
      <div className="scroll">
        <section className="pane options" data-current={at === 0}>
          <h3>{labels[0]}</h3>
          <div className="thumbs">
            {[
              ['light', t('Terang', 'Light')],
              ['dark', t('Gelap', 'Dark')]
            ].map(([key, label], i) => (
              <button
                type="button"
                key={key}
                className={i ? 'dim' : undefined}
                aria-pressed={dark === !!i}
                onClick={() => dark === !!i || press('theme')}
              >
                <img src={'media/' + wallpaper + '.webp'} alt="" decoding="async" />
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
                type="button"
                key={label}
                aria-pressed={!!language() === !!i}
                onClick={() => !!language() === !!i || press('language')}
              >
                {label}
                {!!language() === !!i && <Check aria-hidden="true" />}
              </button>
            ))}
          </div>
        </section>
        <section className="pane options" data-current={at === 2}>
          <h3>{labels[2]}</h3>
          <div className="thumbs">
            {Object.entries(wallpapers).map(([v, label]) => (
              <button
                type="button"
                key={v}
                aria-pressed={wallpaper === v}
                onClick={() => setWallpaper(v)}
              >
                <img src={'media/' + v + '.webp'} alt="" decoding="async" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
