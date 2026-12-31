'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { CANDIDATE_NAV_ITEMS, PUBLIC_NAV_ITEMS, type NavItem } from '@/config/navigation.config';
import { Brand } from '@/components/ui/brand';
import { CandidateIcon as Icon, type CandidateSymbol } from '@/components/ui/candidate-icon';
import { useAuth } from '@/lib/auth-context';
import { Spinner } from '@/components/ui/spinner';
import { Pin } from 'lucide-react';
import { usePinnableSidebar } from './use-pinnable-sidebar';
import { fetchSavedJobs } from '@/lib/m03-api';
import { m04Api } from '@/lib/m04-api';

const support = CANDIDATE_NAV_ITEMS.filter(item => item.group === 'Hỗ trợ & Cài đặt');
const main = CANDIDATE_NAV_ITEMS.filter(item => !support.includes(item));
const symbols: Record<string, CandidateSymbol> = {
  LayoutDashboard: 'LayoutGrid', UserRound: 'User', CalendarDays: 'Calendar',
  Bookmark: 'Bookmark', FileText: 'FileText', History: 'History', Star: 'Star',
  Flag: 'Flag', ShieldAlert: 'ShieldAlert', Bell: 'Bell',
};
const helpLabel = 'Hỗ trợ & cài đặt';

