'use client';

import { createContext, useContext } from 'react';

/**
 * In MasterDetail's one-pane layout (a narrow box, `itemOpen` given), the way
 * from the open item back to its list (the pane's Back row calls it). The
 * item header reads it to drop Focus, which has no list to hide there. Its
 * own module, so a test that mocks MasterDetail keeps the header's real hook.
 */
export const PaneBackContext = createContext<(() => void) | null>(null);

/** The one-pane layout's way back to the list; null in the side-by-side layout. */
export function usePaneBack(): (() => void) | null {
  return useContext(PaneBackContext);
}
