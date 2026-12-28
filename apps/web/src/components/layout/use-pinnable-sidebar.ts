'use client';

import * as React from 'react';
import { readSidebarPreference, writeSidebarPreference } from './sidebar-preference';

const HOVER_DELAY_MS = 120;

export function usePinnableSidebar(userId: string | undefined, role: string | undefined, defaultWidth: number) {
  const [isPinned, setIsPinned] = React.useState(true);
  const [preferredWidth, setPreferredWidth] = React.useState(defaultWidth);
  const [isHoverExpanded, setIsHoverExpanded] = React.useState(false);
  const [isKeyboardFocused, setIsKeyboardFocused] = React.useState(false);
  const [ready, setReady] = React.useState(false);
  const [preferenceOwner, setPreferenceOwner] = React.useState('');
  const timer = React.useRef<number | undefined>(undefined);
  const pointerInside = React.useRef(false);
  const isExpanded = isPinned || isHoverExpanded || isKeyboardFocused;

  React.useEffect(() => {
    window.clearTimeout(timer.current);
    pointerInside.current = false;
    setIsHoverExpanded(false);
    setIsKeyboardFocused(false);
    if (!userId || !role) { setIsPinned(true); setPreferredWidth(defaultWidth); setPreferenceOwner(''); setReady(true); return; }
    const saved = readSidebarPreference(userId, role, defaultWidth);
    setIsPinned(saved.pinned);
    setPreferredWidth(saved.width);
    setPreferenceOwner(`${userId}:${role}`);
    setReady(true);
  }, [userId, role, defaultWidth]);

  React.useEffect(() => {
    if (ready && userId && role && preferenceOwner === `${userId}:${role}`) writeSidebarPreference(userId, role, { pinned: isPinned, width: preferredWidth });
  }, [ready, preferenceOwner, userId, role, isPinned, preferredWidth]);

  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  const togglePin = React.useCallback(() => setIsPinned(value => !value), []);
  const handlePointerEnter = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType === 'touch' || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    pointerInside.current = true;
    window.clearTimeout(timer.current);
    if (!isPinned) timer.current = window.setTimeout(() => { if (pointerInside.current) setIsHoverExpanded(true); }, HOVER_DELAY_MS);
  }, [isPinned]);
  const handlePointerLeave = React.useCallback(() => {
    pointerInside.current = false;
    window.clearTimeout(timer.current);
    setIsHoverExpanded(false);
  }, []);
  const handleFocusCapture = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    if (event.target instanceof HTMLElement && event.target.matches(':focus-visible')) setIsKeyboardFocused(true);
  }, []);
  const handleBlurCapture = React.useCallback((event: React.FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsKeyboardFocused(false);
  }, []);

  return { isPinned, isExpanded, isCollapsed: !isExpanded, preferredWidth, setPreferredWidth, togglePin, handlePointerEnter, handlePointerLeave, handleFocusCapture, handleBlurCapture, ready };
}
