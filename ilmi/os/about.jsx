import { ArrowRight, ArrowUpRight, Images, MapPin, PenTool } from 'lucide-react';
import { frame, name, roles, sideRole, t, usePortfolio } from './session.js';

export function About() {
  const { open, photos, embedded } = usePortfolio();
  return (
    <div className="about-app scroll">
      <button
        className="portrait"
        aria-label={t('Lihat foto Ilmi', 'View Ilmi’s photos')}
        onClick={() => open('photos', 1)}
      >
        <img src={photos[1].image} alt={name} />
        <Images aria-hidden="true" />
      </button>
      <div className="bio">
        <p className="location">
          <MapPin size={14} /> Samarinda, Indonesia
        </p>
        <h1>{name}</h1>
        <h2>
          {roles[0]} &amp; <br />
          {roles[1]}
        </h2>
        <button className="side-role" onClick={() => open('design', 0)}>
          <PenTool />
          {sideRole}
          <ArrowUpRight />
        </button>
        {embedded && (
          <button className="launch" onClick={() => frame.dispatchEvent(new Event('ilmi-expand'))}>
            {t('Layar penuh', 'Full screen')}
            <ArrowUpRight />
          </button>
        )}
        <p>
          {t(
            'Saya bekerja langsung dengan pengguna, dari memahami alur kerja sampai menerapkan produk. Di usaha jus keluarga, saya membuat ZatiarasPOS untuk mencatat transaksi dan pengeluaran.',
            'I work directly with users, from understanding their workflow to deploying the product. At my family’s juice shop, I built ZatiarasPOS to track sales and expenses.'
          )}
        </p>
        <div className="row">
          <button className="primary" onClick={() => open('finder')}>
            {t('Lihat proyek', 'View projects')}
            <ArrowRight />
          </button>
          <button className="secondary" onClick={() => open('preview')}>
            {t('Buka CV', 'View CV')}
          </button>
        </div>
      </div>
    </div>
  );
}
