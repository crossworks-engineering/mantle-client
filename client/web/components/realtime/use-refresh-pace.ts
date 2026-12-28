'use client';

import { useEffect, useRef, useState } from 'react';
import { makeRefreshPace } from '@/lib/refresh-pace';

/**
 * For a screen whose live updates load its lists again: call the answer on
 * each change, and `refresh` runs at the pace of lib/refresh-pace.ts, however
 * many changes come (a big ingestion sends one for each file it reads).
 *
 *     const changed = useRefreshPace(refresh);
 *     useRealtime(['file'], changed);
 */
export function useRefreshPace(refresh: () => void): () => void {
  const latest = useRef(refresh);
  latest.current = refresh;
  const [pace] = useState(() => makeRefreshPace(() => latest.current()));
  useEffect(() => () => pace.stop(), [pace]);
  return pace.ping;
}
