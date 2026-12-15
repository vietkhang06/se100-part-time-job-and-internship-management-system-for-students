'use client';

import * as React from 'react';
import Link from 'next/link';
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
import {
  createInitialInboxState,
  createNotificationsInboxController,
  type NotificationsInboxState,
} from '@/lib/notifications-inbox';
import { useAuth } from '@/lib/auth-context';
import { formatDateTime } from '@/lib/m05-labels';

function Inbox() {
  const { user } = useAuth();
  const [state, setState] = React.useState<NotificationsInboxState>(() => createInitialInboxState(1));
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const controller = React.useMemo(
    () =>
      createNotificationsInboxController(
        {
          listMyNotifications,
          getUnreadNotificationCount,
          markNotificationAsRead,
          markAllNotificationsAsRead,
        },
        (updater) => setState(updater),
        () => stateRef.current,
      ),
    [],
  );

  React.useEffect(() => {
    void controller.loadNotifications(1);
    void controller.loadUnreadCount();
  }, [controller]);

  const notifications = state.notificationsData?.data ?? [];
  const isBusy = state.markingId !== null || state.isMarkingAll;

  let headerDescription = 'Đang tải số thông báo chưa đọc...';
  if (state.unreadCountError) {
    headerDescription = 'Không thể xác định số thông báo chưa đọc.';
  } else if (!state.isUnreadCountLoading && state.unreadCount !== null) {
    headerDescription =
      state.unreadCount > 0
        ? `Bạn có ${state.unreadCount} thông báo chưa đọc.`
        : 'Tất cả thông báo đã được đọc.';
  }

  // Chỉ ẩn nút "Đánh dấu tất cả đã đọc" khi đã xác nhận chắc chắn unreadCount === 0 và không loading/error
  const hasConfirmedZeroUnread =
    state.unreadCount === 0 && !state.isUnreadCountLoading && !state.unreadCountError;
  const showMarkAllButton = !hasConfirmedZeroUnread;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Thông báo"
        description={headerDescription}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {user?.role === 'STUDENT' && (
              <Link href="/candidate/settings">
                <Button variant="outline">Cài đặt thông báo</Button>
              </Link>
            )}
            {showMarkAllButton && (
              <Button
                type="button"
                variant="outline"
                isLoading={state.isMarkingAll}
                disabled={isBusy}
                onClick={() => void controller.markAllRead()}
              >
                Đánh dấu tất cả đã đọc
              </Button>
            )}
          </div>
        }
      />

      {state.actionError && <Alert variant="destructive">{state.actionError}</Alert>}

      {state.unreadCountError && (
        <Alert variant="destructive">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{state.unreadCountError}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={state.isUnreadCountLoading}
              onClick={() => void controller.loadUnreadCount()}
            >
              Thử lại
            </Button>
          </div>
        </Alert>
      )}

      {state.notificationsError ? (
        <ErrorState
          message={state.notificationsError}
          onRetry={() => {
            void controller.loadNotifications(state.page);
            void controller.loadUnreadCount();
          }}
        />
      ) : state.isNotificationsLoading && !state.notificationsData ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : notifications.length === 0 ? (
        <EmptyState
          title="Bạn chưa có thông báo"
          description="Các thông báo về ứng tuyển, phỏng vấn và đánh giá sẽ hiển thị tại đây."
        />
      ) : (
        <div className="space-y-3" aria-busy={state.isNotificationsLoading}>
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
                    isLoading={state.markingId === n.id}
                    disabled={isBusy}
                    onClick={() => void controller.markRead(n)}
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

      {state.notificationsData && (
        <Pager
          meta={state.notificationsData.meta}
          isLoading={state.isNotificationsLoading}
          onPage={(nextPage) => void controller.setPage(nextPage)}
        />
      )}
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
