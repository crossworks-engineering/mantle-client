'use client';

import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { BrickWall, RefreshCw, Search, Server, Settings2 } from 'lucide-react';
import { ApiError, apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { ListCard, ListCardMeta, ListCardTitle } from '@mantle/web-ui/ui/list-card';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@mantle/web-ui/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import { ageText } from '@/lib/fleet-key-status';
import {
  boxesLine,
  callersOf,
  findCallers,
  FLEET_SECWALL_KEY,
  GUARD_STATE,
  guardState,
  PERIOD_LABEL,
  PERIODS,
  REASON_HELP,
  REASON_LABEL,
  REASON_SHORT,
  REASONS,
  refusedBy,
  rowId,
  SECWALL_MAX_BLOCKS,
  secwallPath,
  sortRows,
  sumCounts,
  total,
  type Caller,
  type FleetSecwall,
  type Period,
  type Reason,
  type SecwallBlock,
  type SecwallRow,
} from '@/lib/fleet-secwall';
import { ccHref } from '@/lib/fleet-view';
import {
  Callout,
  DetailPane,
  Facts,
  FleetScreen,
  ListPane,
  Part,
  Pill,
  ScreenLink,
  Tile,
  Tiles,
  useParam,
} from '../cc-kit';
import { SecwallServer } from './secwall-server';

/** The card that opens the server's address and key (`?box=server`). */
const SERVER = 'server';
const ALL = 'all';
const PAGE = 50;
const num = (n: number) => n.toLocaleString('en');

/** One read of secwall, again every minute while the window is in front.
 *  Null: this Control Center's brain is older than this screen. */
function useSecwall(period: Period, box: string | null) {
  return useQuery({
    queryKey: [...FLEET_SECWALL_KEY, period, box],
    queryFn: async () => {
      try {
        return await apiFetch<FleetSecwall>(secwallPath(period, box));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

function PeriodPick({ value, onPick }: { value: Period; onPick: (p: Period) => void }) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(v) => v && onPick(v as Period)}
      aria-label="Period"
    >
      {PERIODS.map((p) => (
        <ToggleGroupItem key={p} value={p} className="whitespace-nowrap px-2.5">
          {PERIOD_LABEL[p]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function BoxCard({
  row,
  period,
  selected,
  onOpen,
}: {
  row: SecwallRow;
  period: Period;
  selected: boolean;
  onOpen: () => void;
}) {
  const state = GUARD_STATE[guardState(row)];
  return (
    <ListCard
      selected={selected}
      accent={state.tone === 'bad' || state.tone === 'warn' ? 'warning' : undefined}
      onClick={onOpen}
    >
      <div className="flex items-center gap-2">
        <ListCardTitle className="min-w-0 flex-1">{row.name}</ListCardTitle>
        <Pill tone={state.tone}>{state.label}</Pill>
      </div>
      {row.secwall?.lastReport && (
        <ListCardMeta className="tabular-nums">
          {num(refusedBy(row, period))} refused · report {ageText(row.secwall.lastReport)}
        </ListCardMeta>
      )}
    </ListCard>
  );
}

function CallerRow({ caller: c, boxes }: { caller: Caller; boxes: boolean }) {
  return (
    <TableRow className="align-top">
      <TableCell className="whitespace-nowrap pl-3 font-mono text-[13px]">{c.address}</TableCell>
      <TableCell className="min-w-[11rem]">
        {c.reasons.map((r) => (
          <span key={r} title={REASON_HELP[r]} className="block">
            {REASON_LABEL[r]}
          </span>
        ))}
        {c.lists.length > 0 && (
          <span className="block text-xs text-muted-foreground">{c.lists.join(', ')}</span>
        )}
      </TableCell>
      {boxes && (
        <TableCell className="min-w-[8rem]">
          {c.boxes.length > 3 ? (
            <span title={c.boxes.join(', ')}>{c.boxes.length} boxes</span>
          ) : (
            c.boxes.join(', ')
          )}
        </TableCell>
      )}
      <TableCell className="text-right tabular-nums">{num(c.requests)}</TableCell>
      <TableCell className="whitespace-nowrap">
        <time dateTime={c.last} title={formatDateTime(c.last)}>
          {ageText(c.last)}
        </time>
      </TableCell>
      {/* A stranger's own text: `data-secret`, so an agent that drives this
          window does not read it (lib/agent-ui), as its tool does not give it. */}
      <TableCell className="min-w-[10rem] max-w-[22rem] break-all pr-3">
        <span data-secret="" className="font-mono text-[13px]">
          {c.path}
        </span>
      </TableCell>
    </TableRow>
  );
}

/** Who was refused: one line per address. */
function Callers({
  blocks,
  rows,
  boxes,
}: {
  blocks: SecwallBlock[];
  rows: SecwallRow[];
  /** Name the boxes: not on one box's own pane. */
  boxes: boolean;
}) {
  const [reason, setReason] = useState<Reason | 'all'>('all');
  const [find, setFind] = useState('');
  const [by, setBy] = useState<'last' | 'requests'>('last');
  const [shown, setShown] = useState(PAGE);
  const callers = useMemo(
    () =>
      findCallers(
        callersOf(
          blocks.filter((b) => reason === 'all' || b.reason === reason),
          rows,
        ),
        find,
        by,
      ),
    [blocks, rows, reason, find, by],
  );
  return (
    <Part title="Refused callers">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              size="sm"
              className="pl-8"
              value={find}
              placeholder="Find an address or a list"
              aria-label="Find an address or a list"
              onChange={(e) => setFind(e.target.value)}
            />
          </div>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={reason}
            onValueChange={(v) => v && setReason(v as Reason | 'all')}
            aria-label="Reason"
          >
            <ToggleGroupItem value="all" className="px-2.5">
              All
            </ToggleGroupItem>
            {REASONS.map((r) => (
              <ToggleGroupItem key={r} value={r} title={REASON_HELP[r]} className="px-2.5">
                {REASON_SHORT[r]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={by}
            onValueChange={(v) => v && setBy(v as 'last' | 'requests')}
            aria-label="Order"
          >
            <ToggleGroupItem value="last" className="px-2.5">
              Newest
            </ToggleGroupItem>
            <ToggleGroupItem value="requests" className="px-2.5">
              Busiest
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
        {callers.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {find || reason !== 'all'
              ? 'No refused caller fits this search.'
              : 'Nobody was refused in this time.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border scrollbar-thin">
            <Table aria-label="Refused callers">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-3">Address</TableHead>
                  <TableHead>Why</TableHead>
                  {boxes && <TableHead>Boxes</TableHead>}
                  <TableHead className="text-right">Requests</TableHead>
                  <TableHead>Last seen</TableHead>
                  <TableHead className="pr-3">Asked for</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {callers.slice(0, shown).map((c) => (
                  <CallerRow key={c.address} caller={c} boxes={boxes} />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <p>
            {callers.length > 0 &&
              `${num(Math.min(shown, callers.length))} of ${num(callers.length)} addresses. `}
            {blocks.length >= SECWALL_MAX_BLOCKS &&
              `From the newest ${num(SECWALL_MAX_BLOCKS)} records: the counts above are complete, this list is not. `}
            Days are UTC days. People who got in are never listed.
          </p>
          {callers.length > shown && (
            <Button size="sm" variant="outline" onClick={() => setShown((n) => n + PAGE)}>
              Show more
            </Button>
          )}
        </div>
      </div>
    </Part>
  );
}

function Refused({
  data,
  row,
  period,
  onPeriod,
}: {
  data: FleetSecwall;
  /** Null: every box. */
  row: SecwallRow | null;
  period: Period;
  onPeriod: (p: Period) => void;
}) {
  const counts = sumCounts(row ? [row] : data.boxes, period);
  const state = row && guardState(row);
  const known = !row || row.secwall?.lastReport;
  const blocks = useMemo(
    () => (row ? data.blocks.filter((b) => b.box === row.secwallName) : data.blocks),
    [data, row],
  );
  return (
    <>
      {state && GUARD_STATE[state].help && (
        <Callout
          tone={GUARD_STATE[state].tone === 'wait' ? 'info' : 'warn'}
          title={GUARD_STATE[state].label}
        >
          {GUARD_STATE[state].help}
        </Callout>
      )}
      {!row && <p className="text-sm">{boxesLine(data.boxes)}</p>}
      {known && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            {num(total(counts))} {total(counts) === 1 ? 'request' : 'requests'} refused.
          </p>
          <PeriodPick value={period} onPick={onPeriod} />
        </div>
      )}
      {known && (
        <Tiles>
          {REASONS.map((r) => (
            <Tile key={r} label={REASON_LABEL[r]} value={num(counts[r])} />
          ))}
        </Tiles>
      )}
      {row?.secwall?.lastReport && (
        <Part title="Box">
          <Facts
            rows={[
              { label: 'Name on secwall', value: row.secwallName },
              {
                label: 'Last report',
                value: `${ageText(row.secwall.lastReport)}, ${formatDateTime(row.secwall.lastReport)}`,
              },
              { label: 'Known attackers on its list', value: num(row.secwall.listSize ?? 0) },
              ...(row.boxId === null
                ? [{ label: 'Control Center', value: 'Not linked to this Control Center' }]
                : []),
            ]}
          />
        </Part>
      )}
      {known && (
        <Callers
          key={`${row ? rowId(row) : ''} ${period}`}
          blocks={blocks}
          rows={data.boxes}
          boxes={!row}
        />
      )}
    </>
  );
}

function Secwall() {
  const queryClient = useQueryClient();
  const [param, setParam] = useParam('box');
  const [period, setPeriod] = useState<Period>('last7Days');
  // Every box first: its rows name the one to ask for.
  const all = useSecwall(period, null);
  const data = all.data;
  const row = data?.boxes.find((r) => rowId(r) === param) ?? null;
  const one = useSecwall(period, row?.secwallName ?? null);
  const rows = useMemo(() => sortRows(data?.boxes ?? [], period), [data, period]);

  if (all.isLoading) {
    return (
      <div className="flex items-center gap-3 p-6 text-sm text-muted-foreground">
        <Spinner size={20} /> Asking secwall…
      </div>
    );
  }
  if (data === undefined) {
    return <p className="p-6 text-sm text-destructive-ink">Could not read secwall.</p>;
  }
  if (data === null) {
    return (
      <p className="p-6 text-sm text-muted-foreground">
        Update this Control Center to see secwall here.
      </p>
    );
  }
  const changed = () => void queryClient.invalidateQueries({ queryKey: FLEET_SECWALL_KEY });
  // Until secwall answers there is no box to list: the server alone, in the
  // same two panes.
  const connected = data.address !== null && data.problem === null;
  const server = !connected || param === SERVER;
  // The box's own answer; until it is there, its part of every box's.
  const own = !one.isPlaceholderData && one.data?.problem === null ? one.data : data;
  const stale = all.isError || one.isError || !!one.data?.problem;
  const busy = all.isFetching || one.isFetching;
  const title = row ? row.name : 'All boxes';
  return (
    <MasterDetail
      id="cc-secwall"
      itemOpen={!connected || param !== null}
      onBack={connected ? () => setParam(null) : undefined}
      list={
        <ListPane title={connected ? `Boxes (${rows.length})` : 'Secwall'}>
          {connected && (
            <>
              <ListCard selected={!row && !server} onClick={() => setParam(ALL)}>
                <ListCardTitle>All boxes</ListCardTitle>
                <ListCardMeta className="tabular-nums">
                  {num(total(sumCounts(rows, period)))} refused
                </ListCardMeta>
              </ListCard>
              <ul className="space-y-2" aria-label="Boxes">
                {rows.map((r) => (
                  <li key={rowId(r)}>
                    <BoxCard
                      row={r}
                      period={period}
                      selected={r === row}
                      onOpen={() => setParam(rowId(r))}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          <ListCard selected={server} onClick={() => setParam(SERVER)}>
            <div className="flex items-center gap-2">
              <Settings2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <ListCardTitle>Secwall server</ListCardTitle>
            </div>
            <ListCardMeta>
              {data.address ? new URL(data.address).host : 'Not connected'}
            </ListCardMeta>
          </ListCard>
        </ListPane>
      }
      detail={
        server ? (
          <SecwallServer data={data} onChanged={changed} />
        ) : (
          <DetailPane
            icon={row ? <Server /> : <BrickWall />}
            title={title}
            pill={
              row ? (
                <Pill tone={GUARD_STATE[guardState(row)].tone}>
                  {GUARD_STATE[guardState(row)].label}
                </Pill>
              ) : undefined
            }
            actions={
              <>
                {row?.boxId && (
                  <ScreenLink href={ccHref('security', row.boxId)}>Security</ScreenLink>
                )}
                <Button size="sm" variant="ghost" disabled={busy} onClick={changed}>
                  <RefreshCw className={cn(busy && 'animate-spin')} />
                  <span className="sr-only sm:not-sr-only">Refresh</span>
                </Button>
              </>
            }
          >
            {stale && (
              <Callout tone="warn" title="Could not read the latest state">
                This may be out of date.
              </Callout>
            )}
            <Refused data={own} row={row} period={period} onPeriod={setPeriod} />
          </DetailPane>
        )
      }
    />
  );
}

export function SecwallClient() {
  return <FleetScreen>{() => <Secwall />}</FleetScreen>;
}
