/**
 * Moves the item at `from` to `to` and returns the sortOrder patches needed: each item gets its new
 * index, and only items whose stored sortOrder differs are returned.
 */
export function reorderPatches(items: { id: string; sortOrder: number }[], from: number, to: number) {
  if (to < 0 || to >= items.length || from === to) return [];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next.flatMap((item, index) => (item.sortOrder === index ? [] : [{ id: item.id, sortOrder: index }]));
}
