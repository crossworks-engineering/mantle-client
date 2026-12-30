import Link from 'next/link';
import {
  BookOpen,
  ClipboardCheck,
  File as FileIcon,
  FileText,
  Flag,
  GraduationCap,
  Lightbulb,
  Presentation,
  ScrollText,
  Shield,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { formatDayMonth } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatBytes } from '@/lib/upload-progress';
import { kindLabel, type KbIcon, type KbItem, type KbKind, type KbPlace } from '@/lib/kb';

/** What differs between a knowledge base of this box and one another box
 *  shares: where a place opens. */
export type KbHref = (place?: KbPlace) => string;

/** A section's icon, by what it means, with its name in the editor. */
export const SECTION_ICONS: Record<KbIcon, { icon: LucideIcon; label: string }> = {
  checklist: { icon: ClipboardCheck, label: 'Checklist' },
  shield: { icon: Shield, label: 'Safety' },
  tool: { icon: Wrench, label: 'Work' },
  flag: { icon: Flag, label: 'Finish' },
  book: { icon: BookOpen, label: 'Reference' },
  lamp: { icon: Lightbulb, label: 'Lessons' },
  course: { icon: GraduationCap, label: 'Training' },
  form: { icon: ScrollText, label: 'Forms' },
};

const KIND_ICONS: Record<KbKind, LucideIcon> = {
  page: FileText,
  file: FileIcon,
  present: Presentation,
};

export function KindIcon({ kind, className }: { kind: KbKind; className?: string }) {
  const Icon = KIND_ICONS[kind];
  return <Icon aria-hidden className={cn('size-4 shrink-0 text-muted-foreground', className)} />;
}

/** The link's own look: a row or a card has none of its own. */
export const KB_LINK =
  'rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring';

/** Reading text and one list: a line that reads well in the centred view, the
 *  whole column where the reader sets its width (`KbFrame`). */
export const KB_TEXT = 'max-w-[52rem] group-data-wide/kb:max-w-none';
export const KB_LIST = 'max-w-3xl group-data-wide/kb:max-w-none';

/** The place an item opens at, in the section it is shown in. */
export const itemPlace = (item: KbItem, section: string | null = item.section): KbPlace => ({
  section,
  item: { kind: item.kind, id: item.id },
});

/** One item in a list: its title, what it is, and a summary where the brain
 *  sent one. */
export function ItemRow({
  item,
  href,
  kinds,
  lead,
  aside,
}: {
  item: KbItem;
  href: string;
  /** Say what each item is: the list holds more than one kind. */
  kinds: boolean;
  lead?: React.ReactNode;
  /** At the right; without it, the file's type or the day it changed. */
  aside?: React.ReactNode;
}) {
  return (
    <li className="flex items-baseline gap-3 border-t py-3 first:border-t-0">
      {lead}
      {kinds && <KindIcon kind={item.kind} className="translate-y-0.5" />}
      <div className="min-w-0 flex-1">
        <Link href={href} className={cn(KB_LINK, 'font-medium break-words')}>
          {item.title}
        </Link>
        {item.summary && (
          <p className="mt-1 text-sm text-pretty text-muted-foreground">{item.summary}</p>
        )}
      </div>
      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {aside ?? (kinds || item.kind === 'file' ? kindLabel(item, formatBytes) : day(item))}
      </span>
    </li>
  );
}

export const day = (item: KbItem) => formatDayMonth(item.updatedAt);

export const ListHeading = ({ children }: { children: React.ReactNode }) => (
  <h2 className="border-b pb-2 text-lg font-semibold">{children}</h2>
);
