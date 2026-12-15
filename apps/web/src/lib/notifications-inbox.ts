import type { NotificationDto, PaginatedResponse, UnreadCountResponseDto } from '@campusjob/contracts';

export interface NotificationsInboxState {
  page: number;
  notificationsData: PaginatedResponse<NotificationDto> | null;
  isNotificationsLoading: boolean;
  notificationsError: string | null;
  unreadCount: number | null;
  isUnreadCountLoading: boolean;
  unreadCountError: string | null;
  actionError: string | null;
  markingId: string | null;
  isMarkingAll: boolean;
}

export function createInitialInboxState(page = 1): NotificationsInboxState {
  return {
    page,
    notificationsData: null,
    isNotificationsLoading: false,
    notificationsError: null,
    unreadCount: null,
    isUnreadCountLoading: false,
    unreadCountError: null,
    actionError: null,
    markingId: null,
    isMarkingAll: false,
  };
}

export interface NotificationsInboxApi {
  listMyNotifications: (page: number, limit: number) => Promise<PaginatedResponse<NotificationDto>>;
  getUnreadNotificationCount: () => Promise<UnreadCountResponseDto>;
  markNotificationAsRead: (id: string) => Promise<NotificationDto>;
  markAllNotificationsAsRead: () => Promise<{ updatedCount: number }>;
}

/**
 * Điều phối trạng thái hộp thư thông báo, tách biệt:
 * - Request ID cho danh sách phân trang (tránh P2-01 race condition khi chuyển trang lúc PATCH pending).
 * - Request ID cho unread count (tránh P2-02 stale count & không fallback về count của trang hiện tại).
 */
export function createNotificationsInboxController(
  api: NotificationsInboxApi,
  onStateChange: (updater: (prev: NotificationsInboxState) => NotificationsInboxState) => void,
  getState: () => NotificationsInboxState,
) {
  let notificationsReqId = 0;
  let unreadReqId = 0;

  async function loadNotifications(targetPage?: number) {
    const pageToLoad = targetPage ?? getState().page;
    const reqId = ++notificationsReqId;
    onStateChange((prev) => ({
      ...prev,
      isNotificationsLoading: true,
      notificationsError: null,
    }));
    try {
      const result = await api.listMyNotifications(pageToLoad, 20);
      if (reqId !== notificationsReqId) return;
      onStateChange((prev) => ({
        ...prev,
        notificationsData: result,
        isNotificationsLoading: false,
      }));
    } catch (err) {
      if (reqId !== notificationsReqId) return;
      onStateChange((prev) => ({
        ...prev,
        notificationsError:
          err instanceof Error ? err.message : 'Không thể tải danh sách thông báo.',
        isNotificationsLoading: false,
      }));
    }
  }

  async function loadUnreadCount() {
    const reqId = ++unreadReqId;
    onStateChange((prev) => ({
      ...prev,
      isUnreadCountLoading: true,
      unreadCountError: null,
    }));
    try {
      const result = await api.getUnreadNotificationCount();
      if (reqId !== unreadReqId) return;
      onStateChange((prev) => ({
        ...prev,
        unreadCount: result.unreadCount,
        isUnreadCountLoading: false,
      }));
    } catch (err) {
      if (reqId !== unreadReqId) return;
      onStateChange((prev) => ({
        ...prev,
        unreadCount: null,
        unreadCountError:
          err instanceof Error ? err.message : 'Không thể tải số thông báo chưa đọc.',
        isUnreadCountLoading: false,
      }));
    }
  }

  async function setPage(nextPage: number) {
    onStateChange((prev) => ({ ...prev, page: nextPage }));
    await loadNotifications(nextPage);
  }

  async function markRead(notification: NotificationDto) {
    const state = getState();
    if (notification.isRead || state.markingId !== null || state.isMarkingAll) return;

    onStateChange((prev) => ({
      ...prev,
      markingId: notification.id,
      actionError: null,
    }));

    try {
      await api.markNotificationAsRead(notification.id);
      // Luôn reload theo trang hiện tại (getState().page), không dùng trang cũ lúc bắt đầu PATCH (P2-01)
      await Promise.all([loadNotifications(getState().page), loadUnreadCount()]);
    } catch (err) {
      onStateChange((prev) => ({
        ...prev,
        actionError: err instanceof Error ? err.message : 'Không thể đánh dấu đã đọc.',
      }));
    } finally {
      onStateChange((prev) => ({ ...prev, markingId: null }));
    }
  }

  async function markAllRead() {
    const state = getState();
    const hasConfirmedZeroUnread =
      state.unreadCount === 0 && !state.isUnreadCountLoading && !state.unreadCountError;
    if (hasConfirmedZeroUnread || state.markingId !== null || state.isMarkingAll) return;

    onStateChange((prev) => ({
      ...prev,
      isMarkingAll: true,
      actionError: null,
    }));

    try {
      await api.markAllNotificationsAsRead();
      await Promise.all([loadNotifications(getState().page), loadUnreadCount()]);
    } catch (err) {
      onStateChange((prev) => ({
        ...prev,
        actionError: err instanceof Error ? err.message : 'Không thể đánh dấu tất cả đã đọc.',
      }));
    } finally {
      onStateChange((prev) => ({ ...prev, isMarkingAll: false }));
    }
  }

  return {
    loadNotifications,
    loadUnreadCount,
    setPage,
    markRead,
    markAllRead,
  };
}
