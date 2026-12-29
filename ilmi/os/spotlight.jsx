import { Search, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useFocusTrap } from '@/utils/hooks/useFocusTrap';
import { useRestoreFocus } from '@/utils/hooks/useRestoreFocus';
import { Icon } from './parts.jsx';
import { apps, ids, name, role, sideRole, t, title, usePortfolio } from './session.js';

export function Spotlight({ dismiss }) {
  const { projects, photos, design, lang, open } = usePortfolio();
  const [query, setQuery] = useState('');
  const [index, select] = useState(0);
  const ref = useRef(null);
  useFocusTrap(true, ref);
  useRestoreFocus(true, ref);
  // `lang` is a dependency because title() and t() read the language from the host page.
  const all = useMemo(
    () => [
      ...ids.map((id) => ({ id, label: title(id), tags: apps[id].id + ' ' + apps[id].en })),
      ...projects.map((p, index) => ({
        id: 'finder',
        index,
        label: p.name,
        tags: [p.description, p.stack, p.place, p.album, p.folder].join(' ')
      })),
      ...Object.entries({ photos, design }).flatMap(([id, items]) =>
        items.map((p, index) => ({ id, index, label: p.name, tags: p.alt || '' })).slice(1)
      ),
      {
        id: 'about',
        label: name,
        tags:
          role + ' ' + sideRole + ' FDE Samarinda Brawijaya BPS pendidikan profile desainer grafis'
      },
      { id: 'contacts', label: 'GitHub · LinkedIn · Email', tags: 'kontak contact' }
    ],
    [projects, photos, design, lang]
  );
  const rows = all.filter((row) =>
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
          // Enter on a button must keep its own action, such as Close.
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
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
          <Search aria-hidden="true" />
          <input
            autoFocus
            aria-label="Spotlight"
            role="combobox"
            aria-expanded={rows.length > 0}
            aria-controls="spot-results"
            aria-activedescendant={rows[index] ? 'spot-option-' + index : undefined}
            aria-autocomplete="list"
            placeholder={t('Cari di iLmi', 'Search iLmi')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              select(0);
            }}
          />
          <button type="button" aria-label={t('Tutup', 'Close')} onClick={dismiss}>
            <X aria-hidden="true" />
          </button>
        </div>
        <div id="spot-results" className="results scroll" role="listbox" aria-label="Spotlight">
          {rows.map((r, i) => (
            <button
              type="button"
              role="option"
              id={'spot-option-' + i}
              aria-selected={index === i}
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
