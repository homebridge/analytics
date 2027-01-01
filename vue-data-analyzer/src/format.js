export function formatNumber(value) {
  return Number.isFinite(value) ? value.toLocaleString() : 'N/A';
}
