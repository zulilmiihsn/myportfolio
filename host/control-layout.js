// Writes the projected scene positions onto the DOM controls.
const controlStyles = new WeakMap();
export function setControlStyle(element, name, value) {
  let previous = controlStyles.get(element);
  if (!previous) {
    previous = new Map();
    controlStyles.set(element, previous);
  }
  if (previous.get(name) === value) return;
  previous.set(name, value);
  element.style.setProperty(name, value);
}

export function layoutControls(
  { lamp: light, x, y, size, dx, dy, stage: view, bounds, zooming },
  host
) {
  const { viewer, globe, lamp, pans, viewport } = host;
  const { covered, scrolled } = host.scroll;
  host.monitor.project({ view, bounds, zooming, scrolled, covered });
  viewer.project(bounds);
  // Use the projected lamp and the card's position on the monitor. The
  // close-up brings the card towards the center of the stereo field.
  const stereo = (x) => Math.max(-0.8, Math.min(0.8, (2 * x) / viewport.width - 1));
  pans.lampOn = pans.lampOff = light.visible ? stereo(light.x) : 0.65;
  pans.card = stereo(bounds.left + (bounds.right - bounds.left) * 0.0365);
  const hideExpand = zooming || view === 0 || bounds.cornerY < 0 || bounds.cornerX > innerWidth;
  if (viewer.expand.hidden !== hideExpand) viewer.expand.hidden = hideExpand;
  if (zooming) return;
  if (!hideExpand) {
    const width = bounds.cornerX - bounds.left;
    const barH = (width * 43) / 1600;
    const traySlot = (width * 78) / 1600;
    setControlStyle(viewer.expand, 'left', Math.round(bounds.cornerX - traySlot) + 'px');
    setControlStyle(
      viewer.expand,
      'top',
      Math.round(width < 460 ? bounds.cornerY - 22 : bounds.cornerY + barH / 2) + 'px'
    );
    setControlStyle(
      viewer.expand,
      '--face',
      Math.round(Math.min(18, Math.max(12, (width * 25) / 1600))) + 'px'
    );
  }
  // Subpixel camera drift should not trigger full style recalculation.
  const px = (value) => Math.round(value * 2) / 2 + 'px';
  setControlStyle(lamp, '--lamp-visible', light.visible ? 'visible' : 'hidden');
  setControlStyle(lamp, '--lx', px(light.x));
  setControlStyle(lamp, '--ly', px(light.y));
  setControlStyle(lamp, '--lw', px(light.w));
  setControlStyle(lamp, '--lh', px(light.h));
  setControlStyle(globe, '--gx', px(x));
  setControlStyle(globe, '--gy', px(y));
  setControlStyle(globe, '--diameter', px(size));
  setControlStyle(globe, '--label-x', px(dx));
  setControlStyle(globe, '--label-y', px(dy));
}
