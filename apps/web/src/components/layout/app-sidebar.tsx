'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { LayoutDashboard, Bookmark, UserRound, FileText, History, CalendarDays, Star, Flag, ShieldAlert, Bell, Building2, MapPin, Briefcase, Users, CalendarClock, MessageSquare, ShieldCheck, ClipboardList, ChartNoAxesColumn, Gavel, Pin, type LucideIcon } from 'lucide-react';
import { ChevronDown, ChevronUp, Menu } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { NavIconName, NavItem } from '@/config/navigation.config';
import { useAuth } from '@/lib/auth-context';
import { CompanyVerificationStatus, ViolationReportStatus } from '@campusjob/contracts';
import { fetchEmployerBranches, fetchEmployerCompany, fetchEmployerJobs, fetchSavedJobs } from '@/lib/m03-api';
import { m04Api } from '@/lib/m04-api';
import { listEmployerReviews } from '@/lib/reviews-api';
import { listMyReports } from '@/lib/reports-api';
import { listModerationQueue } from '@/lib/moderation-api';
import { listAdminCompanies } from '@/lib/admin-companies-api';
import { useModeratorQueueSummary } from './moderator-queue-summary';
import { usePinnableSidebar } from './use-pinnable-sidebar';

const DESKTOP_QUERY = '(min-width: 768px)';

const NAV_ICONS: Record<NavIconName, LucideIcon> = {
  LayoutDashboard,
  Bookmark,
  UserRound,
  FileText,
  History,
  CalendarDays,
  Star,
  Flag,
  ShieldAlert,
  Bell,
  Building2,
  MapPin,
  Briefcase,
  Users,
  CalendarClock,
  MessageSquare,
  ShieldCheck,
  ClipboardList,
  ChartNoAxesColumn,
  Gavel,
};

export interface AppSidebarProps {
  items: NavItem[];
  roleTitle: string;
}

interface SidebarCountBadge {
  count: number;
  label: string;
  tone: 'blue' | 'green' | 'amber' | 'violet' | 'orange' | 'red';
}

const BADGE_TONE_CLASSES: Record<SidebarCountBadge['tone'], string> = {
  blue: 'bg-blue-100 text-blue-800 ring-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:ring-blue-800',
  green: 'bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-800',
  amber: 'bg-amber-100 text-amber-900 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-800',
  violet: 'bg-violet-100 text-violet-800 ring-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:ring-violet-800',
  orange: 'bg-orange-100 text-orange-800 ring-orange-200 dark:bg-orange-950 dark:text-orange-200 dark:ring-orange-800',
  red: 'bg-red-100 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-800',
};

function badgeList(...badges: Array<SidebarCountBadge | null | undefined>): SidebarCountBadge[] {
  return badges.filter((badge): badge is SidebarCountBadge => Boolean(badge && badge.count > 0));
}

function CountBadges({ badges }: { badges: SidebarCountBadge[] }) {
  if (badges.length === 0) return null;
  const count = badges.reduce((sum, badge) => sum + badge.count, 0);
  const description = badges.map((badge) => `${badge.count} ${badge.label}`).join(', ');
  return <span
    aria-label={`${count} mục đang hoạt động: ${description}`}
    title={description}
    className={`absolute -right-2.5 -top-2 z-10 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-background px-1 text-[9px] font-bold leading-none tabular-nums ${BADGE_TONE_CLASSES[badges[0].tone]}`}
  >
    <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
  </span>;
}

function groupNavItems(items: NavItem[]): Array<{ label: string | null; items: NavItem[] }> {
  const groups: Array<{ label: string | null; items: NavItem[] }> = [];
  for (const item of items) {
    const label = item.group ?? null;
    const existing = groups.find((g) => g.label === label);
    if (existing) {
      existing.items.push(item);
    } else {
      groups.push({ label, items: [item] });
    }
  }
  return groups;
}

