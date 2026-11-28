'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { Pause, Play, Plus, Trash2, Zap } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { RadioGroup, RadioGroupItem } from '@mantle/web-ui/ui/radio-group';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { Field, FieldError, FieldLabel } from '@mantle/web-ui/ui/field';
import { FieldHint, hintId } from '@mantle/web-ui/ui/field-hint';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { DateTimePicker } from '@mantle/web-ui/ui/date-time-picker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@mantle/web-ui/ui/alert-dialog';
import { useToast } from '@mantle/web-ui/ui/toast';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { ListCard, ListCardMeta, ListCardTitle } from '@mantle/web-ui/ui/list-card';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import type { AgentOptionDTO, HeartbeatDTO, SkillDTO } from '@mantle/client-types';
import {
  HIDDEN_STATE_TEXT,
  heartbeatFireRefusal,
  heartbeatMakerText,
  heartbeatStateHidden,
  isHeartbeatMaker,
  userNames,
} from '@/lib/heartbeat-maker';
import { useViewerAreas, useViewerLogin } from '@/components/workspaces/use-shell-workspaces';
import { mayListUsers } from '@/app/(app)/settings/peers/peer-acts-as';
import { slugify } from '@mantle/web-ui/slugify';
import { heartbeatDoneText, heartbeatStateForSave } from './heartbeat-state';
import { play } from '@/lib/sounds/play';

type HeartbeatSummary = HeartbeatDTO;

type AgentOpt = { slug: string; name: string; role: string };
type SkillOpt = {
  slug: string;
  name: string;
  /** Template state shape — pre-fills the heartbeat form's `state`
   *  textarea when the operator picks this skill on create. */
  defaultState: Record<string, unknown>;
};

type GatePreset = 'none' | 'sensible' | 'custom';

type FormState = {
  id?: string;
  slug: string;
  name: string;
  description: string;
  agent_slug: string;
  skill_slug: string;
  schedule_kind: 'once' | 'interval' | 'manual';
  schedule_at: string; // datetime-local
  schedule_every_minutes: string;
  schedule_jitter_minutes: string;
  surface_kind: 'telegram' | 'web';
  surface_chat_id: string;
  earliest_at: string;
  max_fires: string;
  gate_preset: GatePreset;
  min_idle_minutes: string;
  quiet_from: string;
  quiet_to: string;
  quiet_tz: string;
  cooldown_minutes: string;
  /** JSON text the operator types/edits. Validated on submit. On
   *  create, pre-filled from the selected skill's defaultState
   *  UNLESS the operator has already touched it. On edit, pre-filled
   *  from heartbeat.state directly. */
  state_text: string;
  /** Tracks whether the operator manually edited the state textarea.
   *  Once true, skill-change no longer overwrites — protects manual
   *  edits from being clobbered when the operator switches skills
   *  back and forth experimentally. */
  state_touched: boolean;
  /** True only once the person types in the state textarea. On edit, state
   *  is sent only then (see heartbeatStateForSave): the heartbeat writes its
   *  own state while running, and the opened copy may be stale. */
  state_edited: boolean;
  /** Set when the heartbeat being edited has scheduleKind='cron'.
   *  Cron isn't supported in v1 (see docs/heartbeats.md §2); the
   *  form surfaces a banner + disables the schedule-kind radio in
   *  this case so editing doesn't silently coerce to 'manual'.
   *  P2-4 from the v1 audit. */
  is_cron_locked: boolean;
};

const SENSIBLE_DEFAULTS = {
  min_idle_minutes: '15',
  quiet_from: '22:00',
  quiet_to: '07:00',
  quiet_tz: '',
  cooldown_minutes: '30',
};

function emptyForm(): FormState {
  return {
    slug: '',
    name: '',
    description: '',
    agent_slug: '',
    skill_slug: '',
    schedule_kind: 'interval',
    schedule_at: '',
    schedule_every_minutes: '1440',
    schedule_jitter_minutes: '60',
    surface_kind: 'telegram',
    surface_chat_id: '',
    earliest_at: '',
    max_fires: '',
    gate_preset: 'sensible',
    state_text: '{}',
    state_touched: false,
    state_edited: false,
    is_cron_locked: false,
    ...SENSIBLE_DEFAULTS,
  };
}

