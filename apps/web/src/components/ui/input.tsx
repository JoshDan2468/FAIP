import * as React from "react";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-12 w-full rounded-[14px] border border-transparent bg-[var(--field-fill)] px-3.5 py-1 text-sm text-foreground shadow-[0_4px_10px_rgb(7_24_39_/_7%),inset_0_1px_1px_rgb(255_255_255_/_85%),inset_0_-1px_2px_rgb(7_24_39_/_5%)] transition-[background-color,border-color,box-shadow] duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-b-teal-strong focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:bg-[var(--field-disabled)] disabled:text-muted-foreground disabled:opacity-100 aria-[invalid=true]:border-b-destructive read-only:bg-[var(--field-readonly)] read-only:cursor-default",
          className,
        )}
        ref={ref}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
