import { SectionCard } from '@mantle/web-ui/ui/section-card';

/**
 * One section of the workspace screen. It is the kit's `SectionCard`, kept
 * under this name so the workspace screen, the Team settings and the landing
 * section keep their imports.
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
    <SectionCard title={title} description={description} labelledBy={labelledBy}>
      {children}
    </SectionCard>
  );
}
