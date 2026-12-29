import { ArrowUpRight, MapPin } from 'lucide-react';
import { useItem } from './parts.jsx';
import { t, usePortfolio } from './session.js';

export function Maps() {
  const { projects, open } = usePortfolio();
  const places = { Samarinda: [117.15, -0.5], Berau: [117.5, 2.16], Malang: [112.63, -7.98] };
  const entries = projects.filter((p) => Object.hasOwn(places, p.place ?? ''));
  const [chosen, choose] = useItem('maps', projects);
  // The first project has no mapped place when nothing was chosen yet.
  const current = entries.find((p) => p.index === chosen) ?? entries[0];
  const index = current?.index;
  return (
    <div className="places split">
      <div className="side scroll">
        <h3>{t('Lokasi proyek', 'Project locations')}</h3>
        {entries.map((p) => (
          <button
            type="button"
            key={p.index}
            aria-pressed={index === p.index}
            onClick={() => choose(p.index)}
          >
            <MapPin aria-hidden="true" />
            <span>
              {p.place}
              <small>{p.name}</small>
            </span>
          </button>
        ))}
        <button type="button" className="jump" onClick={() => open('finder', index)}>
          {t('Buka di Finder', 'Open in Finder')}
          <ArrowUpRight aria-hidden="true" />
        </button>
      </div>
      <div className="map-art">
        <div className="atlas">
          {/* The drawing spans longitude 103 to 123 (left to right) and latitude 7 to -11. */}
          <img src="media/indonesia.svg" alt="" decoding="async" />
          {entries.map((p, i) => {
            const [lon, lat] = places[p.place];
            return (
              <button
                type="button"
                key={p.name + '-' + i}
                style={{ left: ((lon - 103) / 20) * 100 + '%', top: ((7 - lat) / 18) * 100 + '%' }}
                aria-pressed={index === p.index}
                onClick={() => choose(p.index)}
              >
                <span />
                {p.place}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
