'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { KIND_TINT, describeFile } from '@mantle/web-ui/lib/mime-label';
import { SetPageTitle } from '@/components/layout/page-title';
import { fmtRelative, fmtSize, type FileRow } from './files-shared';

/** Recent: the newest changes across every folder, the "where did that
 *  upload land" view (the brain's `?recent=1` list). */
export function RecentFilesView({ onOpen }: { onOpen: (f: FileRow) => void }) {
  const recent = useQuery({
    queryKey: ['files', 'recent'],
    queryFn: () =>
      apiFetch<{ files: FileRow[] }>('/api/files/files?recent=1&limit=100').then((r) => r.files),
  });
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <SetPageTitle title="Recent files" />
      <header className="border-b border-border px-6 py-3">
        <h2 className="text-sm font-medium">Recent files</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Newest changes across every folder. An upload or edit puts a file back on top.
        </p>
      </header>
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <ul className="divide-y divide-border">
          {(recent.data ?? []).map((f) => {
            const d = describeFile(f.mimeType, f.filename);
            const Icon = d.icon;
            return (
              <li key={f.id}>
                <RowButton
                  onClick={() => onOpen(f)}
                  className="flex w-full items-center gap-3 px-6 py-2 text-left hover:bg-muted/30"
                >
                  <Icon aria-hidden className={`size-4 shrink-0 ${KIND_TINT[d.kind]}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{f.filename}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {f.parentPath}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {fmtSize(f.sizeBytes)}
                  </span>
                  <span className="w-20 shrink-0 text-right text-xs text-muted-foreground">
                    {fmtRelative(f.updatedAt)}
                  </span>
                </RowButton>
              </li>
            );
          })}
        </ul>
        {recent.data && recent.data.length === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted-foreground">No files yet.</div>
        )}
        {recent.isError && (
          <div className="px-6 py-10 text-center text-sm text-muted-foreground">
            Could not load the recent files.
          </div>
        )}
      </div>
    </div>
  );
}
