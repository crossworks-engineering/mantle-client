'use client';

import { useId, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Folder,
  Plus,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import { Checkbox } from '@mantle/web-ui/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@mantle/web-ui/ui/dropdown-menu';
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';
import { RadioGroup, RadioGroupItem } from '@mantle/web-ui/ui/radio-group';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { Switch } from '@mantle/web-ui/ui/switch';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { useToast } from '@mantle/web-ui/ui/toast';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import type { TreeKind } from '@mantle/web-ui/types/tree';
import { FolderPickerDialog } from '@/components/item-tree/folder-picker';
import { filesAdapter } from '@/components/item-tree/kinds/files';
import { pagesAdapter, presentAdapter } from '@/components/item-tree/kinds/simple';
import type { TreeKindAdapter } from '@/components/item-tree/kinds/types';
import {
  KB_ICONS,
  KB_PICKED_MAX,
  KB_SECTIONS_MAX,
  KB_START_MAX,
  countLabel,
  kbChangeOf,
  kbFormOf,
  kbProblem,
  moved,
  type KbForm,
  type KbHome,
  type KbIcon,
  type KbKind,
  type KbRef,
  type KbSectionForm,
  type KbSettings,
} from '@/lib/kb';
import { workspaceErrorText } from '@/lib/workspaces';
import { AddItemsDialog } from './kb-add-items';
import { KindIcon, SECTION_ICONS } from './kb-parts';
import type { useKbChange } from './use-kb';

/** The trees a section's folder comes from. */
const TREES: Record<KbKind, { tree: TreeKind; adapter: TreeKindAdapter; name: string }> = {
  page: { tree: 'pages', adapter: pagesAdapter, name: 'Pages' },
  file: { tree: 'files', adapter: filesAdapter, name: 'Files' },
  present: { tree: 'present', adapter: presentAdapter, name: 'Present' },
};

type Refs = Record<string, KbRef>;

/**
 * The layout of a workspace's knowledge base, for its Moderators: the words
 * on top, the sections in order, the items to start with, and at the right
 * the section that is picked. Nothing is kept before Save. The two buttons
 * are the bar's (`form`).
 */
export function KbEditor({
  home,
  settings,
  form: formId,
  change,
  onDone,
}: {
  home: KbHome;
  settings: KbSettings;
  form: string;
  change: ReturnType<typeof useKbChange>;
  onDone: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [form, setForm] = useState<KbForm>(() => kbFormOf(settings));
  // The names of what the layout holds: the brain's, and those picked here.
  const [refs, setRefs] = useState<Refs>(home.refs ?? {});
  const [picked, setPicked] = useState(form.sections[0]?.key ?? null);
  const [adding, setAdding] = useState(false);
  const made = useRef(0);

  const set = (patch: Partial<KbForm>) => setForm((f) => ({ ...f, ...patch }));
  const setSection = (key: string, patch: Partial<KbSectionForm>) =>
    setForm((f) => ({
      ...f,
      sections: f.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)),
    }));
  const name = (ref: string, is: KbRef) => setRefs((r) => ({ ...r, [ref]: is }));
  const addSection = () => {
    const key = `new-${++made.current}`;
    const section: KbSectionForm = {
      key,
      title: '',
      description: '',
      icon: 'book',
      step: false,
      hidden: false,
      folder: null,
      items: [],
      holds: 'folder',
    };
    setForm((f) => ({ ...f, sections: [...f.sections, section] }));
    setPicked(key);
  };
  const removeSection = (key: string) => {
    const at = form.sections.findIndex((s) => s.key === key);
    const sections = form.sections.filter((s) => s.key !== key);
    set({ sections });
    setPicked((sections[at] ?? sections[at - 1])?.key ?? null);
  };
  const save = () => {
    const problem = kbProblem(form);
    if (problem) {
      setPicked(problem.key);
      toast.error(problem.text);
      return;
    }
    change.mutate(kbChangeOf(form), {
      onSuccess: () => {
        toast.success('Knowledge base saved.');
        onDone();
      },
      onError: (err) =>
        toast.error(workspaceErrorText(err, 'Could not change the knowledge base.')),
    });
  };
  const section = form.sections.find((s) => s.key === picked);

  return (
    <form
      id={formId}
      className="space-y-8"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Knowledge base layout</h1>
          <p className="mt-2 text-muted-foreground">
            Pages, files and presents stay in their folders. This only sets how readers find them.
          </p>
        </div>
        <Field orientation="horizontal" className="w-auto">
          <FieldLabel htmlFor={`${id}-on`}>Readers see it</FieldLabel>
          <Switch id={`${id}-on`} checked={form.on} onCheckedChange={(on) => set({ on })} />
        </Field>
      </header>
      <div className="grid grid-cols-1 gap-6 @3xl:grid-cols-[2fr_3fr]">
        <Field>
          <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
          <Input
            id={`${id}-title`}
            maxLength={120}
            value={form.title}
            placeholder={home.workspace.name}
            onChange={(e) => set({ title: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-intro`}>Intro</FieldLabel>
          <Input
            id={`${id}-intro`}
            maxLength={400}
            value={form.intro}
            onChange={(e) => set({ intro: e.target.value })}
          />
        </Field>
      </div>
      <div className="grid grid-cols-1 items-start gap-10 @3xl:grid-cols-2">
        <div className="space-y-10">
          <section aria-label="Sections">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Sections</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.sections.length >= KB_SECTIONS_MAX}
                onClick={addSection}
              >
                <Plus aria-hidden />
                Add section
              </Button>
            </div>
            {form.sections.length === 0 && (
              <p className="border-t py-4 text-sm text-muted-foreground">
                No sections yet. A section shows a folder, or the items you pick.
              </p>
            )}
            <ol>
              {form.sections.map((s, i) => (
                <SectionRow
                  key={s.key}
                  section={s}
                  refs={refs}
                  picked={s.key === picked}
                  onPick={() => setPicked(s.key)}
                  onHide={() => setSection(s.key, { hidden: !s.hidden })}
                  onMove={(by) => set({ sections: moved(form.sections, i, by) })}
                  first={i === 0}
                  last={i === form.sections.length - 1}
                />
              ))}
            </ol>
          </section>
          <section aria-label="Start here">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold">Start here</h2>
                <p className="text-sm text-muted-foreground">
                  Up to {KB_START_MAX} items to read first, in order.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={form.start.length >= KB_START_MAX}
                onClick={() => setAdding(true)}
              >
                <Plus aria-hidden />
                Add item
              </Button>
            </div>
            <PickedItems ids={form.start} refs={refs} onChange={(start) => set({ start })} />
          </section>
        </div>
        {section && (
          <SectionFields
            key={section.key}
            workspace={home.workspace}
            section={section}
            refs={refs}
            onName={name}
            onChange={(patch) => setSection(section.key, patch)}
            onRemove={() => removeSection(section.key)}
          />
        )}
      </div>
      {adding && (
        <AddItemsDialog
          workspace={home.workspace}
          title="Add to Start here"
          held={form.start}
          max={KB_START_MAX}
          onAdd={(item, ref) => {
            name(item, ref);
            setForm((f) => ({ ...f, start: [...f.start, item] }));
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </form>
  );
}

/** The bar's buttons while a layout is edited. */
export const KbEditorActions = ({
  form,
  pending,
  onCancel,
}: {
  form: string;
  pending: boolean;
  onCancel: () => void;
}) => (
  <>
    <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
      Cancel
    </Button>
    <SubmitButton size="sm" form={form} pending={pending}>
      Save layout
    </SubmitButton>
  </>
);

/** What a section holds, in a few words. */
function holdsText(s: KbSectionForm, refs: Refs): string {
  if (s.holds === 'items') return `${countLabel(s.items.length, [])} picked`;
  if (!s.folder) return 'No folder yet';
  const ref = refs[s.folder];
  return ref ? `Folder ${ref.title}${ref.of ? ` in ${TREES[ref.of].name}` : ''}` : GONE;
}

const GONE = 'No longer in this workspace';

function SectionRow({
  section: s,
  refs,
  picked,
  first,
  last,
  onPick,
  onHide,
  onMove,
}: {
  section: KbSectionForm;
  refs: Refs;
  picked: boolean;
  first: boolean;
  last: boolean;
  onPick: () => void;
  onHide: () => void;
  onMove: (by: -1 | 1) => void;
}) {
  const { icon: Icon } = SECTION_ICONS[s.icon];
  const title = s.title.trim() || 'New section';
  return (
    <li className="flex items-center gap-1 border-t py-1.5">
      <RowButton
        aria-pressed={picked}
        onClick={onPick}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-start',
          picked && 'bg-accent text-accent-foreground',
        )}
      >
        <Icon aria-hidden className="size-4.5 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate font-medium', s.hidden && 'opacity-60')}>
            {title}
          </span>
          <span
            className={cn(
              'block truncate text-xs',
              picked ? 'opacity-80' : 'text-muted-foreground',
            )}
          >
            {holdsText(s, refs)}
          </span>
        </span>
        {s.step && <Badge variant="outline">Step</Badge>}
        {s.hidden && <Badge variant="outline">Hidden</Badge>}
      </RowButton>
      <IconAction
        icon={ArrowUp}
        label={`Move ${title} up`}
        disabled={first}
        onClick={() => onMove(-1)}
      />
      <IconAction
        icon={ArrowDown}
        label={`Move ${title} down`}
        disabled={last}
        onClick={() => onMove(1)}
      />
      <IconAction
        icon={s.hidden ? Eye : EyeOff}
        label={s.hidden ? `Show ${title}` : `Hide ${title}`}
        onClick={onHide}
      />
    </li>
  );
}

const IconAction = ({
  icon: Icon,
  label,
  ...rest
}: {
  icon: LucideIcon;
  label: string;
  disabled?: boolean;
  onClick: () => void;
}) => (
  <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} {...rest}>
    <Icon aria-hidden />
  </Button>
);

/** Items in their order: up, down, off. */
function PickedItems({
  ids,
  refs,
  onChange,
}: {
  ids: readonly string[];
  refs: Refs;
  onChange: (ids: string[]) => void;
}) {
  return (
    <ol>
      {ids.map((item, i) => {
        const ref = refs[item];
        const title = ref?.title ?? GONE;
        return (
          <li key={item} className="flex items-center gap-1 border-t py-1 text-sm">
            <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{i + 1}</span>
            {ref && ref.kind !== 'folder' && <KindIcon kind={ref.kind} />}
            <span className={cn('min-w-0 flex-1 truncate px-1', !ref && 'text-muted-foreground')}>
              {title}
            </span>
            <IconAction
              icon={ArrowUp}
              label={`Move ${title} up`}
              disabled={i === 0}
              onClick={() => onChange(moved(ids, i, -1))}
            />
            <IconAction
              icon={ArrowDown}
              label={`Move ${title} down`}
              disabled={i === ids.length - 1}
              onClick={() => onChange(moved(ids, i, 1))}
            />
            <IconAction
              icon={X}
              label={`Take ${title} off`}
              onClick={() => onChange(ids.filter((x) => x !== item))}
            />
          </li>
        );
      })}
    </ol>
  );
}

function SectionFields({
  workspace,
  section: s,
  refs,
  onName,
  onChange,
  onRemove,
}: {
  workspace: { id: string; name: string };
  section: KbSectionForm;
  refs: Refs;
  onName: (id: string, ref: KbRef) => void;
  onChange: (patch: Partial<KbSectionForm>) => void;
  onRemove: () => void;
}) {
  const id = useId();
  const [folderOf, setFolderOf] = useState<KbKind | null>(null);
  const [adding, setAdding] = useState(false);
  const tree = folderOf && TREES[folderOf];
  return (
    <section
      aria-label="The section"
      className="rounded-xl border bg-card p-6 text-card-foreground @3xl:sticky @3xl:top-8"
    >
      <FieldGroup className="gap-6">
        <Field>
          <FieldLabel htmlFor={`${id}-title`}>Section title</FieldLabel>
          <Input
            id={`${id}-title`}
            maxLength={80}
            value={s.title}
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-description`}>Short description</FieldLabel>
          <Textarea
            id={`${id}-description`}
            rows={2}
            maxLength={200}
            value={s.description}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </Field>
        <FieldSet>
          <FieldLegend variant="label">Icon</FieldLegend>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={2}
            className="flex-wrap"
            value={s.icon}
            onValueChange={(v) => v && onChange({ icon: v as KbIcon })}
            aria-label="Icon"
          >
            {KB_ICONS.map((k) => {
              const { icon: Icon, label } = SECTION_ICONS[k];
              return (
                <ToggleGroupItem key={k} value={k} aria-label={label} title={label}>
                  <Icon aria-hidden />
                </ToggleGroupItem>
              );
            })}
          </ToggleGroup>
        </FieldSet>
        <FieldSet>
          <FieldLegend variant="label">What this section holds</FieldLegend>
          <RadioGroup
            value={s.holds}
            onValueChange={(v) => onChange({ holds: v as KbSectionForm['holds'] })}
            aria-label="What this section holds"
          >
            {(
              [
                [
                  'folder',
                  'A folder',
                  'Of Pages, Files or Present. New items in it show by themselves.',
                ],
                [
                  'items',
                  'Items I pick',
                  'Pages, files and presents from any folder, in your order.',
                ],
              ] as const
            ).map(([value, label, hint]) => (
              <Field key={value} orientation="horizontal" className="items-start">
                <RadioGroupItem
                  id={`${id}-${value}`}
                  value={value}
                  aria-describedby={`${id}-${value}-hint`}
                />
                <div>
                  <FieldLabel htmlFor={`${id}-${value}`} className="font-normal">
                    {label}
                  </FieldLabel>
                  <FieldDescription id={`${id}-${value}-hint`}>{hint}</FieldDescription>
                </div>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>
        {s.holds === 'folder' ? (
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <Folder aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-sm">{holdsText(s, refs)}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm">
                  {s.folder ? 'Change folder' : 'Choose folder'}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(Object.keys(TREES) as KbKind[]).map((k) => (
                  <DropdownMenuItem key={k} onSelect={() => setFolderOf(k)}>
                    <KindIcon kind={k} />A folder of {TREES[k].name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : (
          <div className="space-y-3">
            <PickedItems ids={s.items} refs={refs} onChange={(items) => onChange({ items })} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={s.items.length >= KB_PICKED_MAX}
              onClick={() => setAdding(true)}
            >
              <Plus aria-hidden />
              Add items
            </Button>
          </div>
        )}
        <Field orientation="horizontal" className="items-start">
          <Checkbox
            id={`${id}-step`}
            checked={s.step}
            onCheckedChange={(v) => onChange({ step: v === true })}
            aria-describedby={`${id}-step-hint`}
          />
          <div>
            <FieldLabel htmlFor={`${id}-step`} className="font-normal">
              Show as a step of the work
            </FieldLabel>
            <FieldDescription id={`${id}-step-hint`}>
              Steps stand first on the home page, joined by arrows.
            </FieldDescription>
          </div>
        </Field>
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={onRemove}>
          <Trash2 aria-hidden />
          Remove section
        </Button>
      </FieldGroup>
      {tree && (
        <FolderPickerDialog
          open
          onOpenChange={(o) => !o && setFolderOf(null)}
          kind={tree.tree}
          adapter={tree.adapter}
          sort="name"
          title={`A folder of ${tree.name}`}
          description={`Choose a folder ${workspace.name} holds. The section shows what is in it, also in its subfolders.`}
          rootLabel={`All of ${tree.name}`}
          // A section holds one folder, not all of them.
          currentFolderId={null}
          pickLabel="Choose folder"
          onPick={(f) => {
            if (!f) return;
            onName(f.id, { kind: 'folder', title: f.name, of: folderOf });
            onChange({ folder: f.id, ...(!s.title.trim() && { title: f.name }) });
            setFolderOf(null);
          }}
        />
      )}
      {adding && (
        <AddItemsDialog
          workspace={workspace}
          title={`Add to ${s.title.trim() || 'the section'}`}
          held={s.items}
          max={KB_PICKED_MAX}
          onAdd={(item, ref) => {
            onName(item, ref);
            onChange({ items: [...s.items, item] });
          }}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  );
}
