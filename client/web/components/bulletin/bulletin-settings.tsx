'use client';

import { useId, useState } from 'react';
import { Button } from '@mantle/web-ui/ui/button';
import { Checkbox } from '@mantle/web-ui/ui/checkbox';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@mantle/web-ui/ui/sheet';
import { Switch } from '@mantle/web-ui/ui/switch';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  BULLETIN_DAYS,
  BULLETIN_LABELS,
  type BulletinBoard,
  type BulletinSettings,
} from '@/lib/bulletin';
import { workspaceErrorText } from '@/lib/workspaces';
import type { useBulletinChange } from './use-bulletin';

const AUTOMATIC = 'automatic';

/** The gear: how one workspace's Bulletin looks, for its Moderators. */
export function BulletinSettingsSheet({
  board,
  settings,
  change,
  onClose,
}: {
  board: BulletinBoard;
  settings: BulletinSettings;
  change: ReturnType<typeof useBulletinChange>;
  onClose: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [form, setForm] = useState(settings);
  const set = (patch: Partial<BulletinSettings>) => setForm((f) => ({ ...f, ...patch }));
  // A lead that is not among the cards leads nothing: the board says so too.
  const lead = board.cards.some((c) => c.id === form.lead) ? form.lead : null;
  const save = () =>
    change.mutate(
      { ...form, lead },
      {
        onSuccess: () => {
          toast.success('Bulletin saved.');
          onClose();
        },
        onError: (err) => toast.error(workspaceErrorText(err, 'Could not change the Bulletin.')),
      },
    );

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border p-6 pr-12">
          <SheetTitle>Bulletin settings</SheetTitle>
          <SheetDescription>
            {board.workspace.name}. A linked box that shares this workspace shows the same Bulletin.
          </SheetDescription>
        </SheetHeader>
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <FieldGroup className="min-h-0 flex-1 gap-6 overflow-y-auto p-6 scrollbar-thin">
            <Field orientation="horizontal">
              <FieldLabel htmlFor={`${id}-on`}>Show the Bulletin</FieldLabel>
              <Switch
                id={`${id}-on`}
                checked={form.on}
                onCheckedChange={(on) => set({ on })}
                aria-describedby={`${id}-on-hint`}
              />
            </Field>
            <FieldDescription id={`${id}-on-hint`} className="-mt-4">
              Off, only Moderators of this workspace see it.
            </FieldDescription>
            <Field>
              <FieldLabel htmlFor={`${id}-title`}>Title</FieldLabel>
              <Input
                id={`${id}-title`}
                maxLength={120}
                value={form.title}
                placeholder={board.workspace.name}
                onChange={(e) => set({ title: e.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-intro`}>Short intro</FieldLabel>
              <Textarea
                id={`${id}-intro`}
                rows={3}
                maxLength={400}
                value={form.intro}
                onChange={(e) => set({ intro: e.target.value })}
              />
              <FieldDescription>
                Shows under the title. Leave it empty to show none.
              </FieldDescription>
            </Field>
            <FieldSet>
              <FieldLegend variant="label">Content types to show</FieldLegend>
              <div className="grid grid-cols-2 gap-3">
                {BULLETIN_LABELS.map((l) => (
                  <Field key={l} orientation="horizontal">
                    <Checkbox
                      id={`${id}-${l}`}
                      checked={!form.hidden.includes(l)}
                      onCheckedChange={(v) =>
                        set({
                          hidden:
                            v === true ? form.hidden.filter((h) => h !== l) : [...form.hidden, l],
                        })
                      }
                    />
                    <FieldLabel htmlFor={`${id}-${l}`} className="font-normal">
                      {l}
                    </FieldLabel>
                  </Field>
                ))}
              </div>
            </FieldSet>
            <FieldSet>
              <FieldLegend variant="label">Order</FieldLegend>
              <RadioGroup
                value={form.order}
                onValueChange={(v) => set({ order: v as BulletinSettings['order'] })}
                aria-label="Order"
              >
                {(
                  [
                    ['pinned', 'Pinned first, then newest'],
                    ['newest', 'Newest first'],
                  ] as const
                ).map(([value, label]) => (
                  <Field key={value} orientation="horizontal">
                    <RadioGroupItem id={`${id}-${value}`} value={value} />
                    <FieldLabel htmlFor={`${id}-${value}`} className="font-normal">
                      {label}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
            </FieldSet>
            <Field>
              <FieldLabel htmlFor={`${id}-lead`}>Lead item</FieldLabel>
              <Select
                value={lead ?? AUTOMATIC}
                onValueChange={(v) => set({ lead: v === AUTOMATIC ? null : v })}
              >
                <SelectTrigger id={`${id}-lead`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTOMATIC}>Automatic</SelectItem>
                  {board.cards.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.title || 'Untitled'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>Automatic is the first item of the order above.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-days`}>Items stay for</FieldLabel>
              <Select value={String(form.days)} onValueChange={(v) => set({ days: Number(v) })}>
                <SelectTrigger id={`${id}-days`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {BULLETIN_DAYS.map((d) => (
                    <SelectItem key={d.days} value={String(d.days)}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Pinned items and the lead stay. An old item leaves the board, not the workspace.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <div className="flex justify-end gap-2 border-t border-border p-4">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={change.isPending}>
              Save
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
