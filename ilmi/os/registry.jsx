import { About } from './about.jsx';
import { Contacts, Mail } from './contact.jsx';
import { Finder } from './finder.jsx';
import { Gallery } from './gallery.jsx';
import { Maps } from './maps.jsx';
import { Notes } from './notes.jsx';
import { Resume } from './resume.jsx';
import { Safari } from './safari.jsx';
import { Settings } from './settings.jsx';
import { Terminal } from './terminal.jsx';

function Photos() {
  return <Gallery id="photos" />;
}

function Design() {
  return <Gallery id="design" />;
}

export const registry = {
  about: About,
  finder: Finder,
  safari: Safari,
  contacts: Contacts,
  maps: Maps,
  photos: Photos,
  design: Design,
  mail: Mail,
  settings: Settings,
  preview: Resume,
  notes: Notes,
  terminal: Terminal
};

export function getAppComponent(id) {
  return registry[id];
}
