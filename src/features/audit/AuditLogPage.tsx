import { useQuery } from '@tanstack/react-query';
import { ScrollText, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { DataTable, Pagination, SearchBox } from '../../components/ui/DataTable';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { api, type Page } from '../../services/api';
import type { AuditEntry } from '../../services/types';
import { formatDateTime } from '../../utils/format';

/** Read-only record of who changed what. Used for one society or the whole platform. */
export function AuditLogPage({ path, title, description }: { path: string; title: string; description: string }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const log = useQuery({
    queryKey: ['audit', path, page, q],
    queryFn: async () => (await api.get<Page<AuditEntry>>(path, { params: { page, limit: 25, q: q || undefined } })).data,
    placeholderData: (prev) => prev,
  });
  return (
    <>
      <PageHeader title={title} description={description} />
      <Panel>
        <div className="px-4 py-3">
          <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder="Search actions and summaries" label="Search the audit log" />
        </div>
        <DataTable
          caption={title}
          rows={log.data?.items}
          rowKey={(r) => r.id}
          loading={log.isPending}
          error={log.error}
          onRetry={() => void log.refetch()}
          empty={{ icon: ScrollText, title: q ? 'Nothing matches that search' : 'Nothing recorded yet' }}
          columns={[
            { key: 'when', header: 'When', cell: (r) => <span className="text-sm whitespace-nowrap tabular">{formatDateTime(r.createdAt)}</span> },
            {
              key: 'what',
              header: 'What happened',
              cell: (r) => (
                <div>
                  <p>{r.summary}</p>
                  <p className="text-[0.8125rem] text-faint">{r.action}</p>
                </div>
              ),
            },
            {
              key: 'who',
              header: 'By',
              wide: true,
              cell: (r) => (
                <span className="flex items-center gap-1.5 text-sm">
                  {r.actorName ?? 'System'}
                  {r.viaPlatformAuthority && (
                    <span className="inline-flex items-center gap-1 text-warn" title="Acted with platform authority">
                      <ShieldAlert className="size-3.5" aria-hidden /> platform
                    </span>
                  )}
                </span>
              ),
            },
          ]}
        />
        {log.data && <Pagination page={page} limit={25} total={log.data.total} onPage={setPage} />}
      </Panel>
    </>
  );
}
