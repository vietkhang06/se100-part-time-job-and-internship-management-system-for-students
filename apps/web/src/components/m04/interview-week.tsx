'use client';

import { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { interviewPresentation } from './interview-details-dialog';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { InterviewView, applicationJobTitle, formatDateTime } from '@/lib/m04-api';

const zone = 'Asia/Ho_Chi_Minh';
export function vietnamDay(value: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  return ['year', 'month', 'day']
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join('-');
}
export function monday(value: Date) {
  const date = new Date(vietnamDay(value) + 'T00:00:00+07:00');
  const weekday = new Date(date.getTime() + 7 * 3600000).getUTCDay();
  date.setTime(date.getTime() - ((weekday + 6) % 7) * 86400000);
  return date;
}

export function InterviewWeek({
  items,
  onSelect,
  onWeekChange,
  initialWeek,
}: {
  initialWeek?: string;
  items: InterviewView[];
  onSelect: (item: InterviewView) => void;
  onWeekChange?: (start: string) => void;
}) {
  const [overlap, setOverlap] = useState<InterviewView[]>([]);
  const simultaneous = (item: InterviewView) =>
    items.filter((other) => other.interview.scheduledAt === item.interview.scheduledAt);
  const [week, setWeek] = useState(() => initialWeek ? new Date(initialWeek) : monday(new Date()));
  useEffect(() => {
    onWeekChange?.(week.toISOString());
  }, [week, onWeekChange]);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const [allHours, setAllHours] = useState(false);
  const [selectedDay, setSelectedDay] = useState(() =>
    week.getTime() === monday(new Date()).getTime() ? vietnamDay(new Date()) : vietnamDay(week),
  );
  const days = Array.from({ length: 7 }, (_, index) => new Date(week.getTime() + index * 86400000));
  const hours = Array.from(
    { length: allHours ? 24 : 10 },
    (_, index) => index + (allHours ? 0 : 8),
  );
  const move = (offset: number) => {
    const next = new Date(week.getTime() + offset * 7 * 86400000);
    setWeek(next);
    setSelectedDay(vietnamDay(next));
  };
  const label = (day: Date) =>
    day.toLocaleDateString('vi-VN', {
      timeZone: zone,
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  const dayItems = (day: string) =>
    items
      .filter((item) => vietnamDay(new Date(item.interview.scheduledAt)) === day)
      .sort((a, b) => a.interview.scheduledAt.localeCompare(b.interview.scheduledAt));
  return (
    <section aria-label="Lịch phỏng vấn theo tuần" className="space-y-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-t-xl border border-border bg-card p-3">
        <Button variant="ghost" onClick={() => move(-1)} aria-label="Tuần trước">
          <ChevronLeft className="size-4" />
          <span className="hidden sm:inline">Tuần trước</span>
        </Button>
        <div className="text-center">
          <h3 className="text-sm font-semibold">
            Tuần{' '}
            {days[0].toLocaleDateString('vi-VN', {
              timeZone: zone,
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}{' '}
            –{' '}
            {days[6].toLocaleDateString('vi-VN', {
              timeZone: zone,
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
          </h3>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              const current = monday(new Date());
              setWeek(current);
              setSelectedDay(vietnamDay(new Date()));
            }}
          >
            Về tuần này
          </Button>
        </div>
        <Button variant="ghost" onClick={() => move(1)} aria-label="Tuần sau">
          <span className="hidden sm:inline">Tuần sau</span>
          <ChevronRight className="size-4" />
        </Button>
        <div className="col-span-3 flex justify-end gap-1" aria-label="Khoảng giờ">
          <Button
            size="sm"
            variant={!allHours ? 'primary' : 'outline'}
            aria-pressed={!allHours}
            onClick={() => setAllHours(false)}
          >
            Giờ hành chính
          </Button>
          <Button
            size="sm"
            variant={allHours ? 'primary' : 'outline'}
            aria-pressed={allHours}
            onClick={() => setAllHours(true)}
          >
            Cả ngày
          </Button>
        </div>
      </div>{' '}
      <div className="hidden max-h-[680px] overflow-auto rounded-lg border border-border md:block">
        <div
          className="grid min-w-[680px]"
          style={{ gridTemplateColumns: '52px repeat(7, minmax(0, 1fr))' }}
        >
          <div className="sticky left-0 top-0 z-30 border-b bg-card p-2 text-sm">Giờ</div>
          {days.map((day) => (
            <div
              key={day.toISOString()}
              className={`sticky top-0 z-20 border-b border-l p-2 text-sm ${vietnamDay(day) === vietnamDay(new Date()) ? 'bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-blue-100 font-bold' : [0, 6].includes(new Date(vietnamDay(day)).getUTCDay()) ? 'bg-secondary' : 'bg-card'}`}
            >
              {label(day)}
              {vietnamDay(day) === vietnamDay(new Date()) && <span className="block">Hôm nay</span>}
            </div>
          ))}
          {hours.map((hour) => (
            <div key={hour} className="contents">
              <div className="sticky left-0 z-10 border-b bg-card p-1 text-xs">
                {String(hour).padStart(2, '0')}:00
              </div>
              {days.map((day) => (
                <div
                  key={day.toISOString()}
                  tabIndex={0}
                  aria-label={`${label(day)}, ${hour} giờ`}
                  className={`relative h-14 min-w-0 overflow-auto border-b border-l hover:bg-blue-100 dark:hover:bg-blue-900 focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${vietnamDay(day) === vietnamDay(new Date()) ? 'bg-blue-50 dark:bg-blue-950' : [0, 6].includes(new Date(vietnamDay(day)).getUTCDay()) ? 'bg-secondary' : 'bg-card'}`}
                >
                  {vietnamDay(day) === vietnamDay(now) &&
                    Number(
                      new Intl.DateTimeFormat('en-GB', {
                        timeZone: zone,
                        hour: '2-digit',
                        hourCycle: 'h23',
                      }).format(now),
                    ) === hour && (
                      <div
                        aria-label="Giờ hiện tại"
                        className="pointer-events-none absolute inset-x-0 z-20 border-t-2 border-red-500"
                        style={{ top: `${(now.getUTCMinutes() / 60) * 56}px` }}
                      />
                    )}
                  {dayItems(vietnamDay(day))
                    .filter(
                      (item) =>
                        Number(
                          new Intl.DateTimeFormat('en-GB', {
                            timeZone: zone,
                            hour: '2-digit',
                            hourCycle: 'h23',
                          }).format(new Date(item.interview.scheduledAt)),
                        ) === hour,
                    )
                    .filter(
                      (item, index, group) =>
                        group.findIndex(
                          (other) => other.interview.scheduledAt === item.interview.scheduledAt,
                        ) === index,
                    )
                    .map((item) => (
                      <button
                        key={item.interview.id}
                        type="button"
                        onClick={() => {
                          const group = simultaneous(item);
                          if (group.length > 1) setOverlap(group);
                          else onSelect(item);
                        }}
                        title={`${formatDateTime(item.interview.scheduledAt)} · ${item.application.cvSnapshot.fullName} · ${applicationJobTitle(item.application)} · ${interviewPresentation(item).label}`}
                        className={`absolute inset-x-0 z-10 block min-h-7 rounded border-l-2 px-1 text-left text-xs shadow-sm focus-visible:z-20 focus-visible:ring-2 focus-visible:ring-primary ${interviewPresentation(item).color}`}
                        style={{
                          top: `${(new Date(item.interview.scheduledAt).getUTCMinutes() / 60) * 56}px`,
                        }}
                      >
                        <span className="block truncate font-semibold">
                          {new Date(item.interview.scheduledAt).toLocaleTimeString('vi-VN', {
                            timeZone: zone,
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          ·{' '}
                          {simultaneous(item).length > 1
                            ? `${simultaneous(item).length} lịch phỏng vấn`
                            : item.application.cvSnapshot.fullName}
                        </span>
                      </button>
                    ))}{' '}
                </div>
              ))}
            </div>
          ))}
          <div className="sticky left-0 z-10 bg-card p-1 text-xs">
            {allHours ? '24:00' : '18:00'}
          </div>
          <div className="col-span-7 border-t border-border" />
        </div>
      </div>
      {!days.some((day) => dayItems(vietnamDay(day)).length > 0) && (
        <p className="text-center text-muted-foreground">Chưa có lịch phỏng vấn trong tuần này</p>
      )}
      <div className="space-y-3 md:hidden">
        <div className="flex flex-wrap gap-2">
          {days.map((day) => (
            <Button
              key={day.toISOString()}
              variant={selectedDay === vietnamDay(day) ? 'primary' : 'outline'}
              onClick={() => setSelectedDay(vietnamDay(day))}
            >
              {label(day)}
            </Button>
          ))}
        </div>
        {dayItems(selectedDay).map((item) => (
          <Button
            key={item.interview.id}
            variant="outline"
            className="h-auto w-full whitespace-normal text-left"
            onClick={() => onSelect(item)}
          >
            {formatDateTime(item.interview.scheduledAt)} · {item.application.cvSnapshot.fullName} ·{' '}
            {applicationJobTitle(item.application)}
          </Button>
        ))}
        {dayItems(selectedDay).length === 0 && <p>Chưa có lịch trong ngày.</p>}
      </div>
      <Dialog
        isOpen={overlap.length > 0}
        onClose={() => setOverlap([])}
        title="Lịch phỏng vấn trùng giờ"
      >
        <div className="space-y-3">
          {overlap.map((item) => (
            <button
              key={item.interview.id}
              type="button"
              className={`block w-full rounded-lg border-l-4 p-3 text-left focus-visible:ring-2 focus-visible:ring-primary ${interviewPresentation(item).color}`}
              onClick={() => {
                setOverlap([]);
                onSelect(item);
              }}
            >
              <strong>{item.application.cvSnapshot.fullName}</strong>
              <span className="block">{applicationJobTitle(item.application)}</span>
              <span className="block text-sm">
                {formatDateTime(item.interview.scheduledAt)} · {interviewPresentation(item).label}
              </span>
            </button>
          ))}
        </div>
      </Dialog>
    </section>
  );
}
