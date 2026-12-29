import { ArrowUpRight, ChevronLeft, ChevronRight, Folder, LockKeyhole } from 'lucide-react';
import { Toolbar, useItem } from './parts.jsx';
import { t, usePortfolio } from './session.js';

export function Safari() {
  const { sites, open } = usePortfolio();
  const [tab, setTab] = useItem('safari', sites);
  const site = sites[tab];
  return (
    <div className="web-app">
      <Toolbar>
        <button
          aria-label={t('Situs sebelumnya', 'Previous site')}
          disabled={!tab}
          onClick={() => setTab(tab - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          aria-label={t('Situs berikutnya', 'Next site')}
          disabled={tab === sites.length - 1}
          onClick={() => setTab(tab + 1)}
        >
          <ChevronRight />
        </button>
        <a className="address" href={site.url} target="_blank" rel="noopener noreferrer">
          <LockKeyhole />
          <span>{new URL(site.url).hostname}</span>
        </a>
        <button
          className="push"
          aria-label={t('Buka di Finder', 'Open in Finder')}
          onClick={() => open('finder', site.project)}
        >
          <Folder />
        </button>
      </Toolbar>
      <div className="web-tabs">
        {sites.map((s, i) => (
          <button key={s.url} aria-pressed={tab === i} onClick={() => setTab(i)}>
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
            <ArrowUpRight />
          </a>
        </div>
        <img src={site.image} alt={site.name} />
      </article>
    </div>
  );
}
