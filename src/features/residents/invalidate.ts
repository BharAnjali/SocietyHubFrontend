import type { QueryClient } from '@tanstack/react-query';

/** Everything that shows residents or occupancy must refetch after a change. */
export function invalidateResidents(qc: QueryClient, societyId: string, flatId?: string) {
  void qc.invalidateQueries({ queryKey: ['residents', societyId] });
  void qc.invalidateQueries({ queryKey: ['property-summary', societyId] });
  if (flatId) void qc.invalidateQueries({ queryKey: ['flat', societyId, flatId] });
  void qc.invalidateQueries({ queryKey: ['flats', societyId] });
}
