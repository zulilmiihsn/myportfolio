import { useEffect, useRef, useState } from 'react';
import { Toolbar } from './parts.jsx';
import { ids, name, role, sideRole, t, usePortfolio } from './session.js';

export function Terminal() {
  const { projects, contacts, open } = usePortfolio();
  const [lines, write] = useState([]);
  const end = useRef(null);
  const nextId = useRef(0);
  const commands = {
    help: 'whoami   skills   projects   lab   experience   contact   open [app]   clear',
    whoami:
      name +
      ' · Samarinda\n' +
      role +
      '\n' +
      t('Pekerjaan sampingan', 'Side work') +
      ' · ' +
      sideRole,
    skills: [...new Set(projects.flatMap((p) => p.stack.split(', ')))].join('  /  '),
    projects: projects.map((p) => p.year + '   ' + p.name).join('\n'),
    lab: projects
      .filter((p) => p.folder === 'lab')
      .map((p) => p.name + ' · ' + p.stack + '\n' + p.description)
      .join('\n\n'),
    experience: projects
      .filter((p) => p.folder !== 'personal')
      .map((p) => p.year + '   ' + p.name + '\n       ' + p.description)
      .join('\n'),
    contact: contacts.map((c) => c.label).join('\n')
  };
  useEffect(() => {
    end.current.scrollIntoView({ block: 'nearest' });
  }, [lines]);
  function run(val) {
    const cmd = val.trim().toLowerCase();
    if (!cmd) return;
    if (cmd === 'clear') {
      write([]);
      return;
    }
    const [op, arg] = cmd.split(/\s+/);
    if (op === 'open' && ids.includes(arg)) {
      open(arg);
      return;
    }
    const result = Object.hasOwn(commands, cmd)
      ? commands[cmd]
      : op === 'open'
        ? ids.join('   ')
        : t('Perintah tidak dikenal. Ketik help.', 'Unknown command. Type help.');
    const id = nextId.current++;
    write((prev) => [...prev.slice(-49), { id, cmd, result }]);
  }
  return (
    <div
      className="terminal-app scroll"
      onClick={() => {
        // Focusing the input would drop the text the visitor just selected.
        if (!window.getSelection()?.toString()) end.current.focus();
      }}
    >
      <Toolbar>
        <strong>ilmi · zsh</strong>
      </Toolbar>
      <p>
        <b>ilmi@iLmi ~ %&nbsp;</b>help
      </p>
      <div className="commands">
        {['whoami', 'skills', 'projects', 'lab', 'experience', 'contact', 'clear'].map((cmd) => (
          <button type="button" key={cmd} onClick={() => run(cmd)}>
            {cmd}
          </button>
        ))}
        <span>open [app]</span>
      </div>
      {lines.map(({ id, cmd, result }) => (
        <div key={id}>
          <b>ilmi@iLmi ~ %&nbsp;</b>
          {cmd}
          <pre>{result}</pre>
        </div>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(end.current.value);
          end.current.value = '';
        }}
      >
        <b>ilmi@iLmi ~ %&nbsp;</b>
        <input
          ref={end}
          aria-label="Terminal"
          autoFocus
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
