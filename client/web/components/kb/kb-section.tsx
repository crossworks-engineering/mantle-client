'use client';

import { useState } from 'react';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import {
  KB_FEW,
  KB_GROUP_SHOWN,
  countLabel,
  groupName,
  sectionChoices,
  shownGroups,
  type KbGroup,
  type KbSection,
} from '@/lib/kb';
import { KB_LIST, ItemRow, ListHeading, SECTION_ICONS, itemPlace, type KbHref } from './kb-parts';

/**
 * One section. Up to seven items: one list, a summary with each. More: a
 * list for each folder in it, five shown, with a filter and a button for
 * each folder (or, with one folder, for each kind).
 */
export function KbSectionView({ data, href }: { data: KbSection; href: KbHref }) {
  const [words, setWords] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const { section, groups, count } = data;
  const { icon: Icon } = SECTION_ICONS[section.icon];
  const items = groups.flatMap((g) => g.items);
  const kinds = [...new Set(items.map((i) => i.kind))];
  const few = items.length <= KB_FEW;
  const choices = sectionChoices(groups);
  const narrowed = choice !== null || words.trim() !== '';
  const shown = few ? [{ name: null, items }] : shownGroups(groups, choice, words);
  const row = (group: KbGroup, all: boolean) =>
    (all ? group.items : group.items.slice(0, KB_GROUP_SHOWN)).map((item) => (
      <ItemRow
        key={item.id}
        item={item}
        href={href(itemPlace(item, section.id))}
        kinds={kinds.length > 1}
      />
    ));

  return (
    <div className="space-y-8">
      <header>
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <Icon aria-hidden className="size-7 shrink-0 text-primary-ink" />
          <span className="min-w-0 break-words">{section.title}</span>
        </h1>
        <p className="mt-2 max-w-3xl text-pretty text-muted-foreground">
          {[section.description, `${countLabel(count, kinds)}.`].filter(Boolean).join(' ')}
        </p>
      </header>
      {!few && (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="search"
            value={words}
            onChange={(e) => setWords(e.target.value)}
            placeholder={`Filter ${countLabel(items.length, kinds)}`}
            aria-label="Filter by title"
            className="w-full max-w-xs"
          />
          {choices.map((c) => (
            <Button
              key={c.key}
              size="sm"
              variant={choice === c.key ? 'default' : 'outline'}
              aria-pressed={choice === c.key}
              onClick={() => setChoice(choice === c.key ? null : c.key)}
            >
              {c.label}
              <span className="font-normal tabular-nums">{c.count}</span>
            </Button>
          ))}
        </div>
      )}
      {shown.length === 0 ? (
        <p className="text-muted-foreground" role="status">
          No title here has these words.
        </p>
      ) : shown.length === 1 ? (
        <section className={KB_LIST} aria-label={shown[0]!.name ?? section.title}>
          {shown[0]!.name && <ListHeading>{shown[0]!.name}</ListHeading>}
          <ul>{row(shown[0]!, true)}</ul>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-x-12 gap-y-10 @3xl:grid-cols-2">
          {shown.map((g) => (
            <Group key={groupName(g)} group={g} all={narrowed} row={row} />
          ))}
        </div>
      )}
      {count > items.length && (
        <p className="text-sm text-muted-foreground">
          The first {items.length.toLocaleString('en')} are listed. Search the knowledge base to
          find the others.
        </p>
      )}
    </div>
  );
}

function Group({
  group,
  all,
  row,
}: {
  group: KbGroup;
  /** Hold nothing back: a filter is on. */
  all: boolean;
  row: (group: KbGroup, all: boolean) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const every = all || open || group.items.length <= KB_GROUP_SHOWN;
  return (
    <section aria-label={groupName(group)}>
      <ListHeading>{groupName(group)}</ListHeading>
      <ul>{row(group, every)}</ul>
      {!every && (
        <Button variant="link" size="sm" className="px-0" onClick={() => setOpen(true)}>
          Show all {group.items.length}
        </Button>
      )}
    </section>
  );
}
