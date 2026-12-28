import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[0_5px_12px_rgb(7_24_39_/_13%),inset_0_1px_1px_rgb(255_255_255_/_24%),inset_0_-2px_2px_rgb(7_24_39_/_14%)] hover:-translate-y-px hover:bg-teal-strong hover:shadow-[0_8px_16px_rgb(7_24_39_/_16%),inset_0_1px_1px_rgb(255_255_255_/_24%)] active:translate-y-px active:shadow-[inset_0_2px_4px_rgb(7_24_39_/_18%)]",
        destructive:
          "bg-destructive text-destructive-foreground shadow-[0_5px_12px_rgb(7_24_39_/_12%),inset_0_1px_1px_rgb(255_255_255_/_20%)] hover:-translate-y-px hover:bg-destructive/90",
        outline:
          "border border-white/80 bg-background shadow-[0_5px_12px_rgb(7_24_39_/_10%),inset_0_1px_1px_rgb(255_255_255_/_95%),inset_0_-1px_2px_rgb(7_24_39_/_7%)] hover:-translate-y-px hover:bg-accent hover:text-accent-foreground hover:shadow-[0_8px_16px_rgb(7_24_39_/_12%),inset_0_1px_1px_rgb(255_255_255_/_95%)] active:translate-y-px",
        secondary:
          "border border-white/70 bg-secondary text-secondary-foreground shadow-[0_5px_12px_rgb(7_24_39_/_9%),inset_0_1px_1px_rgb(255_255_255_/_90%),inset_0_-1px_2px_rgb(7_24_39_/_6%)] hover:-translate-y-px hover:bg-secondary/80 hover:shadow-[0_8px_16px_rgb(7_24_39_/_12%),inset_0_1px_1px_rgb(255_255_255_/_90%)] active:translate-y-px",
        ghost: "rounded-xl hover:bg-accent hover:text-accent-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        /* FAIP brand variants */
        teal: "bg-teal text-navy-deep shadow-[0_5px_12px_rgb(7_24_39_/_13%),inset_0_1px_1px_rgb(255_255_255_/_35%),inset_0_-2px_2px_rgb(7_24_39_/_13%)] hover:-translate-y-px hover:bg-teal-strong hover:text-primary-foreground active:translate-y-px",
        "outline-light":
          "border border-white/35 bg-transparent text-primary-foreground shadow-[0_5px_12px_rgb(0_0_0_/_15%),inset_0_1px_1px_rgb(255_255_255_/_25%)] hover:-translate-y-px hover:bg-white/10",
        hero: "bg-navy text-primary-foreground shadow-[0_5px_12px_rgb(0_0_0_/_20%),inset_0_1px_1px_rgb(255_255_255_/_14%),inset_0_-2px_2px_rgb(0_0_0_/_18%)] hover:-translate-y-px hover:bg-slate-deep active:translate-y-px",
      },
      size: {
        default: "h-11 px-5 py-2",
        sm: "h-10 px-4 text-[13px]",
        lg: "h-12 px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
