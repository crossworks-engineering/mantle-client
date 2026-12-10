/**
 * One section of the workspace screen: a solid card with a header row (a
 * title and an optional short line) over its body, the Settings > MCP card's
 * look. Every section of the screen uses it, the Team settings of the Team
 * workspace too, so they all look the same.
 *
 * The card is solid on purpose: the workspace backdrop shows around the cards,
 * never through them, and the fields inside are one step deeper than the card
 * (`bg-field`), so a field reads as a field on every theme.
 */
export function WorkspaceSection({
  title,
  description,
  children,
  labelledBy,
}: {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  labelledBy: string;
}) {
  return (
    <section aria-labelledby={labelledBy} className="rounded-xl border border-border bg-card">
      <div className="min-w-0 border-b border-border px-4 py-3 md:px-5">
        <h3 id={labelledBy} className="text-sm font-semibold">
          {title}
        </h3>
        {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
      </div>
      <div className="space-y-3 p-4 md:p-5">{children}</div>
    </section>
  );
}
