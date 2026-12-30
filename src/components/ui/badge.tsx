import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium transition-colors tabular-nums",
  {
    variants: {
      variant: {
        default: "border-[#E4E4E7] bg-[#F7F7F8] text-[#5B21B6]",
        secondary: "border-[#E4E4E7] bg-[#F7F7F8] text-[#63636B]",
        success: "border-[#E4E4E7] bg-white text-[#15803D]",
        warning: "border-[#E4E4E7] bg-white text-[#B45309]",
        destructive: "border-[#E4E4E7] bg-white text-[#B91C1C]",
        outline: "border-[#E4E4E7] bg-white text-[#18181B]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
