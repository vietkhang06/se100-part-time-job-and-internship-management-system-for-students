'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Bookmark, UserRound, FileText, History, CalendarDays, Star, Flag, ShieldAlert, Bell, Building2, MapPin, Briefcase, Users, CalendarClock, MessageSquare, ShieldCheck, ClipboardList, ChartNoAxesColumn, Gavel, type LucideIcon } from 'lucide-react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Menu } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { NavIconName, NavItem } from '@/config/navigation.config';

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

export function AppSidebar({ items, roleTitle }: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = React.useState(false);
  const [sidebarWidth, setSidebarWidth] = React.useState(260);
  const [widthReady, setWidthReady] = React.useState(false);
  const sidebarRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('campusjob-sidebar-size') ?? 'null');
      if (saved && Number.isFinite(saved.width)) setSidebarWidth(Math.max(220, Math.min(320, saved.width)));
      if (saved) setDesktopCollapsed(saved.collapsed === true);
    } catch { /* Use the default width if storage is unavailable. */ }
    setWidthReady(true);
  }, []);
  React.useEffect(() => {
    if (!widthReady) return;
    const shell = sidebarRef.current?.closest<HTMLElement>('.dashboard-shell');
    shell?.style.setProperty('--dashboard-sidebar-width', desktopCollapsed ? '64px' : `min(${sidebarWidth}px, 32vw)`);
    try { localStorage.setItem('campusjob-sidebar-size', JSON.stringify({ width: sidebarWidth, collapsed: desktopCollapsed })); } catch { /* Keep resizing usable without storage. */ }
    return () => { shell?.style.removeProperty('--dashboard-sidebar-width'); };
  }, [sidebarWidth, desktopCollapsed, widthReady]);
  const resizeSidebar = (width: number) => {
    if (width < 180) { setDesktopCollapsed(true); return; }
    if (desktopCollapsed && width < 200) return;
    setDesktopCollapsed(false);
    setSidebarWidth(Math.max(220, Math.min(320, window.innerWidth * 0.4, width)));
  };
  const [widthAnimation, setWidthAnimation] = React.useState<'md' | 'lg' | null>(null);
  const widthTimer = React.useRef<number | undefined>(undefined);
  const mobileNavRef = React.useRef<HTMLElement>(null);
  const desktopNavRef = React.useRef<HTMLElement>(null);
  const desktopToggleRef = React.useRef<HTMLButtonElement>(null);
  const desktopWasFocused = React.useRef(false);
  const mobileToggleRef = React.useRef<HTMLButtonElement>(null);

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
  const activeItem = items.reduce<NavItem | undefined>((best, item) => {
    const nested = item.href.lastIndexOf('/') > 0 && pathname.startsWith(item.href + '/');
    if (pathname !== item.href && !nested) return best;
    return !best || item.href.length > best.href.length ? item : best;
  }, undefined);
  const groupedItems = React.useMemo(() => groupNavItems(items), [items]);

  return (
    <aside
      ref={sidebarRef}
      data-dashboard-sidebar
      data-collapsed={desktopCollapsed}
      data-animate-width={widthAnimation ?? undefined}
      className={twMerge(
        clsx(
          'relative w-full shrink-0 border-b border-border bg-card/60 p-2.5 md:min-h-[calc(100vh-4rem)] md:border-b-0 md:border-r md:p-4 flex flex-col justify-between print:hidden',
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
          if (event.key === 'Home') { event.preventDefault(); setDesktopCollapsed(true); }
          if (event.key === 'End') { event.preventDefault(); setDesktopCollapsed(false); setSidebarWidth(320); }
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
              aria-expanded={!desktopCollapsed}
              aria-controls={desktopNavId}
              aria-label={desktopCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              title={desktopCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              onClick={() => {
                window.clearTimeout(widthTimer.current);
                setWidthAnimation(window.matchMedia('(min-width: 1024px)').matches ? 'lg' : 'md');
                widthTimer.current = window.setTimeout(() => setWidthAnimation(null), 150);
                setDesktopCollapsed((prev) => !prev);
              }}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {desktopCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              )}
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
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.title}
                      aria-label={desktopCollapsed ? item.title : undefined}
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
                        Icon && <Icon className="size-4" aria-hidden="true" />
                      ) : (
                        <span className="truncate">{item.title}</span>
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
