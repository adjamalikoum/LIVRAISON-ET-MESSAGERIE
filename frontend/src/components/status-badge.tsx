import type { ParcelStatus } from "@/lib/types";
import { STATUS_META } from "@/lib/workflow";
import { cn } from "@/lib/utils";

export function StatusBadge({
  status,
  className,
  short = false,
}: {
  status: ParcelStatus;
  className?: string;
  short?: boolean;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        meta.badgeClass,
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {short ? meta.shortLabel : meta.label}
    </span>
  );
}
