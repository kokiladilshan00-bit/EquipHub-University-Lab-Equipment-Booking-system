import React from 'react';
import { CircuitBoard } from 'lucide-react';

/** A compact, equipment-inspired mark shared by the authentication and desktop chrome. */
export function EquipHubMark({ compact = false }: { compact?: boolean }) {
  return (
    <span aria-hidden="true" className={compact
      ? 'inline-flex size-6 shrink-0 items-center justify-center rounded-[6px] bg-[#2563EB] text-white'
      : 'inline-flex size-12 shrink-0 items-center justify-center rounded-[12px] bg-[#2563EB] text-white'}>
      <CircuitBoard className={compact ? 'size-4' : 'size-7'} strokeWidth={1.8} />
    </span>
  );
}
