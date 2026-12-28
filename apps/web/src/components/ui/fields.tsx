import * as React from "react";
import { ChevronDown, Eye, EyeOff, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Select as RadixSelect,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Value = string | number | readonly string[] | undefined;
export type FieldWidth =
  | "full"
  | "numeric-short"
  | "numeric"
  | "select-short"
  | "select"
  | "text"
  | "search"
  | "description";

const fieldWidthClasses: Record<FieldWidth, string> = {
  full: "w-full",
  "numeric-short": "w-full sm:max-w-[180px]",
  numeric: "w-full sm:max-w-[220px]",
  "select-short": "w-full sm:max-w-[240px]",
  select: "w-full sm:max-w-[320px]",
  text: "w-full sm:max-w-[380px]",
  search: "w-full sm:max-w-[360px]",
  description: "w-full sm:max-w-[560px]",
};

type CommonFieldProps = {
  label: string;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string | undefined;
  width?: FieldWidth;
};

function stringValue(value: Value) {
  if (Array.isArray(value)) return value.join(",");
  return value == null ? "" : String(value);
}

function useFloatingState(value: Value, defaultValue: Value, forceFloating = false) {
  const [focused, setFocused] = React.useState(false);
  const [draft, setDraft] = React.useState(() => stringValue(defaultValue));
  const current = value === undefined ? draft : stringValue(value);
  return {
    floating: forceFloating || focused || current.length > 0,
    focused,
    setFocused,
    setDraft,
  };
}

function FieldFrame({
  id,
  label,
  hint,
  error,
  required,
  floating,
  focused,
  disabled,
  readOnly,
  className,
  width = "text",
  children,
}: CommonFieldProps & {
  id: string;
  required?: boolean | undefined;
  floating: boolean;
  focused: boolean;
  disabled?: boolean | undefined;
  readOnly?: boolean | undefined;
  children: React.ReactNode;
}) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className={cn("min-w-0 space-y-1.5", fieldWidthClasses[width], className)}>
      <div
        className={cn(
          "relative rounded-[14px] bg-[var(--field-fill)] shadow-[0_4px_10px_rgb(7_24_39_/_7%),inset_0_1px_1px_rgb(255_255_255_/_88%),inset_0_-1px_2px_rgb(7_24_39_/_6%)] transition-[background-color,box-shadow] duration-150 has-[:disabled]:bg-[var(--field-disabled)] has-[:read-only]:bg-[var(--field-readonly)] has-[:focus-visible]:shadow-[0_5px_12px_rgb(7_24_39_/_9%),inset_0_1px_1px_rgb(255_255_255_/_88%)]",
          "data-[disabled=true]:bg-[var(--field-disabled)] data-[readonly=true]:bg-[var(--field-readonly)]",
        )}
        data-floating={floating}
        data-disabled={Boolean(disabled)}
        data-readonly={Boolean(readOnly)}
      >
        {children}
        <label
          htmlFor={id}
          className={cn(
            "pointer-events-none absolute left-3.5 z-[1] max-w-[calc(100%-3rem)] -translate-y-1/2 truncate text-sm text-[#75808a] transition-all duration-150",
            floating ? "top-[10px] translate-y-0 text-[11px] leading-none" : "top-1/2",
            error ? "text-destructive" : focused && "text-teal-strong",
          )}
        >
          {label}
        </label>
      </div>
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

type TextFieldProps = Omit<React.ComponentProps<"input">, "placeholder"> &
  CommonFieldProps & { placeholder?: string; controlClassName?: string };

const FloatingInput = React.forwardRef<HTMLInputElement, TextFieldProps>(
  (
    {
      id: providedId,
      label,
      hint,
      error,
      className,
      controlClassName,
      type = "text",
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      required,
      readOnly,
      disabled,
      "aria-describedby": describedBy,
      "aria-invalid": ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const id = providedId ?? generatedId;
    const { floating, focused, setFocused, setDraft } = useFloatingState(
      value as Value,
      defaultValue as Value,
      Boolean(error) || type === "date",
    );
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    const invalid = Boolean(error) || ariaInvalid === true || ariaInvalid === "true";
    const described = [
      describedBy,
      hint && !error ? hintId : undefined,
      error ? errorId : undefined,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <FieldFrame
        id={id}
        label={label}
        hint={hint}
        error={error}
        required={required}
        floating={floating}
        focused={focused}
        disabled={disabled}
        readOnly={readOnly}
        className={className}
      >
        <input
          {...props}
          ref={ref}
          id={id}
          type={type}
          value={value}
          defaultValue={defaultValue}
          placeholder=" "
          required={required}
          readOnly={readOnly}
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={described || undefined}
          onChange={(event) => {
            if (value === undefined) setDraft(event.currentTarget.value);
            onChange?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className={cn(
            "peer h-12 w-full rounded-[13px] border-0 border-b border-transparent bg-transparent px-3.5 pb-1 pt-[19px] text-[14px] leading-5 text-foreground placeholder:text-transparent focus:border-teal-strong focus:outline-none focus:ring-0 aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:text-muted-foreground read-only:cursor-default",
            type === "search" && "pr-10",
            controlClassName,
          )}
        />
      </FieldFrame>
    );
  },
);
FloatingInput.displayName = "FloatingInput";

export const TextField = FloatingInput;
export const EmailField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  (props, ref) => (
    <FloatingInput {...props} ref={ref} type="email" autoComplete={props.autoComplete ?? "email"} />
  ),
);
EmailField.displayName = "EmailField";
export const NumberField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  (props, ref) => <FloatingInput {...props} ref={ref} type="number" />,
);
NumberField.displayName = "NumberField";
export const DateField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  (props, ref) => <FloatingInput {...props} ref={ref} type="date" />,
);
DateField.displayName = "DateField";
export const SearchField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  (props, ref) => (
    <div className="relative">
      <FloatingInput {...props} ref={ref} type="search" />
      <Search
        className="pointer-events-none absolute right-3 top-3.5 size-4 text-muted-foreground"
        aria-hidden="true"
      />
    </div>
  ),
);
SearchField.displayName = "SearchField";

