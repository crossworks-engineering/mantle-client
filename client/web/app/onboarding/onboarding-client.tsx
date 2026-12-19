'use client';

import { useEffect, useState } from 'react';
import { TimezoneSelect } from '@/components/ui/timezone-select';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Contact,
  ExternalLink,
  FolderTree,
  Loader2,
  MessagesSquare,
  Sparkles,
  X,
} from 'lucide-react';
// Import the browser-safe LEAVES directly, NOT the @mantle/content barrel —
// the barrel pulls identity-context → @mantle/db (postgres) into the client
// bundle. Same discipline as contacts-format / journal-options.
import {
  PURPOSE_ARCHETYPES,
  type PurposeArchetype,
} from '@mantle/content-core/onboarding-questions';
import {
  PERSONA_PRESETS,
  DEFAULT_PERSONA_NAMES,
  type PersonaGender,
  type PersonaPresetKey,
} from '@mantle/content-core/persona-bank';
import { Button } from '@mantle/web-ui/ui/button';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Input } from '@mantle/web-ui/ui/input';
import { SecretInput } from '@mantle/web-ui/ui/secret-input';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { Field, FieldLabel } from '@mantle/web-ui/ui/field';
import { FieldHint, hintId } from '@mantle/web-ui/ui/field-hint';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Slider } from '@mantle/web-ui/ui/slider';
import { RadioGroup, RadioGroupCard, RadioGroupItem } from '@mantle/web-ui/ui/radio-group';
import { ToastProvider, useToast } from '@mantle/web-ui/ui/toast';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { PurposeFieldNote } from '@/components/purpose-field-note';
import type { Shell } from '@mantle/client-types';
import { isOwnerShell, onboardingExit } from '@/lib/workspaces';
import { OWNER_ONLY_PROMPT_TEXT } from '@/lib/profile-owner-fields';
import { checkPurpose } from '@/lib/purpose-input';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { play } from '@/lib/sounds/play';

type SanityCheck = { label: string; ok: boolean; detail: string };

type OnboardingState = {
  onboarded: boolean;
  step: string;
  timezone: string;
  locale: string;
  savedServices: string[];
  assistantAgentId: string | null;
};

/** POST one wizard step to the consolidated dispatcher. */
function onboardingPost<T>(action: string, payload?: Record<string, unknown>): Promise<T> {
  return apiSend<T>('/api/onboarding', 'POST', { action, ...(payload ?? {}) });
}
import type { TestApiKeyResult } from '@mantle/client-types';
import type { ProvisionResult } from '@mantle/client-types';
import {
  ASSISTANT_MODEL_CHOICES,
  WORKER_MODEL_CHOICES,
  type ModelChoice,
} from '@mantle/web-ui/model-choices';
import { TelegramBotSection } from '@/components/telegram/telegram-bot-section';

type StepKey =
  | 'profile'
  | 'openrouter'
  | 'models'
  | 'voice'
  | 'embedding'
  | 'provision'
  | 'sanity'
  | 'purpose'
  | 'personality'
  | 'telegram'
  | 'done';

const STEPS: { key: StepKey; title: string }[] = [
  { key: 'profile', title: 'Welcome' },
  { key: 'openrouter', title: 'Your key' },
  { key: 'models', title: 'Models' },
  { key: 'voice', title: 'Voice' },
  { key: 'embedding', title: 'Memory' },
  { key: 'provision', title: 'Set up' },
  { key: 'sanity', title: 'Check' },
  { key: 'purpose', title: 'Purpose' },
  { key: 'personality', title: 'Personality' },
  { key: 'telegram', title: 'Telegram' },
  { key: 'done', title: 'Done' },
];

/** The look of one choice card (a `RadioGroupCard`), as on Settings > Appearance. */
const CHOICE =
  'flex items-start gap-3 border-border p-3 hover:bg-accent/40 data-[state=checked]:border-primary data-[state=checked]:bg-selected';

function tempWord(t: number): string {
  if (t <= 0.3) return 'Precise';
  if (t <= 0.7) return 'Grounded';
  if (t <= 1.0) return 'Balanced';
  return 'Creative';
}

export function OnboardingClient() {
  return (
    <ToastProvider>
      <OnboardingGate />
    </ToastProvider>
  );
}

/** Data-free gate: fetches the resume state over HTTP, honours the
 *  already-onboarded redirect (with ?force bypass) client-side, then seeds the
 *  wizard. Replaces the props the server page used to pass. */
function OnboardingGate() {
  const router = useRouter();
  const force = useSearchParams().get('force') === '1';
  // The wizard sets up the brain: a login without the settings area (a
  // member or a client typed the address) goes home, where the shell shows
  // it its own screen, not a Retry its refusal answers again.
  const shellQuery = useQuery({
    queryKey: ['shell'],
    queryFn: () => apiFetch<Shell>('/api/shell'),
    retry: 1,
  });
  const exit = onboardingExit(shellQuery.data);
  const stateQuery = useQuery({
    queryKey: ['onboarding'],
    queryFn: () => apiFetch<OnboardingState>('/api/onboarding'),
    // After the shell: a login the wizard is not for asks nothing of it.
    enabled: !shellQuery.isPending && exit === null,
    retry: 1,
  });
  useEffect(() => {
    if (exit) router.replace(exit);
    else if (stateQuery.data?.onboarded && !force) router.replace('/');
  }, [exit, stateQuery.data, force, router]);

  if (
    exit ||
    shellQuery.isPending ||
    stateQuery.isPending ||
    (stateQuery.data?.onboarded && !force)
  ) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (stateQuery.isError && !stateQuery.data) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <p>Couldn&apos;t start onboarding.</p>
        <RowButton onClick={() => stateQuery.refetch()} className="underline">
          Retry
        </RowButton>
      </div>
    );
  }
  const d = stateQuery.data;
  return (
    <Wizard
      initialStep={d.step}
      initialTimezone={d.timezone}
      initialLocale={d.locale}
      savedServices={d.savedServices}
      assistantAgentId={d.assistantAgentId}
      owner={isOwnerShell(shellQuery.data)}
    />
  );
}

