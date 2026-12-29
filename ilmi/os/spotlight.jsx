import { Search, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useFocusTrap } from '@/utils/hooks/useFocusTrap';
import { useRestoreFocus } from '@/utils/hooks/useRestoreFocus';
import { Icon } from './parts.jsx';
import { apps, ids, name, role, sideRole, t, title, usePortfolio } from './session.js';

export function Spotlight({ dismiss }) {
  const { projects, photos, design, open } = usePortfolio();
  const [query, setQuery] = useState('');
  const [index, select] = useState(0);
  const ref = useRef(null);
  useFocusTrap(true, ref);
  useRestoreFocus(true, ref);
  const rows = [
    ...ids.map((id) => ({ id, label: title(id), tags: apps[id].slice(0, 2).join(' ') })),
    ...projects.map((p, index) => ({
      id: 'finder',
      index,
      label: p.name,
      tags: [p.description, p.stack, p.place, p.album, p.folder].join(' ')
    })),
    ...Object.entries({ photos, design }).flatMap(([id, items]) =>
      items.map((p, index) => ({ id, index, label: p.name, tags: p.alt })).slice(1)
    ),
    {
      id: 'about',
      label: name,
      tags:
        role + ' ' + sideRole + ' FDE Samarinda Brawijaya BPS pendidikan profile desainer grafis'
    },
    { id: 'contacts', label: 'GitHub · LinkedIn · Email', tags: 'kontak contact' }
  ].filter((row) =>
    (row.label + ' ' + row.tags).toLowerCase().includes(query.toLowerCase().trim())
  );
  function pick(r) {
    if (r) {
      dismiss();
      open(r.id, r.index);
    }
  }
  return (
    <div className="scrim" onClick={dismiss}>
      <div
        ref={ref}
        className="spot"
        role="dialog"
        aria-modal="true"
        aria-label="Spotlight"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            dismiss();
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            pick(rows[index]);
          }
          if (rows.length && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault();
            const i = (index + (e.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length;
            select(i);
            ref.current.querySelectorAll('.result')[i]?.scrollIntoView({ block: 'nearest' });
          }
        }}
      >
        <div className="row">
          <Search />
          <input
            autoFocus
            aria-label="Spotlight"
            placeholder={t('Cari di iLmi', 'Search iLmi')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              select(0);
            }}
          />
          <button aria-label={t('Tutup', 'Close')} onClick={dismiss}>
            <X />
          </button>
        </div>
        <div className="results scroll">
          {rows.map((r, i) => (
            <button
              key={r.id + r.label}
              className={'result ' + (index === i ? 'picked' : '')}
              onFocus={() => select(i)}
              onClick={() => pick(r)}
            >
              <Icon id={r.id} />
              {r.label}
            </button>
          ))}
          {!rows.length && <p>{t('Tidak ada hasil', 'No results')}</p>}
        </div>
      </div>
    </div>
  );
}
