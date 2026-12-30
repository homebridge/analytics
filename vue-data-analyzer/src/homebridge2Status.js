// Plugins that moved to a new package name are 'Moved' rather than 'Not ready':
// the old package gets no more releases, and the new one has its own row
export function getHomebridge2Status(plugin) {
  const hbEngines = plugin?.engines?.homebridge?.split('||').map((x) => x.trim()) || [];
  if (hbEngines.some((x) => (x.startsWith('^2') || x.startsWith('>=2')))) return 'Supported';
  return plugin?.movedTo ? 'Moved' : 'Not ready';
}
