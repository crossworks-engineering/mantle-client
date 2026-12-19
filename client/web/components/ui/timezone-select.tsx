'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@mantle/web-ui/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@mantle/web-ui/ui/popover';
import { Button } from '@mantle/web-ui/ui/button';
import { cn } from '@mantle/web-ui/lib/utils';
import { timeZoneIds, timeZoneKeywords, timeZoneLabel, utcOffset } from '@/lib/timezones';

/**
 * A time zone picker with search: a Popover over a Command list (cmdk), as
 * the model picker. The list is the browser's own IANA list
 * (lib/timezones.ts). A search finds a zone by its place ("johannesburg"),
 * its region ("africa") or its offset ("+2"). The value is the IANA id, as
 * the brain stores it. A value not on the list (an old or unusual id) still
 * shows on the button, so a screen never goes blank on it.
 */
export function TimezoneSelect({
  value,
  onValueChange,
  id,
  placeholder = 'Pick a time zone',
  disabled,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
}: {
  value: string;
  onValueChange: (next: string) => void;
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const listRef = useRef<HTMLDivElement>(null);
  // Offsets are read once per open: they move only at a clock change.
  const rows = useMemo(() => {
    const now = new Date();
    return timeZoneIds().map((tz) => ({
      id: tz,
      ...timeZoneLabel(tz),
      offset: utcOffset(tz, now),
      keywords: timeZoneKeywords(tz, now),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // cmdk keeps the scroll place while it filters: start each search at the top.
  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [search]);

  const commit = (next: string) => {
    onValueChange(next);
    setOpen(false);
    setSearch('');
  };
  const shown = value ? timeZoneLabel(value) : null;
  const shownOffset = value ? utcOffset(value) : '';

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          className={cn(
            'h-9 w-full justify-between gap-2 bg-field font-normal',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            {shown ? (
              <>
                <span className="font-medium">{shown.place}</span>
                {shown.region ? (
                  <span className="text-muted-foreground"> · {shown.region}</span>
                ) : null}
              </>
            ) : (
              placeholder
            )}
          </span>
          {shownOffset ? (
            <span className="shrink-0 font-mono text-xs text-muted-foreground">{shownOffset}</span>
          ) : null}
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0">
        <Command>
          <CommandInput
            value={search}
            onValueChange={setSearch}
            placeholder="Search a city, a region or an offset…"
          />
          <CommandList ref={listRef} className="max-h-80">
            <CommandEmpty className="px-3 py-6 text-center text-xs text-muted-foreground">
              No time zone found.
            </CommandEmpty>
            <CommandGroup>
              {rows.map((r) => (
                <CommandItem
                  key={r.id}
                  value={r.id}
                  keywords={r.keywords}
                  onSelect={() => commit(r.id)}
                >
                  <Check
                    className={cn('size-4 shrink-0', r.id === value ? 'opacity-100' : 'opacity-0')}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {r.place}
                    {r.region ? <span className="text-muted-foreground"> · {r.region}</span> : null}
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {r.offset}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
