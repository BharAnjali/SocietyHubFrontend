import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CircleCheck, Lock, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog, Dialog } from '../../components/ui/Dialog';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { PageHeader, Panel } from '../../components/ui/Layout';
import { ErrorState, Spinner } from '../../components/ui/States';
import { useAccess } from '../../contexts/AccessContext';
import { api, errorMessage } from '../../services/api';
import { formatDateTime } from '../../utils/format';
import { GROUP_LABEL, STATUS, UNIT_LABEL, useElection, type ElectionDetail } from './api';

type Action = 'schedule' | 'cancel' | 'close' | 'publish' | 'archive';
const ACTIONS: Record<Action, { label: string; perm: string; when: string[]; message: string; tone?: 'danger' }> = {
  schedule: { label: 'Schedule', perm: 'elections.edit', when: ['DRAFT'], message: 'The voter roll is frozen now and eligible voters are notified. Candidates can still change until voting opens.' },
  cancel: { label: 'Cancel', perm: 'elections.edit', when: ['DRAFT', 'SCHEDULED'], message: 'Nobody will be able to vote. This cannot be undone.', tone: 'danger' },
  close: { label: 'Close voting now', perm: 'elections.manage_voters', when: ['ACTIVE'], message: 'Voting stops immediately and the votes are counted. Results stay hidden until published.', tone: 'danger' },
  publish: { label: 'Publish results', perm: 'elections.publish_results', when: ['CLOSED'], message: 'Voters are notified. If a release time is set, results appear only from then.' },
  archive: { label: 'Archive', perm: 'elections.manage_voters', when: ['CLOSED', 'RESULTS_PUBLISHED'], message: 'It moves out of the active list. Results stay available.' },
};

