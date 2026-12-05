'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronDown, ChevronUp, Menu } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { NavItem } from '@/config/navigation.config';

export interface AppSidebarProps {
  items: NavItem[];
  roleTitle: string;
}

export function AppSidebar({ items, roleTitle }: AppSidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const mobileMenuId = React.useId();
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

  return (
    <aside className="w-full shrink-0 border-b border-border bg-card/60 p-2.5 md:min-h-[calc(100vh-4rem)] md:w-64 md:border-b-0 md:border-r md:p-4 flex flex-col justify-between print:hidden">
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
              className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1 border-t border-border pt-2.5"
            >
              {items.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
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
            </nav>
          )}
        </div>

        {/* Desktop (>= md): Sidebar dọc cố định */}
        <div className="hidden md:block space-y-4">
          <div className="px-3 py-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {roleTitle}
            </h2>
          </div>
          <nav aria-label={roleTitle} className="space-y-1">
            {items.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={twMerge(
                    clsx(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1',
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
          </nav>
        </div>
      </div>

      <div className="hidden border-t border-border pt-4 px-3 text-xs text-muted-foreground md:block">
        CampusJob v1.0.0 &copy; 2026
      </div>
    </aside>
  );
}
