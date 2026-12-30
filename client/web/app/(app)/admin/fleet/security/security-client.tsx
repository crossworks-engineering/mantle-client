'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Server, Shield } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { ListCard, ListCardMeta, ListCardTitle } from '@mantle/web-ui/ui/list-card';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@mantle/web-ui/ui/table';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { FLEET_KEY, type FleetOverview } from '@/lib/fleet';
import { ageText } from '@/lib/fleet-key-status';
import { FLEET_MATRIX_KEY, type FleetFacts } from '@/lib/fleet-matrix';
import {
  hostOf,
  linkedRow,
  openPoints,
  rowLine,
  selfRow,
  sortRows,
  summary,
  systemName,
  type Check,
  type CheckId,
  type SecurityRow,
} from '@/lib/fleet-security';
import { OWN_BOX_STATUS_PATH } from '@/lib/fleet-status';
import { ccHref } from '@/lib/fleet-view';
import {
  Callout,
  DetailPane,
  Dot,
  FleetScreen,
  ListPane,
  Part,
  Pill,
  ScreenLink,
  Tile,
  Tiles,
  useMatrixRows,
  useParam,
} from '../cc-kit';
import { useSelfSso } from '../sso/sso-client';

const ALL = 'all';
const SELF_KEY = [...FLEET_KEY, 'self-host'];

/** The measures side by side, for every box: the ones a fleet differs in.
 *  A box's own pane has them all. */
const COLUMNS: { id: CheckId; label: string }[] = [
  { id: 'firewall', label: 'Firewall' },
  { id: 'bans', label: 'Password guard' },
  { id: 'ssh', label: 'SSH' },
  { id: 'signIn', label: 'Sign-in' },
  { id: 'guard', label: 'Secwall' },
  { id: 'updates', label: 'Updates' },
  { id: 'restart', label: 'Restart' },
];

function SummaryPill({ row }: { row: SecurityRow }) {
  const s = summary(row);
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

function BoxCard({
  row,
  selected,
  onOpen,
}: {
  row: SecurityRow;
  selected: boolean;
  onOpen: () => void;
}) {
  const { tone } = summary(row);
  return (
    <ListCard
      selected={selected}
      accent={tone === 'bad' || tone === 'warn' ? 'warning' : undefined}
      onClick={onOpen}
    >
      <div className="flex items-center gap-2">
        <ListCardTitle className="min-w-0 flex-1">{row.name}</ListCardTitle>
        <SummaryPill row={row} />
      </div>
      <ListCardMeta className="tabular-nums">{rowLine(row)}</ListCardMeta>
    </ListCard>
  );
}

// --- one box ------------------------------------------------------------------------

function CheckLine({ check: c }: { check: Check }) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-2.5 text-sm first:pt-0 last:pb-0 sm:grid-cols-[11rem_11rem_minmax(0,1fr)]">
      <span className="font-medium">
        {c.href ? (
          <Link href={c.href} className="rounded-sm underline-offset-2 hover:underline">
            {c.label}
          </Link>
        ) : (
          c.label
        )}
      </span>
      <span>
        <Pill tone={c.tone}>{c.value}</Pill>
      </span>
      <span className="col-span-2 min-w-0 text-muted-foreground sm:col-span-1">{c.detail}</span>
    </li>
  );
}

function BoxChecks({ row }: { row: SecurityRow }) {
  return (
    <>
      {row.note && (
        <Callout
          tone={row.host ? 'warn' : 'info'}
          title={row.host ? 'This may be out of date' : 'No check yet'}
        >
          {row.note}
        </Callout>
      )}
      {row.groups.map((g) => (
        <Part key={g.title} title={g.title}>
          <ul className="divide-y divide-border" aria-label={g.title}>
            {g.checks.map((c) => (
              <CheckLine key={c.id} check={c} />
            ))}
          </ul>
        </Part>
      ))}
      {row.host && (
        <p className="text-xs text-muted-foreground">
          Checked {ageText(row.host.at)}, {formatDateTime(row.host.at)}. The box looks at itself
          every hour. It only reads, and the Control Center runs nothing on it.
        </p>
      )}
    </>
  );
}

// --- all boxes ----------------------------------------------------------------------

