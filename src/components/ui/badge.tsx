import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "login"
  | "active"
  | "logout"
  | "warning"
  | "scheduled"
  | "empty"
  | "navy"
  | "teal";

const TONES: Record<BadgeTone, string> = {
  login: "bg-[#FFEDD5] text-[#9A3412] border-[#FDBA74]",
  active: "bg-[#DCFCE7] text-[#166534] border-[#86EFAC]",
  logout: "bg-[#FEF3C7] text-[#92400E] border-[#FCD34D]",
  warning: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
  scheduled: "bg-[#FFF7ED] text-[#C2410C] border-[#FED7AA]",
  empty: "bg-[#F4F4F5] text-[#52525B] border-[#E4E4E7]",
  navy: "bg-[#18181B] text-white border-[#18181B]",
  teal: "bg-[#F9531E] text-white border-[#F9531E]",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({
  tone = "empty",
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