export function CandidateNavigation() {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState('');
  const { isPinned, isExpanded, isCollapsed: collapsed, preferredWidth: width, setPreferredWidth: setWidth, togglePin, handlePointerEnter, handlePointerLeave, handleFocusCapture, handleBlurCapture } = usePinnableSidebar(user?.id, user?.role, 260);
  const [drawer, setDrawer] = useState(false);
  const [help, setHelp] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const side = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const helpButton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const active = (href: string) => pathname === href || (href !== '/candidate' && pathname.startsWith(href + '/'));
  useEffect(() => {
    const root = side.current?.closest<HTMLElement>('[data-candidate]');
    root?.style.setProperty('--dashboard-sidebar-width', collapsed ? '70px' : 'min(' + width + 'px, 36vw)');
    return () => { root?.style.removeProperty('--dashboard-sidebar-width'); };
  }, [width, collapsed]);
  const inHelp = support.some(item => active(item.href));

  useEffect(() => {
    if (user?.role !== 'STUDENT') return;
    let active = true;
    let requestInFlight = false;
    const refresh = async () => {
      if (requestInFlight || document.visibilityState === 'hidden') return;
      requestInFlight = true;
      const [saved, applications, interviews] = await Promise.allSettled([
        fetchSavedJobs(1, 1),
        m04Api.mine(),
        m04Api.studentInterviews(),
      ]);
      if (active) {
        const next: Record<string, number> = {};
        if (saved.status === 'fulfilled') next['/candidate/saved-jobs'] = saved.value.total;
        if (applications.status === 'fulfilled') {
          next['/candidate/applications'] = applications.value.filter(item => item.status === 'SUBMITTED' || item.status === 'REVIEWING').length;
        }
        if (interviews.status === 'fulfilled') {
          next['/candidate/interviews'] = interviews.value.filter(item => !item.interview.confirmedAt && !item.interview.result && item.application.status === 'INTERVIEW_SCHEDULED').length;
        }
        setBadges(next);
      }
      requestInFlight = false;
    };
    void refresh();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
    const refreshWhenVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [user?.role]);

  useEffect(() => { setHelp(false); }, []);
  useEffect(() => {
    setDrawer(false);
    setHelp(false);
  }, [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const el = dialog.current!;
    const desktop = matchMedia('(min-width: 768px)');
    const close = () => {
      const href = el.querySelector('a:focus')?.getAttribute('href');
      setDrawer(false);
      setHelp(false);
      requestAnimationFrame(() => {
        const match = href && document.querySelector<HTMLAnchorElement>('.cj-side a[href="' + href + '"], header a[href="' + href + '"]');
        if (match) match.focus();
        else document.querySelector<HTMLButtonElement>('.cj-side button')?.focus();
      });
    };
    desktop.addEventListener('change', close);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    el.showModal();
    return () => {
      desktop.removeEventListener('change', close);
      document.body.style.overflow = overflow;
      el.close();
      opener.current?.focus();
    };
  }, [drawer]);
  useEffect(() => {
    if (!help || drawer) return;
    const dismiss = (event: Event) => {
      const node = event.target as Node;
      if (!panel.current?.contains(node) && !helpButton.current?.contains(node)) setHelp(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setHelp(false); helpButton.current?.focus(); }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [drawer, help]);

  function link(item: NavItem, compact = false) {
    const busy = pending && target === item.href;
    const count = badges[item.href] ?? 0;
    return <Link key={item.href} href={item.href} className="cj-link"
      aria-current={active(item.href) ? 'page' : undefined}
      aria-label={`${item.title}${count > 0 ? `, ${count} mục` : ''}`} title={compact ? item.title : undefined} aria-busy={busy}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        if (busy) return;
        if (!pending && pathname === item.href) { setDrawer(false); setHelp(false); return; }
        setTarget(item.href);
        startTransition(() => router.push(item.href));
      }}>
      <span className="cj-icon-wrap">
        {busy ? <Spinner className="size-5 shrink-0" /> : <Icon name={symbols[item.icon || ''] || (item.href === '/jobs' ? 'BriefcaseBusiness' : 'Layers')} />}
        {count > 0 && <span className="cj-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
      </span>
      {compact ? <span className="cj-tip">{item.title}</span> : item.title}
    </Link>;
  }

  return <div data-dashboard-sidebar className="contents">
    <button type="button" className="cj-open md:hidden" ref={opener} aria-label="Điều hướng sinh viên"
      aria-expanded={drawer} aria-controls="candidate-drawer" onClick={() => { setHelp(false); setDrawer(true); }}>
      <Icon name="Menu" />
    </button>
    <dialog className="cj-drawer" id="candidate-drawer" ref={dialog} aria-label="Điều hướng sinh viên"
      onCancel={event => { event.preventDefault(); setDrawer(false); setHelp(false); }}
      onClick={event => { if (event.target === dialog.current) { setDrawer(false); setHelp(false); } }}>
      <div>
        <div className="cj-row"><span className="flex items-center gap-2 font-extrabold"><Brand /></span>
          <button aria-label="Đóng menu" onClick={() => { setDrawer(false); setHelp(false); }}><Icon name="X" /></button>
        </div>
        <nav aria-label="Không gian ứng viên">
          <p>Không gian ứng viên</p>
          {main.map(item => link(item))}
          <hr />
          {PUBLIC_NAV_ITEMS.map(item => link(item))}
          <hr />
          <button className="cj-link" aria-expanded={help} onClick={() => setHelp(!help)}>
            <Icon name="Settings" />{helpLabel}<Icon name={help ? 'ChevronDown' : 'ChevronRight'} size={16} />
          </button>
          {help && support.map(item => link(item))}
        </nav>
        <Link className="cj-profile" href="/candidate/profile" onClick={() => setDrawer(false)}>
          <b>{user?.fullName?.charAt(0)}</b><span className="truncate">{user?.fullName}<small className="block">Sinh viên</small></span>
          <Icon name="ChevronRight" size={16} />
        </Link>
      </div>
    </dialog>
    <aside ref={side} className="cj-side hidden md:flex print:hidden" data-collapsed={collapsed} onPointerEnter={handlePointerEnter} onPointerLeave={handlePointerLeave} onFocusCapture={handleFocusCapture} onBlurCapture={handleBlurCapture}>
      <div role="separator" aria-orientation="vertical" aria-label="Độ rộng thanh điều hướng"
        aria-valuemin={70} aria-valuemax={320} aria-valuenow={collapsed ? 70 : width ?? 260}
        tabIndex={0} className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none hover:bg-primary/20 focus-visible:bg-primary/30"
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={e => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          setWidth(Math.max(240, Math.min(e.clientX - (side.current?.getBoundingClientRect().left ?? 0), 320)));
        }}
        onKeyDown={e => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
          e.preventDefault();
          const next = e.key === 'Home' ? 240 : e.key === 'End' ? 320 :
            (collapsed ? 220 : width ?? 260) + (e.key === 'ArrowRight' ? 20 : -20);
          setWidth(Math.min(320, Math.max(240, next)));
        }} />
      <div className="cj-row">
        {!collapsed && <p>Không gian ứng viên</p>}
        <button aria-label={isPinned ? 'Bỏ ghim thanh bên' : 'Ghim thanh bên'} title={isPinned ? 'Bỏ ghim thanh bên' : 'Ghim thanh bên'} aria-pressed={isPinned} aria-expanded={isExpanded}
          onClick={togglePin}>
          <Pin className={`size-[18px] transition-transform duration-200 motion-reduce:transition-none ${isPinned ? 'fill-current' : 'rotate-[-40deg]'}`} />
        </button>
      </div>
      <nav aria-label="Không gian ứng viên">
        {main.map((item, index) => <div key={item.href}>
          {index > 0 && item.group !== main[index - 1].group && (collapsed ? <hr /> :
            <p>{item.group === 'Ứng tuyển & Phỏng vấn' ? 'Ứng tuyển' : item.group}</p>)}
          {link(item, collapsed)}
        </div>)}
      </nav>
      <footer>
        <button className="cj-link" ref={helpButton} aria-expanded={!drawer && help} data-selected={inHelp}
          aria-label={helpLabel} title={helpLabel} onClick={() => setHelp(!help)}>
          <Icon name="Settings" />{!collapsed && <>{helpLabel}<Icon name="ChevronDown" size={16} /></>}
        </button>
        {help && !drawer && <div ref={panel} className="cj-support">
          <div className="cj-row"><strong>{helpLabel}</strong>
            <button aria-label="Đóng hỗ trợ" onClick={() => { setHelp(false); helpButton.current?.focus(); }}><Icon name="X" size={18} /></button>
          </div>
          {support.map(item => link(item))}
        </div>}
      </footer>
    </aside>
  </div>;
}
