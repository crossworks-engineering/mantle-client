'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, Star, X } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Input } from '@mantle/web-ui/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@mantle/web-ui/ui/tooltip';
import { useRealtime } from '@/components/realtime/use-realtime';
import { activeNavHref } from '@/lib/nav-active';
import {
  favoriteEntries,
  favoriteItemHref,
  useNavFavorites,
  type NavFavoriteItem,
} from '@/lib/nav-favorites';
import { navScopes, railGroups, scopeInPlay, useNavScope, type NavScope } from '@/lib/nav-scope';
import { KIND_ICONS } from '@/lib/kind-look';
import {
  FavoriteGlyph,
  FavoriteRow,
  FavoritesEmpty,
  FavoritesSortable,
} from '@/components/layout/sidebar-favorites';
import { holdsAdminSeat, navWithAreas } from '@/lib/workspaces';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { useMessengerUnread } from '@/components/messenger/use-messenger-unread';
import { useSsoSetupShown } from '@/lib/use-sso-setup-shown';
import { withCompanySignIn } from '@/lib/sso-setup';
import { useFleetShown } from '@/lib/use-fleet-shown';
import { withFleet } from '@/lib/fleet';
import { withShared } from '@/lib/shared-boxes';
import { useSharedNav } from '@/components/shared/shared-queries';
import { useSyncOff } from '@/lib/use-sync-off';
import { withBulletin } from '@/lib/bulletin';
import { withSync } from '@/lib/sync';
import { useBulletinShown } from '@/components/bulletin/use-bulletin';
import { useSecretsOffered } from '@/lib/use-secrets-offered';
import { withSecrets } from '@/lib/secrets-screen';
import {
  NAV_GROUPS,
  type NavGroup as BaseNavGroup,
  type NavItem as BaseNavItem,
} from '@mantle/web-ui/layout/nav-items';

/** A rendered nav item may carry a live badge (e.g. Pending approvals). A
 *  row of the Favorites group carries its stored `entry`, and an item's row
 *  its `look` (its own icon and colour). `place`: the shared workspace a row
 *  belongs to, said wherever its heading is not beside it. */
type NavItem = BaseNavItem & {
  badge?: number;
  entry?: string;
  look?: NavFavoriteItem;
  place?: string;
};

const fullName = (item: NavItem) => (item.place ? `${item.name} · ${item.place}` : item.name);

const FAVORITES = 'Favorites';

/** `title`: the heading, where it is not the label the code keys on;
 *  `subtitle`: small, under it (the box a shared workspace is on). */
type NavGroup = BaseNavGroup & { items: NavItem[]; title?: string; subtitle?: string };

