'use client';

import * as React from 'react';
import Link from 'next/link';
import { ChevronLeft, FolderOpen, Search } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@mantle/web-ui/ui/sheet';
import { useBoxNarrow } from '@mantle/web-ui/hooks/use-box-narrow';
import { CONTENT_MIN } from '@mantle/web-ui/lib/content-min';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@mantle/web-ui/ui/resizable';
import { Separator } from '@mantle/web-ui/ui/separator';
import { TooltipProvider } from '@mantle/web-ui/ui/tooltip';
import { AccountSwitcher, type MailAccount } from './account-switcher';
import { MailNav, type FolderLink } from './mail-nav';
import { writePref } from '@mantle/web-ui/ui-prefs';

const NAV_COLLAPSED_PCT = 4;

/** Below this width (the mail box's own, px) the three panes do not fit: one
 *  pane at a time, the folders in a drawer (T7). The shell's content floor,
 *  so opening a side column never switches it. */
const THREE_PANES_MIN = CONTENT_MIN;

/**
 * Three-pane mail shell (account/folder rail · message list · reader),
 * promoted from the appearance "Mail" demo. Server data drives everything:
 * the nav + switcher emit URL-param Links/navigation (no Zustand), and the
 * list + reader arrive as server-rendered slots so sanitization and
 * owner-scoped queries stay on the server.
 */
export function MailClient({
  accounts,
  currentAccountId,
  folders,
  folderTitle,
  tab,
  tabAllHref,
  tabUnreadHref,
  listSlot,
  readerSlot,
  messageOpen = false,
  backHref,
  defaultCollapsed = false,
}: {
  accounts: MailAccount[];
  currentAccountId: string;
  folders: FolderLink[];
  folderTitle: string;
  tab: 'all' | 'unread';
  tabAllHref: string;
  tabUnreadHref: string;
  listSlot: React.ReactNode;
  readerSlot: React.ReactNode;
  /** A message is open in the reader: the narrow layout shows it alone. */
  messageOpen?: boolean;
  /** The list without the open message: the narrow reader's back link. */
  backHref?: string;
  defaultCollapsed?: boolean;
}) {
  const [isCollapsed, setIsCollapsed] = React.useState(defaultCollapsed);
  const [setBox, narrow] = useBoxNarrow(THREE_PANES_MIN);
  const [foldersOpen, setFoldersOpen] = React.useState(false);
  // Another account: the drawer has done its job.
  React.useEffect(() => setFoldersOpen(false), [currentAccountId]);

  const rail = (collapsed: boolean, onPick?: () => void) => (
    <>
      <div className={cn('flex items-center justify-center px-2 py-2', collapsed && 'px-0')}>
        <AccountSwitcher
          isCollapsed={collapsed}
          accounts={accounts}
          currentAccountId={currentAccountId}
        />
      </div>
      <Separator />
      {/* A folder picked in the drawer closes it. */}
      <div onClick={onPick}>
        <MailNav isCollapsed={collapsed} folders={folders} />
      </div>
    </>
  );

  const listPane = (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-4">
        {narrow ? (
          <Button
            variant="outline"
            size="icon"
            className="-ml-1 shrink-0"
            aria-label="Folders"
            onClick={() => setFoldersOpen(true)}
          >
            <FolderOpen />
          </Button>
        ) : null}
        <h1 className="truncate text-[0.9375rem] font-semibold leading-tight text-foreground">
          {folderTitle}
        </h1>
        <div className="ml-auto flex items-center gap-1 text-sm">
          <Link
            href={tabAllHref}
            className={cn(
              'rounded px-2 py-1',
              tab === 'all'
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground',
            )}
          >
            All mail
          </Link>
          <Link
            href={tabUnreadHref}
            className={cn(
              'rounded px-2 py-1',
              tab === 'unread'
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground',
            )}
          >
            Unread
          </Link>
        </div>
      </div>
      <div className="border-b border-border p-3">
        <div className="relative">
          <Search className="text-muted-foreground absolute top-2.5 left-2 h-4 w-4" aria-hidden />
          <Input placeholder="Search (coming soon)" disabled className="pl-8" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">{listSlot}</div>
    </div>
  );

  return (
    // Offsets track the shell's collapsible sidebar / live column via the
    // `--nav-w` / `--activity-w` CSS vars, so the mail shell stays flush
    // against the global nav and live-activity column at any collapse state.
    <div
      ref={setBox}
      data-mail-shell=""
      className="fixed inset-x-0 bottom-0 top-[var(--top-bar-h)] z-10 overflow-hidden bg-background md:left-[var(--nav-w)] lg:right-[calc(var(--activity-r)+var(--dock-r))]"
    >
      <TooltipProvider delayDuration={0}>
        {narrow ? (
          // One pane at a time (T7): the list, or the open message with a
          // way back to the list. The folders open in a drawer.
          <>
            {/* Both mounted, the other `hidden`: the list keeps its scroll
                while a message is open. */}
            <div className={cn('flex h-full flex-col', !messageOpen && 'hidden')}>
              {/* The same Back row as a list screen's one pane (MasterDetail). */}
              <div className="flex h-10 shrink-0 items-center border-b border-border px-3">
                <Button asChild variant="ghost" size="sm" className="-ml-1 pl-1.5">
                  <Link href={backHref ?? tabAllHref} data-testid="pane-back">
                    <ChevronLeft />
                    Back
                  </Link>
                </Button>
              </div>
              <div className="min-h-0 flex-1">{readerSlot}</div>
            </div>
            <div className={cn('h-full', messageOpen && 'hidden')}>{listPane}</div>
            <Sheet open={foldersOpen} onOpenChange={setFoldersOpen}>
              <SheetContent side="left" className="flex w-72 flex-col gap-0 p-0">
                <SheetTitle className="sr-only">Folders</SheetTitle>
                {rail(false, () => setFoldersOpen(false))}
              </SheetContent>
            </Sheet>
          </>
        ) : (
          <ResizablePanelGroup
            orientation="horizontal"
            onLayoutChanged={(layout) => {
              writePref('react-resizable-panels:layout:mail', JSON.stringify(layout));
            }}
            className="h-full items-stretch"
          >
            {/* Pane 1: account switcher + folder rail */}
            <ResizablePanel
              defaultSize="20%"
              collapsedSize={`${NAV_COLLAPSED_PCT}%`}
              collapsible
              minSize="15%"
              maxSize="22%"
              onResize={(panelSize) => {
                const collapsed = panelSize.asPercentage <= NAV_COLLAPSED_PCT;
                setIsCollapsed(collapsed);
                writePref('react-resizable-panels:collapsed', JSON.stringify(collapsed));
              }}
              className={cn(isCollapsed && 'min-w-[50px] transition-all duration-300 ease-in-out')}
            >
              {rail(isCollapsed)}
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* Pane 2: folder title, All/Unread tabs, message list */}
            <ResizablePanel defaultSize="32%" minSize="25%">
              {listPane}
            </ResizablePanel>

            <ResizableHandle withHandle />

            {/* Pane 3: the reader */}
            <ResizablePanel defaultSize="48%" minSize="30%">
              {readerSlot}
            </ResizablePanel>
          </ResizablePanelGroup>
        )}
      </TooltipProvider>
    </div>
  );
}
