// Below this width the table shows only a name and a description, so each plugin is a block there.
// style.css has the same width.
export const NARROW_SCREEN = '(max-width: 899.98px)';

// The list has thousands of plugins. Only this many blocks are drawn at first, and again each time the end comes near.
export const BLOCKS_PER_STEP = 40;

export function nextBlockLimit(limit, total) {
  return Math.min(limit + BLOCKS_PER_STEP, Math.max(total, BLOCKS_PER_STEP));
}
