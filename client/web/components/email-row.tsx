import Link from 'next/link';
import {
  formatClock,
  formatDayMonth,
  formatDayMonthYear,
} from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';

interface RowProps {
  id: string;
  fromAddr: string;
  fromName: string | null;
  subject: string | null;
  snippet: string | null;
  internalDate: Date;
  isRead: boolean;
  selected: boolean;
  /** Pre-built URL preserving sort + other params; we only swap `email`. */
  href: string;
}

/**
 * Compact three-line row for the narrow inbox column. Selection highlight
 * + unread weight do the navigational work. Date is right-aligned next to
 * the sender so the row scans in a single eye sweep.
 */
export function EmailRow(props: RowProps) {
  const dateLabel = formatDate(props.internalDate);
  return (
    <Link
      href={props.href}
      className={cn(
        'block border-b border-border px-3 py-2.5 transition-colors',
        props.selected ? 'bg-selected' : 'hover:bg-accent/50',
      )}
      aria-current={props.selected ? 'true' : undefined}
    >
      <div className="flex items-baseline gap-2">
        <span
          className={cn(
            'flex-1 truncate text-sm',
            props.isRead ? 'text-muted-foreground' : 'font-semibold text-foreground',
          )}
        >
          {props.fromName || props.fromAddr}
        </span>
        <time
          className="shrink-0 text-xs text-muted-foreground"
          dateTime={props.internalDate.toISOString()}
        >
          {dateLabel}
        </time>
      </div>
      <div className={cn('truncate text-sm', props.isRead ? 'text-foreground/80' : 'font-medium')}>
        {props.subject ?? '(no subject)'}
      </div>
      {props.snippet && (
        <div className="truncate text-xs text-muted-foreground">{props.snippet}</div>
      )}
    </Link>
  );
}

/** Today → "14:23", this year → "14 May", older → "14 May 2024". */
function formatDate(d: Date): string {
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return formatClock(d);
  const sameYear = d.getFullYear() === now.getFullYear();
  return sameYear ? formatDayMonth(d) : formatDayMonthYear(d);
}
