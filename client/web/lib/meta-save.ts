import { ApiError } from '@mantle/web-ui/api-fetch';

/**
 * The message for a failed live save of an item's title, icon or tags (the
 * small writes a page, a table and a drawing send while the person types).
 * Before this the write failed with no word, and the screen kept showing a
 * title the brain did not have. A 401 says nothing: the fetch wrapper already
 * sends the login to the sign-in screen.
 *
 * `what` reads after "Could not save": 'the title', 'the icon'.
 */
export function toastMetaSaveFailed(
  toast: { error: (message: string) => void },
  e: unknown,
  what: string,
): void {
  if (e instanceof ApiError && e.status === 401) return;
  const why = e instanceof Error && e.message ? `: ${e.message}` : '';
  toast.error(`Could not save ${what}${why}`);
}
