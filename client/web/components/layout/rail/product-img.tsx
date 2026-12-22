'use client';

import { runtimeAppearance, serverUrl } from '@mantle/web-ui/runtime-env';
import { cn } from '@mantle/web-ui/lib/utils';
import { productArt, readBrandFields, readProductMarks } from '@/lib/brand';
import { useHydrated } from '@/lib/use-hydrated';

/**
 * One product mark: the settings pack's (docs/editions.md) when the brain has
 * one for this place, else the edition's own file, `src`. Every product mark
 * goes through here, so a box with a pack shows one product throughout.
 *
 * The pack's marks come with the host's /env.js, which the static build cannot
 * see, so the first render is the edition's (useHydrated). Light and dark are
 * two imgs swapped by CSS, as in BrandLogo; one picture for both is one img.
 */
export function ProductImg({
  place,
  src,
  alt = '',
  width,
  height,
  className,
}: {
  place: 'wordmark' | 'square' | 'icon';
  /** The edition's own mark, under client/web/public/. */
  src: string;
  /** Empty: decorative, hidden from assistive tech. */
  alt?: string;
  width: number;
  height: number;
  className?: string;
}) {
  const appearance = useHydrated() ? runtimeAppearance() : null;
  const art = productArt(readProductMarks(appearance), place);
  // The pack's mark says the pack's product name.
  const name = alt && art ? (readBrandFields(appearance).productName ?? alt) : alt;
  const img = (url: string, swap?: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={name}
      aria-hidden={name ? undefined : true}
      width={width}
      height={height}
      className={cn(className, swap)}
    />
  );
  if (!art) return img(src);
  if (art.light === art.dark) return img(serverUrl(art.light));
  return (
    <>
      {img(serverUrl(art.light), 'dark:hidden')}
      {img(serverUrl(art.dark), 'hidden dark:block')}
    </>
  );
}
