import type { NotificationDto, PaginatedResponse, UnreadCountResponseDto } from '@campusjob/contracts';
import {
  createInitialInboxState,
  createNotificationsInboxController,
  type NotificationsInboxApi,
  type NotificationsInboxState,
} from './notifications-inbox';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function makeNotification(id: string, isRead: boolean): NotificationDto {
  return {
    id,
    title: `Title ${id}`,
    body: `Body ${id}`,
    isRead,
    createdAt: '2026-12-14T10:00:00.000Z',
  } as NotificationDto;
}

function makePage(page: number, items: NotificationDto[]): PaginatedResponse<NotificationDto> {
  return {
    data: items,
    meta: { totalItems: 40, page, limit: 20, totalPages: 2, hasNextPage: page < 2, hasPrevPage: page > 1 },
  };
}

function setupHarness(overrides: Partial<NotificationsInboxApi> = {}) {
  let state = createInitialInboxState(1);
  const api: NotificationsInboxApi = {
    listMyNotifications: jest.fn(async (page) => makePage(page, [])),
    getUnreadNotificationCount: jest.fn(async () => ({ unreadCount: 0 })),
    markNotificationAsRead: jest.fn(async (id) => makeNotification(id, true)),
    markAllNotificationsAsRead: jest.fn(async () => ({ updatedCount: 1 })),
    ...overrides,
  };

  const controller = createNotificationsInboxController(
    api,
    (updater) => {
      state = updater(state);
    },
    () => state,
  );

  return {
    api,
    controller,
    getState: (): NotificationsInboxState => state,
  };
}

