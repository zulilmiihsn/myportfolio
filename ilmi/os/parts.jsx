import { FileText } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { apps, frame, usePortfolio } from './session.js';

export function Icon({ id }) {
  const file = apps[id][2];
  return file ? (
    <img draggable="false" alt="" className={'symbol ' + id} src={file} />
  ) : (
    <span className="symbol cv">
      <FileText size="65%" />
    </span>
  );
}

// On the desktop the controls sit in the window's title bar. A phone shows them above the app.
export function Toolbar({ children }) {
  const ref = useRef(null);
  const [header, setHeader] = useState();
  useLayoutEffect(
    () => setHeader(ref.current.closest('.fixed')?.querySelector('.window-header') ?? null),
    []
  );
  // A press on a control must not start dragging or zooming the window.
  const hold = (e) => e.target.closest('button,a') && e.stopPropagation();
  const bar = (
    <div className="toolbar" onMouseDown={hold} onDoubleClick={hold}>
      {children}
    </div>
  );
  return (
    <>
      <span ref={ref} hidden />
      {header ? createPortal(bar, header) : header === null && bar}
    </>
  );
}

// Carry the open tab, location or photograph from the desk into the full-screen window.
export function useItem(app, items) {
  const { selection } = usePortfolio();
  const [index, set] = useState(() => {
    const initial = Number(frame.dataset[app]);
    return items[initial] ? initial : 0;
  });
  useEffect(() => {
    if (selection.id === app && items[selection.index]) set(selection.index);
  }, [selection, app, items]);
  useEffect(() => {
    frame.dataset[app] = String(index);
  }, [app, index]);
  return [index, set];
}
