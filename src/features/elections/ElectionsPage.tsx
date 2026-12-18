import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Vote } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { DataTable } from '../../components/ui/DataTable';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { PersonPicker } from '../../components/ui/Pickers';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/format';
import { GROUP_LABEL, STATUS, UNIT_LABEL, useElections, type ElectionRow } from './api';

export function ElectionsPage() {
  const { societyId, can } = useAccess();
  const navigate = useNavigate();
  const list = useElections(societyId);
  const [creating, setCreating] = useState(false);
  return (
    <>
      <PageHeader
        title="Elections & polls"
        description="Secret ballots: the society can see who has voted, never how."
        actions={can('elections.create') && <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>New election or poll</Button>}
      />
      <Panel>
        <DataTable<ElectionRow>
          caption="Elections"
          rows={list.data}
          rowKey={(e) => e.id}
          loading={list.isPending}
          error={list.error}
          onRetry={() => void list.refetch()}
          onRowClick={(e) => navigate(e.id)}
          empty={{ icon: Vote, title: 'No elections yet' }}
          columns={[
            { key: 't', header: 'Election', cell: (e) => <div><p className="font-medium">{e.title}</p><p className="text-sm text-muted">{UNIT_LABEL[e.votingUnit]}, {GROUP_LABEL[e.eligibleGroup].toLowerCase()}</p></div> },
            { key: 'when', header: 'Voting', wide: true, cell: (e) => <span className="text-sm">{formatDateTime(e.startsAt)} to {formatDateTime(e.endsAt)}</span> },
            { key: 'turnout', header: 'Turnout', wide: true, className: 'tabular text-sm', cell: (e) => (e.voterUnits ? `${e.votesCast} of ${e.voterUnits}` : '—') },
            {
              key: 'you',
              header: 'You',
              cell: (e) =>
                e.status === 'ACTIVE' && e.amEligible ? (
                  e.myUnitsVoted > 0 ? <Badge tone="good">Voted</Badge> : <Badge tone="warn">Your vote is open</Badge>
                ) : (
                  <span className="text-sm text-muted">{e.amEligible ? 'Eligible' : '—'}</span>
                ),
            },
            { key: 's', header: 'Status', cell: (e) => <Badge tone={STATUS[e.status].tone}>{STATUS[e.status].label}</Badge> },
          ]}
        />
      </Panel>
      {creating && <CreateElectionDialog onClose={() => setCreating(false)} onCreated={(id) => navigate(id)} />}
    </>
  );
}

