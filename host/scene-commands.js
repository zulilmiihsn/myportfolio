// Page actions the scene can request, keyed by message type.
export function sceneCommands({
  projects,
  contacts,
  viewer,
  monitor,
  announce,
  play,
  reduce,
  saveContact
}) {
  const behavior = reduce ? 'instant' : 'smooth';
  return {
    audio: play,
    announce: (text) => {
      announce.textContent = text;
    },
    projects: () => projects.scrollIntoView({ behavior, block: 'start' }),
    contact: (index) => contacts[index]?.click(),
    saveContact,
    expand: () => viewer.open(),
    monitorTap: (point) => monitor.monitorTap(point),
    preview: (data) => viewer.preview(data),
    slide: (data) => viewer.draw(data),
    top: () => window.scrollTo({ top: 0, behavior }),
    scrollBy: (delta) => window.scrollBy(0, delta)
  };
}
