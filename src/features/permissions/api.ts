import { useQuery } from '@tanstack/react-query';
import { api } from '../../services/api';
import type { Catalogue, DataScope } from '../../services/types';

export const useCatalogue = () =>
  useQuery({ queryKey: ['permission-catalogue'], queryFn: async () => (await api.get<Catalogue>('/permissions')).data, staleTime: Infinity });

export const SCOPE_LABEL: Record<Exclude<DataScope, 'NONE'>, string> = {
  ALL: 'All records',
  ASSIGNED: 'Assigned to them',
  OWN_FLAT: 'Their flat',
  OWN: 'Their own',
};

export type Selection = Map<string, Set<DataScope>>;

export const toSelection = (grants: { key: string; scope: DataScope }[]): Selection => {
  const m: Selection = new Map();
  for (const g of grants) m.set(g.key, new Set([...(m.get(g.key) ?? []), g.scope]));
  return m;
};

export const toGrants = (sel: Selection) => [...sel].flatMap(([key, scopes]) => [...scopes].map((scope) => ({ key, scope })));

export const selectionKey = (sel: Selection) =>
  toGrants(sel)
    .map((g) => `${g.key}:${g.scope}`)
    .sort()
    .join('|');
