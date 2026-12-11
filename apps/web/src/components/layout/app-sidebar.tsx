'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Menu } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { NavItem } from '@/config/navigation.config';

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
  const [animateDesktopWidth, setAnimateDesktopWidth] = React.useState(false);
  const mobileMenuId = React.useId();
  const desktopNavId = React.useId();
  const mobileToggleRef = React.useRef<HTMLButtonElement | null>(null);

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

  const activeItem = items.find((item) => item.href === pathname) ?? items[0];
  const groupedItems = React.useMemo(() => groupNavItems(items), [items]);

  return (
    <aside
      className={twMerge(
        clsx(
          'w-full shrink-0 border-b border-border bg-card/60 p-2.5 md:min-h-[calc(100vh-4rem)] md:border-b-0 md:border-r md:p-4 flex flex-col justify-between print:hidden',
          animateDesktopWidth && 'md:transition-[width] md:duration-150',
          desktopCollapsed ? 'md:w-16 md:px-2' : 'md:w-56 lg:w-64',
        ),
      )}
    >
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
              type="button"
              aria-expanded={mobileOpen}
              aria-controls={mobileMenuId}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground shadow-sm hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <Menu className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Danh mục</span>
              {mobileOpen ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {mobileOpen && (
            <nav
              id={mobileMenuId}
              aria-label={roleTitle}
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
                      const isActive = pathname === item.href;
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
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
                {roleTitle}
              </h2>
            )}
            <button
              type="button"
              aria-expanded={!desktopCollapsed}
              aria-controls={desktopNavId}
              aria-label={desktopCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              title={desktopCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              onClick={() => {
                setAnimateDesktopWidth(true);
                setDesktopCollapsed((prev) => !prev);
              }}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {desktopCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
          <nav id={desktopNavId} aria-label={roleTitle} className="space-y-4">
            {groupedItems.map((group) => (
              <div key={group.label ?? 'default'} className="space-y-1">
                {group.label && !desktopCollapsed && (
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.label}
                  </p>
                )}
                {group.items.map((item) => {
                  const isActive = pathname === item.href;
                  const shortCode = item.title
                    .split(' ')
                    .slice(0, 2)
                    .map((w) => w[0])
                    .join('')
                    .toUpperCase();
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
                        <span className="text-xs font-bold">{shortCode}</span>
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
