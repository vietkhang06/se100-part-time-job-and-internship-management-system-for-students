import { Send, Eye, CalendarCheck, CheckCircle, XCircle, Undo2 } from 'lucide-react';
import { ApplicationHistory, applicationStatusLabels } from '@/lib/m04-api';
import { Badge } from '@/components/ui/badge';
const states = {
  SUBMITTED: { icon: Send, color: 'text-blue-600' },
  REVIEWING: { icon: Eye, color: 'text-amber-600' },
  INTERVIEW_SCHEDULED: { icon: CalendarCheck, color: 'text-purple-600' },
  ACCEPTED: { icon: CheckCircle, color: 'text-emerald-600' },
  REJECTED: { icon: XCircle, color: 'text-red-600' },
  WITHDRAWN: { icon: Undo2, color: 'text-slate-500' },
};
export function ApplicationTimeline({
  history,
  current,
}: {
  history: ApplicationHistory[];
  current: string;
}) {
  const ordered = [...history].sort(
    (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
  );
  return (
    <section aria-label="Quá trình xử lý hồ sơ" className="space-y-3">
      <h3 className="font-semibold">Quá trình xử lý hồ sơ</h3>
      {!ordered.length && <p>Chưa có lịch sử xử lý.</p>}
      <ol>
        {ordered.map((entry, index) => {
          const state = states[entry.toStatus];
          const Icon = state.icon;
          const date = new Date(entry.createdAt);
          const label = `${date.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })} · ${date.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })}`;
          return (
            <li key={entry.id} className="relative flex gap-3 pb-5">
              {index < ordered.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 left-4 top-8 w-px bg-border"
                />
              )}
              <span
                className={`relative flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary ${state.color}`}
              >
                <Icon aria-hidden="true" className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{applicationStatusLabels[entry.toStatus]}</strong>
                  {index === ordered.length - 1 && entry.toStatus === current && (
                    <Badge>Hiện tại</Badge>
                  )}
                </div>
                <time dateTime={entry.createdAt} className="text-sm text-muted-foreground">
                  {label}
                </time>
                {entry.reason && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{entry.reason}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