export function SidebarNav({
  pendingApprovals,
  onNavigate,
  collapsed = false,
}: {
  pendingApprovals: number;
  onNavigate?: () => void;
  /** Icon-rail mode: hide the filter box + labels, show a tooltip hint per item.
   *  The mobile drawer always passes false (it renders expanded). */
  collapsed?: boolean;
}) {
  const pathname = usePathname();
  const [query, setQuery] = useState('');
  // Live pending-approval badge: when a tool call is queued/approved/rejected
  // anywhere (a chat turn, a heartbeat fire, a Telegram tap), the realtime
  // bridge pings us and we refetch the server-computed count. No polling.
  // The count lives in the ['shell'] query (app-shell.tsx), which a
  // router.refresh() never refetched: invalidate the query itself.
  const queryClient = useQueryClient();
  useRealtime(['pending_tool_call'], () => {
    void queryClient.invalidateQueries({ queryKey: ['shell'] });
  });

  const { favorites, items, isFavorite, toggleFavorite, moveFavorite } = useNavFavorites();
  const { scope: storedScope, setScope } = useNavScope();

  // The shared nav list, with the live pending-approvals badge injected onto
  // the Pending item at render time.
  //
  // Every screen is a row again. Thirteen of them were briefly folded behind a
  // single "Settings" row pointing at a card hub; that is undone, so the menu
  // filter finds "Backups" or "Audit log" by typing again rather than only ⌘K.
  //
  // Screens the login may not manage are not offered (plan 7.1: they hide by
  // the areas /api/shell names).
  const areas = useShellWorkspaces()?.areas;
  // The Favorites / Work / Settings choice is an Admin user's (any Admin
  // area: holdsAdminSeat; nav-scope.ts, railGroups): a member sees what it
  // may open, flat, under its Favorites.
  const scoped = holdsAdminSeat(areas);
  // Chats (Messenger V1 Phase 2): its badge is the unread count, the one sum
  // of people, groups and assistant replies.
  const messenger = useMessengerUnread();
  // Company sign-in: only while the brain says the mode is on.
  const ssoSetupShown = useSsoSetupShown(areas);
  // The Control Center group and its CC tab: only on a Control Center
  // (GET /api/fleet answers 200).
  const fleetShown = useFleetShown(areas);
  // Email and contacts: hidden only while the brain says the
  // Sync service is off (lib/sync.ts).
  const syncOff = useSyncOff();
  const bulletinShown = useBulletinShown();
  // Secrets: offered as the brain says (the keys area, or `secrets` among
  // the shell's tree kinds; lib/secrets-screen.ts).
  const secretsShown = useSecretsOffered();
  // Shared: the workspaces other boxes share with this login's workspaces.
  const sharedNav = useSharedNav();
  const scope = scopeInPlay(storedScope, fleetShown);
  const scopes = navScopes(fleetShown);
  const groups: NavGroup[] = withShared<NavGroup>(
    withFleet(
      withCompanySignIn(
        withSecrets(
          withBulletin(withSync(navWithAreas(NAV_GROUPS, areas), syncOff), bulletinShown),
          secretsShown,
        ),
        ssoSetupShown,
      ),
      fleetShown,
    ),
    sharedNav,
  ).map((g) => ({
    ...g,
    items: g.items.map((item) =>
      item.href === '/pending'
        ? { ...item, badge: pendingApprovals }
        : item.href === '/chats'
          ? { ...item, badge: messenger.total }
          : item,
    ),
  }));

  // Favorites is a VIEW over the groups above, not a place items move to: a
  // starred screen keeps its home row, exactly as pinning works everywhere
  // else. Each screen entry resolves against the LIVE list, which is what
  // stops a star on a since-retired route becoming a dead row, and each item
  // entry against what the brain sent (an item deleted, or no longer read,
  // is not there). The FULL list, never the scoped one.
  const favoriteRows: NavItem[] = favoriteEntries(favorites, groups, items).map((e) =>
    e.item
      ? {
          name: e.item.title || 'Untitled',
          href: favoriteItemHref(e.item),
          icon: KIND_ICONS[e.item.kind],
          entry: e.entry,
          look: e.item,
        }
      : { ...e.nav, name: fullName(e.nav), place: undefined, entry: e.entry },
  );
  const favoritesGroup: NavGroup = { label: FAVORITES, items: favoriteRows };

  // Two bases, and which one is in play depends on whether you are TYPING.
  //
  // Browsing shows the tab you chose: Favorites alone, or a slice of the
  // list. A login with no tabs sees its Favorites above its few screens,
  // always, so the empty state says where the stars are. Searching ignores
  // the tab and looks at everything, because a filter that only finds what
  // is already on screen is not a filter. Results keep their group heading,
  // so a match under "System" is visibly outside Work.
  const browseGroups = !scoped
    ? [favoritesGroup, ...groups]
    : scope === 'favorites'
      ? [favoritesGroup]
      : railGroups(groups, scope, scoped);
  const searchGroups = favoriteRows.length > 0 ? [favoritesGroup, ...groups] : groups;

  // Most-specific-wins rather than a per-item match: "Settings" at `/settings`
  // is a prefix of every other settings route, so an independent test would
  // light it beside Agents on `/settings/agents`.
  const activeHref = activeNavHref(browseGroups, pathname);
  const isActive = (item: NavItem) => item.href === activeHref;

  // Filter by item name (case-insensitive substring), dropping now-empty groups.
  // A shared workspace is found by its own name too, with all its rows.
  // The filter is an expanded-only affordance — at icon-rail width there's no
  // box to type in, so a collapsed rail is never filtered.
  const q = query.trim().toLowerCase();
  const filtering = !collapsed && q.length > 0;
  const visibleGroups = filtering
    ? searchGroups
        .map((g) => ({ ...g, items: g.items.filter((i) => fullName(i).toLowerCase().includes(q)) }))
        .filter((g) => g.items.length > 0)
    : browseGroups;

  const renderItem = (item: NavItem) => {
    const active = isActive(item);
    const Icon = item.icon;
    const hasBadge = item.badge != null && item.badge > 0;
    const className = cn(
      'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      'group-data-[nav-collapsed=true]/shell:justify-center group-data-[nav-collapsed=true]/shell:gap-0 group-data-[nav-collapsed=true]/shell:px-0',
      active
        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
        : 'text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground',
    );
    const inner = (
      <>
        {item.look ? (
          <FavoriteGlyph item={item.look} />
        ) : (
          <Icon className="size-4 shrink-0" aria-hidden />
        )}
        <span className="flex-1 truncate group-data-[nav-collapsed=true]/shell:hidden">
          {item.name}
        </span>
        {hasBadge && (
          <>
            <Badge
              variant="secondary"
              className="h-5 min-w-5 justify-center px-1.5 text-[11px] group-data-[nav-collapsed=true]/shell:hidden"
            >
              {item.badge! > 99 ? '99+' : item.badge}
            </Badge>
            {/* Collapsed: a dot stands in for the count. */}
            <span
              className="absolute right-1.5 top-1.5 hidden size-2 rounded-full bg-primary-ink ring-2 ring-sidebar group-data-[nav-collapsed=true]/shell:block"
              aria-hidden
            />
          </>
        )}
      </>
    );

    const trigger = (
      <Link
        href={item.href}
        data-tour={`nav:${item.href}`}
        onClick={() => onNavigate?.()}
        aria-current={active ? 'page' : undefined}
        aria-label={item.place && collapsed ? fullName(item) : undefined}
        title={collapsed ? undefined : fullName(item)}
        className={cn(className, !collapsed && 'min-w-0 flex-1')}
      >
        {inner}
      </Link>
    );

    // Collapsed rail: the label lives in a shadcn tooltip on hover/focus, and
    // there is no star — an icon column has no room for a second control, and
    // the gesture belongs where the labels are.
    if (collapsed) {
      return (
        <Tooltip key={item.entry ?? item.href}>
          <TooltipTrigger asChild>{trigger}</TooltipTrigger>
          <TooltipContent side="right" className="flex items-center gap-2">
            {fullName(item)}
            {hasBadge && (
              <span className="rounded bg-primary-foreground/20 px-1 text-[10px] tabular-nums">
                {item.badge! > 99 ? '99+' : item.badge}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
      );
    }

    // A Favorites row: its grip and its menu (Move up, Move down, Remove).
    if (item.entry) {
      const entry = item.entry;
      const index = favoriteRows.findIndex((r) => r.entry === entry);
      return (
        <FavoriteRow
          key={entry}
          entry={entry}
          name={item.name}
          index={index}
          count={favoriteRows.length}
          sortable={!filtering}
          onMove={(to) => {
            const target = favoriteRows[to]?.entry;
            if (target) moveFavorite(entry, target);
          }}
          onRemove={() => toggleFavorite(entry)}
        >
          {trigger}
        </FavoriteRow>
      );
    }

    const starred = isFavorite(item.href);
    return (
      // A SIBLING of the link, never inside it: nested interactive elements are
      // invalid, and a star within the anchor would navigate as well as toggle.
      <div key={item.href} className="group/nav-row flex items-center gap-0.5">
        {trigger}
        <Button
          variant="ghost"
          size="icon-2xs"
          type="button"
          onClick={() => toggleFavorite(item.href)}
          aria-pressed={starred}
          aria-label={
            starred
              ? `Remove ${fullName(item)} from favorites`
              : `Add ${fullName(item)} to favorites`
          }
          title={starred ? 'Remove from favorites' : 'Add to favorites'}
          className={cn(
            'shrink-0 rounded p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            // Quiet until wanted: fifty always-lit stars would compete with the
            // labels they sit beside. It still occupies its space when hidden,
            // so no row jumps when the pointer arrives.
            // Where nothing hovers (a touch screen) the star always shows.
            starred
              ? 'text-foreground/80 hover:text-foreground'
              : 'text-muted-foreground opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover/nav-row:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        >
          <Star className={cn('size-3.5', starred && 'fill-current')} aria-hidden />
        </Button>
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={0}>
      <nav
        className="flex flex-col gap-4 px-3 py-3 group-data-[nav-collapsed=true]/shell:px-2"
        aria-label="Primary"
      >
        {/* Quick filter — expanded mode only (hidden at icon-rail width). While a
            query is live it reaches into folded groups too, so this is also how
            you see the whole map without unfolding anything by hand. */}
        {!collapsed && (
          // `bg-sidebar/60 backdrop-blur`, not solid: the rail's generated
          // backdrop should read through this block like everywhere else in
          // the rail; the blur keeps rows scrolling under it from fighting
          // the filter text.
          <div className="sticky top-0 z-10 -mt-3 -mx-3 bg-sidebar/60 px-3 pb-2 pt-3 backdrop-blur group-data-[nav-collapsed=true]/shell:hidden">
            <div className="group/filter relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                placeholder="Filter menu…"
                aria-label="Filter navigation"
                // The webkit reset kills the input's NATIVE clear x — the custom
                // button below is the only clear control, revealed on hover/focus.
                className="h-9 pl-8 pr-8 [&::-webkit-search-cancel-button]:appearance-none"
              />
              {query && (
                <Button
                  variant="ghost"
                  size="icon-2xs"
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground opacity-0 transition group-hover/filter:opacity-100 group-focus-within/filter:opacity-100 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3.5" />
                </Button>
              )}
            </div>

            {/* How much of the map to show. Directly under the filter because
                the two are the same question at different scales — one narrows
                by NAME, this one by JOB — and a narrowed menu that cannot
                explain itself is just a menu with things missing.

                `type="single"` with no deselect: `onValueChange` fires with ''
                when the pressed item is clicked again, and honouring that would
                leave the sidebar in no scope at all. Only for a login that
                manages the brain: the rest see their few screens flat. */}
            {scoped ? (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={scope ?? ''}
                onValueChange={(v) => v && setScope(v as NavScope)}
                aria-label="How much of the menu to show"
                className={cn(
                  'mt-2 grid w-full',
                  // Four tabs share the width by their words: CC is one icon.
                  scopes.length === 4 ? 'grid-cols-[1.25fr_1fr_1.15fr_0.7fr]' : 'grid-cols-3',
                )}
              >
                {scopes.map((s) => {
                  if (!s.icon) {
                    return (
                      <ToggleGroupItem key={s.id} value={s.id} className="px-1 text-xs">
                        {s.label}
                      </ToggleGroupItem>
                    );
                  }
                  // An icon tab: the label is its accessible name and tooltip.
                  const Icon = s.icon;
                  return (
                    <Tooltip key={s.id}>
                      <TooltipTrigger asChild>
                        <ToggleGroupItem value={s.id} aria-label={s.label} className="px-1 text-xs">
                          <Icon className="size-3.5" aria-hidden />
                        </ToggleGroupItem>
                      </TooltipTrigger>
                      <TooltipContent side="bottom">{s.label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </ToggleGroup>
            ) : null}
          </div>
        )}

        {visibleGroups.length === 0 ? (
          <p className="px-3 py-2 text-sm text-muted-foreground">No matches.</p>
        ) : (
          visibleGroups.map((group) => (
            <NavGroupBlock
              key={group.label}
              group={group}
              renderItem={renderItem}
              sortable={group.label === FAVORITES && !collapsed}
              onMove={moveFavorite}
            />
          ))
        )}
      </nav>
    </TooltipProvider>
  );
}

/**
 * One group: its label, then every item in it.
 *
 * ── There is no fold any more ─────────────────────────────────────────────
 * Groups used to collapse to a usage-ranked HEAD — the few destinations you
 * return to — with the rest behind a "Show all 24" row. Jason: nothing should
 * hide behind a count. So every item in the group renders, always.
 *
 * The fold existed because fifty-one rows in one column is a poor daily list.
 * That problem did not go away; it moved to a better control. The SCOPE
 * selector answers it by asking which job you are here to do, and Favorites
 * answers it for the handful you personally return to. Both are explicit and
 * both are visible, which is what the fold was not: a ranked head silently
 * decided which rows you deserved, and the ranking changed under you between
 * loads.
 *
 * Losing it also removes the `mantle_nav_groups` cookie, the server-side seed
 * that stopped a fold flashing open, and the icon rail's "show all" affordance
 * — the icon rail now simply lists the scope it is in.
 */
function NavGroupBlock({
  group,
  renderItem,
  sortable = false,
  onMove,
}: {
  group: NavGroup;
  renderItem: (item: NavItem) => React.ReactNode;
  /** The Favorites group, expanded: its rows drag to a new order. */
  sortable?: boolean;
  onMove?: (entry: string, to: string) => void;
}) {
  const rows =
    group.label === FAVORITES && group.items.length === 0 ? (
      <FavoritesEmpty />
    ) : (
      group.items.map(renderItem)
    );
  return (
    <div className="flex flex-col gap-0.5">
      {/* Hidden at icon-rail width, where a text label has nowhere to go. The
          group's items still render — losing the heading is not losing them. */}
      <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground group-data-[nav-collapsed=true]/shell:hidden">
        <span className="block truncate">{group.title ?? group.label}</span>
        {group.subtitle && (
          <span className="block truncate text-[10px] font-normal normal-case tracking-normal">
            {group.subtitle}
          </span>
        )}
      </p>
      {sortable && onMove ? (
        <FavoritesSortable
          entries={group.items.map((i: NavItem) => i.entry ?? i.href)}
          onMove={onMove}
        >
          {rows}
        </FavoritesSortable>
      ) : (
        rows
      )}
    </div>
  );
}