export function ElectionDetailPage() {
  const { electionId = '' } = useParams();
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const e = useElection(societyId, electionId);
  const [confirm, setConfirm] = useState<Action | null>(null);
  const [adding, setAdding] = useState(false);
  const act = useMutation({
    mutationFn: (a: Action) => api.post(`/societies/${societyId}/elections/${electionId}/${a}`),
    onSuccess: (_, a) => {
      toast.success({ schedule: 'Scheduled', cancel: 'Cancelled', close: 'Voting closed', publish: 'Results published', archive: 'Archived' }[a]);
      setConfirm(null);
      void qc.invalidateQueries({ queryKey: ['elections', societyId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
  if (e.isPending) return <Spinner />;
  if (e.isError) return <ErrorState error={e.error} onRetry={() => void e.refetch()} />;
  const x = e.data;
  const st = STATUS[x.status];
  const actions = (Object.keys(ACTIONS) as Action[]).filter((a) => ACTIONS[a].when.includes(x.status) && can(ACTIONS[a].perm));
  return (
    <>
      <Link to={`/s/${societyId}/elections`} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-ink"><ArrowLeft className="size-4" /> All elections</Link>
      <PageHeader
        title={x.title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge tone={st.tone}>{st.label}</Badge>
            {x.isSecret && <Badge icon={Lock}>Secret ballot</Badge>}
            <span>{UNIT_LABEL[x.votingUnit]}, {GROUP_LABEL[x.eligibleGroup].toLowerCase()} vote. {formatDateTime(x.startsAt)} to {formatDateTime(x.endsAt)}.</span>
          </span>
        }
        actions={actions.map((a) => <Button key={a} variant={a === 'publish' || a === 'schedule' ? 'primary' : 'secondary'} onClick={() => setConfirm(a)}>{ACTIONS[a].label}</Button>)}
      />
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-6">
          {(x.description || x.rulesText) && (
            <Panel padded>
              {x.description && <p className="whitespace-pre-line text-ink-soft">{x.description}</p>}
              {x.rulesText && <p className="mt-3 border-t border-line pt-3 text-sm text-muted whitespace-pre-line">Rules: {x.rulesText}</p>}
            </Panel>
          )}
          <BallotPanel e={x} />
          {x.resultsVisible && <ResultsPanel id={x.id} />}
        </div>
        <div className="flex flex-col gap-6">
          <Panel title={x.kind === 'COMMITTEE' ? 'Candidates' : 'Options'} actions={(x.status === 'DRAFT' || x.status === 'SCHEDULED') && can('elections.manage_candidates') && <Button size="sm" variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAdding(true)}>Add</Button>}>
            <ul className="divide-y divide-line">
              {x.candidates.map((c) => (
                <li key={c.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className={`font-medium ${c.withdrawnAt ? 'text-muted line-through' : ''}`}>{c.displayName}</p>
                    {c.manifesto && <p className="mt-0.5 line-clamp-3 text-sm text-muted">{c.manifesto}</p>}
                  </div>
                  {!c.withdrawnAt && (x.status === 'DRAFT' || x.status === 'SCHEDULED') && can('elections.manage_candidates') && (
                    <WithdrawButton electionId={x.id} candidateId={c.id} />
                  )}
                </li>
              ))}
            </ul>
          </Panel>
          {can('elections.view_participation') && x.status !== 'DRAFT' && <TurnoutPanel id={x.id} />}
          {x.positionId && x.resultsVisible && can('committees.assign_members') && <AppointPanel id={x.id} />}
        </div>
      </div>
      {confirm && (
        <ConfirmDialog open title={`${ACTIONS[confirm].label}?`} message={ACTIONS[confirm].message} confirmLabel={ACTIONS[confirm].label} tone={ACTIONS[confirm].tone === 'danger' ? 'danger' : 'primary'} loading={act.isPending} onConfirm={() => act.mutate(confirm)} onClose={() => setConfirm(null)} />
      )}
      {adding && <AddCandidateDialog id={x.id} onClose={() => setAdding(false)} />}
    </>
  );
}

function BallotPanel({ e }: { e: ElectionDetail }) {
  const { societyId, can } = useAccess();
  const qc = useQueryClient();
  const units = e.myStatus ?? [];
  const open = units.filter((u) => !u.voted);
  const [unit, setUnit] = useState(open[0]?.unitKey ?? '');
  // After a vote the list of open units shrinks: never keep pointing at a unit that has already voted.
  const selected = open.some((u) => u.unitKey === unit) ? unit : (open[0]?.unitKey ?? '');
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const vote = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/elections/${e.id}/vote`, { candidateIds: chosen, unitKey: units.length > 1 ? selected : undefined }),
    onSuccess: () => {
      toast.success('Your vote is recorded');
      setChosen([]);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['elections', societyId] });
    },
    onError: (err) => {
      setConfirming(false);
      toast.error(errorMessage(err));
    },
  });
  if (!units.length) {
    return e.status === 'DRAFT' ? null : <Panel padded><p className="text-sm text-muted">You are not on the voter roll for this {e.kind === 'COMMITTEE' ? 'election' : 'poll'}.</p></Panel>;
  }
  if (e.status !== 'ACTIVE' || !can('elections.cast_vote')) {
    return (
      <Panel title="Your vote" padded>
        <ul className="space-y-1.5 text-sm">
          {units.map((u) => (
            <li key={u.unitKey} className="flex items-center gap-2">
              {u.voted ? <CircleCheck className="size-4 text-good" aria-hidden /> : <span className="size-4" />}
              {u.flatNumber ? `Flat ${u.flatNumber}` : 'You'}: {u.voted ? (u.votedByMe ? 'you voted' : 'voted by another member of the household') : e.status === 'SCHEDULED' ? `voting opens ${formatDateTime(e.startsAt)}` : 'did not vote'}
            </li>
          ))}
        </ul>
      </Panel>
    );
  }
  const options = e.candidates.filter((c) => !c.withdrawnAt);
  const multi = e.maxChoices > 1;
  const toggle = (id: string) => setChosen(multi ? (chosen.includes(id) ? chosen.filter((x) => x !== id) : chosen.length < e.maxChoices ? [...chosen, id] : chosen) : [id]);
  return (
    <Panel title="Cast your vote">
      {open.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-5 text-sm"><CircleCheck className="size-5 text-good" aria-hidden />Your vote{units.length > 1 ? 's are' : ' is'} recorded. Thank you.</p>
      ) : (
        <div className="flex flex-col gap-4 p-4">
          {units.length > 1 && (
            <Field label="Voting for">{(p) => <Select {...p} value={selected} onChange={(ev) => setUnit(ev.target.value)}>{open.map((u) => <option key={u.unitKey} value={u.unitKey}>{u.flatNumber ? `Flat ${u.flatNumber}` : 'Myself'}</option>)}</Select>}</Field>
          )}
          <fieldset>
            <legend className="mb-2 text-sm text-muted">{multi ? `Choose up to ${e.maxChoices}` : 'Choose one'}</legend>
            <div className="flex flex-col gap-2">
              {options.map((c) => (
                <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 ${chosen.includes(c.id) ? 'border-action bg-action-soft' : 'border-line-strong hover:border-action'}`}>
                  <input type={multi ? 'checkbox' : 'radio'} name="ballot" checked={chosen.includes(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-[var(--color-action)]" />
                  <span className="font-medium">{c.displayName}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button onClick={() => setConfirming(true)} disabled={!chosen.length}>Submit vote</Button>
          <p className="text-sm text-muted">{e.isSecret ? 'Your choice is stored without your name. Votes cannot be changed once submitted.' : 'This is an open vote: administrators can see each voter’s choice. Votes cannot be changed.'}</p>
        </div>
      )}
      <ConfirmDialog open={confirming} title="Submit this vote?" message={`You are voting for: ${options.filter((c) => chosen.includes(c.id)).map((c) => c.displayName).join(', ')}. You can’t change it afterwards.`} confirmLabel="Submit vote" loading={vote.isPending} onConfirm={() => vote.mutate()} onClose={() => setConfirming(false)} />
    </Panel>
  );
}

function ResultsPanel({ id }: { id: string }) {
  const { societyId } = useAccess();
  const r = useQuery({
    queryKey: ['elections', societyId, id, 'results'],
    queryFn: async () => (await api.get<{ votesCast: number; voterUnits: number; results: { candidateId: string; displayName: string; votes: number; rank: number }[] }>(`/societies/${societyId}/elections/${id}/results`)).data,
  });
  if (!r.data) return null;
  const max = Math.max(1, ...r.data.results.map((x) => x.votes));
  return (
    <Panel title="Results" padded>
      <p className="mb-4 text-sm text-muted tabular">{r.data.votesCast} of {r.data.voterUnits} eligible votes cast ({Math.round((r.data.votesCast / Math.max(1, r.data.voterUnits)) * 100)}% turnout).</p>
      <ol className="flex flex-col gap-3">
        {r.data.results.map((x) => (
          <li key={x.candidateId}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="font-medium">{x.rank === 1 && <Badge tone="good" className="mr-2">Leading</Badge>}{x.displayName}</span>
              <span className="tabular">{x.votes} vote{x.votes === 1 ? '' : 's'}</span>
            </div>
            <div className="h-2 rounded-full bg-wash" role="presentation">
              <div className="h-2 rounded-full bg-action" style={{ width: `${(x.votes / max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function TurnoutPanel({ id }: { id: string }) {
  const { societyId } = useAccess();
  const t = useQuery({
    queryKey: ['elections', societyId, id, 'turnout'],
    queryFn: async () => (await api.get<{ voterUnits: number; votesCast: number; voted: { unitKey: string; flatNumber: string | null; voterName: string; votedAt: string }[] }>(`/societies/${societyId}/elections/${id}/turnout`)).data,
  });
  if (!t.data) return null;
  return (
    <Panel title="Turnout">
      <p className="px-4 pt-3 text-sm text-muted tabular">{t.data.votesCast} of {t.data.voterUnits} have voted. Choices are never shown.</p>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto">
        {t.data.voted.map((v) => (
          <li key={v.unitKey} className="flex justify-between gap-3 px-4 py-2 text-sm"><span>{v.flatNumber ? `${v.flatNumber}, ` : ''}{v.voterName}</span><span className="text-muted">{formatDateTime(v.votedAt)}</span></li>
        ))}
      </ul>
    </Panel>
  );
}

function WithdrawButton({ electionId, candidateId }: { electionId: string; candidateId: string }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const w = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/elections/${electionId}/candidates/${candidateId}/withdraw`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['elections', societyId] }),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return <Button size="sm" variant="ghost" loading={w.isPending} onClick={() => w.mutate()}>Withdraw</Button>;
}

function AddCandidateDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { societyId } = useAccess();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [manifesto, setManifesto] = useState('');
  const add = useMutation({
    mutationFn: () => api.post(`/societies/${societyId}/elections/${id}/candidates`, { displayName: name.trim(), manifesto: manifesto.trim() || undefined }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['elections', societyId] });
      onClose();
    },
  });
  return (
    <Dialog open onClose={onClose} title="Add to the ballot" width="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => add.mutate()} loading={add.isPending} disabled={name.trim().length < 2}>Add</Button></>}>
      <div className="flex flex-col gap-4">
        {add.isError && <p role="alert" className="text-sm text-bad">{errorMessage(add.error)}</p>}
        <Field label="Name or option">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}</Field>
        <Field label="Statement" optional>{(p) => <Textarea {...p} rows={3} value={manifesto} onChange={(e) => setManifesto(e.target.value)} />}</Field>
      </div>
    </Dialog>
  );
}

function AppointPanel({ id }: { id: string }) {
  const { societyId } = useAccess();
  const [termStart, setTermStart] = useState(new Date().toISOString().slice(0, 10));
  const appoint = useMutation({
    mutationFn: async () => (await api.post<{ appointed: string[] }>(`/societies/${societyId}/elections/${id}/appoint-winners`, { termStart })).data,
    onSuccess: (r) => toast.success(r.appointed.length ? `Appointed ${r.appointed.join(', ')}` : 'No winner had a member account to appoint'),
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Panel title="Appoint the winners" padded>
      <div className="flex items-end gap-2">
        <Field label="Term starts" className="flex-1">{(p) => <Input {...p} type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} />}</Field>
        <Button onClick={() => appoint.mutate()} loading={appoint.isPending}>Appoint</Button>
      </div>
    </Panel>
  );
}