const local = (offsetHours: number) => {
  const d = new Date(Date.now() + offsetHours * 3600_000);
  d.setMinutes(0, 0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function CreateElectionDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const positions = useQuery({
    queryKey: ['committee-positions', societyId],
    queryFn: async () => {
      const cs = (await api.get<{ id: string; name: string }[]>(`/societies/${societyId}/committees`)).data;
      const details = await Promise.all(cs.map(async (c) => (await api.get<{ name: string; positions: { id: string; title: string }[] }>(`/societies/${societyId}/committees/${c.id}`)).data));
      return details.flatMap((d) => d.positions.map((p) => ({ id: p.id, label: `${d.name}: ${p.title}` })));
    },
    enabled: can('committees.view'),
  });
  const [v, setV] = useState({
    title: '', description: '', kind: 'GENERAL_POLL' as 'COMMITTEE' | 'GENERAL_POLL' | 'SURVEY', votingUnit: 'FLAT' as 'FLAT' | 'PERSON',
    eligibleGroup: 'OWNERS' as 'OWNERS' | 'RESIDENTS' | 'ALL_MEMBERS', isSecret: true, maxChoices: 1, startsAt: local(24), endsAt: local(24 * 8),
    resultsPublishAt: '', positionId: '', rulesText: '',
  });
  const [candidates, setCandidates] = useState<{ displayName: string; userId: string }[]>([{ displayName: '', userId: '' }, { displayName: '', userId: '' }]);
  const create = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ id: string }>(`/societies/${societyId}/elections`, {
          ...v, description: v.description || undefined, rulesText: v.rulesText || undefined, positionId: v.positionId || undefined,
          startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(),
          resultsPublishAt: v.resultsPublishAt ? new Date(v.resultsPublishAt).toISOString() : undefined,
          candidates: candidates.filter((c) => c.displayName.trim()).map((c) => ({ displayName: c.displayName.trim(), userId: c.userId || undefined })),
        })
      ).data,
    onSuccess: (e) => {
      toast.success('Saved as a draft. Check it, then schedule it.');
      void qc.invalidateQueries({ queryKey: ['elections', societyId] });
      onCreated(e.id);
    },
  });
  const personVote = v.kind === 'COMMITTEE';
  return (
    <Dialog open onClose={onClose} title="New election or poll" width="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={v.title.trim().length < 3}>Save draft</Button></>}
    >
      <div className="flex flex-col gap-4">
        {create.isError && <p role="alert" className="rounded-[var(--radius-control)] bg-bad-soft px-3 py-2.5 text-sm text-bad">{errorMessage(create.error)}</p>}
        <Field label="Question or title">{(p) => <Input {...p} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} autoFocus maxLength={150} />}</Field>
        <Field label="Details" optional>{(p) => <Textarea {...p} rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} />}</Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Type">{(p) => <Select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as typeof v.kind })}><option value="GENERAL_POLL">Poll</option><option value="COMMITTEE">Committee election</option><option value="SURVEY">Survey</option></Select>}</Field>
          <Field label="Votes">{(p) => <Select {...p} value={v.votingUnit} onChange={(e) => setV({ ...v, votingUnit: e.target.value as typeof v.votingUnit, eligibleGroup: e.target.value === 'FLAT' && v.eligibleGroup === 'ALL_MEMBERS' ? 'OWNERS' : v.eligibleGroup })}><option value="FLAT">One per flat</option><option value="PERSON">One per person</option></Select>}</Field>
          <Field label="Who can vote">{(p) => <Select {...p} value={v.eligibleGroup} onChange={(e) => setV({ ...v, eligibleGroup: e.target.value as typeof v.eligibleGroup })}><option value="OWNERS">Owners</option><option value="RESIDENTS">Residents</option>{v.votingUnit === 'PERSON' && <option value="ALL_MEMBERS">All members</option>}</Select>}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Voting opens">{(p) => <Input {...p} type="datetime-local" value={v.startsAt} onChange={(e) => setV({ ...v, startsAt: e.target.value })} />}</Field>
          <Field label="Voting closes">{(p) => <Input {...p} type="datetime-local" value={v.endsAt} onChange={(e) => setV({ ...v, endsAt: e.target.value })} />}</Field>
          <Field label="Release results at" optional>{(p) => <Input {...p} type="datetime-local" value={v.resultsPublishAt} onChange={(e) => setV({ ...v, resultsPublishAt: e.target.value })} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Choices per voter">{(p) => <Input {...p} type="number" min={1} max={20} value={v.maxChoices} onChange={(e) => setV({ ...v, maxChoices: Number(e.target.value) || 1 })} />}</Field>
          <label className="flex items-center gap-2 self-end pb-2.5 text-sm sm:col-span-2">
            <input type="checkbox" checked={v.isSecret} onChange={(e) => setV({ ...v, isSecret: e.target.checked })} className="size-4 accent-[var(--color-action)]" />
            Secret ballot (recommended)
          </label>
        </div>
        {personVote && positions.data && (
          <Field label="Committee position it fills" optional hint="Winners can then be appointed in one step.">
            {(p) => <Select {...p} value={v.positionId} onChange={(e) => setV({ ...v, positionId: e.target.value })}><option value="">None</option>{positions.data.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</Select>}
          </Field>
        )}
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-medium">{personVote ? 'Candidates' : 'Options'}</legend>
          {candidates.map((c, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line p-3">
              {personVote ? (
                <PersonPicker label={`Candidate ${i + 1}`} userId={c.userId} name={c.displayName} onChange={(x) => setCandidates(candidates.map((y, j) => (j === i ? { userId: x.userId, displayName: x.name } : y)))} />
              ) : (
                <Input aria-label={`Option ${i + 1}`} placeholder={`Option ${i + 1}`} value={c.displayName} onChange={(e) => setCandidates(candidates.map((y, j) => (j === i ? { ...y, displayName: e.target.value } : y)))} />
              )}
              {candidates.length > 1 && (
                <button type="button" className="inline-flex items-center gap-1 self-start text-sm text-muted hover:text-bad" onClick={() => setCandidates(candidates.filter((_, j) => j !== i))}>
                  <Trash2 className="size-3.5" /> Remove
                </button>
              )}
            </div>
          ))}
          <Button variant="ghost" size="sm" className="self-start" icon={<Plus className="size-4" />} onClick={() => setCandidates([...candidates, { displayName: '', userId: '' }])}>
            Add {personVote ? 'candidate' : 'option'}
          </Button>
        </fieldset>
        <Field label="Rules" optional hint="Follow your society’s bylaws; SocietyHub records votes but does not make an election legally valid.">
          {(p) => <Textarea {...p} rows={2} value={v.rulesText} onChange={(e) => setV({ ...v, rulesText: e.target.value })} />}
        </Field>
      </div>
    </Dialog>
  );
}
