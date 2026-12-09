'use client';

import * as React from 'react';
import Link from 'next/link';
import type { NotificationDto } from '@campusjob/contracts';
import { RoleGate } from '@/components/m05/role-gate';
import { Pager } from '@/components/m05/pager';
import { PageContainer } from '@/components/layout/page-container';
import { PageHeader } from '@/components/layout/page-header';
import { AppHeader } from '@/components/layout/app-header';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import {
  getUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from '@/lib/notifications-api';
import { useAsyncResource } from '@/lib/use-async-resource';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/m05-labels';

function Inbox() {
  const { user } = useAuth();
  const [page, setPage] = React.useState(1);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [markingId, setMarkingId] = React.useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = React.useState(false);

  const loadNotifications = React.useCallback(() => listMyNotifications(page, 20), [page]);
  const {
    data,
    isLoading,
    error,
    reload: reloadNotifications,
  } = useAsyncResource(loadNotifications, true, 'Không thể tải danh sách thông báo.');

  const loadUnreadCount = React.useCallback(() => getUnreadNotificationCount(), []);
  const {
    data: unreadData,
    reload: reloadUnreadCount,
  } = useAsyncResource(loadUnreadCount, true, 'Không thể tải số thông báo chưa đọc.');

  const notifications = data?.data ?? [];
  const unreadCount = unreadData?.unreadCount ?? notifications.filter((n) => !n.isRead).length;
  const isBusy = markingId !== null || isMarkingAll;

  async function handleMarkRead(notification: NotificationDto) {
    if (notification.isRead || isBusy) return;
    setMarkingId(notification.id);
    setActionError(null);
    try {
      await markNotificationAsRead(notification.id);
      await Promise.all([reloadNotifications(), reloadUnreadCount()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể đánh dấu đã đọc.');
    } finally {
      setMarkingId(null);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0 || isBusy) return;
    setIsMarkingAll(true);
    setActionError(null);
    try {
      await markAllNotificationsAsRead();
      await Promise.all([reloadNotifications(), reloadUnreadCount()]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể đánh dấu tất cả đã đọc.');
    } finally {
      setIsMarkingAll(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Thông báo"
        description={
          unreadCount > 0
            ? `Bạn có ${unreadCount} thông báo chưa đọc.`
            : 'Tất cả thông báo đã được đọc.'
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'STUDENT' && (
              <Link href="/candidate/settings">
                <Button variant="outline">Cài đặt thông báo</Button>
              </Link>
            )}
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="outline"
                isLoading={isMarkingAll}
                disabled={isBusy}
                onClick={() => void handleMarkAllRead()}
              >
                Đánh dấu tất cả đã đọc
              </Button>
            )}
          </div>
        }
      />

      {actionError && <Alert variant="destructive">{actionError}</Alert>}

      {error ? (
        <ErrorState
          message={error}
          onRetry={() => {
            void reloadNotifications();
            void reloadUnreadCount();
          }}
        />
      ) : isLoading && !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Bạn chưa có thông báo"
          description="Các thông báo về ứng tuyển, phỏng vấn và đánh giá sẽ hiển thị tại đây."
        />
      ) : (
        <div className="space-y-3" aria-busy={isLoading}>
          {notifications.map((n) => (
            <Card
              key={n.id}
              className={`space-y-2 p-4 transition-colors ${
                n.isRead ? 'bg-card' : 'border-primary/40 bg-primary/5'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-foreground">{n.title}</h2>
                    {n.isRead ? (
                      <Badge variant="secondary">Đã đọc</Badge>
                    ) : (
                      <Badge variant="default">Chưa đọc</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
                {!n.isRead && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    isLoading={markingId === n.id}
                    disabled={isBusy}
                    onClick={() => void handleMarkRead(n)}
                  >
                    Đánh dấu đã đọc
                  </Button>
                )}
              </div>
              <p className="whitespace-pre-wrap break-words text-sm text-foreground/90">{n.body}</p>
            </Card>
          ))}
        </div>
      )}

      {data && <Pager meta={data.meta} isLoading={isLoading} onPage={setPage} />}
    </div>
  );
}

export default function Notifications() {
  return (
    <>
      <AppHeader />
      <PageContainer>
        <RoleGate header={null} roles={['STUDENT', 'EMPLOYER', 'ADMIN', 'MODERATOR']}>
          <Inbox />
        </RoleGate>
      </PageContainer>
    </>
  );
}
