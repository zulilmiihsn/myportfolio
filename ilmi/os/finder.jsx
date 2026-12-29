import { ArrowUpRight, FileText } from 'lucide-react';
import { Icon, Toolbar } from './parts.jsx';
import { frame, t, title, usePortfolio } from './session.js';

export function Finder() {
  const { projects, open, index, setIndex, design, sites, embedded } = usePortfolio();
  // A stale index from the desk must not crash the window.
  const entry = projects[index] ?? projects[0];
  const groups = [
    ['production', t('Dipakai di lapangan', 'In production')],
    ['lab', t('Eksperimen', 'Experiments')],
    ['personal', t('Proyek pribadi', 'Personal projects')]
  ];
  const album = design.findIndex((p) => p.name === entry.album);
  const site = sites.findIndex((p) => p.project === entry.index);
  return (
    <div className="finder-app">
      <Toolbar>
        <strong>
          {groups.find(([key]) => key === entry.folder)?.[1] ?? t('Proyek', 'Projects')}
        </strong>
      </Toolbar>
      <div className="side scroll">
        {groups.map(([key, label]) => (
          <section key={key}>
            <h3>{label}</h3>
            {projects
              .filter((p) => p.folder === key)
              .map((p) => (
                <button
                  type="button"
                  className="file"
                  key={p.index}
                  data-entry={p.index}
                  aria-pressed={p.index === entry.index}
                  onClick={() => setIndex(p.index)}
                >
                  <FileText aria-hidden="true" />
                  <span>{p.name}</span>
                </button>
              ))}
          </section>
        ))}
      </div>
      <select
        className="file-picker"
        aria-label={t('Pilih proyek', 'Select project')}
        value={entry.index}
        onChange={(e) => setIndex(Number(e.target.value))}
      >
        {groups.map(([key, label]) => (
          <optgroup key={key} label={label}>
            {projects
              .filter((p) => p.folder === key)
              .map((p) => (
                <option key={p.index} value={p.index}>
                  {p.name}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      <article className="project scroll" key={entry.index}>
        <div className="project-art">
          <img src={entry.image} alt={entry.name} decoding="async" />
        </div>
        <div className="project-copy">
          <small>
            {entry.kind} · {entry.year}
          </small>
          <h2>{entry.name}</h2>
          <p>{entry.description}</p>
          {!embedded && entry.story.map((line) => <p key={line}>{line}</p>)}
          <p className="tech">{entry.stack}</p>
          <div className="file-links">
            {site >= 0 && (
              <button type="button" onClick={() => open('safari', site)}>
                <Icon id="safari" />
                {entry.repo ? t('Kode sumber', 'Source code') : t('Situs', 'Website')}
              </button>
            )}
            {album >= 0 && (
              <button type="button" onClick={() => open('design', album)}>
                <Icon id="design" />
                {t('Desain', 'Design')}
              </button>
            )}
            {entry.place && !embedded && (
              <button type="button" onClick={() => open('maps', entry.index)}>
                <Icon id="maps" />
                {entry.place}
              </button>
            )}
            {site < 0 && entry.folder !== 'personal' && (
              <button
                type="button"
                onClick={() => open(entry.folder === 'lab' ? 'terminal' : 'notes')}
              >
                <Icon id={entry.folder === 'lab' ? 'terminal' : 'notes'} />
                {entry.folder === 'lab' ? 'Terminal' : title('notes')}
              </button>
            )}
            {embedded && (
              <button type="button" onClick={() => frame.dispatchEvent(new Event('ilmi-expand'))}>
                {t('Detail', 'Details')}
                <ArrowUpRight aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
