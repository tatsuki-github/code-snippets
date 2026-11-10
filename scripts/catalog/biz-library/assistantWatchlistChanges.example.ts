import { updateAssistantWatchlist } from './assistantWatchlistChanges';

export function run(s: { state: Parameters<typeof updateAssistantWatchlist>[0]; observations: Parameters<typeof updateAssistantWatchlist>[1]; limit: number }) {
  return updateAssistantWatchlist(s.state, s.observations, s.limit);
}
