/** "Today", "Yesterday", "Previous 7 days", … or the month for older dates. */
export function groupOf(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = (today.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400e3;
  if (diff <= 0) return 'Today';
  if (diff <= 1) return 'Yesterday';
  if (diff <= 7) return 'Previous 7 days';
  if (diff <= 30) return 'Previous 30 days';
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/** Consecutive items (sorted newest first) grouped by `groupOf(date(item))`. */
export function groupByDate<T>(items: T[], date: (item: T) => string) {
  const groups: { label: string; items: T[] }[] = [];
  for (const item of items) {
    const label = groupOf(date(item));
    const g = groups[groups.length - 1];
    if (g?.label === label) g.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}
