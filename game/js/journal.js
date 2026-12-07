export function recordDiscovery(state, entry) {
  const row = {
    id: entry.id || 'note-' + state.log.length,
    name: entry.name,
    result: entry.result || '',
    at: state.timeLeft,
    kind: entry.kind || 'find',
  };
  state.log.push(row);
  if (state.log.length > 24) state.log.shift();
  return row;
}
export function lastEntries(state, n = 2) {
  return state.log.slice(-n);
}
export function hasDiscovery(state, id) {
  return state.log.some((e) => e.id === id);
}
