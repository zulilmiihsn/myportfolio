import { ArrowUpRight, Check, Copy, Download, Mail as MailIcon, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Toolbar } from './parts.jsx';
import { name, PORTRAIT, t, usePortfolio } from './session.js';

export function Mail() {
  const { contacts, open } = usePortfolio();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const mailto =
    contacts[0].href +
    '?subject=' +
    encodeURIComponent(subject.trim()) +
    '&body=' +
    encodeURIComponent(body.trim());
  return (
    <article className="compose scroll">
      <Toolbar>
        <strong>{t('Pesan baru', 'New message')}</strong>
        <a href={mailto} className="push">
          <Send aria-hidden="true" />
          {t('Lanjut di aplikasi email', 'Continue in email app')}
        </a>
      </Toolbar>
      <div className="to">
        {t('Kepada', 'To')}
        <button type="button" onClick={() => open('contacts')}>
          {contacts[0].label}
        </button>
      </div>
      <label>
        {t('Subjek', 'Subject')}
        <input maxLength={140} value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <textarea
        aria-label={t('Pesan', 'Message')}
        placeholder={t('Halo Ilmi,', 'Hi Ilmi,')}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={1600}
      />
    </article>
  );
}

export function Contacts() {
  const { contacts, open } = usePortfolio();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(contacts[0].label);
      setCopied(true);
      setManual(false);
    } catch {
      setManual(true);
    }
  }
  return (
    <article className="card scroll">
      <img src={PORTRAIT} alt="" decoding="async" />
      <h2>{name}</h2>
      <p>
        {t(
          'Saya terbuka untuk kerja jarak jauh atau di kantor di Samarinda.',
          'I’m open to remote work or an on-site role in Samarinda.'
        )}
      </p>
      <div className="card-actions">
        <button type="button" onClick={() => open('mail')}>
          <MailIcon aria-hidden="true" />
          {t('Tulis email', 'Write email')}
        </button>
        <button type="button" onClick={copy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          <span aria-live="polite">
            {copied ? t('Tersalin', 'Copied') : t('Salin email', 'Copy email')}
          </span>
        </button>
        <a href="../assets/zul-ilmi-ihsan.vcf" download="Zul Ilmi Ihsan.vcf">
          <Download aria-hidden="true" />
          {t('Simpan kontak', 'Save contact')}
        </a>
      </div>
      <div className="group">
        {contacts.map((c, i) => (
          <a key={i} href={c.href} target={i ? '_blank' : undefined} rel="noopener noreferrer">
            <small>{['Email', 'LinkedIn', 'GitHub'][i]}</small>
            {c.label}
            <ArrowUpRight aria-hidden="true" />
          </a>
        ))}
      </div>
      {manual && (
        <input
          aria-label="Email"
          readOnly
          autoFocus
          onFocus={(e) => e.target.select()}
          value={contacts[0].label}
        />
      )}
    </article>
  );
}
