import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@mantle/web-ui/api-fetch';
import { discardDraft } from './discard-draft';

const toast = () => ({ success: vi.fn(), error: vi.fn() });
const ok = () => Promise.resolve();

describe('discardDraft', () => {
  it('says "Draft discarded" after the brain took the discard and the table loaded', async () => {
    const t = toast();
    const reload = vi.fn(ok);
    await discardDraft(ok, reload, t);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(t.success).toHaveBeenCalledWith('Draft discarded');
    expect(t.error).not.toHaveBeenCalled();
  });

  it('shows the error and no success when the discard call fails', async () => {
    const t = toast();
    const reload = vi.fn(ok);
    await discardDraft(() => Promise.reject(new ApiError('The brain refused', 500)), reload, t);
    expect(t.success).not.toHaveBeenCalled();
    expect(t.error).toHaveBeenCalledWith('The brain refused');
    // The draft is still there, so the grid must not be read again as if it went.
    expect(reload).not.toHaveBeenCalled();
  });

  it('has a text of its own when the failure carries none', async () => {
    const t = toast();
    await discardDraft(() => Promise.reject(new Error('')), ok, t);
    expect(t.error).toHaveBeenCalledWith('Could not discard the draft');
  });

  it('shows no success when the table does not load again', async () => {
    const t = toast();
    await discardDraft(ok, () => Promise.reject(new Error('offline')), t);
    expect(t.success).not.toHaveBeenCalled();
    expect(t.error).toHaveBeenCalledTimes(1);
  });

  it('says nothing on a 401: the sign-in screen takes over', async () => {
    const t = toast();
    await discardDraft(() => Promise.reject(new ApiError('Unauthorized', 401)), ok, t);
    await discardDraft(ok, () => Promise.reject(new ApiError('Unauthorized', 401)), t);
    expect(t.success).not.toHaveBeenCalled();
    expect(t.error).not.toHaveBeenCalled();
  });
});
