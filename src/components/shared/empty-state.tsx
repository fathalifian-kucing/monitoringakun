import * as React from "react";
import { Inbox } from "lucide-react";

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E4E4E7] bg-white px-6 py-12 text-center">
      <div className="mb-3 rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-3 text-[#F9531E]">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-[#18181B]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#71717A]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