function isoToLocalInput(iso: string | null): string {
  if (!iso) return '';
  // datetime-local needs YYYY-MM-DDTHH:MM (no seconds, no tz).
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromHeartbeat(h: HeartbeatSummary): FormState {
  const surface_chat_id = h.surface.kind === 'telegram' ? h.surface.chat_id : '';
  const isCustomGates = !!(
    h.minIdleMinutes != null ||
    h.quietHours != null ||
    h.cooldownMinutes != null
  );
  return {
    id: h.id,
    slug: h.slug,
    name: h.name,
    description: h.description ?? '',
    agent_slug: h.agentSlug,
    skill_slug: h.skillSlug,
    // Cron rows are surfaced through the form but the schedule_kind
    // radio is locked (see is_cron_locked + banner below). We tag
    // the form state as 'manual' for radio rendering purposes only;
    // the submit path bails before re-serialising the schedule, so
    // the DB row's cron config is preserved unchanged.
    schedule_kind:
      h.scheduleKind === 'cron' ? 'manual' : (h.scheduleKind as FormState['schedule_kind']),
    schedule_at: h.schedule.kind === 'once' ? isoToLocalInput(h.schedule.at) : '',
    schedule_every_minutes: h.schedule.kind === 'interval' ? String(h.schedule.every_minutes) : '',
    schedule_jitter_minutes:
      h.schedule.kind === 'interval' ? String(h.schedule.jitter_minutes ?? '') : '',
    surface_kind: h.surface.kind,
    surface_chat_id,
    earliest_at: isoToLocalInput(h.earliestAt),
    max_fires: h.maxFires != null ? String(h.maxFires) : '',
    gate_preset: isCustomGates ? 'custom' : 'none',
    min_idle_minutes: h.minIdleMinutes != null ? String(h.minIdleMinutes) : '',
    quiet_from: h.quietHours?.from ?? '',
    quiet_to: h.quietHours?.to ?? '',
    quiet_tz: h.quietHours?.tz ?? '',
    cooldown_minutes: h.cooldownMinutes != null ? String(h.cooldownMinutes) : '',
    // On edit, pre-fill from the heartbeat's own state (the source
    // of truth post-creation). state_touched starts true so a
    // subsequent skill change doesn't clobber existing data.
    state_text: JSON.stringify(h.state ?? {}, null, 2),
    state_touched: true,
    state_edited: false,
    is_cron_locked: h.scheduleKind === 'cron',
  };
}

function statusBadgeClass(s: HeartbeatSummary['status']): string {
  switch (s) {
    case 'active':
      return 'bg-success/15 text-success-ink';
    case 'paused':
      return 'bg-warning/15 text-warning-ink';
    case 'completed':
      return 'bg-info/15 text-info-ink';
    case 'cancelled':
      return 'bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300';
  }
}

export function HeartbeatsClient() {
  const queryClient = useQueryClient();
  const toast = useToast();

  // All data is client-fetched against `/api/**` (Phase 2 · Task 4) — no SSR
  // props, so the screen carries no in-process DB read. Mutations invalidate
  // `['heartbeats']` (the client-side replacement for router.refresh()).
  const heartbeatsQuery = useQuery({
    queryKey: ['heartbeats'],
    queryFn: () =>
      apiFetch<{ heartbeats: HeartbeatSummary[] }>('/api/heartbeats').then((r) => r.heartbeats),
  });
  // EVERY agent (incl. worker roles) — heartbeats may bind any of them.
  const agentsQuery = useQuery({
    queryKey: ['agents', 'options'],
    queryFn: () =>
      apiFetch<{ agents: AgentOptionDTO[] }>('/api/agents/options').then((r) => r.agents),
  });
  const skillsQuery = useQuery({
    queryKey: ['skills'],
    queryFn: () => apiFetch<{ skills: SkillDTO[] }>('/api/skills').then((r) => r.skills),
  });

  const heartbeats = useMemo(() => heartbeatsQuery.data ?? [], [heartbeatsQuery.data]);
  const agents: AgentOpt[] = agentsQuery.data ?? [];
  const skills = useMemo<SkillOpt[]>(
    () =>
      (skillsQuery.data ?? []).map((s) => ({
        slug: s.slug,
        name: s.name,
        defaultState: (s.defaultState ?? {}) as Record<string, unknown>,
      })),
    [skillsQuery.data],
  );
  const [editing, setEditing] = useState<
    { mode: 'create' } | { mode: 'edit'; hb: HeartbeatSummary } | null
  >(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [slugTouched, setSlugTouched] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HeartbeatSummary | null>(null);
  /** Which control is at fault. Keys are the control ids (§6b). */
  const [errors, setErrors] = useState<{
    schedule_at?: string;
    hb_every?: string;
    hb_chat_id?: string;
    state_text?: string;
  }>({});
  const [fireTarget, setFireTarget] = useState<HeartbeatSummary | null>(null);
  const [pending, startTransition] = useTransition();
  // Who set up each heartbeat (W7a): only its maker fires it and reads its
  // state. Names come from the users list when the viewer may list users.
  const viewer = useViewerLogin();
  const listUsers = mayListUsers(useViewerAreas());
  const usersQuery = useQuery({
    queryKey: ['users'],
    queryFn: () =>
      apiFetch<{ users: { id: string; displayName: string | null; email: string }[] }>(
        '/api/users',
      ),
    enabled: listUsers,
    retry: false,
  });
  const names = useMemo(() => userNames(usersQuery.data?.users ?? []), [usersQuery.data]);

  const openCreate = () => {
    setForm(emptyForm());
    setSlugTouched(false);
    setEditing({ mode: 'create' });
  };
  const openEdit = (hb: HeartbeatSummary) => {
    setForm(fromHeartbeat(hb));
    setSlugTouched(true);
    setEditing({ mode: 'edit', hb });
  };
  const close = () => setEditing(null);

  // Deep link: /settings/heartbeats?selected=<id-or-slug> opens that
  // heartbeat's editor once the list arrives (one-shot; selection stays
  // client-state).
  const searchParams = useSearchParams();
  const deepLinkRef = useRef(searchParams.get('selected'));
  useEffect(() => {
    const want = deepLinkRef.current?.trim();
    if (!want || heartbeats.length === 0) return;
    deepLinkRef.current = null;
    const hit = heartbeats.find((h) => h.id === want || h.slug === want);
    if (hit) openEdit(hit);
  }, [heartbeats]);

  const onName = (v: string) =>
    setForm((f) => ({
      ...f,
      name: v,
      slug: slugTouched ? f.slug : slugify(v, { allowUnderscore: true, maxLength: 64 }),
    }));

  const applyPreset = (preset: GatePreset) =>
    setForm((f) => {
      if (preset === 'sensible') return { ...f, gate_preset: preset, ...SENSIBLE_DEFAULTS };
      if (preset === 'none')
        return {
          ...f,
          gate_preset: preset,
          min_idle_minutes: '',
          quiet_from: '',
          quiet_to: '',
          quiet_tz: '',
          cooldown_minutes: '',
        };
      return { ...f, gate_preset: preset };
    });

  const submit = async () => {
    // §6b: everything below that names a CONTROL now lands on it. The
    // cron-locked refusal stays a toast on purpose — it is about the whole
    // record, not a field, and there is nothing on screen to point at.
    setErrors({});
    if (form.is_cron_locked) {
      // Refuse to save while the form holds a cron-locked row.
      // The server action would re-serialise the schedule from
      // form fields, which would lose the cron expression. Force
      // the operator down the documented path (SQL edit or
      // delete + recreate). P2-4 from the v1 audit.
      toast.error(
        'Cannot save: this heartbeat uses a cron schedule (unsupported in v1). Edit via SQL or recreate the row with a v1-supported schedule.',
      );
      return;
    }
    // Build the schedule spec from the radio + its fields.
    let schedule:
      | { kind: 'once'; at: string }
      | { kind: 'interval'; every_minutes: number; jitter_minutes: number }
      | { kind: 'manual' };
    if (form.schedule_kind === 'once') {
      if (!form.schedule_at) {
        setErrors({ schedule_at: 'Pick a date and time.' });
        return;
      }
      schedule = { kind: 'once', at: new Date(form.schedule_at).toISOString() };
    } else if (form.schedule_kind === 'interval') {
      const every = Number(form.schedule_every_minutes);
      if (!Number.isFinite(every) || every < 1) {
        setErrors({ hb_every: 'Every (minutes) must be 1 or more.' });
        document.getElementById('hb_every')?.focus();
        return;
      }
      schedule = {
        kind: 'interval',
        every_minutes: every,
        jitter_minutes: Number(form.schedule_jitter_minutes) || 0,
      };
    } else {
      schedule = { kind: 'manual' };
    }

    const surface =
      form.surface_kind === 'telegram'
        ? { kind: 'telegram' as const, chat_id: form.surface_chat_id.trim() }
        : { kind: 'web' as const };
    if (surface.kind === 'telegram' && !surface.chat_id) {
      setErrors({ hb_chat_id: 'A Telegram chat_id is required for this surface.' });
      document.getElementById('hb_chat_id')?.focus();
      return;
    }

    // Quiet hours: both blank = no gate; otherwise the server validates HH:MM.
    const quietFrom = form.quiet_from.trim();
    const quietTo = form.quiet_to.trim();
    const quietHours =
      !quietFrom && !quietTo
        ? null
        : { from: quietFrom, to: quietTo, tz: form.quiet_tz.trim() || null };

    const nint = (s: string): number | null => {
      const t = s.trim();
      if (!t) return null;
      const n = Number(t);
      return Number.isFinite(n) ? n : null;
    };

    const body: Record<string, unknown> = {
      slug: form.slug,
      name: form.name,
      description: form.description.trim() || null,
      agentSlug: form.agent_slug,
      skillSlug: form.skill_slug,
      schedule,
      surface,
      earliestAt: form.earliest_at ? new Date(form.earliest_at).toISOString() : null,
      maxFires: nint(form.max_fires),
      minIdleMinutes: nint(form.min_idle_minutes),
      quietHours,
      cooldownMinutes: nint(form.cooldown_minutes),
    };

    // state_text → state (object). See heartbeatStateForSave: an edit sends
    // it only when the person typed in it.
    const stateSave = heartbeatStateForSave(form, editing?.mode === 'edit' ? 'edit' : 'create');
    if (!stateSave.ok) {
      setErrors({ state_text: stateSave.error });
      document.getElementById('state_text')?.focus();
      return;
    }
    if (stateSave.state) body.state = stateSave.state;

    try {
      if (editing?.mode === 'edit') {
        await apiSend(`/api/heartbeats/${editing.hb.id}`, 'PATCH', body);
      } else {
        await apiSend('/api/heartbeats', 'POST', body);
      }
      play('success');
      toast.success(heartbeatDoneText(editing?.mode === 'edit' ? 'saved' : 'created', form.name));
      close();
      await queryClient.invalidateQueries({ queryKey: ['heartbeats'] });
    } catch (err) {
      play('danger');
      toast.error(err instanceof Error ? err.message : String(err));
    }
  };

  const confirmDelete = () => {
    const hb = deleteTarget;
    if (!hb) return;
    setDeleteTarget(null);
    if (editing?.mode === 'edit' && editing.hb.id === hb.id) close();
    startTransition(async () => {
      try {
        await apiSend(`/api/heartbeats/${hb.id}`, 'DELETE');
        toast.success(heartbeatDoneText('deleted', hb.name));
        await queryClient.invalidateQueries({ queryKey: ['heartbeats'] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err));
      }
    });
  };

  const onToggle = (h: HeartbeatSummary) => {
    const desired = h.status === 'active' ? 'paused' : 'active';
    startTransition(async () => {
      try {
        await apiSend(`/api/heartbeats/${h.id}`, 'PATCH', { status: desired });
        toast.success(heartbeatDoneText(desired === 'paused' ? 'paused' : 'resumed', h.name));
        await queryClient.invalidateQueries({ queryKey: ['heartbeats'] });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : String(err));
      }
    });
  };

  const confirmFire = () => {
    const hb = fireTarget;
    if (!hb) return;
    setFireTarget(null);
    startTransition(async () => {
      try {
        await apiSend(`/api/heartbeats/${hb.id}/fire`, 'POST');
        toast.success(heartbeatDoneText('fired', hb.name));
        await queryClient.invalidateQueries({ queryKey: ['heartbeats'] });
      } catch (err) {
        // Only the maker fires a heartbeat (403 for anyone else, W7a).
        const text = heartbeatFireRefusal(err);
        if (text) toast.error(text);
      }
    });
  };

  if (heartbeatsQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (heartbeatsQuery.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm">
        <p className="text-muted-foreground">
          {heartbeatsQuery.error instanceof Error
            ? heartbeatsQuery.error.message
            : 'Failed to load heartbeats.'}
        </p>
        <Button variant="outline" size="sm" onClick={() => heartbeatsQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <>
      <MasterDetail
        id="settings-heartbeats"
        // The 360px this screen has always had.
        defaultListSize="360px"
        // No `detailFills`: the detail is a form, and the 672px default measure
        // is what keeps it off 1200px line lengths (§8).
        list={
          <>
            <div className="flex items-center justify-between gap-2 border-b border-border p-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Heartbeats
              </h2>
              <Button onClick={openCreate} size="sm">
                <Plus /> New
              </Button>
            </div>
            <div className="space-y-2 p-3 md:flex-1 md:overflow-y-auto md:scrollbar-thin">
              {heartbeats.length === 0 ? (
                <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                  No heartbeats yet. Click <strong>New</strong> to create one.
                </p>
              ) : (
                heartbeats.map((h) => {
                  const selected = editing?.mode === 'edit' && editing.hb.id === h.id;
                  return (
                    <ListCard
                      key={h.id}
                      onClick={() => openEdit(h)}
                      selected={selected}
                      dimmed={h.status !== 'active'}
                    >
                      <div className="flex items-center gap-2">
                        <ListCardTitle>{h.name}</ListCardTitle>
                        <span
                          className={cn(
                            'shrink-0 rounded px-1.5 py-0.5 text-xs font-medium',
                            statusBadgeClass(h.status),
                          )}
                        >
                          {h.status}
                        </span>
                      </div>
                      <ListCardMeta>
                        {h.agentSlug} · {h.skillSlug} · {h.scheduleKind} ·{' '}
                        {h.surface.kind === 'telegram' ? `tg:${h.surface.chat_id}` : 'web'} · fires=
                        {h.fireCount}
                      </ListCardMeta>
                      {h.nextFireAt && h.status === 'active' && (
                        <ListCardMeta>next {formatDateTime(h.nextFireAt)}</ListCardMeta>
                      )}
                    </ListCard>
                  );
                })
              )}
            </div>
          </>
        }
        detail={
          editing ? (
            <div className="space-y-4 p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">
                    {editing.mode === 'edit' ? editing.hb.name : 'New heartbeat'}
                  </h2>
                  {editing.mode === 'edit' && (
                    <p className="text-xs text-muted-foreground">
                      <code className="rounded bg-muted px-1.5 py-0.5">{editing.hb.slug}</code> ·{' '}
                      <Link href={`/heartbeats/${editing.hb.id}`} className="hover:underline">
                        fire history →
                      </Link>
                    </p>
                  )}
                  {editing.mode === 'edit' && (
                    <p className="text-xs text-muted-foreground" data-testid="heartbeat-maker">
                      Set up by {heartbeatMakerText(editing.hb, viewer, names)}
                    </p>
                  )}
                </div>
                {editing.mode === 'edit' && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* Only the maker fires it (W7a). */}
                    {isHeartbeatMaker(editing.hb, viewer) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setFireTarget(editing.hb)}
                        disabled={pending || editing.hb.status !== 'active'}
                      >
                        <Zap /> Fire now
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onToggle(editing.hb)}
                      disabled={
                        pending ||
                        editing.hb.status === 'completed' ||
                        editing.hb.status === 'cancelled'
                      }
                    >
                      {editing.hb.status === 'active' ? (
                        <>
                          <Pause /> Pause
                        </>
                      ) : (
                        <>
                          <Play /> Resume
                        </>
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive-ink"
                      onClick={() => setDeleteTarget(editing.hb)}
                      disabled={pending}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                )}
              </div>

              <div className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="hb_name">Name</FieldLabel>
                    <Input
                      id="hb_name"
                      value={form.name}
                      onChange={(e) => onName(e.target.value)}
                      aria-describedby={hintId('hb_name')}
                    />
                    <FieldHint id="hb_name">What this heartbeat is called in the list.</FieldHint>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="hb_slug">Slug</FieldLabel>
                    <Input
                      id="hb_slug"
                      aria-describedby={hintId('hb_slug')}
                      value={form.slug}
                      disabled={editing.mode === 'edit'}
                      onChange={(e) => {
                        setSlugTouched(true);
                        setForm((f) => ({
                          ...f,
                          slug: slugify(e.target.value, { allowUnderscore: true, maxLength: 64 }),
                        }));
                      }}
                    />
                    <FieldHint id="hb_slug">
                      The id the <code>heartbeat_fire</code> tool calls it by. Fixed once saved.
                    </FieldHint>
                  </Field>
                </div>

                <Field>
                  <FieldLabel htmlFor="hb_description">Description (optional)</FieldLabel>
                  <Input
                    id="hb_description"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    aria-describedby={hintId('hb_description')}
                  />
                  <FieldHint id="hb_description">
                    A note to yourself about what this one is for — nothing reads it at runtime.
                  </FieldHint>
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="hb_agent">Agent</FieldLabel>
                    {/* Was a raw `<select>` carrying hand-copied input
                        classes: no focus ring, no invalid state, and it drifts
                        from every other control the moment a token changes
                        (§6d). */}
                    <Select
                      value={form.agent_slug}
                      onValueChange={(v) => setForm((f) => ({ ...f, agent_slug: v }))}
                    >
                      <SelectTrigger id="hb_agent" aria-describedby={hintId('hb_agent')}>
                        <SelectValue placeholder="— choose —" />
                      </SelectTrigger>
                      <SelectContent>
                        {agents.map((a) => (
                          <SelectItem key={a.slug} value={a.slug}>
                            {a.name} ({a.slug}, {a.role})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldHint id="hb_agent">
                      Whose model, prompt and tools run the fire — and whose budget pays for it.
                    </FieldHint>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="hb_skill">Skill</FieldLabel>
                    <Select
                      value={form.skill_slug}
                      onValueChange={(slug) => {
                        setForm((f) => {
                          // Pre-fill initial state from the picked skill's
                          // defaultState — but only when the operator
                          // hasn't manually edited the state textarea yet.
                          // Protects in-progress edits if they switch
                          // skills experimentally. Edit mode sets
                          // state_touched=true at fromHeartbeat time so
                          // existing heartbeats never get clobbered.
                          const next: FormState = { ...f, skill_slug: slug };
                          if (!f.state_touched && slug) {
                            const picked = skills.find((sk) => sk.slug === slug);
                            if (picked) {
                              next.state_text = JSON.stringify(picked.defaultState ?? {}, null, 2);
                            }
                          }
                          return next;
                        });
                      }}
                    >
                      <SelectTrigger id="hb_skill" aria-describedby={hintId('hb_skill')}>
                        <SelectValue placeholder="— choose —" />
                      </SelectTrigger>
                      <SelectContent>
                        {skills.map((s) => (
                          <SelectItem key={s.slug} value={s.slug}>
                            {s.name} ({s.slug})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldHint id="hb_skill">
                      The instructions the agent follows on each fire. Picking one pre-fills the
                      state below.
                    </FieldHint>
                  </Field>
                </div>

                {editing.mode === 'edit' && heartbeatStateHidden(editing.hb, viewer) ? (
                  // Another user's state is not sent, and is not edited here.
                  <Field>
                    <FieldLabel>State</FieldLabel>
                    <p
                      className="text-sm text-muted-foreground"
                      data-testid="heartbeat-state-hidden"
                    >
                      {HIDDEN_STATE_TEXT}
                    </p>
                  </Field>
                ) : (
                  <Field data-invalid={!!errors.state_text || undefined}>
                    <FieldLabel htmlFor="state_text">Initial state (JSON)</FieldLabel>
                    <Textarea
                      id="state_text"
                      aria-invalid={!!errors.state_text || undefined}
                      aria-describedby={errors.state_text ? 'state_text-error' : undefined}
                      value={form.state_text}
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          state_text: e.target.value,
                          state_touched: true,
                          state_edited: true,
                        }))
                      }
                      rows={6}
                      className="w-full rounded-md border bg-transparent px-3 py-2 font-mono text-xs"
                      placeholder={'{\n  "answered": [],\n  "expecting_reply": false\n}'}
                    />
                    <p className="text-xs text-muted-foreground">
                      Pre-fills from the chosen skill&apos;s default state on first pick. Edits here
                      only affect this heartbeat. When editing, the state is saved only if you
                      change it here, so state the heartbeat wrote meanwhile is kept. See how state
                      works in{' '}
                      <a
                        href="https://docs.mantle-ai.tech/help/heartbeats/#technical"
                        className="underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        the heartbeat docs
                      </a>
                      .
                    </p>
                    <FieldError id="state_text-error">{errors.state_text}</FieldError>
                  </Field>
                )}

                <fieldset className="space-y-3 rounded-md border p-4">
                  <legend className="px-1 text-sm font-medium">Schedule</legend>
                  {form.is_cron_locked && (
                    <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning-ink">
                      <strong>This heartbeat uses a cron schedule</strong>, which isn&apos;t
                      supported in v1 of the heartbeats form. Editing the schedule here would
                      silently coerce to <code>manual</code> and lose the cron expression — so
                      it&apos;s locked.
                      <br />
                      To change this heartbeat&apos;s schedule, either edit the row directly via
                      SQL, or delete + recreate it with one of the v1-supported schedule kinds.
                    </div>
                  )}
                  {/* One RadioGroup, not three loose inputs. The raw ones carried no
                      `name`, so the browser never treated them as a group: each was
                      its own tab stop and the arrow keys did nothing. The group owns
                      the roving tabindex, so the set is one stop and arrows move
                      within it — and `disabled` on the group covers every item. */}
                  <RadioGroup
                    className={'flex flex-wrap gap-3' + (form.is_cron_locked ? ' opacity-50' : '')}
                    value={form.schedule_kind}
                    disabled={form.is_cron_locked}
                    onValueChange={(v) =>
                      setForm((f) => ({ ...f, schedule_kind: v as FormState['schedule_kind'] }))
                    }
                  >
                    {(['interval', 'once', 'manual'] as const).map((k) => (
                      <div key={k} className="flex items-center gap-2 text-sm">
                        <RadioGroupItem id={`hb_schedule_kind_${k}`} value={k} />
                        <Label htmlFor={`hb_schedule_kind_${k}`} className="font-normal">
                          {k}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  {form.schedule_kind === 'interval' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field data-invalid={!!errors.hb_every || undefined}>
                        <FieldLabel htmlFor="hb_every">Every (minutes)</FieldLabel>
                        <Input
                          id="hb_every"
                          type="number"
                          min="1"
                          value={form.schedule_every_minutes}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, schedule_every_minutes: e.target.value }))
                          }
                          aria-invalid={!!errors.hb_every || undefined}
                          aria-describedby={
                            errors.hb_every ? 'hb_every-error hb_every-hint' : 'hb_every-hint'
                          }
                        />
                        <FieldHint
                          id="hb_every"
                          warn="Every fire is a full agent turn — a short interval bills around the clock."
                        >
                          How often this heartbeat wakes up.
                        </FieldHint>
                        <FieldError id="hb_every-error">{errors.hb_every}</FieldError>
                      </Field>
                      <Field>
                        <FieldLabel htmlFor="hb_jitter">Jitter ± (minutes)</FieldLabel>
                        <Input
                          id="hb_jitter"
                          type="number"
                          min="0"
                          value={form.schedule_jitter_minutes}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, schedule_jitter_minutes: e.target.value }))
                          }
                          aria-describedby={hintId('hb_jitter')}
                        />
                        <FieldHint id="hb_jitter">
                          Random slack around the interval so several heartbeats don&apos;t all fire
                          on the same minute.
                        </FieldHint>
                      </Field>
                    </div>
                  )}
                  {form.schedule_kind === 'once' && (
                    <Field data-invalid={!!errors.schedule_at || undefined}>
                      {/* A `DateTimePicker`, not an `<input>`, so there is no
                          id to mark or point `aria-describedby` at — the Field
                          carries the state and the message instead. */}
                      <FieldLabel>Fire at</FieldLabel>
                      <FieldHint>Runs once at this moment, then goes idle.</FieldHint>
                      <DateTimePicker
                        value={form.schedule_at ? new Date(form.schedule_at) : null}
                        onChange={(d) =>
                          setForm((f) => ({
                            ...f,
                            schedule_at: d ? isoToLocalInput(d.toISOString()) : '',
                          }))
                        }
                        placeholder="Pick a date & time"
                      />
                      <FieldError id="schedule_at-error">{errors.schedule_at}</FieldError>
                    </Field>
                  )}
                  {form.schedule_kind === 'manual' && (
                    <p className="text-xs text-muted-foreground">
                      Only fires via the &quot;Fire now&quot; button or the heartbeat_fire tool. No
                      auto-schedule.
                    </p>
                  )}
                </fieldset>

                <fieldset className="space-y-3 rounded-md border p-4">
                  <legend className="px-1 text-sm font-medium">
                    Surface (where the reply goes)
                  </legend>
                  <RadioGroup
                    className="flex gap-4"
                    value={form.surface_kind}
                    onValueChange={(v) =>
                      setForm((f) => ({ ...f, surface_kind: v as FormState['surface_kind'] }))
                    }
                  >
                    {(['telegram', 'web'] as const).map((k) => (
                      <div key={k} className="flex items-center gap-2 text-sm">
                        <RadioGroupItem id={`hb_surface_kind_${k}`} value={k} />
                        <Label htmlFor={`hb_surface_kind_${k}`} className="font-normal">
                          {k}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  {form.surface_kind === 'telegram' && (
                    <Field data-invalid={!!errors.hb_chat_id || undefined}>
                      <FieldLabel htmlFor="hb_chat_id">Telegram chat_id</FieldLabel>
                      <Input
                        id="hb_chat_id"
                        value={form.surface_chat_id}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, surface_chat_id: e.target.value }))
                        }
                        placeholder="e.g. 123456789"
                        aria-invalid={!!errors.hb_chat_id || undefined}
                        aria-describedby={
                          errors.hb_chat_id ? 'hb_chat_id-error hb_chat_id-hint' : 'hb_chat_id-hint'
                        }
                      />
                      <FieldHint id="hb_chat_id">
                        Which chat the reply lands in. Wrong id and the fire runs but nobody sees
                        it.
                      </FieldHint>
                      <FieldError id="hb_chat_id-error">{errors.hb_chat_id}</FieldError>
                    </Field>
                  )}
                </fieldset>

                <fieldset className="space-y-3 rounded-md border p-4">
                  <legend className="px-1 text-sm font-medium">
                    Gates — when is it appropriate to fire?
                  </legend>
                  {/* `applyPreset` does more than set the field — it fills the gate
                      inputs below — so the group calls it rather than setForm. */}
                  <RadioGroup
                    className="flex flex-wrap gap-3 text-sm"
                    value={form.gate_preset}
                    onValueChange={(v) => applyPreset(v as GatePreset)}
                  >
                    {(['none', 'sensible', 'custom'] as const).map((p) => (
                      <div key={p} className="flex items-center gap-2">
                        <RadioGroupItem id={`hb_gate_preset_${p}`} value={p} />
                        <Label htmlFor={`hb_gate_preset_${p}`} className="font-normal">
                          {p === 'sensible' ? 'sensible defaults' : p}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  <p className="text-xs text-muted-foreground">
                    No system-wide defaults. Blank fields mean &quot;no gate of this kind&quot;.
                    &quot;Sensible defaults&quot; fills in 15min idle, 22:00–07:00 quiet hours
                    (profile tz), 30min cooldown.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field>
                      <FieldLabel htmlFor="hb_min_idle">Min idle (minutes)</FieldLabel>
                      <Input
                        id="hb_min_idle"
                        type="number"
                        min="0"
                        value={form.min_idle_minutes}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, min_idle_minutes: e.target.value }))
                        }
                        aria-describedby={hintId('hb_min_idle')}
                      />
                      <FieldHint id="hb_min_idle">
                        Stay quiet unless you&apos;ve been silent this long — stops it interrupting
                        mid-conversation.
                      </FieldHint>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="hb_cooldown">Cooldown (minutes)</FieldLabel>
                      <Input
                        id="hb_cooldown"
                        type="number"
                        min="0"
                        value={form.cooldown_minutes}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, cooldown_minutes: e.target.value }))
                        }
                        aria-describedby={hintId('hb_cooldown')}
                      />
                      <FieldHint
                        id="hb_cooldown"
                        warn="Leave it at 0 and a short interval can fire back-to-back."
                      >
                        Minimum gap between two fires of this heartbeat.
                      </FieldHint>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="hb_quiet_from">Quiet from (HH:MM)</FieldLabel>
                      <Input
                        id="hb_quiet_from"
                        value={form.quiet_from}
                        placeholder="22:00"
                        onChange={(e) => setForm((f) => ({ ...f, quiet_from: e.target.value }))}
                        aria-describedby={hintId('hb_quiet_from')}
                      />
                      <FieldHint id="hb_quiet_from">
                        Start of the window where it never fires. Blank = no quiet hours.
                      </FieldHint>
                    </Field>
                    <Field>
                      <FieldLabel htmlFor="hb_quiet_to">Quiet to (HH:MM)</FieldLabel>
                      <Input
                        id="hb_quiet_to"
                        value={form.quiet_to}
                        placeholder="07:00"
                        onChange={(e) => setForm((f) => ({ ...f, quiet_to: e.target.value }))}
                        aria-describedby={hintId('hb_quiet_to')}
                      />
                      <FieldHint id="hb_quiet_to">
                        End of that window. May wrap past midnight.
                      </FieldHint>
                    </Field>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="hb_quiet_tz">Quiet tz (IANA, blank = profile tz)</Label>
                      <Input
                        id="hb_quiet_tz"
                        value={form.quiet_tz}
                        placeholder="Africa/Johannesburg"
                        onChange={(e) => setForm((f) => ({ ...f, quiet_tz: e.target.value }))}
                        aria-describedby={hintId('hb_quiet_tz')}
                      />
                      <FieldHint id="hb_quiet_tz">
                        Which clock the quiet hours above are read in.
                      </FieldHint>
                    </div>
                  </div>
                </fieldset>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field>
                    <FieldLabel>Earliest at (optional)</FieldLabel>
                    <FieldHint>
                      Don&apos;t fire before this moment — useful for arming something ahead of
                      time.
                    </FieldHint>
                    <DateTimePicker
                      value={form.earliest_at ? new Date(form.earliest_at) : null}
                      onChange={(d) =>
                        setForm((f) => ({
                          ...f,
                          earliest_at: d ? isoToLocalInput(d.toISOString()) : '',
                        }))
                      }
                      placeholder="No earliest bound"
                      clearable
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="hb_max_fires">Max fires (blank = unbounded)</FieldLabel>
                    <Input
                      id="hb_max_fires"
                      type="number"
                      min="1"
                      value={form.max_fires}
                      onChange={(e) => setForm((f) => ({ ...f, max_fires: e.target.value }))}
                      aria-describedby={hintId('hb_max_fires')}
                    />
                    <FieldHint
                      id="hb_max_fires"
                      warn="Blank means it runs forever until you disable it."
                    >
                      Retires the heartbeat after this many fires.
                    </FieldHint>
                  </Field>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button variant="outline" onClick={close} disabled={pending}>
                  Cancel
                </Button>
                <Button onClick={submit} disabled={pending}>
                  {editing.mode === 'edit' ? 'Save' : 'Create'}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
              Select a heartbeat to edit, or create a new one.
            </div>
          )
        }
      />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Its fire history goes with it. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={fireTarget !== null} onOpenChange={(o) => !o && setFireTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Fire “{fireTarget?.name}” now?</AlertDialogTitle>
            <AlertDialogDescription>
              Gates (idle / quiet / cooldown) are bypassed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmFire}>Fire now</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
