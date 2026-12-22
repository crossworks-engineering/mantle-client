import { EDITION } from '@mantle/web-ui/edition';
import { cn } from '@mantle/web-ui/lib/utils';
import { ProductImg } from './product-img';

/**
 * The MantleOS brand art. Since 2026-10-17 there is ONE brand: the old
 * Jackdaw marks (the bird badge, its row and stacked lockups) are gone, and
 * these two stand everywhere a product mark shows: the sign-in hero and
 * credit, the rail's brand block and version footer, the mobile bar, the
 * dashboard's Build card.
 *
 * The files come from the mantle repo's `brand/`, the source of truth:
 * `mantleos-icon.svg` is `mantle-sun-icon.svg`, and `mantleos-logo.svg` is
 * `mantle-logo-os.svg` (text as curves, so no font is needed). When the mark
 * changes there, copy them into `public/brand/` again. The stacked logo
 * (`mantleos-logo-stacked.svg`) is for rare big square placements and does
 * not work small: only the update notice uses it
 * (components/update-notice/update-notice-body.tsx).
 *
 * The paths come from the edition slot (@mantle/web-ui/edition), today's
 * MantleOS files in base. A box whose settings pack brings its own product
 * marks shows those instead, everywhere (product-img.tsx).
 *
 * ONE file per mark, not a light/dark pair like the old Jackdaw art: the
 * MantleOS art is drawn in its own warm colours, with no ink that has to flip
 * for the theme, so the same SVG reads on both grounds.
 *
 * WHY `visibility` RIDES A `contents` WRAPPER. Callers hide the whole mark
 * (the rail collapses; `BrandLogo` passes `dark:hidden` when the mark only
 * stands in for a missing LIGHT logo). `contents` keeps the wrapper out of
 * layout, so the img stays a direct flex child of the caller, while
 * `display:none` on it still takes the img with it.
 */

/** The sun icon alone, square. For columns too narrow for the wordmark (a
 *  3.5rem rail) and for small labels. Decorative: it always sits beside a text
 *  label or an `aria-label`ed link. */
export function MantleBadge({
  className,
  visibility,
}: {
  className?: string;
  /** Applied to a `contents` wrapper, above the img. */
  visibility?: string;
}) {
  return (
    <span className={cn('contents', visibility)}>
      <ProductImg
        place="icon"
        src={EDITION.marks.icon}
        width={32}
        height={32}
        className={cn('object-contain', className)}
      />
    </span>
  );
}

/** The MantleOS wordmark, one line. Supply the height (e.g. `h-9`). */
export function MantleLogo({
  className,
  visibility,
}: {
  className?: string;
  /** Applied to a `contents` wrapper, above the img. */
  visibility?: string;
}) {
  return (
    <span className={cn('contents', visibility)}>
      <ProductImg
        place="wordmark"
        src={EDITION.marks.wordmark}
        alt={EDITION.productName}
        width={166}
        height={40}
        className={cn('w-auto object-contain', className)}
      />
    </span>
  );
}
