import type { ReactNode } from "react";

export function WithUnit({ unit, children }: { unit: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-icon-label">
      {children}
      <span className="w-input-unit shrink-0 text-field-label text-faint">{unit}</span>
    </div>
  );
}
