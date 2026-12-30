import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import Window from '@/components/Desktop/Window';
import { useAppsStore } from '@/stores/apps';
import { MonitorBar, StatusBar } from './os/bars.jsx';
import { readPortfolio } from './os/data.js';
import { useMonitorInput } from './os/input.js';
import { Dock, PhoneApp, Shortcuts, Springboard } from './os/launcher.jsx';
import {
  apps,
  currentLanguage,
  frame,
  host,
  ids,
  isDark,
  onMonitor,
  parentDoc,
  session,
  t,
  title,
  wallpapers
} from './os/session.js';
import { Spotlight } from './os/spotlight.jsx';
import { compact, fitWindows, launch, store } from './os/windows.js';

const root = document.getElementById('os');

// Number('') is 0, so an empty attribute must not select the first project.
const savedProject = frame?.dataset.project;
const initialIndex =
  savedProject !== undefined && savedProject !== '' ? Number(savedProject) : Number.NaN;

const startInFinder =
  Number.isInteger(initialIndex) &&
  initialIndex >= 0 &&
  initialIndex < (parentDoc?.querySelectorAll('#projects details').length ?? 0);

const initialApp = ids.includes(frame?.dataset.app)
  ? frame.dataset.app
  : startInFinder
    ? 'finder'
    : 'about';

const appList = () =>
  ids.map((id) => ({
    id,
    name: title(id),
    component: id,
    defaultSize: { width: apps[id].width, height: apps[id].height }
  }));

// One failing app shows a notice instead of unmounting the whole desktop.
class AppErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="app-error" role="alert">
        <p>{t('Aplikasi ini bermasalah.', 'This app ran into a problem.')}</p>
        <button type="button" onClick={this.props.onClose}>
          {t('Tutup', 'Close')}
        </button>
      </div>
    );
  }
}

function exit() {
  host.dispatchEvent(new Event('ilmi-exit'));
}