export const PasswordField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "type">>(
  ({ label, controlClassName, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const VisibilityIcon = visible ? EyeOff : Eye;
    return (
      <div className="relative">
        <FloatingInput
          {...props}
          ref={ref}
          label={label}
          type={visible ? "text" : "password"}
          controlClassName={cn("pr-12", controlClassName)}
        />
        <button
          type="button"
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          disabled={props.disabled}
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-1 z-[2] flex h-11 w-9 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-strong disabled:cursor-not-allowed"
        >
          <VisibilityIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  },
);
PasswordField.displayName = "PasswordField";

type SelectFieldProps = Omit<React.ComponentProps<"select">, "children"> &
  CommonFieldProps & { children: React.ReactNode; controlClassName?: string };

export const SelectField = React.forwardRef<HTMLSelectElement, SelectFieldProps>(
  (
    {
      id: providedId,
      label,
      hint,
      error,
      className,
      controlClassName,
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      required,
      disabled,
      children,
      "aria-describedby": describedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const id = providedId ?? generatedId;
    const { floating, focused, setFocused, setDraft } = useFloatingState(
      value as Value,
      defaultValue as Value,
      Boolean(error),
    );
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    return (
      <FieldFrame
        id={id}
        label={label}
        hint={hint}
        error={error}
        required={required}
        floating={floating}
        focused={focused}
        disabled={disabled}
        className={className}
      >
        <select
          {...props}
          ref={ref}
          id={id}
          value={value}
          defaultValue={defaultValue}
          required={required}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [describedBy, hint && !error ? hintId : undefined, error ? errorId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={(event) => {
            if (value === undefined) setDraft(event.currentTarget.value);
            onChange?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className={cn(
            "peer h-12 w-full appearance-none rounded-[13px] border-0 border-b border-transparent bg-transparent px-3.5 pb-1 pr-10 pt-[19px] text-[14px] leading-5 text-foreground focus:border-teal-strong focus:outline-none focus:ring-0 aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:text-muted-foreground",
            controlClassName,
          )}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-4 size-4 text-muted-foreground"
          aria-hidden="true"
        />
      </FieldFrame>
    );
  },
);
SelectField.displayName = "SelectField";

export type RadixSelectFieldProps = CommonFieldProps & {
  value?: string;
  defaultValue?: string;
  name?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  children: React.ReactNode;
  controlClassName?: string;
};

/** Custom Radix select field for new and migrated forms; SelectField remains native-compatible. */
export function RadixSelectField({
  label,
  hint,
  error,
  className,
  width = "text",
  value,
  defaultValue,
  name,
  onValueChange,
  placeholder = "Select an option",
  disabled,
  required,
  children,
  controlClassName,
}: RadixSelectFieldProps) {
  const [open, setOpen] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const id = React.useId();
  // SelectValue always renders its placeholder when empty. Keep the label above
  // that value so the two pieces of text can never occupy the same space.
  const floating = true;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <FieldFrame
      id={id}
      label={label}
      hint={hint}
      error={error}
      required={required}
      floating={floating}
      focused={focused || open}
      disabled={disabled}
      className={cn(fieldWidthClasses[width], className)}
    >
      <RadixSelect
        value={value}
        defaultValue={defaultValue}
        name={name}
        onValueChange={onValueChange}
        onOpenChange={setOpen}
        disabled={disabled}
        required={required}
      >
        <SelectTrigger
          id={id}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [hint && !error ? hintId : undefined, error ? errorId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={cn(
            "peer h-12 w-full rounded-[13px] border-0 border-b border-transparent bg-transparent px-3.5 pb-1 pt-[19px] text-[14px] font-normal text-foreground shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 data-[placeholder]:text-muted-foreground aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:text-muted-foreground",
            error ? "border-destructive" : (open || focused) && "border-teal-strong",
            controlClassName,
          )}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent position="popper" sideOffset={6} collisionPadding={8}>
          {children}
        </SelectContent>
      </RadixSelect>
    </FieldFrame>
  );
}

type TextareaFieldProps = Omit<React.ComponentProps<"textarea">, "placeholder"> &
  CommonFieldProps & { controlClassName?: string };

export const TextareaField = React.forwardRef<HTMLTextAreaElement, TextareaFieldProps>(
  (
    {
      id: providedId,
      label,
      hint,
      error,
      className,
      controlClassName,
      value,
      defaultValue,
      onChange,
      onFocus,
      onBlur,
      required,
      disabled,
      readOnly,
      "aria-describedby": describedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const id = providedId ?? generatedId;
    const { floating, focused, setFocused, setDraft } = useFloatingState(
      value as Value,
      defaultValue as Value,
      Boolean(error),
    );
    const hintId = `${id}-hint`;
    const errorId = `${id}-error`;
    return (
      <FieldFrame
        id={id}
        label={label}
        hint={hint}
        error={error}
        required={required}
        floating={floating}
        focused={focused}
        disabled={disabled}
        readOnly={readOnly}
        className={className}
      >
        <textarea
          {...props}
          ref={ref}
          id={id}
          value={value}
          defaultValue={defaultValue}
          placeholder=" "
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          aria-invalid={Boolean(error)}
          aria-describedby={
            [describedBy, hint && !error ? hintId : undefined, error ? errorId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={(event) => {
            if (value === undefined) setDraft(event.currentTarget.value);
            onChange?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          className={cn(
            "peer min-h-24 w-full resize-y rounded-[13px] border-0 border-b border-transparent bg-transparent px-3.5 pb-2 pt-6 text-[14px] leading-5 text-foreground placeholder:text-transparent focus:border-teal-strong focus:outline-none focus:ring-0 aria-[invalid=true]:border-destructive disabled:cursor-not-allowed disabled:text-muted-foreground read-only:cursor-default",
            controlClassName,
          )}
        />
      </FieldFrame>
    );
  },
);
TextareaField.displayName = "TextareaField";

export const ReadOnlyField = React.forwardRef<HTMLInputElement, Omit<TextFieldProps, "readOnly">>(
  (props, ref) => <FloatingInput {...props} ref={ref} readOnly />,
);
ReadOnlyField.displayName = "ReadOnlyField";
