import { CheckCircle2 } from 'lucide-react';

export function VerifiedIndicator() {
  return (
    <span
      tabIndex={0}
      role="img"
      aria-label="Doanh nghiệp đã được xác minh"
      className="group/verified inline-flex shrink-0 rounded-full text-emerald-600 outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
    >
      <CheckCircle2 className="size-4" aria-hidden="true" />
      <span
        role="tooltip"
        className="pointer-events-none absolute left-4 top-14 z-30 w-max max-w-[calc(100%_-_2rem)] whitespace-normal rounded-md bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition duration-200 ease-out group-hover/verified:opacity-100 group-focus-visible/verified:opacity-100 motion-reduce:transition-none"
      >
        Doanh nghiệp đã được xác minh
      </span>
    </span>
  );
}
