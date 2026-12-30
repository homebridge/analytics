// Same shields and words as the wiki page: https://github.com/homebridge/plugins/wiki/Certified-by-Homebridge
export const CERTIFICATION = {
  certified: { label: 'Certified', order: 3, title: 'Certified by Homebridge: the plugin meets all our requirements' },
  awaiting: { label: 'Awaiting certification', order: 2, title: 'The plugin is in the program, but something is still open' },
  'not-checked': { label: 'Not checked', order: 1, title: 'Nobody asked us to certify this plugin. This does not mean that something is wrong' },
  unknown: { label: 'No data yet', order: 0, title: 'The data for this plugin arrives with the next daily update' },
};

// Data from before the program was collected has no `certified` field: that is unknown, not "not certified"
export function getCertification(plugin) {
  if (typeof plugin?.certified !== 'boolean' || typeof plugin?.inProgram !== 'boolean') return 'unknown';
  if (plugin.certified) return 'certified';
  return plugin.inProgram ? 'awaiting' : 'not-checked';
}

// An unknown value matches neither "true" nor "false"
export function matchesBooleanFilter(value, filterValue) {
  return filterValue === '' || (typeof value === 'boolean' && String(value) === filterValue);
}
