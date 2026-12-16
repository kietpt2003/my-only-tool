const statusColors: Record<string, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  open: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  'in progress': 'bg-amber-50 text-amber-800 border-amber-200',
  resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  feedback: 'bg-violet-50 text-violet-700 border-violet-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-300',
  reopened: 'bg-orange-50 text-orange-800 border-orange-200',
  rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  'on hold': 'bg-pink-50 text-pink-700 border-pink-200',
  'in review': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  testing: 'bg-lime-50 text-lime-800 border-lime-200'
};
const normalize = (name?: string) => name?.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ') || '';
export const isClosedIssue = (name?: string) => normalize(name) === 'closed';
const trackerColors: Record<string, string> = {
  bug: 'bg-red-50 text-red-700 border-red-200',
  'user story': 'bg-violet-50 text-violet-700 border-violet-200',
  task: 'bg-blue-50 text-blue-700 border-blue-200',
  'sub task': 'bg-teal-50 text-teal-700 border-teal-200',
  support: 'bg-amber-50 text-amber-800 border-amber-200',
  feature: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  epic: 'bg-pink-50 text-pink-700 border-pink-200',
  improvement: 'bg-orange-50 text-orange-800 border-orange-200',
  'change request': 'bg-lime-50 text-lime-800 border-lime-200'
};
const customTrackerColors = [
  'bg-indigo-50 text-indigo-700 border-indigo-200',
  'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  'bg-emerald-50 text-emerald-700 border-emerald-200',
  'bg-sky-50 text-sky-700 border-sky-200',
  'bg-yellow-50 text-yellow-800 border-yellow-200',
  'bg-purple-50 text-purple-700 border-purple-200'
];
const customTrackers = new Map<string, string>();
export const trackerTagClass = (name?: string) => {
  const key = normalize(name);
  if (!key) return 'bg-slate-50 text-slate-600 border-slate-200';
  if (Object.prototype.hasOwnProperty.call(trackerColors, key)) return trackerColors[key];
  if (!customTrackers.has(key)) customTrackers.set(key, customTrackerColors[customTrackers.size % customTrackerColors.length]);
  return customTrackers.get(key)!;
};
export const statusTagClass = (name?: string) => {
  const key = normalize(name);
  if (!key) return 'bg-slate-50 text-slate-500 border-slate-200';
  if (Object.prototype.hasOwnProperty.call(statusColors, key)) return statusColors[key];
  // Keep custom statuses stable across views without depending on server IDs.
  const colors = Object.values(statusColors);
  let hash = 0;
  for (const character of key) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return colors[hash % colors.length];
};
