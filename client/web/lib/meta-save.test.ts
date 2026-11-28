import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@mantle/web-ui/api-fetch';
import { toastMetaSaveFailed } from './meta-save';

describe('toastMetaSaveFailed', () => {
  it('tells the person what was not saved, with the reason', () => {
    const toast = { error: vi.fn() };
    toastMetaSaveFailed(toast, new ApiError('This item is read only', 403), 'the title');
    expect(toast.error).toHaveBeenCalledWith('Could not save the title: This item is read only');
  });

  it('still has a message when the failure carries no text', () => {
    const toast = { error: vi.fn() };
    toastMetaSaveFailed(toast, null, 'the icon');
    expect(toast.error).toHaveBeenCalledWith('Could not save the icon');
  });

  it('says nothing on a 401: the sign-in screen takes over', () => {
    const toast = { error: vi.fn() };
    toastMetaSaveFailed(toast, new ApiError('Unauthorized', 401), 'the title');
    expect(toast.error).not.toHaveBeenCalled();
  });
});
