import { ArrowUpRight, MapPin } from 'lucide-react';
import { useItem } from './parts.jsx';
import { t, usePortfolio } from './session.js';

export function Maps() {
  const { projects, open } = usePortfolio();
  const places = { Samarinda: [117.15, -0.5], Berau: [117.5, 2.16], Malang: [112.63, -7.98] };
  const entries = projects.filter((p) => p.place);
  const [index, choose] = useItem('maps', projects);
  const current = projects[index];
  return (
    <div className="places split">
      <div className="side scroll">
        <h3>{t('Lokasi proyek', 'Project locations')}</h3>
        {entries.map((p) => (
          <button key={p.index} aria-pressed={index === p.index} onClick={() => choose(p.index)}>
            <MapPin />
            <span>
              {p.place}
              <small>{p.name}</small>
            </span>
          </button>
        ))}
        <button className="jump" onClick={() => open('finder', current.index)}>
          {t('Buka di Finder', 'Open in Finder')}
          <ArrowUpRight />
        </button>
      </div>
      <div className="map-art">
        <div className="atlas">
          <img src="media/indonesia.svg" alt="" />
          {entries.map((p) => {
            const [lon, lat] = places[p.place];
            return (
              <button
                key={p.place}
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
