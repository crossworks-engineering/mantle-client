import { useQuery } from '@tanstack/react-query';
import { Sigma } from 'lucide-react';
import type { FormulaValue, CoverageGap, FormulaSpec } from '@mantle/content-core/formula-spec';
import type { DimensionIssue } from '@mantle/content-core/formula-dimensions';
import type { TargetSignature } from '@mantle/content-core/formula-signature';
import type { TraceStep } from '@mantle/content-core/formula-eval';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { FormulaBody, citation } from '@/app/(app)/formulas/formula-detail';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { sharedQuery, sharedRead } from '@/components/shared/shared-queries';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';

/** The box's `formula_get`. */
type Formula = {
  title: string;
  tags: string[];
  summary: string | null;
  updated_at: string;
  spec: FormulaSpec;
  targets: TargetSignature[];
  coverage_gaps: CoverageGap[];
  dimension_issues: DimensionIssue[];
};

/** One shared formula: its equations and tables, and its calculator, which
 *  its own box runs. Nothing a person puts in is kept. */
export function FormulaItem({ at, box, id }: ItemProps) {
  const query = useQuery(sharedQuery<Formula>(at, 'formula_get', { id }));
  const formula = query.data;
  if (!formula) return <SharedReadState query={query} boxName={box.name} />;
  const cite = citation(formula.spec);
  const evaluate = async (target: string, inputs: Record<string, FormulaValue>) => {
    // One that fails is an error of the read, which the calculator shows.
    const { value, trace } = await sharedRead<{ value: FormulaValue; trace: TraceStep[] }>(
      at,
      'formula_evaluate',
      { id, target, inputs },
    );
    return { ok: true as const, value, trace };
  };
  return (
    <div>
      <ItemHeader
        sticky
        section="Formulas"
        visual={<Sigma className="size-4" aria-hidden />}
        title={formula.title}
        badges={
          formula.spec?.unitSystem ? <HeaderPill>{formula.spec.unitSystem}</HeaderPill> : null
        }
        info={{
          description: formula.summary,
          tags: formula.tags,
          rows: [
            ...(cite ? [{ label: 'Source', value: cite }] : []),
            { label: 'Updated', value: formatDateTime(formula.updated_at) },
          ],
        }}
        infoLabel="About this formula"
      />
      <SurfaceErrorBoundary label="this formula" resetKeys={[id]}>
        <FormulaBody
          spec={formula.spec}
          coverageGaps={formula.coverage_gaps}
          dimensionIssues={formula.dimension_issues}
          signature={formula.targets}
          evaluate={evaluate}
        />
      </SurfaceErrorBoundary>
    </div>
  );
}
