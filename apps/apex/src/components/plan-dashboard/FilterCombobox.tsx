import { useMemo, useState } from "react";
import { Check, ChevronsUpDown, ListFilter, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface FilterComboOption {
  key: string;
  label: string;
  group?: string;
}

/**
 * Single-select typeahead filter: click in, type to search, pick one option
 * (or none). The value can also be "filled" from outside — e.g. a sidebar
 * selection — including values that aren't in the option list.
 */
export function FilterCombobox({
  placeholder,
  searchPlaceholder,
  options,
  value,
  onChange,
  triggerClassName,
}: {
  placeholder: string;
  searchPlaceholder: string;
  options: FilterComboOption[];
  value: FilterComboOption | null;
  onChange: (key: string | null) => void;
  /** Fixed trigger width (e.g. "w-96") — contents truncate to fit. */
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);

  const groups = useMemo(() => {
    const ordered: Array<{ name: string | undefined; items: FilterComboOption[] }> = [];
    const byName = new Map<string | undefined, FilterComboOption[]>();
    for (const option of options) {
      let items = byName.get(option.group);
      if (!items) {
        items = [];
        byName.set(option.group, items);
        ordered.push({ name: option.group, items });
      }
      items.push(option);
    }
    return ordered;
  }, [options]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className={cn("relative", triggerClassName)}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              "h-7 w-full justify-start gap-1 px-1.5 text-xs font-normal",
              value ? "pr-7" : "px-2 text-muted-foreground"
            )}
          >
            <ListFilter className="h-3 w-3 shrink-0" aria-hidden="true" />
            {value ? (
              // The active selection carries visible weight: a padded token
              // inside the control, not bare button text.
              <span className="flex min-w-0 flex-1">
                <span className="min-w-0 truncate rounded-md bg-taupe-200/70 px-1.5 py-0.5 font-medium text-foreground">
                  {value.label}
                </span>
              </span>
            ) : (
              <span className="min-w-0 flex-1 truncate text-left">{placeholder}</span>
            )}
            {!value ? (
              <ChevronsUpDown className="ml-0.5 h-3 w-3 shrink-0 opacity-50" aria-hidden="true" />
            ) : null}
          </Button>
        </PopoverTrigger>
        {value ? (
          <button
            type="button"
            aria-label={`Clear ${placeholder.toLowerCase()}`}
            className="absolute right-1 top-1/2 z-10 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-foreground/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onChange(null)}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <PopoverContent className="w-96 p-0" align="start">
        <Command className="[&_[cmdk-input-wrapper]]:px-2.5">
          <CommandInput
            className="h-9 py-2 text-xs"
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          <CommandList>
            <CommandEmpty>No matches.</CommandEmpty>
            {groups.map((group) => (
              <CommandGroup
                key={group.name ?? "all"}
                heading={group.name}
                className="[&_[cmdk-group-heading]]:px-1.5"
              >
                {group.items.map((option) => (
                  <CommandItem
                    key={option.key}
                    value={`${option.label} ${option.key}`}
                    className="px-1.5 py-1 pr-6 text-xs data-[selected='true']:bg-muted/40 data-[selected='true']:text-foreground [&_svg]:size-3"
                    onSelect={() => {
                      // Re-picking the active option clears it (single-select
                      // with an explicit "no filter" state).
                      onChange(option.key === value?.key ? null : option.key);
                      setOpen(false);
                    }}
                  >
                    <Check
                      className={cn(
                        "absolute right-1.5",
                        option.key === value?.key ? "opacity-100" : "opacity-0"
                      )}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">{option.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
