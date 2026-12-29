import { ArrowUpRight, ChevronLeft, ChevronRight, Folder, LockKeyhole } from 'lucide-react';
import { Toolbar, useItem } from './parts.jsx';
import { t, usePortfolio } from './session.js';

function hostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    // A malformed link in the page shows as written.
    return url;
  }
}

export function Safari() {
  const { sites, open } = usePortfolio();
  const [tab, setTab] = useItem('safari', sites);
  const site = sites[tab];
  return (
    <div className="web-app">
      <Toolbar>
        <button
          type="button"
          aria-label={t('Situs sebelumnya', 'Previous site')}
          disabled={!tab}
          onClick={() => setTab(tab - 1)}
        >
          <ChevronLeft aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label={t('Situs berikutnya', 'Next site')}
          disabled={tab === sites.length - 1}
          onClick={() => setTab(tab + 1)}
        >
          <ChevronRight aria-hidden="true" />
        </button>
        <a className="address" href={site.url} target="_blank" rel="noopener noreferrer">
          <LockKeyhole aria-hidden="true" />
          <span>{hostname(site.url)}</span>
        </a>
        <button
          type="button"
          className="push"
          aria-label={t('Buka di Finder', 'Open in Finder')}
          onClick={() => open('finder', site.project)}
        >
          <Folder aria-hidden="true" />
        </button>
      </Toolbar>
      <div className="web-tabs">
        {sites.map((s, i) => (
          <button type="button" key={s.url} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {s.name}
          </button>
        ))}
      </div>
      <article key={tab} className="web-body scroll">
        <div className="web-banner">
          <div>
            <h2>{site.name}</h2>
            <p>{site.description}</p>
          </div>
          <a className="primary" href={site.url} target="_blank" rel="noopener noreferrer">
            {site.repo ? t('Lihat di GitHub', 'View on GitHub') : t('Buka situs', 'Open website')}
            <ArrowUpRight aria-hidden="true" />
          </a>
        </div>
        <img src={site.image} alt={site.name} decoding="async" />
      </article>
    </div>
  );
}
