import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { name, t, usePortfolio } from './session.js';

export function Notes() {
  const { open, projects } = usePortfolio();
  const [at, go] = useState(0);
  const notes = [
    {
      id: 'counter',
      title: t('Mulainya dari meja kasir', 'It started at the counter'),
      text: [
        t(
          'Di usaha jus keluarga, satu gelas yang terjual perlu tercatat di kasir dan masuk ke laporan. Saya membuat ZatiarasPOS untuk menghubungkan dua pekerjaan itu. Sekarang empat cabang memakainya.',
          'At my family’s juice shops, every drink sold at the counter needs to make it into the books. I built ZatiarasPOS to connect those two tasks. Four outlets use it today.'
        ),
        t(
          'Di kantor LAN, pertanyaannya lain. Bagaimana caranya supaya staf bisa memeriksa isi surat sekali saja, lalu nama berkas, folder, dan catatan di Google Sheets ikut beres?',
          'At the LAN office, the question was different. Could staff review a letter once and have the filename, folder and Google Sheets entry taken care of?'
        )
      ],
      link: t('Buka Portal Arsip Pintar', 'Open Portal Arsip Pintar'),
      project: projects.findIndex((p) => p.name === 'Portal Arsip Pintar')
    },
    {
      id: 'ilmi',
      title: t('Tentang iLmi', 'About iLmi'),
      text: [
        t(
          'Desktop yang sedang kamu pakai juga saya buat. Di sini saya bisa menaruh kode, foto, dan cerita proyek di tempat yang akrab bagi saya, satu meja kerja.',
          'I built the desktop you’re using, too. It lets me keep my code, photos and project stories together in a familiar place, my desk.'
        )
      ],
      link: t('Lihat proyek iLmi OS', 'View the iLmi OS project'),
      project: projects.findIndex((p) => p.name === 'iLmi OS')
    }
  ];
  return (
    <div className="notes-app split">
      <div className="side scroll">
        {notes.map((note, i) => (
          <button type="button" key={note.id} aria-pressed={at === i} onClick={() => go(i)}>
            <span>
              <b>{note.title}</b>
              <small>{note.text[0]}</small>
            </span>
          </button>
        ))}
      </div>
      <div className="scroll">
        {notes.map((note, i) => (
          <article className="field-notes pane" key={note.id} data-current={at === i}>
            <small>Samarinda · {name}</small>
            <h1>{note.title}</h1>
            {note.text.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {note.project >= 0 && (
              <button type="button" onClick={() => open('finder', note.project)}>
                {note.link}
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
