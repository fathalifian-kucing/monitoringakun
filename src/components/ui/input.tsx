import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement> & { highlight?: boolean }
>(({ className, highlight, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-9 w-full rounded-xl border border-[#E4E4E7] px-3 py-1.5 text-sm text-[#18181B] placeholder:text-[#A1A1AA] transition-colors focus:border-[#F9531E] disabled:cursor-not-allowed disabled:bg-[#F4F4F5]",
      highlight ? "bg-[#FFF7ED] border-[#FED7AA]" : "bg-white",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement> & { highlight?: boolean }
>(({ className, highlight, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "h-9 w-full rounded-xl border border-[#E4E4E7] px-3 py-1.5 text-sm text-[#18181B] transition-colors focus:border-[#F9531E] disabled:cursor-not-allowed disabled:bg-[#F4F4F5]",
      highlight ? "bg-[#FFF7ED] border-[#FED7AA]" : "bg-white",
      className
    )}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full rounded-xl border border-[#E4E4E7] bg-white px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] transition-colors focus:border-[#F9531E] disabled:cursor-not-allowed disabled:bg-[#F4F4F5]",
      className
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-xs font-semibold text-[#3F3F46] mb-1.5", className)}
      {...props}
    />
  );
}
