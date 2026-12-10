'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, GitMerge, X } from 'lucide-react';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';

type Candidate = {
  canonicalId: string;
  canonicalName: string;
  dupId: string;
  dupName: string;
  kind: string;
  tier: 'auto' | 'review';
  reason: string;
};

/** Outer query-gate so the page stays data-free. */
export function EntitiesClient() {
  const candidatesQuery = useQuery({
    queryKey: ['entities', 'candidates'],
    queryFn: () => apiFetch<{ candidates: Candidate[] }>('/api/entities/candidates'),
  });
  if (candidatesQuery.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (candidatesQuery.isError && !candidatesQuery.data) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
        <p>Couldn&apos;t load duplicate candidates.</p>
        <Button variant="outline" size="sm" onClick={() => candidatesQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <EntitiesView initial={candidatesQuery.data.candidates} />;
}

function EntitiesView({ initial }: { initial: Candidate[] }) {
  const toast = useToast();
  const [rows, setRows] = useState<Candidate[]>(initial);
  const [busy, setBusy] = useState<string | null>(null); // dupId in flight

  const remove = (dupId: string) => setRows((r) => r.filter((c) => c.dupId !== dupId));

  const merge = async (c: Candidate) => {
    setBusy(c.dupId);
    try {
      await apiSend('/api/entities/merge', 'POST', { canonicalId: c.canonicalId, dupId: c.dupId });
      remove(c.dupId);
      toast.success(`Merged “${c.dupName}” → “${c.canonicalName}”`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Merge failed');
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async (c: Candidate) => {
    setBusy(c.dupId);
    try {
      await apiSend('/api/entities/dismiss', 'POST', { idA: c.canonicalId, idB: c.dupId });
      remove(c.dupId);
    } catch {
      toast.error('Could not dismiss');
    } finally {
      setBusy(null);
    }
  };

  const auto = rows.filter((r) => r.tier === 'auto');
  const review = rows.filter((r) => r.tier === 'review');

  const Row = ({ c }: { c: Candidate }) => (
    <li className="flex items-center gap-3 px-3 py-2.5 text-sm">
      <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
        {c.kind}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-muted-foreground line-through decoration-muted-foreground/40">
          {c.dupName}
        </span>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium">{c.canonicalName}</span>
      </div>
      <span className="hidden min-w-0 max-w-[40%] truncate text-xs text-muted-foreground sm:block">
        {c.reason}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="outline" disabled={busy === c.dupId} onClick={() => merge(c)}>
          <GitMerge /> Merge
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="size-8 text-muted-foreground hover:text-foreground"
          disabled={busy === c.dupId}
          onClick={() => dismiss(c)}
          aria-label="Not a duplicate"
          title="Not a duplicate — don't suggest again"
        >
          <X className="size-4" />
        </Button>
      </div>
    </li>
  );

  const Section = ({ title, hint, list }: { title: string; hint: string; list: Candidate[] }) =>
    list.length === 0 ? null : (
      <SectionCard
        title={title}
        description={hint}
        actions={<span className="text-xs text-muted-foreground">{list.length}</span>}
        bodyClassName="p-0 md:p-0"
      >
        <ul className="divide-y divide-border">
          {list.map((c) => (
            <Row key={c.dupId} c={c} />
          ))}
        </ul>
      </SectionCard>
    );

  return (
    <div className="space-y-4 p-4 md:p-6">
      <p className="text-sm text-muted-foreground">
        Merge moves every link and fact to the kept entity.
      </p>

      {rows.length === 0 ? (
        <SectionCard title="Duplicate entities">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Check className="size-4 text-primary-ink" /> No duplicates. Your entities are clean.
          </p>
        </SectionCard>
      ) : (
        <>
          <Section
            title="High confidence"
            hint="Clear evidence, such as a matched contact. Safe to merge."
            list={auto}
          />
          <Section
            title="Needs your eye"
            hint="Similar names. Merge the right ones, dismiss the rest."
            list={review}
          />
        </>
      )}
    </div>
  );
}
