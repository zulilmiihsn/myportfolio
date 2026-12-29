import { ChevronLeft, X } from 'lucide-react';
import { Icon } from './parts.jsx';
import { registry } from './registry.jsx';
import { ids, t, title, usePortfolio } from './session.js';

export function Shortcuts() {
  const { open } = usePortfolio();
  return (
    <div className="shortcuts">
      <button type="button" onClick={() => open('finder')}>
        <span className="folder" />
        {t('Proyek', 'Projects')}
      </button>
      <button type="button" data-app-id="design" onClick={() => open('design', 0)}>
        <span className="folder" />
        {title('design')}
      </button>
      <button type="button" onClick={() => open('preview')}>
        <Icon id="preview" />
        CV.pdf
      </button>
    </div>
  );
}

export function Springboard() {
  const { open } = usePortfolio();
  return (
    <div className="springboard">
      <button type="button" onClick={() => open('design', 0)}>
        <span className="folder" />
        {title('design')}
      </button>
      {['safari', 'photos', 'maps', 'notes', 'terminal', 'preview', 'contacts', 'settings'].map(
        (id) => (
          <button type="button" key={id} onClick={() => open(id)}>
            <Icon id={id} />
            {title(id)}
          </button>
        )
      )}
    </div>
  );
}

export function PhoneApp({ id, close }) {
  const App = registry[id];
  return (
    <section className="mobile-app">
      <div className="mobile-head">
        <button type="button" onClick={close} aria-label={t('Beranda', 'Home')}>
          <ChevronLeft aria-hidden="true" />
          iLmi
        </button>
        <strong>{title(id)}</strong>
        <button type="button" onClick={close} aria-label={t('Tutup', 'Close')}>
          <X aria-hidden="true" />
        </button>
      </div>
      <App />
      <button type="button" className="indicator" aria-label={t('Beranda', 'Home')} onClick={close}>
        <span />
      </button>
    </section>
  );
}

export function Dock({ mobile, windows }) {
  const { open } = usePortfolio();
  return (
    <nav aria-label="Dock" className={mobile ? 'dock ios-glass-dock' : 'dock macos-glass-dock'}>
      {(mobile ? ['finder', 'about', 'mail'] : ids.filter((id) => id !== 'design')).map((id) => (
        <button
          type="button"
          data-app-id={id}
          className="dock-item"
          key={id}
          onClick={() => open(id)}
          aria-label={title(id)}
          data-running={windows.some((w) => (w.appId === 'design' ? 'finder' : w.appId) === id)}
        >
          <Icon id={id} />
          <span className="tip">{title(id)}</span>
        </button>
      ))}
    </nav>
  );
}
