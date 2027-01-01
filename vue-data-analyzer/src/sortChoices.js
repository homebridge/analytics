const TEXT = { asc: 'A to Z', desc: 'Z to A' };
const NUMBER = { asc: 'Fewest first', desc: 'Most first', first: 'desc' };
const DATE = { asc: 'Oldest first', desc: 'Newest first', first: 'desc' };

// The columns of the table, and the choices of "Sort by" on a phone. `order` has the words for both directions,
// and `first` is the direction that "Sort by" starts with, if it is not "asc"
export const COLUMNS = [
  { key: 'name', label: 'Name', order: TEXT },
  { key: 'description', label: 'Description', order: TEXT },
  { key: 'version', label: 'Version', order: { asc: '0 to 9', desc: '9 to 0' } },
  { key: 'owner', label: 'Owner', order: TEXT },
  { key: 'downloads', label: 'npm / week', title: 'npm Downloads — Last Week', order: NUMBER },
  { key: 'githubStars', label: 'Stars', title: 'GitHub Stars', order: NUMBER },
  { key: 'created', label: 'Created', order: DATE },
  { key: 'lastUpdated', label: 'Last Updated', order: DATE },
  { key: 'homebridge2Compatibility', label: 'Homebridge 2.0 Ready', order: { asc: 'Supported last', desc: 'Supported first', first: 'desc' } },
  { key: 'verified', label: 'Verified', title: 'Verified by Homebridge, now replaced by Certified by Homebridge', order: { asc: 'Verified last', desc: 'Verified first', first: 'desc' } },
  { key: 'certified', label: 'Certified', title: 'Certified by Homebridge', order: { asc: 'Certified last', desc: 'Certified first', first: 'desc' } },
  { key: 'transport', label: 'Transport', order: { asc: 'HAP first', desc: 'Matter first' } },
];

// What "Sort by" does with a choice. An empty key is the order of the data, as on a new page
export function sortFromChoice(key) {
  const column = COLUMNS.find(other => other.key === key);
  return column ? { sortKey: key, sortOrder: column.order.first || 'asc' } : { sortKey: null, sortOrder: 'asc' };
}

export function describeOrder(key, sortOrder) {
  return COLUMNS.find(column => column.key === key)?.order[sortOrder] || '';
}