function AllBoxes({ rows, onOpen }: { rows: SecurityRow[]; onOpen: (id: string) => void }) {
  const checked = rows.filter((r) => r.host);
  const count = (tone: string) => checked.filter((r) => summary(r).tone === tone).length;
  const points = openPoints(rows);
  return (
    <>
      <Tiles>
        <Tile label="Good" value={`${count('ok')} of ${rows.length}`} />
        <Tile label="To fix" value={count('bad')} tone={count('bad') ? 'bad' : 'ok'} />
        <Tile label="To look at" value={count('warn')} tone={count('warn') ? 'warn' : 'ok'} />
        <Tile label="No check yet" value={rows.length - checked.length} />
      </Tiles>
      {points.length > 0 && (
        <Part title="Needs a look">
          <ul className="divide-y divide-border" aria-label="Needs a look">
            {points.map((p) => (
              <li
                key={p.check.id}
                className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2.5 py-2 text-sm first:pt-0 last:pb-0 sm:grid-cols-[auto_11rem_minmax(0,1fr)]"
              >
                <Dot tone={p.tone} />
                <span className="font-medium">{p.check.label}</span>
                <span className="col-start-2 flex min-w-0 flex-wrap gap-x-2 text-muted-foreground sm:col-start-3">
                  {p.boxes.map((b) => (
                    <RowButton
                      key={b.id}
                      className="rounded-sm underline-offset-2 hover:underline"
                      onClick={() => onOpen(b.id)}
                    >
                      {b.name}
                    </RowButton>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Part>
      )}
      {checked.length > 0 && (
        <Part title="Side by side">
          <div className="overflow-x-auto rounded-lg border border-border scrollbar-thin">
            <Table aria-label="Security of every box">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-3">Box</TableHead>
                  <TableHead>System</TableHead>
                  {COLUMNS.map((c) => (
                    <TableHead key={c.id} className="last:pr-3">
                      {c.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap pl-3 font-medium">
                      <RowButton
                        className="rounded-sm underline-offset-2 hover:underline"
                        onClick={() => onOpen(r.id)}
                      >
                        {r.name}
                      </RowButton>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {r.host ? systemName(r.host.os) : '–'}
                    </TableCell>
                    {COLUMNS.map((col) => {
                      const c = r.checks.find((x) => x.id === col.id);
                      return (
                        <TableCell key={col.id} className="whitespace-nowrap last:pr-3">
                          {c ? (
                            <span className="inline-flex items-center gap-1.5" title={c.detail}>
                              <Dot tone={c.tone} />
                              {c.value}
                            </span>
                          ) : (
                            '–'
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </Part>
      )}
    </>
  );
}

// --- the screen ---------------------------------------------------------------------

/** The sign-in mode the way a box's facts give it. */
const MODES = ['off', 'optional', 'required'] as const;
const asMode = (mode: string | undefined): FleetFacts['signIn'] | null =>
  mode === 'setup' ? 'off' : (MODES.find((m) => m === mode) ?? null);

function Security({ data }: { data: FleetOverview }) {
  const queryClient = useQueryClient();
  const [param, setParam] = useParam('box');
  const matrix = useMatrixRows(data.boxes);
  const own = useQuery({
    queryKey: SELF_KEY,
    queryFn: async () => ({ host: hostOf(await apiFetch<unknown>(OWN_BOX_STATUS_PATH)) }),
    staleTime: 30_000,
  });
  const sso = useSelfSso();
  const mode = asMode(sso.row.ssoView?.status?.mode);
  const rows = useMemo(
    () =>
      sortRows([
        selfRow(own.data?.host ?? null, mode, own.isError),
        ...matrix.rows.map((m) => linkedRow(m)),
      ]),
    [own.data, own.isError, mode, matrix.rows],
  );

  if (own.isLoading || matrix.query.isLoading) {
    return (
      <div className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
        <Spinner size={20} /> Loading…
      </div>
    );
  }
  const row = rows.find((r) => r.id === param) ?? null;
  const busy = own.isFetching || matrix.query.isFetching;
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: SELF_KEY });
    void queryClient.invalidateQueries({ queryKey: FLEET_MATRIX_KEY });
  };
  return (
    <MasterDetail
      id="cc-security"
      itemOpen={param !== null}
      onBack={() => setParam(null)}
      list={
        <ListPane title={`Boxes (${rows.length})`}>
          <ListCard selected={!row} onClick={() => setParam(ALL)}>
            <ListCardTitle>All boxes</ListCardTitle>
            <ListCardMeta>Side by side</ListCardMeta>
          </ListCard>
          <ul className="space-y-2" aria-label="Boxes">
            {rows.map((r) => (
              <li key={r.id}>
                <BoxCard row={r} selected={r === row} onOpen={() => setParam(r.id)} />
              </li>
            ))}
          </ul>
        </ListPane>
      }
      detail={
        <DetailPane
          icon={row ? <Server /> : <Shield />}
          title={row ? row.name : 'All boxes'}
          pill={row ? <SummaryPill row={row} /> : undefined}
          actions={
            <>
              {row && <ScreenLink href={ccHref('status', row.id)}>Status</ScreenLink>}
              <Button size="sm" variant="ghost" disabled={busy} onClick={refresh}>
                <RefreshCw className={cn(busy && 'animate-spin')} />
                <span className="sr-only sm:not-sr-only">Refresh</span>
              </Button>
            </>
          }
        >
          {matrix.query.isError && (
            <Callout tone="warn" title="Could not read the linked boxes">
              This may be out of date.
            </Callout>
          )}
          {row ? <BoxChecks row={row} /> : <AllBoxes rows={rows} onOpen={setParam} />}
        </DetailPane>
      }
    />
  );
}

export function FleetSecurityClient() {
  return <FleetScreen>{(data) => <Security data={data} />}</FleetScreen>;
}
