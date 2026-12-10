import * as React from 'react';
import { cn } from '../lib/utils';

/**
 * Section card: THE box for one section of a form or a detail (style guide
 * §6e). A solid card with a header row (a title, one short line, and an
 * optional control at the right) over its body: the Settings > MCP look.
 *
 * Solid on purpose (owner, 2026-12-10). The workspace backdrop shows around
 * the cards, never through them, and every field inside is one step deeper
 * than the card (`bg-field`), so a field reads as a field on every theme.
 *
 * One short line of help at most in `description`. Longer text goes to the
 * screen's Info button or the docs, not here.
 */
export interface SectionCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** A control at the right end of the header row (a Switch, a Button). */
  actions?: React.ReactNode;
  /** The heading's id. Give it (or an `aria-label`) only when the card must
   *  be a named region a test or a reader finds by name. By default the card
   *  is a plain box: a named region per card made every card title a second
   *  label beside the field of the same name, and a landmark per card is
   *  noise for a screen reader. */
  labelledBy?: string;
  /** Classes for the body under the header row. */
  bodyClassName?: string;
  /** The heading's level. `h3` under a screen's header; `h1` when the card
   *  is the page's main box (onboarding steps). */
  heading?: 'h1' | 'h2' | 'h3';
}

export function SectionCard({
  title,
  description,
  actions,
  labelledBy,
  className,
  bodyClassName,
  heading: Heading = 'h3',
  children,
  ...props
}: SectionCardProps) {
  return (
    <section
      data-slot="section-card"
      aria-labelledby={labelledBy}
      className={cn('rounded-xl border border-border bg-card', className)}
      {...props}
    >
      <div className="flex min-w-0 items-start gap-3 border-b border-border px-4 py-3 md:px-5">
        <div className="min-w-0 flex-1">
          <Heading id={labelledBy} className="text-sm font-semibold">
            {title}
          </Heading>
          {description ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
      {children ? (
        <div className={cn('space-y-3 p-4 md:p-5', bodyClassName)}>{children}</div>
      ) : null}
    </section>
  );
}