function Wizard({
  initialStep,
  initialTimezone,
  initialLocale,
  savedServices,
  assistantAgentId,
  owner,
}: {
  initialStep: string;
  initialTimezone: string;
  initialLocale: string;
  savedServices: string[];
  assistantAgentId: string | null;
  /** The brain owner: only it sets the purpose and the persona (W7a; the
   *  brain answers 403 for anyone else). */
  owner: boolean;
}) {
  const router = useRouter();
  const toast = useToast();

  // Back-compat: a wizard resumed mid-flight may carry the old 'interview' step
  // marker — land it on the renamed 'purpose' step.
  const resumeStep = initialStep === 'interview' ? 'purpose' : initialStep;
  const startIndex = Math.max(
    0,
    STEPS.findIndex((s) => s.key === resumeStep),
  );
  const [index, setIndex] = useState(startIndex === -1 ? 0 : startIndex);
  const step = STEPS[index]!.key;
  const [busy, setBusy] = useState(false);

  // Step 1 — profile
  const [timezone, setTimezone] = useState(initialTimezone);
  const [locale, setLocale] = useState(initialLocale);
  // Optional "what should the assistant call you" — replaces the old interview's
  // name questions; drives the displayName preference.
  const [userName, setUserName] = useState('');
  useEffect(() => {
    // Prefill from the browser when still on defaults.
    try {
      if (initialTimezone === 'UTC') {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (tz) setTimezone(tz);
      }
      if (initialLocale === 'en-GB' && navigator.language) setLocale(navigator.language);
    } catch {
      /* ignore */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Infra pre-flight — probed on mount so a half-started stack (a container
  // that never came up, a missing bucket, a dead job queue) surfaces on step 1,
  // BEFORE any time is invested in the wizard. Blocks Continue while red.
  const [infra, setInfra] = useState<SanityCheck[] | null>(null);
  const [infraBusy, setInfraBusy] = useState(false);
  async function checkInfra() {
    setInfraBusy(true);
    try {
      setInfra(await onboardingPost<SanityCheck[]>('infra'));
    } catch {
      /* stays null — the panel keeps its checking state */
    } finally {
      setInfraBusy(false);
    }
  }
  useEffect(() => {
    void checkInfra();
  }, []);
  const infraDown = infra !== null && infra.some((c) => !c.ok);

  // OpenRouter (required) + an optional dedicated xAI key for voice.
  const [saved, setSaved] = useState<Set<string>>(new Set(savedServices));
  const [orKey, setOrKey] = useState('');
  const [xaiKey, setXaiKey] = useState('');
  const [results, setResults] = useState<Record<string, TestApiKeyResult>>({});

  // Models step — assistant + worker picks (defaults = the manifest defaults,
  // flagged `recommended` in the curated lists) and the route they run on.
  const [mAssistant, setMAssistant] = useState<string>(
    ASSISTANT_MODEL_CHOICES.find((m) => m.recommended)?.id ?? ASSISTANT_MODEL_CHOICES[0]!.id,
  );
  const [mWorker, setMWorker] = useState<string>(
    WORKER_MODEL_CHOICES.find((m) => m.recommended)?.id ?? WORKER_MODEL_CHOICES[0]!.id,
  );
  const [mRoute, setMRoute] = useState<'openrouter' | 'azure'>('openrouter');
  const [azureBaseUrl, setAzureBaseUrl] = useState('');
  const [azureKey, setAzureKey] = useState('');
  const [modelsSaved, setModelsSaved] = useState(false);

  // Memory step — model + route choices. OpenRouter is always the default:
  // it is the one-key path the Models step already runs on. This used to key
  // off `savedServices`, but that is the page-load snapshot, so a key saved a
  // step earlier in THIS session never counted and the step fell to OpenAI.
  const [embProvider, setEmbProvider] = useState<'openrouter' | 'openai'>('openrouter');
  const [embModel, setEmbModel] = useState<'text-embedding-3-large' | 'text-embedding-3-small'>(
    'text-embedding-3-large',
  );
  const [embKey, setEmbKey] = useState('');
  const [embResult, setEmbResult] = useState<TestApiKeyResult | undefined>(undefined);
  const [embConfigured, setEmbConfigured] = useState(false);

  // Step 5 — provision
  const [provision, setProvision] = useState<ProvisionResult | null>(null);
  // The assistant's agent id when provisioning ran THIS session — the
  // `assistantAgentId` prop is a mount-time snapshot (null on a fresh brain)
  // and only covers the resume-after-reload path.
  const [provisionedAgentId, setProvisionedAgentId] = useState<string | null>(null);

  // Step 6 — sanity
  const [sanity, setSanity] = useState<SanityCheck[] | null>(null);

  // Step 7 — purpose: the brain's speciality + a free-text description.
  const [archetype, setArchetype] = useState<string>(PURPOSE_ARCHETYPES[0]!.key);
  const [purposeText, setPurposeText] = useState('');
  const purposeCheck = checkPurpose(purposeText);

  // Step 8 — personality
  const [presetKey, setPresetKey] = useState<PersonaPresetKey>('warm');
  const [gender, setGender] = useState<PersonaGender>('female');
  const [assistantName, setAssistantName] = useState(DEFAULT_PERSONA_NAMES.female);
  const [nameEdited, setNameEdited] = useState(false);
  const [temperature, setTemperature] = useState(0.7);

  // Step 9 — telegram: the bot binding + pairing is handled by the shared
  // <TelegramBotSection> against the assistant agent; no local token state.

  function go(toIndex: number) {
    const next = Math.min(STEPS.length - 1, Math.max(0, toIndex));
    setIndex(next);
    void onboardingPost('step', { step: STEPS[next]!.key });
  }

  // ── key step (shared by openrouter / voice / openai) ──────────────────────
  async function onSaveKey(service: string, value: string) {
    setBusy(true);
    try {
      const res = await onboardingPost<{ saved: boolean; test: TestApiKeyResult }>('saveKey', {
        service,
        plaintext: value,
      });
      if (res.saved) setSaved((s) => new Set(s).add(service));
      setResults((r) => ({ ...r, [service]: res.test }));
      if (res.test.ok) toast.success(`${res.test.provider} key works.`);
      else toast.error(res.test.message);
    } catch (err) {
      // A thrown request (500 etc.) used to vanish silently — always surface it.
      toast.error(err instanceof Error ? err.message : 'Saving the key failed.');
    } finally {
      setBusy(false);
    }
  }
  async function onRetest(service: string) {
    setBusy(true);
    try {
      const t = await onboardingPost<TestApiKeyResult>('testKey', { service });
      setResults((r) => ({ ...r, [service]: t }));
      t.ok ? toast.success(`${t.provider} key works.`) : toast.error(t.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Testing the key failed.');
    } finally {
      setBusy(false);
    }
  }
  // Models step: persist the picks (provision applies them). On the Azure route
  // the server live-probes the endpoint + key before accepting. Returns success
  // so the footer only advances on a clean save.
  async function onSaveModels(): Promise<boolean> {
    setBusy(true);
    try {
      const res = await onboardingPost<{ ok: boolean; message?: string }>('models', {
        assistantModel: mAssistant,
        workerModel: mWorker,
        route: mRoute,
        azureBaseUrl,
        azureKey,
      });
      if (!res.ok) {
        toast.error(res.message ?? 'Could not save model choices.');
        return false;
      }
      setModelsSaved(true);
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Saving model choices failed.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  // Embedder step: point the brain's embedding config at the chosen model +
  // route. A pasted key is saved first; with OpenRouter selected and its key
  // already saved, no key is needed — the server reuses it. The server probes
  // the route at 768 dims before configuring anything.
  async function onSaveEmbedding() {
    setBusy(true);
    try {
      const res = await onboardingPost<{
        saved: boolean;
        configured: boolean;
        test: TestApiKeyResult;
      }>('embedding', { provider: embProvider, model: embModel, plaintext: embKey });
      if (res.saved && embKey.trim()) setSaved((s) => new Set(s).add(embProvider));
      setEmbResult(res.test);
      setEmbConfigured(res.configured);
      if (res.configured) toast.success('Memory search enabled.');
      else if (!res.test.ok) toast.error(res.test.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Configuring embeddings failed.');
    } finally {
      setBusy(false);
    }
  }

  async function onProvision() {
    setBusy(true);
    try {
      const res = await onboardingPost<ProvisionResult & { assistantAgentId?: string | null }>(
        'provision',
      );
      setProvision(res);
      setProvisionedAgentId(res.assistantAgentId ?? null);
      toast.success('Your assistant and workers are set up.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Provisioning failed.');
    } finally {
      setBusy(false);
    }
  }

  async function onRunSanity() {
    setBusy(true);
    try {
      setSanity(await onboardingPost<SanityCheck[]>('sanity'));
    } finally {
      setBusy(false);
    }
  }

  async function onSavePurpose() {
    if (!purposeText.trim()) {
      toast.error('Tell your assistant what this memory core is for.');
      return;
    }
    // The server refuses an over-long purpose (400); say so before the round trip.
    if (purposeCheck.over) {
      toast.error('The description is too long. Keep it to one or two sentences.');
      return;
    }
    setBusy(true);
    try {
      const res = await onboardingPost<{ ok: boolean; error?: string }>('purpose', {
        archetype,
        purpose: purposeText,
      });
      if (!res.ok) {
        play('danger');
        return toast.error(res.error ?? 'Could not save.');
      }
      play('success');
      toast.success('Purpose saved.');
      go(index + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function onSavePersona() {
    setBusy(true);
    try {
      const res = await onboardingPost<{ ok: boolean; error?: string }>('persona', {
        presetKey,
        assistantName,
        gender,
        temperature,
      });
      if (!res.ok) return toast.error(res.error ?? 'Could not save.');
      toast.success(`${assistantName} is ready.`);
      go(index + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function onFinish() {
    setBusy(true);
    try {
      // The server refuses to finish if there's no enabled assistant yet (no
      // OpenRouter key / provisioning didn't run). Surface that and keep the
      // user in the wizard rather than dropping them into a dead app.
      const res = await onboardingPost<{ ok: boolean; error?: string }>('finish');
      if (!res.ok) {
        toast.error(res.error ?? 'Finish the setup step first.');
        return;
      }
      router.push('/assistant');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  // Sync default assistant name to gender unless the user typed their own.
  function onGender(g: PersonaGender) {
    setGender(g);
    if (!nameEdited) setAssistantName(DEFAULT_PERSONA_NAMES[g]);
  }
  function onPreset(k: PersonaPresetKey) {
    setPresetKey(k);
    const p = PERSONA_PRESETS.find((x) => x.key === k);
    if (p) setTemperature(p.temperature);
  }

  const orSaved = saved.has('openrouter');

  return (
    <div className="flex w-full flex-col gap-6">
      <Header index={index} />

      <div className="min-h-[18rem]">
        {step === 'profile' && (
          <div className="space-y-4">
            <StepShell
              title="Welcome to MantleOS"
              blurb="Your own private AI memory core. A few quick steps."
            >
              <Field>
                <FieldLabel htmlFor="onb-name">Your name</FieldLabel>
                <Input
                  id="onb-name"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="e.g. Alex"
                  aria-describedby={hintId('onb-name')}
                />
                <FieldHint id="onb-name">Optional. What your assistant should call you.</FieldHint>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="onb-timezone">Time zone</FieldLabel>
                  <TimezoneSelect
                    id="onb-timezone"
                    value={timezone}
                    onValueChange={setTimezone}
                    placeholder="Africa/Johannesburg"
                    aria-describedby={hintId('onb-timezone')}
                  />
                  <FieldHint id="onb-timezone">
                    So “tomorrow at 3pm” means the right thing.
                  </FieldHint>
                </Field>
                <Field>
                  <FieldLabel htmlFor="onb-locale">Locale</FieldLabel>
                  <Input
                    id="onb-locale"
                    value={locale}
                    onChange={(e) => setLocale(e.target.value)}
                    placeholder="en-GB"
                    aria-describedby={hintId('onb-locale')}
                  />
                  <FieldHint id="onb-locale">How dates and numbers are formatted.</FieldHint>
                </Field>
              </div>
            </StepShell>

            {/* Infra pre-flight: if the stack is half-up there's no point
                continuing; failures block the footer's Continue. */}
            <SectionCard
              title="System status"
              actions={
                <Button variant="ghost" size="sm" onClick={checkInfra} disabled={infraBusy}>
                  {infraBusy ? <Loader2 className="animate-spin" /> : null} Re-check
                </Button>
              }
            >
              {infra === null ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Checking that all services are
                  running…
                </p>
              ) : (
                <div className="space-y-1.5">
                  {infra.map((c) => (
                    <div key={c.label} className="flex items-start gap-2 text-sm">
                      {c.ok ? (
                        <Check className="mt-0.5 size-4 shrink-0 text-primary-ink" />
                      ) : (
                        <X className="mt-0.5 size-4 shrink-0 text-destructive-ink" />
                      )}
                      <span>
                        <span className="font-medium">{c.label}</span>{' '}
                        <span className="text-muted-foreground">— {c.detail}</span>
                      </span>
                    </div>
                  ))}
                  {infraDown && (
                    <p className="pt-1 text-sm text-destructive-ink">
                      Some services are down. Run <code>scripts/sanity.sh</code> on the server, then
                      Re-check.
                    </p>
                  )}
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {step === 'openrouter' && (
          <KeyStep
            title="Add your OpenRouter key"
            blurb="One key runs chat, indexing, images and voice."
            service="openrouter"
            label="OpenRouter API key"
            link="https://openrouter.ai/keys"
            value={orKey}
            onChange={setOrKey}
            saved={saved.has('openrouter')}
            result={results['openrouter']}
            onSave={() => onSaveKey('openrouter', orKey)}
            onRetest={() => onRetest('openrouter')}
            busy={busy}
          />
        )}

        {step === 'models' && (
          <StepShell
            title="Choose your models"
            blurb="A model to talk to and a fast one for indexing. Change later."
          >
            <div className="space-y-6">
              <ModelChoiceCards
                label="Assistant: the model you talk to"
                choices={ASSISTANT_MODEL_CHOICES}
                value={mAssistant}
                onChange={setMAssistant}
                azureOnly={mRoute === 'azure'}
              />
              <ModelChoiceCards
                label="Workers: fast indexing of what you add"
                choices={WORKER_MODEL_CHOICES}
                value={mWorker}
                onChange={setMWorker}
                azureOnly={mRoute === 'azure'}
              />

              <div className="space-y-1.5">
                <p className="text-sm font-medium">Runs via</p>
                <RadioGroup
                  aria-label="Models run via"
                  value={mRoute}
                  onValueChange={(v) => {
                    const r = v as 'openrouter' | 'azure';
                    setMRoute(r);
                    setModelsSaved(false);
                    if (r === 'azure') {
                      // Azure serves OpenAI-family models only — snap any
                      // non-eligible pick to the first Azure-capable card.
                      if (!ASSISTANT_MODEL_CHOICES.find((m) => m.id === mAssistant)?.azure) {
                        setMAssistant(ASSISTANT_MODEL_CHOICES.find((m) => m.azure)!.id);
                      }
                      if (!WORKER_MODEL_CHOICES.find((m) => m.id === mWorker)?.azure) {
                        setMWorker(WORKER_MODEL_CHOICES.find((m) => m.azure)!.id);
                      }
                    }
                  }}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  <RadioGroupCard value="openrouter" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">OpenRouter</span>
                      <span className="block text-xs text-muted-foreground">
                        One key, one bill, failover between hosts.
                      </span>
                    </span>
                  </RadioGroupCard>
                  <RadioGroupCard value="azure" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">Azure OpenAI</span>
                      <span className="block text-xs text-muted-foreground">
                        Your own Azure tenant. OpenAI models only.
                      </span>
                    </span>
                  </RadioGroupCard>
                </RadioGroup>
              </div>

              {mRoute === 'azure' && (
                <div className="space-y-3">
                  <Field>
                    <FieldLabel htmlFor="onb-azure-url">Azure OpenAI endpoint</FieldLabel>
                    <Input
                      id="onb-azure-url"
                      value={azureBaseUrl}
                      onChange={(e) => setAzureBaseUrl(e.target.value)}
                      placeholder="https://your-resource.openai.azure.com/openai/v1"
                      aria-describedby={hintId('onb-azure-url')}
                    />
                    <FieldHint id="onb-azure-url">
                      The v1 endpoint. Name each deployment after its model.
                    </FieldHint>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="onb-azure-key">Azure OpenAI API key</FieldLabel>
                    <SecretInput
                      id="onb-azure-key"
                      noun="key"
                      autoComplete="off"
                      placeholder="Paste your Azure key"
                      value={azureKey}
                      onChange={(e) => setAzureKey(e.target.value)}
                    />
                  </Field>
                </div>
              )}

              {modelsSaved && (
                <p className="flex items-center gap-2 text-sm text-primary-ink">
                  <Check className="size-4" /> Model choices saved. They apply at setup.
                </p>
              )}
            </div>
          </StepShell>
        )}

        {step === 'voice' && (
          <StepShell
            title="Voice"
            blurb="Voice works on OpenRouter. An xAI key is optional; skip to keep it."
          >
            <KeyFields
              service="xai"
              label="xAI (Grok) API key"
              link="https://console.x.ai"
              value={xaiKey}
              onChange={setXaiKey}
              saved={saved.has('xai')}
              result={results['xai']}
              onSave={() => onSaveKey('xai', xaiKey)}
              onRetest={() => onRetest('xai')}
              busy={busy}
            />
          </StepShell>
        )}

        {step === 'embedding' && (
          <StepShell
            title="Memory search (embeddings)"
            blurb="Indexes what you add for search. Changing it later re-indexes all."
          >
            <div className="space-y-5">
              <div className="space-y-1.5">
                <p className="text-sm font-medium">Model</p>
                <RadioGroup
                  aria-label="Embedding model"
                  value={embModel}
                  onValueChange={(v) => setEmbModel(v as typeof embModel)}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  <RadioGroupCard value="text-embedding-3-large" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">
                        text-embedding-3-large · recommended
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Best recall. About $0.13 per million tokens.
                      </span>
                    </span>
                  </RadioGroupCard>
                  <RadioGroupCard value="text-embedding-3-small" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">
                        text-embedding-3-small · budget
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        About 6× cheaper, with somewhat lower recall.
                      </span>
                    </span>
                  </RadioGroupCard>
                </RadioGroup>
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-medium">Runs via</p>
                <RadioGroup
                  aria-label="Embeddings run via"
                  value={embProvider}
                  onValueChange={(v) => {
                    setEmbProvider(v as typeof embProvider);
                    setEmbResult(undefined);
                    setEmbConfigured(false);
                  }}
                  className="grid gap-2 sm:grid-cols-2"
                >
                  <RadioGroupCard value="openrouter" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">
                        OpenRouter{saved.has('openrouter') ? ' · uses your saved key' : ''}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        One key and one bill for chat and embeddings.
                      </span>
                    </span>
                  </RadioGroupCard>
                  <RadioGroupCard value="openai" className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">
                        OpenAI (direct){saved.has('openai') ? ' · uses your saved key' : ''}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        Straight to OpenAI, on OpenAI billing.
                      </span>
                    </span>
                  </RadioGroupCard>
                </RadioGroup>
              </div>

              {!saved.has(embProvider) && (
                <Field>
                  <FieldLabel htmlFor="onb-emb-key">
                    {embProvider === 'openrouter' ? 'OpenRouter API key' : 'OpenAI API key'}
                  </FieldLabel>
                  <SecretInput
                    id="onb-emb-key"
                    noun="key"
                    autoComplete="off"
                    placeholder="Paste your key"
                    value={embKey}
                    onChange={(e) => setEmbKey(e.target.value)}
                  />
                </Field>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={onSaveEmbedding}
                  disabled={busy || (!saved.has(embProvider) && !embKey.trim())}
                  size="sm"
                >
                  {busy ? <Loader2 className="animate-spin" /> : null} Enable memory search
                </Button>
                {!saved.has(embProvider) && (
                  <a
                    className="ml-auto flex items-center gap-1 text-xs text-primary-ink underline-offset-2 hover:underline"
                    href={
                      embProvider === 'openrouter'
                        ? 'https://openrouter.ai/keys'
                        : 'https://platform.openai.com/api-keys'
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Get a key <ExternalLink className="size-3" />
                  </a>
                )}
              </div>

              {embResult && (
                <p
                  className={
                    'flex items-center gap-2 text-sm ' +
                    (embConfigured ? 'text-primary-ink' : 'text-destructive-ink')
                  }
                >
                  {embConfigured ? <Check className="size-4" /> : <X className="size-4" />}
                  {embConfigured
                    ? `Memory search enabled — ${embModel} via ${embProvider === 'openrouter' ? 'OpenRouter' : 'OpenAI'}.`
                    : embResult.message}
                </p>
              )}

              <p className="text-xs text-muted-foreground">
                Skip to leave memory search off. A local embedder is in Settings → Embedding.
              </p>
            </div>
          </StepShell>
        )}

        {step === 'provision' && (
          <StepShell
            title="Set up your assistant"
            blurb="Creates your assistant and the workers that index what you add."
          >
            {!provision ? (
              <Button onClick={onProvision} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Set up my assistant
              </Button>
            ) : (
              <div className="space-y-3 text-sm">
                <ul className="space-y-1.5">
                  {provision.createdAgent && (
                    <li className="flex items-center gap-2">
                      <Check className="size-4 text-primary-ink" /> Assistant “
                      {provision.createdAgent.name}” created
                    </li>
                  )}
                  {provision.createdWorkers.map((w) => (
                    <li key={w.kind} className="flex items-center gap-2">
                      <Check className="size-4 text-primary-ink" /> {w.name}{' '}
                      <span className="text-muted-foreground">
                        ({w.provider} · {w.model})
                      </span>
                    </li>
                  ))}
                  {provision.seededSpecialists.length > 0 && (
                    <li className="flex items-center gap-2">
                      <Check className="size-4 text-primary-ink" /> Specialists wired up:{' '}
                      <span className="text-muted-foreground">
                        {provision.seededSpecialists.join(' · ')}
                      </span>
                    </li>
                  )}
                </ul>
                {provision.skipped.length > 0 && (
                  <ul className="space-y-1 text-muted-foreground">
                    {provision.skipped.map((s) => (
                      <li key={s} className="flex items-center gap-2">
                        <X className="size-3.5" /> Skipped: {s}
                      </li>
                    ))}
                  </ul>
                )}
                {/* Re-run is safe (idempotent) — picks up any keys you added since. */}
                <Button variant="ghost" size="sm" onClick={onProvision} disabled={busy}>
                  Run setup again
                </Button>
              </div>
            )}
          </StepShell>
        )}

        {step === 'sanity' && (
          <StepShell title="Make sure it all works" blurb="A quick check of everything you set up.">
            {sanity === null ? (
              <Button onClick={onRunSanity} disabled={busy}>
                {busy ? <Loader2 className="animate-spin" /> : <Check />} Run the checks
              </Button>
            ) : (
              <div className="space-y-2">
                {sanity.map((c) => (
                  <div key={c.label} className="flex items-start gap-2 text-sm">
                    {c.ok ? (
                      <Check className="mt-0.5 size-4 shrink-0 text-primary-ink" />
                    ) : (
                      <X className="mt-0.5 size-4 shrink-0 text-destructive-ink" />
                    )}
                    <span>
                      <span className="font-medium">{c.label}</span>{' '}
                      <span className="text-muted-foreground">— {c.detail}</span>
                    </span>
                  </div>
                ))}
                <Button variant="ghost" size="sm" onClick={onRunSanity} disabled={busy}>
                  Re-run
                </Button>
              </div>
            )}
          </StepShell>
        )}

        {(step === 'purpose' || step === 'personality') && !owner && (
          <StepShell
            title={
              step === 'purpose' ? 'What is this memory core for?' : 'Your assistant’s character'
            }
            blurb={
              step === 'purpose'
                ? OWNER_ONLY_PROMPT_TEXT
                : 'The assistant’s persona is the memory core owner’s to set.'
            }
          >
            <p className="text-sm text-muted-foreground" data-testid="onboarding-owner-only">
              The memory core owner sets this. Continue to the next step.
            </p>
          </StepShell>
        )}

        {step === 'purpose' && owner && (
          <StepShell
            title="What is this memory core for?"
            blurb="Pick a speciality, then say in a sentence what it is for."
          >
            <div className="space-y-5">
              <RadioGroup
                aria-label="Speciality"
                value={archetype}
                onValueChange={setArchetype}
                className="grid gap-2 sm:grid-cols-2"
              >
                {PURPOSE_ARCHETYPES.map((a: PurposeArchetype) => (
                  <RadioGroupCard key={a.key} value={a.key} className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">{a.label}</span>
                      <span className="block text-xs text-muted-foreground">{a.blurb}</span>
                    </span>
                  </RadioGroupCard>
                ))}
              </RadioGroup>

              <Field>
                <FieldLabel htmlFor="onb-purpose">What this memory core is for *</FieldLabel>
                <Textarea
                  id="onb-purpose"
                  rows={3}
                  placeholder="e.g. Analyse RBI inspection reports and answer questions about asset integrity for a refinery."
                  value={purposeText}
                  onChange={(e) => setPurposeText(e.target.value)}
                  aria-invalid={purposeCheck.over || undefined}
                  aria-describedby="purpose-note"
                />
                <PurposeFieldNote id="purpose-note" check={purposeCheck} inWizard />
              </Field>
            </div>
          </StepShell>
        )}

        {step === 'personality' && owner && (
          <StepShell
            title="Shape your assistant’s character"
            blurb="Pick a personality, a name and how creative it is."
          >
            <div className="space-y-5">
              <RadioGroup
                aria-label="Personality"
                value={presetKey}
                onValueChange={(v) => onPreset(v as PersonaPresetKey)}
                className="grid gap-2 sm:grid-cols-2"
              >
                {PERSONA_PRESETS.map((p) => (
                  <RadioGroupCard key={p.key} value={p.key} className={CHOICE}>
                    <span>
                      <span className="block text-sm font-medium">{p.label}</span>
                      <span className="block text-xs text-muted-foreground">{p.blurb}</span>
                    </span>
                  </RadioGroupCard>
                ))}
              </RadioGroup>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="onb-assistant-name">Name</FieldLabel>
                  <Input
                    id="onb-assistant-name"
                    aria-describedby={hintId('onb-assistant-name')}
                    value={assistantName}
                    onChange={(e) => {
                      setAssistantName(e.target.value);
                      setNameEdited(true);
                    }}
                  />
                  <FieldHint id="onb-assistant-name">What your assistant is called.</FieldHint>
                </Field>
                <Field>
                  <FieldLabel id="onb-gender-label">Gender</FieldLabel>
                  <RadioGroup
                    aria-labelledby="onb-gender-label"
                    aria-describedby={hintId('onb-gender')}
                    value={gender}
                    onValueChange={(v) => onGender(v as PersonaGender)}
                    className="flex gap-4 pt-2"
                  >
                    <label className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value="female" /> Female
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <RadioGroupItem value="male" /> Male
                    </label>
                  </RadioGroup>
                  <FieldHint id="onb-gender">Shapes the persona and the spoken voice.</FieldHint>
                </Field>
              </div>

              <Field>
                <FieldLabel id="onb-creativity-label">Creativity</FieldLabel>
                <div className="flex items-center gap-3">
                  <Slider
                    min={0}
                    max={1}
                    step={0.1}
                    value={[temperature]}
                    onValueChange={([v]) => setTemperature(v ?? 0)}
                    className="flex-1 py-1.5"
                    aria-label="Creativity"
                  />
                  <span className="w-24 text-right text-xs">
                    <span className="font-medium">{tempWord(temperature)}</span>
                    <span className="ml-1 tabular-nums text-muted-foreground">
                      {temperature.toFixed(1)}
                    </span>
                  </span>
                </div>
                <FieldHint>Lower is more precise; higher is more varied.</FieldHint>
              </Field>
            </div>
          </StepShell>
        )}

        {step === 'telegram' && (
          <StepShell
            title="Reach your assistant on Telegram"
            blurb="Optional. Talk to your assistant from your phone."
          >
            <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>
                In Telegram, message{' '}
                <a
                  className="text-primary-ink underline-offset-2 hover:underline"
                  href="https://t.me/BotFather"
                  target="_blank"
                  rel="noreferrer"
                >
                  @BotFather
                </a>{' '}
                and send <code>/newbot</code>.
              </li>
              <li>Pick a name and username, then copy the token it gives you.</li>
              <li>Paste the token below and connect, then enter the code your bot sends.</li>
            </ol>
            {(provisionedAgentId ?? assistantAgentId) ? (
              // Same connect, pair and manage flow as /settings/agents, bound to
              // the assistant. The bot starts polling on connect; a DM gets a
              // pairing code the signed-in user enters here (W7d).
              <TelegramBotSection agentId={(provisionedAgentId ?? assistantAgentId)!} />
            ) : (
              <p className="text-sm text-muted-foreground">
                Finish the setup step first. Add Telegram later in Settings → Agents.
              </p>
            )}
          </StepShell>
        )}

        {step === 'done' && (
          <StepShell
            title="You’re all set 🌿"
            blurb="It indexes whatever you add. Three things worth knowing:"
          >
            <ul className="space-y-3">
              <NextStep icon={FolderTree} title="Feed it files">
                Drop documents into <strong className="font-medium text-foreground">Files</strong>.
                Ask about one as soon as it lands.
              </NextStep>
              <NextStep icon={Contact} title="Email needs contacts first">
                Mail comes in only from people on your{' '}
                <strong className="font-medium text-foreground">Contacts</strong> list, plus your
                own.
              </NextStep>
              <NextStep icon={MessagesSquare} title="Then just ask">
                Notes, tasks, pages and reminders: just ask in chat.
              </NextStep>
            </ul>
            <Button onClick={onFinish} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Talk to your assistant
            </Button>
          </StepShell>
        )}
      </div>

      {/* ── footer nav ───────────────────────────────────────────────── */}
      <Footer
        index={index}
        busy={busy}
        canBack={index > 0 && step !== 'done'}
        onBack={() => go(index - 1)}
        primary={(() => {
          switch (step) {
            case 'profile':
              return {
                label: 'Continue',
                // A red infra panel means the stack is half-up — onboarding
                // would fail later in confusing ways, so don't let it start.
                disabled: infraDown,
                onClick: async () => {
                  setBusy(true);
                  const res = await onboardingPost<{ ok: boolean; error?: string }>('profile', {
                    timezone,
                    locale,
                    displayName: userName,
                  });
                  setBusy(false);
                  if (!res.ok) return toast.error(res.error ?? 'Could not save.');
                  go(index + 1);
                },
              };
            case 'openrouter': {
              // Require a saved key, and if it's been tested, require a PASS —
              // so a saved-but-invalid key can't slip through. (An untested but
              // saved key still proceeds; the sanity step will catch a dud.)
              const t = results['openrouter'];
              return {
                label: 'Continue',
                disabled: !orSaved || (t !== undefined && !t.ok),
                onClick: () => go(index + 1),
              };
            }
            case 'models':
              return {
                label: 'Save & continue',
                disabled: mRoute === 'azure' && !azureBaseUrl.trim(),
                onClick: async () => {
                  if (await onSaveModels()) go(index + 1);
                },
              };
            case 'voice':
              return { label: 'Continue', onClick: () => go(index + 1) };
            case 'embedding':
              return { label: 'Continue', onClick: () => go(index + 1) };
            case 'provision':
              return { label: 'Continue', disabled: !provision, onClick: () => go(index + 1) };
            case 'sanity':
              return { label: 'Continue', onClick: () => go(index + 1) };
            case 'purpose':
              return owner
                ? { label: 'Save & continue', onClick: onSavePurpose }
                : { label: 'Continue', onClick: () => go(index + 1) };
            case 'personality':
              return owner
                ? { label: 'Save & continue', onClick: onSavePersona }
                : { label: 'Continue', onClick: () => go(index + 1) };
            case 'telegram':
              // Connecting + pairing happen inline in <TelegramBotSection>; this
              // step is optional, so the footer just advances.
              return { label: 'Continue', onClick: () => go(index + 1) };
            case 'done':
              return null;
          }
        })()}
      />
    </div>
  );
}

// ── presentational helpers ──────────────────────────────────────────────────

/** Curated model cards for the Models step — radio cards with name, price
 *  class, honest blurb, and Recommended / Azure-capable badges. When the Azure
 *  route is active, non-eligible cards dim out with a "Not on Azure" badge. */
function ModelChoiceCards({
  label,
  choices,
  value,
  onChange,
  azureOnly,
}: {
  label: string;
  choices: readonly ModelChoice[];
  value: string;
  onChange: (id: string) => void;
  azureOnly: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <RadioGroup
        aria-label={label}
        value={value}
        onValueChange={onChange}
        className="grid gap-2 sm:grid-cols-2"
      >
        {choices.map((m) => {
          const blocked = azureOnly && !m.azure;
          return (
            <RadioGroupCard key={m.id} value={m.id} disabled={blocked} className={CHOICE}>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 text-sm font-medium">{m.name}</span>
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">
                    {m.price}
                  </span>
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{m.blurb}</span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {m.recommended && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
                      Recommended
                    </span>
                  )}
                  {m.azure && (
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                      Azure-capable
                    </span>
                  )}
                  {blocked && (
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground">
                      Not on Azure
                    </span>
                  )}
                </span>
              </span>
            </RadioGroupCard>
          );
        })}
      </RadioGroup>
    </div>
  );
}

function Header({ index }: { index: number }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="wordmark-brand text-3xl leading-none text-primary-ink">mantle</span>
        <span className="text-xs text-muted-foreground">
          Step {index + 1} of {STEPS.length} · {STEPS[index]!.title}
        </span>
      </div>
      <div className="flex gap-1">
        {STEPS.map((s, i) => (
          <span
            key={s.key}
            className={
              'h-1 flex-1 rounded-full ' + (i <= index ? 'bg-primary' : 'bg-foreground/[0.12]')
            }
          />
        ))}
      </div>
    </div>
  );
}

function StepShell({
  title,
  blurb,
  children,
}: {
  title: string;
  blurb: string;
  children: React.ReactNode;
}) {
  return (
    <SectionCard heading="h1" title={title} description={blurb} bodyClassName="space-y-4">
      {children}
    </SectionCard>
  );
}

/** One line of the closing orientation list — icon, a short label, and the
 *  detail underneath. Deliberately three items and no more: this is the last
 *  screen before the assistant, and nobody reads a manual here. */
function NextStep({
  icon: Icon,
  title,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
        <Icon className="size-4" />
      </span>
      <div className="space-y-0.5">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{children}</p>
      </div>
    </li>
  );
}

function KeyFields({
  service,
  label,
  link,
  value,
  onChange,
  saved,
  result,
  onSave,
  onRetest,
  busy,
}: {
  service: string;
  label: string;
  link: string;
  value: string;
  onChange: (v: string) => void;
  saved: boolean;
  result?: TestApiKeyResult;
  onSave: () => void;
  onRetest: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-3">
      <Field>
        <FieldLabel htmlFor={`onb-key-${service}`}>{label}</FieldLabel>
        <SecretInput
          id={`onb-key-${service}`}
          noun="key"
          autoComplete="off"
          placeholder={saved ? '•••••••• (saved)' : 'Paste your key'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        {/* With a saved key and an empty field, the primary action IS the test
            — a disabled "Save & test" here just looked broken (you had to spot
            the ghost "Test again" instead). */}
        {saved && !value.trim() ? (
          <Button onClick={onRetest} disabled={busy} size="sm">
            {busy ? <Loader2 className="animate-spin" /> : null} Test saved key
          </Button>
        ) : (
          <Button onClick={onSave} disabled={busy || !value.trim()} size="sm">
            {busy ? <Loader2 className="animate-spin" /> : null} Save &amp; test
          </Button>
        )}
        <a
          className="ml-auto flex items-center gap-1 text-xs text-primary-ink underline-offset-2 hover:underline"
          href={link}
          target="_blank"
          rel="noreferrer"
        >
          Get a key <ExternalLink className="size-3" />
        </a>
      </div>
      {result && (
        <p
          className={
            'flex items-center gap-2 text-sm ' +
            (result.ok ? 'text-primary-ink' : 'text-destructive-ink')
          }
        >
          {result.ok ? <Check className="size-4" /> : <X className="size-4" />}
          {result.message}
        </p>
      )}
      {!result && saved && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Check className="size-4" /> Saved. Use “Test saved key” to check it.
        </p>
      )}
    </div>
  );
}

function KeyStep(props: {
  title: string;
  blurb: string;
  service: string;
  label: string;
  link: string;
  value: string;
  onChange: (v: string) => void;
  saved: boolean;
  result?: TestApiKeyResult;
  onSave: () => void;
  onRetest: () => void;
  busy: boolean;
}) {
  return (
    <StepShell title={props.title} blurb={props.blurb}>
      <KeyFields {...props} />
    </StepShell>
  );
}

function Footer({
  busy,
  canBack,
  onBack,
  primary,
}: {
  index: number;
  busy: boolean;
  canBack: boolean;
  onBack: () => void;
  primary: { label: string; onClick: () => void; disabled?: boolean } | null;
}) {
  return (
    <div className="flex items-center justify-between border-t border-border pt-4">
      <Button variant="ghost" onClick={onBack} disabled={!canBack || busy}>
        <ArrowLeft /> Back
      </Button>
      {primary && (
        <Button onClick={primary.onClick} disabled={busy || primary.disabled}>
          {primary.label} <ArrowRight />
        </Button>
      )}
    </div>
  );
}
