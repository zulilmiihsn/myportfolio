import { Download } from 'lucide-react';
import { Toolbar } from './parts.jsx';
import { language, name, role, sideRole, t, usePortfolio } from './session.js';

export function Resume() {
  const { contacts, projects } = usePortfolio();
  return (
    <div className="resume">
      <Toolbar>
        <strong>CV.pdf</strong>
        <a
          className="design-download push"
          href="../assets/portofolio-desain.pdf"
          download="Zul Ilmi Ihsan - Portofolio Desain 2026.pdf"
        >
          <Download aria-hidden="true" />
          {t('Portofolio desain', 'Design portfolio')}
        </a>
        <a
          className="download"
          download
          href={'Zul-Ilmi-Ihsan-' + (language() ? 'EN' : 'ID') + '.pdf'}
        >
          <Download aria-hidden="true" />
          {t('Unduh CV', 'Download CV')}
        </a>
      </Toolbar>
      <div className="scroll">
        <div className="paper">
          <h1>{name}</h1>
          <h2>{role}</h2>
          <p>
            {t('Pekerjaan sampingan', 'Side work')} · {sideRole}
          </p>
          <p>Samarinda, Indonesia · {contacts[0].label}</p>
          <p>
            {contacts[1].label} · {contacts[2].label}
          </p>
          <h3>{t('Pendidikan', 'Education')}</h3>
          <p>
            {t('S1 Teknik Komputer, semester akhir', 'BSc in Computer Engineering, final semester')}{' '}
            · Universitas Brawijaya
          </p>
          <h3>{t('Pengalaman dan proyek', 'Experience and projects')}</h3>
          {projects
            .filter((p) => p.folder !== 'personal')
            .map((p) => (
              <section key={p.name}>
                <h4>
                  {p.name} · {p.year}
                </h4>
                <p>{p.description}</p>
                <p className="tech">{p.stack}</p>
              </section>
            ))}
        </div>
      </div>
    </div>
  );
}
