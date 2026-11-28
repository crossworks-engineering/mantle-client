import { ApiError } from '@mantle/web-ui/api-fetch';

type Toast = { success: (message: string) => void; error: (message: string) => void };

const signedOut = (e: unknown) => e instanceof ApiError && e.status === 401;

/**
 * Discard a table's draft and say what happened. "Draft discarded" shows only
 * after the brain took the discard. A failed call is an error message, and the
 * grid stays as it is. A 401 says nothing: the fetch wrapper already sends the
 * login to the sign-in screen.
 */
export async function discardDraft(
  send: () => Promise<unknown>,
  reload: () => Promise<unknown>,
  toast: Toast,
): Promise<void> {
  try {
    await send();
  } catch (e) {
    if (signedOut(e)) return;
    toast.error(e instanceof Error && e.message ? e.message : 'Could not discard the draft');
    return;
  }
  try {
    await reload();
  } catch (e) {
    if (signedOut(e)) return;
    toast.error('The draft was discarded, but the table did not load again. Reload the page.');
    return;
  }
  toast.success('Draft discarded');
}
