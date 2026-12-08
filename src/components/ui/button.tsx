import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "navy" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
      primary:
        "bg-[#F9531E] text-white hover:bg-[#EA430F] border border-[#F9531E]",
      navy: "bg-[#18181B] text-white hover:bg-[#27272A] border border-[#18181B]",
      outline:
        "bg-white text-[#18181B] border border-[#E4E4E7] hover:bg-[#FFF7ED] hover:border-[#FDBA74]",
      ghost:
        "bg-transparent text-[#52525B] hover:bg-[#FFF7ED] hover:text-[#EA580C] border border-transparent",
      danger:
        "bg-[#DC2626] text-white hover:bg-[#B91C1C] border border-[#DC2626]",
    };

    const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
      sm: "h-8 px-3.5 text-xs",
      md: "h-9 px-4 text-sm",
      lg: "h-10 px-5 text-sm",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";