export function AppSidebar(props: AppSidebarProps) {
  return <React.Suspense fallback={<aside aria-hidden="true" className="hidden md:block" />}><AppSidebarContent {...props} /></React.Suspense>;
}

function AppSidebarContent({ items, roleTitle }: AppSidebarProps) {
  const { user } = useAuth();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const moderatorSummary = useModeratorQueueSummary();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [navBadges, setNavBadges] = React.useState<Record<string, SidebarCountBadge[]>>({});
  const { isPinned, isExpanded, isCollapsed: desktopCollapsed, preferredWidth: sidebarWidth, setPreferredWidth: setSidebarWidth, togglePin, handlePointerEnter, handlePointerLeave, handleFocusCapture, handleBlurCapture } = usePinnableSidebar(user?.id, user?.role, 260);
  const sidebarRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const shell = sidebarRef.current?.closest<HTMLElement>('.dashboard-shell');
    shell?.style.setProperty('--dashboard-sidebar-width', desktopCollapsed ? '64px' : `min(${sidebarWidth}px, 32vw)`);
    return () => { shell?.style.removeProperty('--dashboard-sidebar-width'); };
  }, [sidebarWidth, desktopCollapsed]);
  const resizeSidebar = (width: number) => {
    setSidebarWidth(Math.max(220, Math.min(320, window.innerWidth * 0.4, width)));
  };
  const [widthAnimation, setWidthAnimation] = React.useState<'md' | 'lg' | null>(null);
  const widthTimer = React.useRef<number | undefined>(undefined);
  const mobileNavRef = React.useRef<HTMLElement>(null);
  const desktopNavRef = React.useRef<HTMLElement>(null);
  const desktopToggleRef = React.useRef<HTMLButtonElement>(null);
  const desktopWasFocused = React.useRef(false);
  const mobileToggleRef = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (user?.role !== 'EMPLOYER') { setNavBadges({}); return; }
    let active = true;
    let requestInFlight = false;
    const refreshBadges = async () => {
      if (!active || requestInFlight || document.visibilityState === 'hidden') return;
      requestInFlight = true;
      const now = Date.now();
      const start = new Date(now).toISOString();
      const end = new Date(now + 31 * 24 * 60 * 60 * 1000).toISOString();
      const results = await Promise.allSettled([
        fetchEmployerJobs(1, 1, 'OPEN'),
        fetchEmployerJobs(1, 1, 'PENDING_APPROVAL'),
        fetchEmployerBranches(),
        m04Api.workspaceCandidates({ status: 'SUBMITTED', order: 'newest', page: 1 }),
        m04Api.companyInterviews(start, end, '', 'all', 'all', { period: 'upcoming' }),
        listEmployerReviews(1, 50),
        listMyReports(1, 50),
        fetchEmployerCompany(),
      ] as const);
      if (active) {
        const [open, pending, branches, applications, interviews, reviews, reports, company] = results;
        const upcoming = interviews.status === 'fulfilled' ? interviews.value.filter((item) => !item.interview.result && item.application.status !== 'WITHDRAWN') : [];
        const rescheduleCount = upcoming.filter((item) => item.changeRequest?.decision === 'PENDING').length;
        const scheduledCount = upcoming.length - rescheduleCount;
        const activeReports = reports.status === 'fulfilled' ? reports.value.data.filter((report) => report.status === ViolationReportStatus.SUBMITTED || report.status === ViolationReportStatus.UNDER_REVIEW).length : 0;
        const companyNeedsAttention = company.status === 'fulfilled' && (company.value.company.verificationStatus === CompanyVerificationStatus.UNVERIFIED || company.value.company.verificationStatus === CompanyVerificationStatus.REJECTED);
        const nextBadges: Record<string, SidebarCountBadge[]> = {
          '/employer/company': badgeList(companyNeedsAttention ? { count: 1, label: 'việc cần hoàn thiện hồ sơ', tone: company.value.company.verificationStatus === CompanyVerificationStatus.REJECTED ? 'red' : 'amber' } : null),
          '/employer/branches': branches.status === 'fulfilled' ? badgeList({ count: branches.value.data.filter((branch) => branch.status === 'ACTIVE').length, label: 'chi nhánh đang hoạt động', tone: 'blue' }) : [],
          '/employer/jobs': badgeList(
            open.status === 'fulfilled' ? { count: open.value.total, label: 'tin đang mở', tone: 'green' } : null,
            pending.status === 'fulfilled' ? { count: pending.value.total, label: 'tin chờ duyệt', tone: 'amber' } : null,
          ),
          '/employer/applications': applications.status === 'fulfilled' ? badgeList({ count: applications.value.meta.total, label: 'hồ sơ mới cần xem', tone: 'blue' }) : [],
          '/employer/interviews': interviews.status === 'fulfilled' ? badgeList(
            { count: rescheduleCount, label: 'đề nghị đổi lịch cần xử lý', tone: 'amber' },
            { count: scheduledCount, label: 'lịch sắp tới', tone: 'violet' },
          ) : [],
          '/employer/reviews': reviews.status === 'fulfilled' ? badgeList({ count: reviews.value.data.filter((review) => !review.reply).length, label: 'đánh giá chưa phản hồi', tone: 'violet' }) : [],
          '/employer/reports': reports.status === 'fulfilled' ? badgeList({ count: activeReports, label: 'báo cáo đang xử lý', tone: 'orange' }) : [],
        };
        setNavBadges(nextBadges);
      }
      requestInFlight = false;
    };
    void refreshBadges();
    const interval = window.setInterval(() => { void refreshBadges(); }, 30_000);
    const handleVisible = () => { if (document.visibilityState === 'visible') void refreshBadges(); };
    window.addEventListener('focus', handleVisible);
    document.addEventListener('visibilitychange', handleVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', handleVisible);
      document.removeEventListener('visibilitychange', handleVisible);
    };
  }, [user?.id, user?.role]);

  React.useEffect(() => {
    if (user?.role !== 'MODERATOR' || !moderatorSummary) return;
    setNavBadges({
      '/moderator/moderation': badgeList({ count: moderatorSummary.counts.ALL ?? 0, label: 'mục chờ kiểm duyệt', tone: 'amber' }),
      '/moderator/moderation?targetType=JOB': badgeList({ count: moderatorSummary.counts.JOB ?? 0, label: 'tin chờ kiểm duyệt', tone: 'blue' }),
      '/moderator/moderation?targetType=REPORT': badgeList({ count: moderatorSummary.counts.REPORT ?? 0, label: 'báo cáo chờ xử lý', tone: 'orange' }),
      '/moderator/moderation?targetType=REVIEW': badgeList({ count: moderatorSummary.counts.REVIEW ?? 0, label: 'đánh giá cần xem', tone: 'violet' }),
    });
  }, [moderatorSummary, user?.role]);

  React.useEffect(() => {
    const role = user?.role;
    if (role !== 'STUDENT' && role !== 'ADMIN') return;
    let active = true;
    let requestInFlight = false;
    const refresh = async () => {
      if (!active || requestInFlight || document.visibilityState === 'hidden') return;
      requestInFlight = true;
      const badges: Record<string, SidebarCountBadge[]> = {};
      try {
        if (role === 'STUDENT') {
          const [saved, applications, interviews] = await Promise.all([fetchSavedJobs(1, 1), m04Api.mine(), m04Api.studentInterviews()]);
          const pending = applications.filter(item => item.status === 'SUBMITTED' || item.status === 'REVIEWING').length;
          const needsReply = interviews.filter(item => !item.interview.confirmedAt && !item.interview.result && item.application.status === 'INTERVIEW_SCHEDULED').length;
          badges['/candidate/saved-jobs'] = badgeList({ count: saved.total, label: 'tin đã lưu', tone: 'blue' });
          badges['/candidate/applications'] = badgeList({ count: pending, label: 'hồ sơ đang xử lý', tone: 'amber' });
          badges['/candidate/interviews'] = badgeList({ count: needsReply, label: 'lời mời cần xác nhận', tone: 'violet' });
        } else {
          const results = await Promise.allSettled([
            listModerationQueue({ status: 'PENDING', targetType: 'JOB', page: 1, limit: 1 }),
            listModerationQueue({ status: 'PENDING', targetType: 'REPORT', page: 1, limit: 1 }),
            listAdminCompanies({ status: CompanyVerificationStatus.PENDING_REVIEW, page: 1, limit: 1 }),
          ]);
          const [jobs, reports, companies] = results;
          if (jobs.status === 'fulfilled') badges['/admin/jobs/moderation'] = badgeList({ count: jobs.value.meta.totalItems, label: 'tin chờ kiểm duyệt', tone: 'amber' });
          if (reports.status === 'fulfilled') badges['/admin/reports'] = badgeList({ count: reports.value.meta.totalItems, label: 'báo cáo chờ xử lý', tone: 'orange' });
          if (companies.status === 'fulfilled') badges['/admin/companies'] = badgeList({ count: companies.value.total, label: 'doanh nghiệp chờ xác thực', tone: 'amber' });
        }
        if (active) setNavBadges(badges);
      } catch { if (active) setNavBadges({}); }
      finally { requestInFlight = false; }
    };
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
    const refreshOnFocus = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnFocus);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnFocus);
    };
  }, [user?.id, user?.role]);

  const trackDesktopBlur = (event: React.FocusEvent) => {
    if (event.relatedTarget) desktopWasFocused.current = false;
  };

  const focusDesktopLink = React.useCallback((target: Element | null) => {
    if (!(target instanceof HTMLAnchorElement) || !mobileNavRef.current?.contains(target)) return;
    const links = desktopNavRef.current?.querySelectorAll('a');
    if (links) Array.from(links).find(link => link.href === target.href)?.focus();
  }, []);

  React.useEffect(() => {
    const handleResize = () => {
      if (window.matchMedia(DESKTOP_QUERY).matches) {
        if (document.activeElement === mobileToggleRef.current) desktopToggleRef.current?.focus();
        else focusDesktopLink(document.activeElement);
        setMobileOpen(false);
      } else if (
        desktopWasFocused.current ||
        desktopToggleRef.current === document.activeElement ||
        desktopNavRef.current?.contains(document.activeElement)
      ) {
        desktopWasFocused.current = false;
        mobileToggleRef.current?.focus();
        window.requestAnimationFrame(() => {
          if (!window.matchMedia(DESKTOP_QUERY).matches && document.activeElement === document.body) {
            mobileToggleRef.current?.focus();
          }
        });
      }
      window.clearTimeout(widthTimer.current);
      setWidthAnimation(null);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(widthTimer.current);
    };
  }, [focusDesktopLink]);

  const mobileMenuId = React.useId();
  const desktopNavId = React.useId();

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  React.useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        window.requestAnimationFrame(() => {
          mobileToggleRef.current?.focus();
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  // Dashboard roots are exact-only. Nested pages inherit the closest section.
    const currentParams = new URLSearchParams(searchParams.toString());
    currentParams.delete('page');
    const activeItem = items.reduce<NavItem | undefined>((best, item) => {
      const [itemPath, itemQuery = ''] = item.href.split('?');
      const nested = !itemQuery && itemPath.lastIndexOf('/') > 0 && pathname.startsWith(itemPath + '/');
      const itemParams = new URLSearchParams(itemQuery);
      const matchesQuery = [...itemParams.entries()].every(([key, value]) => key === 'page' || currentParams.get(key) === value);
      const exact = pathname === itemPath && matchesQuery;
      if (!exact && !nested) return best;
      if (!best) return item;
      const [bestPath, bestQuery = ''] = best.href.split('?');
      const bestParams = new URLSearchParams(bestQuery);
      const itemTargetPriority = itemPath === pathname && itemParams.has('targetType') ? 1 : 0;
      const bestTargetPriority = bestPath === pathname && bestParams.has('targetType') ? 1 : 0;
      if (itemTargetPriority !== bestTargetPriority) return itemTargetPriority > bestTargetPriority ? item : best;
      if (itemPath.length !== bestPath.length) return itemPath.length > bestPath.length ? item : best;
      return itemParams.size > bestParams.size ? item : best;
    }, undefined);
  const groupedItems = React.useMemo(() => groupNavItems(items), [items]);

  return (
    <aside
      ref={sidebarRef}
      data-dashboard-sidebar
      data-collapsed={desktopCollapsed}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      data-animate-width={widthAnimation ?? undefined}
      className={twMerge(
        clsx(
          'relative w-full shrink-0 border-b border-border bg-card/60 p-2.5 md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:min-h-0 md:self-start md:overflow-y-auto md:border-b-0 md:border-r md:p-4 flex flex-col justify-between print:hidden',
          desktopCollapsed && 'md:px-2',
        ),
      )}
    >
      <div role="separator" aria-label="Độ rộng thanh điều hướng" aria-orientation="vertical" aria-valuemin={64} aria-valuemax={320} aria-valuenow={desktopCollapsed ? 64 : sidebarWidth} tabIndex={0}
        className="absolute inset-y-0 -right-1 z-20 hidden w-2 touch-none cursor-col-resize hover:bg-primary/30 focus-visible:bg-primary/30 focus-visible:outline-none md:block"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) resizeSidebar(event.clientX - (sidebarRef.current?.getBoundingClientRect().left ?? 0)); }}
        onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onKeyDown={event => {
          if (event.key === 'Home') { event.preventDefault(); setSidebarWidth(220); }
          if (event.key === 'End') { event.preventDefault(); setSidebarWidth(320); }
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); resizeSidebar((desktopCollapsed ? 200 : sidebarWidth) + (event.key === 'ArrowRight' ? 20 : -20)); }
        }} />
      <div className="space-y-3 md:space-y-4">
        {/* Mobile (< md): Menu thu gọn thay thế dải overflow-x-auto để không bị thanh cuộn ngang che chữ */}
        <div className="md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground truncate">
                {roleTitle}
              </p>
              {activeItem && (
                <p className="text-sm font-semibold text-foreground truncate">{activeItem.title}</p>
              )}
            </div>
            <button
              ref={mobileToggleRef}
              onBlur={(event) => {
                if (!event.relatedTarget && window.matchMedia(DESKTOP_QUERY).matches) desktopToggleRef.current?.focus();
              }}
              type="button"
              aria-expanded={mobileOpen}
              aria-controls={mobileMenuId}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <Menu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pathname.startsWith('/candidate') ? 'Điều hướng sinh viên' : 'Danh mục'}</span>
              {mobileOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {mobileOpen && (
            <nav
              ref={mobileNavRef}
              id={mobileMenuId}
              aria-label={roleTitle}
              onBlur={(event) => {
                // Chromium can blur the hidden link before dispatching resize.
                if (!event.relatedTarget && window.matchMedia(DESKTOP_QUERY).matches) {
                  focusDesktopLink(event.target);
                }
              }}
              className="mt-2.5 space-y-3 border-t border-border pt-2.5"
            >
              {groupedItems.map((group) => (
                <div key={group.label ?? 'default'} className="space-y-1">
                  {group.label && (
                    <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </p>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {group.items.map((item) => {
                      const isActive = activeItem === item;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={isActive ? 'page' : undefined}
                          onClick={() => setMobileOpen(false)}
                          className={twMerge(
                            clsx(
                              'flex min-h-[40px] items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                              isActive
                                ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                                : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                            ),
                          )}
                        >
                          {item.icon && (() => {
                            const Icon = NAV_ICONS[item.icon];
                            const badges = navBadges[item.href] ?? [];
                            return <span className="relative inline-flex shrink-0 items-center justify-center">
                              <Icon className="size-4" aria-hidden="true" />
                              <CountBadges badges={badges} />
                            </span>;
                          })()}
                          {item.title}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          )}
        </div>

        {/* Desktop (>= md): Sidebar dọc có thể thu gọn bằng bàn phím */}
        <div className="hidden md:block space-y-4">
          <div
            className={clsx(
              'flex items-center gap-2 py-1',
              desktopCollapsed ? 'justify-center px-0' : 'justify-between px-3',
            )}
          >
            {!desktopCollapsed && (
              <h2 className="min-w-0 break-words text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {roleTitle}
              </h2>
            )}
            <button
              type="button"
              ref={desktopToggleRef}
              onFocus={() => { desktopWasFocused.current = true; }} onBlur={trackDesktopBlur}
              aria-expanded={isExpanded}
              aria-pressed={isPinned}
              aria-controls={desktopNavId}
              aria-label={isPinned ? 'Bỏ ghim thanh bên' : 'Ghim thanh bên'}
              title={isPinned ? 'Bỏ ghim thanh bên' : 'Ghim thanh bên'}
              onClick={togglePin}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <Pin className={`size-4 transition-transform duration-200 motion-reduce:transition-none ${isPinned ? 'rotate-0 fill-current' : 'rotate-[-40deg]'}`} aria-hidden="true" />
            </button>
          </div>
          <nav ref={desktopNavRef} onFocus={() => { desktopWasFocused.current = true; }} onBlur={trackDesktopBlur} id={desktopNavId} aria-label={roleTitle} className="space-y-4">
            {groupedItems.map((group) => (
              <div key={group.label ?? 'default'} className="space-y-1">
                {group.label && !desktopCollapsed && (
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const isActive = activeItem === item;
                  const Icon = item.icon ? NAV_ICONS[item.icon] : null;
                  const badges = navBadges[item.href] ?? [];
                  const collapsedCount = badges.reduce((sum, badge) => sum + badge.count, 0);
                  const collapsedTone = badges[0]?.tone ?? 'blue';
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.title}
                      aria-label={desktopCollapsed ? `${item.title}${collapsedCount > 0 ? `, ${collapsedCount} mục đang hoạt động` : ''}` : undefined}
                      aria-current={isActive ? 'page' : undefined}
                      className={twMerge(
                        clsx(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
                          desktopCollapsed && 'justify-center px-1.5',
                          isActive
                            ? 'bg-primary text-primary-foreground font-semibold shadow-sm'
                            : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                        ),
                      )}
                    >
                      {desktopCollapsed ? (
                        <span className="relative inline-flex">{Icon && <Icon className="size-4" aria-hidden="true" />}{collapsedCount > 0 && <span className={`absolute -right-3 -top-2 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold leading-4 ring-1 ring-white ${BADGE_TONE_CLASSES[collapsedTone]}`} aria-label={`${collapsedCount} mục đang hoạt động`}>{collapsedCount > 99 ? '99+' : collapsedCount}</span>}</span>
                      ) : (
                        <><span className="relative inline-flex shrink-0 items-center justify-center">{Icon && <Icon className="size-4" aria-hidden="true" />}<CountBadges badges={badges} /></span><span className="min-w-0 flex-1 truncate">{item.title}</span></>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
        </div>
      </div>

      {!desktopCollapsed && (
        <div className="hidden md:block px-3 pt-4 border-t border-border text-[11px] text-muted-foreground">
          CampusJob Platform v2.0
        </div>
      )}
    </aside>
  );
}