describe('notifications-inbox controller (P2-01 & P2-02 regression)', () => {
  describe('P2-01: Pagination race condition', () => {
    it('keeps page 2 and reloads page 2 when user navigates to page 2 while markRead PATCH is pending', async () => {
      const patchDeferred = createDeferred<NotificationDto>();
      const page1Item = makeNotification('n-1', false);
      const page2Item = makeNotification('n-21', false);

      const listMock = jest.fn(async (page: number) =>
        page === 1 ? makePage(1, [page1Item]) : makePage(2, [page2Item]),
      );

      const { controller, getState } = setupHarness({
        listMyNotifications: listMock,
        markNotificationAsRead: jest.fn(() => patchDeferred.promise),
        getUnreadNotificationCount: jest.fn(async () => ({ unreadCount: 1 })),
      });

      await controller.loadNotifications(1);
      expect(getState().page).toBe(1);

      // Start PATCH on page 1 (stays pending)
      const markPromise = controller.markRead(page1Item);
      expect(getState().markingId).toBe('n-1');

      // User navigates to page 2 while PATCH is pending
      await controller.setPage(2);
      expect(getState().page).toBe(2);
      expect(getState().notificationsData?.data[0]?.id).toBe('n-21');

      // Resolve PATCH after navigation
      patchDeferred.resolve(makeNotification('n-1', true));
      await markPromise;

      // Must remain on page 2 and reload page 2 (not page 1)
      expect(getState().page).toBe(2);
      expect(getState().markingId).toBeNull();
      expect(getState().notificationsData?.meta.page).toBe(2);
      expect(getState().notificationsData?.data[0]?.id).toBe('n-21');
      expect(listMock).toHaveBeenLastCalledWith(2, 20);
    });

    it('clears busy state and sets actionError when markRead fails', async () => {
      const item = makeNotification('n-1', false);
      const { controller, getState } = setupHarness({
        markNotificationAsRead: jest.fn(async () => {
          throw new Error('Network error');
        }),
      });

      await controller.markRead(item);
      expect(getState().markingId).toBeNull();
      expect(getState().actionError).toBe('Network error');
    });
  });

  describe('P2-02: Unread count states & fallback', () => {
    it('1. keeps unreadCount null while loading even if current page has 0 unread', async () => {
      const countDeferred = createDeferred<UnreadCountResponseDto>();
      const { controller, getState } = setupHarness({
        listMyNotifications: jest.fn(async () => makePage(1, [makeNotification('n-1', true)])),
        getUnreadNotificationCount: jest.fn(() => countDeferred.promise),
      });

      await controller.loadNotifications(1);
      const countPromise = controller.loadUnreadCount();

      expect(getState().isUnreadCountLoading).toBe(true);
      expect(getState().unreadCount).toBeNull();

      countDeferred.resolve({ unreadCount: 3 });
      await countPromise;
      expect(getState().isUnreadCountLoading).toBe(false);
      expect(getState().unreadCount).toBe(3);
    });

    it('2. sets unreadCountError and keeps unreadCount null when unread count fails even if page has 0 unread', async () => {
      const { controller, getState } = setupHarness({
        listMyNotifications: jest.fn(async () => makePage(1, [makeNotification('n-1', true)])),
        getUnreadNotificationCount: jest.fn(async () => {
          throw new Error('Count failed');
        }),
      });

      await controller.loadNotifications(1);
      await controller.loadUnreadCount();

      expect(getState().unreadCount).toBeNull();
      expect(getState().unreadCountError).toBe('Count failed');
    });

    it('3. updates unreadCount when reload succeeds with > 0', async () => {
      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: jest.fn(async () => ({ unreadCount: 7 })),
      });

      await controller.loadUnreadCount();
      expect(getState().unreadCount).toBe(7);
      expect(getState().unreadCountError).toBeNull();
    });

    it('4. sets unreadCount to 0 only when confirmed by API', async () => {
      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: jest.fn(async () => ({ unreadCount: 0 })),
      });

      await controller.loadUnreadCount();
      expect(getState().unreadCount).toBe(0);
      expect(getState().unreadCountError).toBeNull();
    });

    it('5. allows retry when markRead succeeds but unread count reload fails', async () => {
      const item = makeNotification('n-1', false);
      const countMock = jest
        .fn<Promise<UnreadCountResponseDto>, []>()
        .mockRejectedValueOnce(new Error('Count unavailable'))
        .mockResolvedValueOnce({ unreadCount: 2 });

      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: countMock,
      });

      await controller.markRead(item);
      expect(getState().actionError).toBeNull();
      expect(getState().unreadCountError).toBe('Count unavailable');

      // Retry loadUnreadCount
      await controller.loadUnreadCount();
      expect(getState().unreadCountError).toBeNull();
      expect(getState().unreadCount).toBe(2);
    });

    it('6. does not fake unreadCount to 0 when markAllRead succeeds but unread count reload fails', async () => {
      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: jest
          .fn<Promise<UnreadCountResponseDto>, []>()
          .mockResolvedValueOnce({ unreadCount: 5 })
          .mockRejectedValueOnce(new Error('Count timeout')),
      });

      await controller.loadUnreadCount();
      expect(getState().unreadCount).toBe(5);

      await controller.markAllRead();
      expect(getState().actionError).toBeNull();
      expect(getState().unreadCountError).toBe('Count timeout');
      expect(getState().unreadCount).toBeNull();
    });

    it('7. ignores stale unread count response when requests resolve out of order', async () => {
      const first = createDeferred<UnreadCountResponseDto>();
      const second = createDeferred<UnreadCountResponseDto>();
      const countMock = jest
        .fn<Promise<UnreadCountResponseDto>, []>()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise);

      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: countMock,
      });

      const p1 = controller.loadUnreadCount();
      const p2 = controller.loadUnreadCount();

      // Newer request resolves first with 2
      second.resolve({ unreadCount: 2 });
      await p2;
      expect(getState().unreadCount).toBe(2);

      // Older request resolves later with 9 -> must be ignored
      first.resolve({ unreadCount: 9 });
      await p1;
      expect(getState().unreadCount).toBe(2);
    });

    it('8. does not block markAllRead with stale unreadCount = 0 when reload unread count fails', async () => {
      const countMock = jest
        .fn<Promise<UnreadCountResponseDto>, []>()
        .mockResolvedValueOnce({ unreadCount: 0 })
        .mockRejectedValueOnce(new Error('Count failed'))
        .mockResolvedValueOnce({ unreadCount: 0 });

      const markAllMock = jest.fn(async () => ({ updatedCount: 1 }));

      const { controller, getState } = setupHarness({
        getUnreadNotificationCount: countMock,
        markAllNotificationsAsRead: markAllMock,
      });

      // Initially confirmed 0
      await controller.loadUnreadCount();
      expect(getState().unreadCount).toBe(0);

      // Subsequent reload fails -> stale 0 must be cleared, not kept as confirmed 0
      await controller.loadUnreadCount();
      expect(getState().unreadCount).toBeNull();
      expect(getState().unreadCountError).toBe('Count failed');

      // markAllRead must NOT be blocked by stale 0
      await controller.markAllRead();
      expect(markAllMock).toHaveBeenCalledTimes(1);
      expect(getState().unreadCount).toBe(0);
      expect(getState().unreadCountError).toBeNull();
    });
  });
});
