'use client';

/**
 * An app's Info panel (apps gallery plan, phase 2): a side sheet beside the
 * running app with three tabs. About holds the header picture of the app's
 * card, where an adopted app came from, what the Info popover held and the
 * Page or Present that explains the app. History
 * is the editor's History line (versions and snapshots, who made each and
 * when, restore with its warning and its undo snapshot). Activity is the
 * access log. The panel is for an Admin, as the editor is; a user who may
 * change the app sees About alone, and so does any user of an adopted app.
 * Others keep the popover.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@mantle/web-ui/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@mantle/web-ui/ui/tabs';
import { AppAccessLog } from '@mantle/web-ui/app-sandbox/access-log';
import type { AppDetail } from '@mantle/client-types';
import { InfoBody, type HeaderInfo } from '../layout/item-header';
import { AppCoverEditor } from './app-cover-editor';
import { AppGuideEditor } from './app-guide-editor';
import { AppHistory } from './app-history';
import { AppOrigin } from './app-origin';
import { appCodeWhy } from '@/lib/apps-screen';
import { itemAccess } from '@/lib/item-access';

export type AppInfoTab = 'about' | 'history' | 'activity';

export function AppInfoSheet({
  app,
  info,
  open,
  onOpenChange,
  onRestored,
  editor,
}: {
  app: AppDetail;
  /** The About tab: the header's Info popover content. */
  info: HeaderInfo;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The login has the app editor. Without it: About alone. */
  editor: boolean;
  /** After a restore: the running app reloads. */
  onRestored: () => void;
}) {
  const [tab, setTab] = useState<AppInfoTab>('about');
  const queryClient = useQueryClient();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b border-border px-4 py-3">
          <SheetTitle className="truncate">{app.title || 'Untitled'}</SheetTitle>
          <SheetDescription>
            {editor ? 'About, history and activity of this app.' : 'About this app.'}
          </SheetDescription>
        </SheetHeader>
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as AppInfoTab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          {editor ? (
            <TabsList className="mx-4 mt-3 h-8 self-start">
              <TabsTrigger value="about" className="text-xs">
                About
              </TabsTrigger>
              <TabsTrigger value="history" className="text-xs">
                History
              </TabsTrigger>
              <TabsTrigger value="activity" className="text-xs">
                Activity
              </TabsTrigger>
            </TabsList>
          ) : null}
          <TabsContent
            value="about"
            className="mt-0 min-h-0 flex-1 overflow-y-auto p-4 text-sm scrollbar-thin"
          >
            <AppCoverEditor app={app} generate={editor} />
            <AppOrigin app={app} editor={editor} />
            <InfoBody info={info} />
            <AppGuideEditor app={app} />
          </TabsContent>
          <TabsContent
            value="history"
            className="mt-0 min-h-0 flex-1 overflow-y-auto scrollbar-thin"
          >
            <AppHistory
              appId={app.id}
              appTitle={app.title}
              hasDraft={app.hasDraft}
              // The panel edits no code: nothing unsaved to drop.
              dirty={false}
              codeWhy={appCodeWhy(app)}
              copy={itemAccess(app).copy}
              onRestored={() => {
                void queryClient.invalidateQueries({ queryKey: ['apps', app.id] });
                onRestored();
              }}
            />
          </TabsContent>
          <TabsContent
            value="activity"
            className="mt-0 min-h-0 flex-1 overflow-y-auto scrollbar-thin"
          >
            <AppAccessLog appId={app.id} />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
