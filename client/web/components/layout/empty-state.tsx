import type { LucideIcon } from 'lucide-react';
import { MessageSquare } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * A screen with nothing in it yet: it says so, says in one line what the
 * thing is, offers the first step, and gives one short tip on asking an
 * agent over MCP (Jason, 2026-12-22: "minimal but useful information").
 *
 * One pattern for every screen: Apps first, then Files ("Add your first
 * file to start automatic reading") and the others.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  tip,
}: {
  icon: LucideIcon;
  /** "No apps yet". */
  title: string;
  /** One or two sentences: what the thing is. */
  description: ReactNode;
  /** The first step, usually one Button. */
  action?: ReactNode;
  /** One short tip on asking an agent over MCP. */
  tip?: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 px-4 py-12 text-center"
    >
      <span
        aria-hidden
        className="mb-1 inline-flex size-20 items-center justify-center rounded-3xl bg-muted text-muted-foreground"
      >
        <Icon className="size-9" />
      </span>
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-balance text-muted-foreground">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
      {tip ? (
        <div className="mt-6 flex w-full gap-3 rounded-xl border bg-card p-4 text-start text-sm text-card-foreground">
          <MessageSquare aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div>{tip}</div>
        </div>
      ) : null}
    </section>
  );
}
