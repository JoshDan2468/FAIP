import * as React from "react";
import { Check, ChevronsUpDown } from "lucide-react";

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
import type { FieldWidth } from "@/components/ui/fields";

export type SearchableSelectOption = {
  value: string;
  label: string;
  keywords?: string[];
  disabled?: boolean;
};

export type SearchableSelectProps = {
  label: string;
  options: SearchableSelectOption[];
  value?: string;
  required?: boolean;
  onValueChange: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  error?: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
  triggerClassName?: string;
  width?: FieldWidth;
  "aria-describedby"?: string;
};

/** Searchable, keyboard-operable selection control with collision-aware popover positioning. */
export function SearchableSelect({
  label,
  options,
  value,
  required = false,
  onValueChange,
  placeholder = "Select an option",
  searchPlaceholder = "Search options...",
  emptyMessage = "No options found.",
  disabled = false,
  error,
  hint,
  className,
  triggerClassName,
  width = "full",
  "aria-describedby": describedBy,
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const id = React.useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const selected = options.find((option) => option.value === value);
  const floating = open || focused || Boolean(selected);
  const invalid = Boolean(error);

  return (
    <div
      className={cn(
        "min-w-0 w-full space-y-1.5",
        width === "numeric-short" && "sm:max-w-[180px]",
        width === "numeric" && "sm:max-w-[220px]",
        width === "select-short" && "sm:max-w-[240px]",
        width === "select" && "sm:max-w-[320px]",
        width === "text" && "sm:max-w-[380px]",
        width === "search" && "sm:max-w-[360px]",
        width === "description" && "sm:max-w-[560px]",
        className,
      )}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="ghost"
            role="combobox"
            aria-label={label}
            aria-expanded={open}
            aria-controls={`${id}-listbox`}
            aria-invalid={invalid}
            aria-required={required || undefined}
            aria-describedby={
              [describedBy, hint && !error ? hintId : undefined, error ? errorId : undefined]
                .filter(Boolean)
                .join(" ") || undefined
            }
            disabled={disabled}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            className={cn(
              "relative h-12 w-full justify-between rounded-[13px] border-0 border-b bg-[var(--field-fill)] px-3.5 pb-1 pt-[17px] text-left text-sm font-normal text-foreground shadow-[inset_0_1px_2px_rgb(7_24_39_/_5%)] hover:bg-[var(--field-fill)] focus-visible:border-teal-strong focus-visible:ring-2 focus-visible:ring-ring/30 aria-[invalid=true]:border-destructive disabled:bg-[var(--field-disabled)]",
              invalid ? "border-destructive" : "border-transparent",
              triggerClassName,
            )}
          >
            <span
              className={cn(
                "pointer-events-none absolute left-3.5 max-w-[calc(100%-3.5rem)] truncate text-sm text-muted-foreground transition-all duration-150",
                floating ? "top-1.5 text-[11px] leading-none" : "top-1/2 -translate-y-1/2",
                focused && !invalid && "text-teal-strong",
                invalid && "text-destructive",
              )}
            >
              {label}
            </span>
            <span className={cn("min-w-0 truncate", !selected && "text-muted-foreground")}>
              {selected?.label ?? placeholder}
            </span>
            <ChevronsUpDown
              className="ml-2 size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="w-[var(--radix-popover-trigger-width)] min-w-[220px] max-w-[calc(100vw-16px)] overflow-hidden rounded-[16px] border-border/90 bg-popover p-1.5 shadow-[0_14px_36px_rgb(7_24_39_/_16%),0_2px_6px_rgb(7_24_39_/_7%)]"
        >
          <Command>
            <CommandInput placeholder={searchPlaceholder} aria-label={searchPlaceholder} />
            <CommandList
              id={`${id}-listbox`}
              className="max-h-[min(320px,60vh)] overscroll-contain"
            >
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              <CommandGroup>
                {options.map((option) => (
                  <CommandItem
                    key={option.value}
                    value={[option.label, ...(option.keywords ?? [])].join(" ")}
                    {...(option.disabled === undefined ? {} : { disabled: option.disabled })}
                    onSelect={() => {
                      onValueChange(option.value);
                      setOpen(false);
                    }}
                    className="min-h-10 rounded-[10px] px-3 py-2 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground"
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {option.value === value && (
                      <Check className="size-4 shrink-0 text-teal-strong" aria-hidden="true" />
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {hint && !error && (
        <p id={hintId} className="px-1 text-xs leading-4 text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="px-1 text-xs leading-4 text-destructive" aria-live="polite">
          {error}
        </p>
      )}
    </div>
  );
}
