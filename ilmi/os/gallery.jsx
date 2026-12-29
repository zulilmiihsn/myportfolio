import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Toolbar, useItem } from './parts.jsx';
import { t, usePortfolio } from './session.js';

export function Gallery({ id }) {
  const { [id]: items, selection } = usePortfolio();
  const [at, go] = useItem(id, items);
  const [zoom, zoomTo] = useState(false);
  const ref = useRef(null);
  const item = items[at];
  const folder = item.image ? item.parent : at;
  const inside = items.flatMap((p, i) => (p.parent === folder ? [i] : []));
  const label = (p) => p.name.replace(items[p.parent].name + ': ', '');
  useEffect(() => {
    zoomTo(false);
    // The clicked file is gone after a move. Keep the keyboard inside this window.
    if (document.activeElement === document.body) ref.current.focus({ preventScroll: true });
  }, [at]);
  // Runs a frame later, after Spotlight has restored focus to its trigger.
  useEffect(() => {
    if (selection.id !== id) return;
    const raf = requestAnimationFrame(() => ref.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [selection, id]);
  function step(by) {
    if (!inside.length) return;
    go(inside[(inside.indexOf(at) + by + inside.length) % inside.length]);
  }
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={'gallery split ' + id + '-app'}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        if (!item.image || !by) return;
        e.preventDefault();
        e.stopPropagation();
        step(by);
      }}
    >
      <Toolbar>
        {at > 0 && (
          <button
            type="button"
            aria-label={items[item.parent].name}
            onClick={() => go(item.parent)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
        )}
        <h2>{at ? label(item) : item.name}</h2>
        {item.image && (
          <>
            <button
              type="button"
              className="push"
              aria-label={t('Sebelumnya', 'Previous')}
              onClick={() => step(-1)}
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <span>
              {inside.indexOf(at) + 1} / {inside.length}
            </span>
            <button type="button" aria-label={t('Berikutnya', 'Next')} onClick={() => step(1)}>
              <ChevronRight aria-hidden="true" />
            </button>
          </>
        )}
        {at > 0 && !item.image && (
          <span className="push">
            {inside.length} {t('karya', 'works')}
          </span>
        )}
      </Toolbar>
      {id === 'design' && (
        <div className="side scroll">
          <h3>{items[0].name}</h3>
          {items.map(
            (p, i) =>
              p.logo && (
                <button type="button" key={i} aria-pressed={folder === i} onClick={() => go(i)}>
                  <span className="folder" style={{ '--brand': p.color }} />
                  {p.name}
                </button>
              )
          )}
        </div>
      )}
      {item.image ? (
        <button
          type="button"
          className={'photo scroll ' + (zoom ? 'large' : '')}
          aria-label={t('Perbesar atau perkecil', 'Zoom in or out')}
          aria-pressed={zoom}
          onClick={() => zoomTo(!zoom)}
        >
          <img src={item.image} alt={item.alt} decoding="async" />
        </button>
      ) : (
        <div className="files scroll" key={at}>
          {inside.map((i) => (
            <button type="button" key={i} onClick={() => go(i)}>
              {items[i].image ? (
                <img src={items[i].image} alt="" loading="lazy" decoding="async" />
              ) : (
                <span className="folder" style={{ '--brand': items[i].color }}>
                  <img src={items[i].logo} alt="" loading="lazy" decoding="async" />
                </span>
              )}
              <span>{label(items[i])}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