function Shell() {
  const [embedded, setEmbedded] = useState(onMonitor);
  const [lang, setLanguage] = useState(currentLanguage);
  const [mobile, setMobile] = useState(compact);
  const [active, setActive] = useState(initialApp);
  const [index, setIndex] = useState(startInFinder ? initialIndex : 0);
  const [spot, search] = useState(false);
  const [selection, select] = useState(startInFinder ? { id: 'finder', index: initialIndex } : {});
  // The frame keeps the choice when a browser without moveBefore reloads the iframe.
  const [wallpaper, setWallpaper] = useState(() => {
    const saved = frame?.dataset.wallpaper;
    return saved && Object.hasOwn(wallpapers, saved) ? saved : 'mahakam';
  });
  const windows = store((state) => state.windows);
  const focused = windows.find((w) => w.isFocused && !w.isMinimized);
  const data = useMemo(readPortfolio, [lang]);
  const open = useCallback(
    (id, index) => {
      if (id === 'finder' && index != null) setIndex(index);
      select({ id, index });
      if (mobile) setActive(id);
      else launch(id);
    },
    [mobile]
  );
  useMonitorInput({
    embedded,
    mobile,
    app: focused?.appId,
    index,
    count: data.projects.length,
    paused: spot,
    open
  });
  useEffect(() => {
    if (frame) frame.dataset.wallpaper = wallpaper;
  }, [wallpaper]);
  useEffect(() => {
    const sync = () => {
      // CSS owns the desktop palette. Only Settings needs a new icon and label.
      document.documentElement.classList.toggle('dark', isDark());
      const next = currentLanguage();
      if (document.documentElement.lang === next) return;
      document.documentElement.lang = next;
      setLanguage(next);
      // Publish translated titles in one pass. Windows with unchanged names
      // keep their references so their memoized headers can stay mounted.
      useAppsStore.setState((state) => ({
        apps: state.apps.map((app) => {
          const name = title(app.id);
          return app.name === name ? app : { ...app, name };
        })
      }));
      store.setState((state) => ({
        windows: state.windows.map((w) => {
          const nextTitle = title(w.appId);
          return w.title === nextTitle ? w : { ...w, title: nextTitle };
        })
      }));
    };
    host.addEventListener('themechange', sync);
    host.addEventListener('portfolio-language', sync);
    return () => {
      host.removeEventListener('themechange', sync);
      host.removeEventListener('portfolio-language', sync);
    };
  }, []);
  useEffect(() => {
    function resize() {
      if (!innerWidth || !innerHeight) return;
      const desk = onMonitor();
      document.documentElement.classList.toggle('embedded', desk);
      setEmbedded(desk);
      const small = compact();
      if (small !== mobile) {
        if (small) setActive(focused?.appId ?? null);
        else if (active) launch(active);
        setMobile(small);
      }
      if (!small) fitWindows(desk !== embedded);
    }
    frame.addEventListener('ilmi-layout', resize);
    window.addEventListener('resize', resize);
    return () => {
      frame.removeEventListener('ilmi-layout', resize);
      window.removeEventListener('resize', resize);
    };
  }, [mobile, active, focused?.appId, embedded]);
  useEffect(() => {
    function key(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        search((v) => !v);
      }
      const free =
        !spot &&
        !e.defaultPrevented &&
        !(
          e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')
        );
      if (free && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const browse = new CustomEvent('ilmi-browse', {
          detail: e.key === 'ArrowRight' ? 1 : -1,
          cancelable: true
        });
        // Full screen keeps native scrolling unless the front app used the key.
        if (!frame.dispatchEvent(browse) || embedded) e.preventDefault();
        return;
      }
      if (embedded && free) {
        if (e.key === 'Escape') {
          frame.blur();
          host.focus();
          return;
        }
        if (e.key === 'PageDown' || e.key === 'PageUp') {
          e.preventDefault();
          frame.dispatchEvent(new CustomEvent('ilmi-navigate', { detail: e.key }));
          return;
        }
      }
      if (e.key === 'Escape' && !spot && !e.defaultPrevented) {
        e.preventDefault();
        if (mobile && active) setActive(null);
        else exit();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [spot, mobile, active, embedded]);
  useEffect(() => {
    if (!embedded) {
      host.dispatchEvent(new Event('ilmi-ready'));
      return;
    }
    // Keep the printed preview visible through the first window's opening animation.
    // Input can be handled as soon as React mounts, even if an image is still loading.
    frame.dispatchEvent(new Event('ilmi-ready'));
    const raf = requestAnimationFrame(() => document.documentElement.classList.add('interactive'));
    return () => cancelAnimationFrame(raf);
  }, []);
  const value = useMemo(
    () => ({
      ...data,
      lang,
      embedded,
      selection,
      index,
      setIndex,
      open,
      wallpaper,
      setWallpaper
    }),
    [data, lang, embedded, selection, index, open, wallpaper]
  );
  const hideDock = !mobile && focused?.isMaximized;
  return (
    <session.Provider value={value}>
      <div
        className={'shell ' + (mobile ? 'phone' : 'desktop')}
        style={{ backgroundImage: 'url(media/' + wallpaper + '.webp)' }}
      >
        {embedded ? (
          <MonitorBar search={() => search(true)} />
        ) : (
          <StatusBar mobile={mobile} exit={exit} search={() => search(true)} />
        )}
        {!mobile && <Shortcuts />}
        {!mobile &&
          windows.map((w) => (
            <AppErrorBoundary key={w.id} onClose={() => store.getState().closeWindow(w.id)}>
              <Window window={w} />
            </AppErrorBoundary>
          ))}
        {mobile && !active && <Springboard />}
        {mobile && active && (
          <AppErrorBoundary key={active} onClose={() => setActive(null)}>
            <PhoneApp id={active} close={() => setActive(null)} />
          </AppErrorBoundary>
        )}
        {!hideDock && !(mobile && active) && <Dock mobile={mobile} windows={windows} />}
        {spot && <Spotlight dismiss={() => search(false)} />}
      </div>
    </session.Provider>
  );
}

if (host !== window && parentDoc?.getElementById('showcase')) {
  document.documentElement.lang = currentLanguage();
  document.documentElement.classList.toggle('dark', isDark());
  useAppsStore.setState({ apps: appList() });
  if (!compact()) launch(initialApp);
  const ui = createRoot(root);
  window.addEventListener('pagehide', () => ui.unmount(), { once: true });
  ui.render(<Shell />);
} else location.replace('../');
