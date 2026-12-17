import Link from 'next/link';
import {
  CalendarDays,
  Clock,
  Video,
  MapPin,
  MessageSquare,
  FileUser,
  BriefcaseBusiness,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { InterviewView, applicationJobTitle } from '@/lib/m04-api';
import type { ReactNode } from 'react';

export function interviewPresentation(item: InterviewView) {
  if (item.application.status === 'WITHDRAWN') return { label: 'Đã từ chối lời mời', color: 'text-red-900 dark:text-red-100 border-red-400 bg-red-50 dark:bg-red-950/30' };
  if (item.interview.result)
    return {
      label: item.interview.result === 'ACCEPTED' ? 'Trúng tuyển' : 'Không trúng tuyển',
      color:
        item.interview.result === 'ACCEPTED'
          ? 'text-emerald-900 dark:text-emerald-100 border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
          : 'text-red-900 dark:text-red-100 border-red-400 bg-red-50 dark:bg-red-950/30',
    };
  if (item.changeRequest?.decision === 'PENDING')
    return {
      label: 'Đề nghị đổi lịch',
      color:
        'text-purple-900 dark:text-purple-100 border-purple-500 bg-purple-50 dark:bg-purple-950/30',
    };
  if (item.interview.confirmedAt)
    return {
      label: 'Đã xác nhận',
      color: 'text-blue-900 dark:text-blue-100 border-blue-500 bg-blue-50 dark:bg-blue-950/30',
    };
  return {
    label: 'Chờ phản hồi',
    color: 'text-amber-900 dark:text-amber-100 border-amber-500 bg-amber-50 dark:bg-amber-950/30',
  };
}
export function InterviewDetailsDialog({
  item,
  onClose,
  onApplication,
  footer,
}: {
  item?: InterviewView;
  onClose: () => void;
  onApplication: (id: string) => void;
  footer?: ReactNode;
}) {
  const date = item ? new Date(item.interview.scheduledAt) : null;
  const time = date?.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
  const onlineUrl =
    item?.application.status !== 'WITHDRAWN' && item?.interview.mode === 'ONLINE' && /^https?:\/\//i.test(item.interview.locationOrLink)
      ? item.interview.locationOrLink
      : null;
  const card =
    'flex w-full items-center gap-3 rounded-xl border border-border p-4 text-left transition-colors hover:border-primary hover:bg-blue-50 dark:hover:bg-blue-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary';
  return (
    <Dialog
      isOpen={!!item}
      onClose={onClose}
      title="Chi tiết lịch phỏng vấn"
      footer={footer}
      className="max-w-2xl"
    >
      {item && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-blue-50 dark:bg-blue-950 font-bold text-primary"
            >
              {item.application.cvSnapshot.fullName
                .split(/\s+/)
                .slice(-2)
                .map((word) => word[0])
                .join('')}
            </span>
            <div className="min-w-0">
              <h3 className="break-words text-lg font-semibold">
                {item.application.cvSnapshot.fullName}
              </h3>
              <p className="break-words text-muted-foreground">
                {applicationJobTitle(item.application)}
              </p>
              <Badge className={interviewPresentation(item).color}>
                {interviewPresentation(item).label}
              </Badge>
            </div>
          </div>
          <dl className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2">
            <div>
              <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                <CalendarDays className="size-4" />
                Ngày phỏng vấn
              </dt>
              <dd className="mt-1 font-medium">
                {date?.toLocaleDateString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                  weekday: 'long',
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                })}
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="size-4" />
                Giờ bắt đầu
              </dt>
              <dd className="mt-1 font-medium">{time} · Giờ Việt Nam</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                {item.interview.mode === 'ONLINE' ? (
                  <Video className="size-4" />
                ) : (
                  <MapPin className="size-4" />
                )}
                {item.interview.mode === 'ONLINE' ? 'Phỏng vấn trực tuyến' : 'Địa điểm phỏng vấn'}
              </dt>
              <dd className="mt-1 break-words">
                {onlineUrl ? (
                  <a className={card} href={onlineUrl} target="_blank" rel="noopener noreferrer">
                    <Video className="size-5 shrink-0" />
                    <span className="min-w-0 break-all">
                      Tham gia cuộc họp
                      <br />
                      <span className="text-sm text-muted-foreground">{onlineUrl}</span>
                    </span>
                    <ExternalLink className="ml-auto size-4 shrink-0" />
                  </a>
                ) : (
                  item.interview.locationOrLink
                )}
              </dd>
            </div>
            {item.interview.message && (
              <div className="sm:col-span-2">
                <dt className="flex items-center gap-2 text-sm text-muted-foreground">
                  <MessageSquare className="size-4" />
                  Lời nhắn
                </dt>
                <dd className="mt-1 whitespace-pre-wrap break-words">{item.interview.message}</dd>
              </div>
            )}
          </dl>
          {item.changeRequest?.decision === 'PENDING' && (
            <div className="rounded-xl border border-purple-300 bg-purple-50 p-4 dark:bg-purple-950/30">
              <h3 className="font-semibold">Đề nghị đổi lịch</h3>
              <p>
                {new Date(item.changeRequest.proposedAt).toLocaleString('vi-VN', {
                  timeZone: 'Asia/Ho_Chi_Minh',
                })}
              </p>
              {item.changeRequest.message && (
                <p className="break-words">{item.changeRequest.message}</p>
              )}
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              className={card}
              onClick={() => onApplication(item.application.id)}
            >
              <FileUser className="size-5 shrink-0 text-primary" />
              <span className="min-w-0">
                <strong className="block">Hồ sơ ứng tuyển</strong>
                <span className="text-sm text-muted-foreground">
                  CV và quá trình xử lý hồ sơ này
                </span>
              </span>
              <ChevronRight className="ml-auto size-4 shrink-0" />
            </button>
            <Link
              className={card}
              href={`/jobs/${item.application.jobId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <BriefcaseBusiness className="size-5 shrink-0 text-primary" />
              <span className="min-w-0">
                <strong className="block">Tin tuyển dụng</strong>
                <span className="break-words text-sm text-muted-foreground">
                  {applicationJobTitle(item.application)}
                </span>
              </span>
              <ChevronRight className="ml-auto size-4 shrink-0" />
            </Link>
          </div>
        </div>
      )}
    </Dialog>
  );
}
