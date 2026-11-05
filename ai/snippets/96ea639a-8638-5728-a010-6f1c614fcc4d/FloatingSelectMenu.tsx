import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiChevronDown } from 'react-icons/fi';

export type FloatingSelectMenuItem<T extends string = string> = {
  value: T;
  label: string;
  /** When set on any item, all rows reserve space so labels align; items without an icon get an empty slot. */
  icon?: React.ReactNode;
  /** Optional trailing badge (e.g. model cost tier). */
  badge?: React.ReactNode;
};

export type FloatingSelectMenuProps<T extends string = string> = {
  value: T;
  items: FloatingSelectMenuItem<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  title?: string;
  /** Passed to the floating menu container (e.g. screen reader label). */
  ariaLabel?: string;
  menuZIndex?: number;
  /**
   * When true and items include icons: hide the label in the closed trigger and show icon + chevron only.
   * Menus with no icons are unchanged.
   */
  compact?: boolean;
};

const TRIGGER_CLASS =
  'inline-flex items-center min-h-[28px] px-1.5 py-0.5 rounded text-xs font-medium leading-none bg-white text-gray-700 transition-all duration-150 flex-shrink-0 focus:outline-none focus:ring-1 focus:ring-gray-400';
const TRIGGER_ENABLED = 'cursor-pointer hover:bg-gray-50';
const TRIGGER_DISABLED = 'opacity-50 cursor-not-allowed';

function computeMenuWidth(items: FloatingSelectMenuItem<string>[]): number {
  if (items.length === 0) return 220;
  const longestLabel = items.reduce((a, b) => (a.label.length >= b.label.length ? a : b)).label;
  const hasAnyIcon = items.some((i) => i.icon != null);
  const hasAnyBadge = items.some((i) => i.badge != null);
  const charPx = 8;
  const horizontalPadding = 24;
  const iconColumn = hasAnyIcon ? 32 : 0;
  const badgeColumn = hasAnyBadge ? 88 : 0;
  return Math.min(Math.max(longestLabel.length * charPx + horizontalPadding + iconColumn + badgeColumn, 120), 480);
}

/**
 * Compact select styled like the Agent Panel model menu: trigger + portal list above the button.
 * Optional per-item icons render to the left of the label when any item includes an icon.
 */
export function FloatingSelectMenu<T extends string>({
  value,
  items,
  onChange,
  disabled = false,
  title,
  ariaLabel,
  menuZIndex = 10000,
  compact = false,
}: FloatingSelectMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number; width: number }>({
    left: 0,
    bottom: 0,
    width: 220,
  });

  const menuWidth = useMemo(() => computeMenuWidth(items as FloatingSelectMenuItem<string>[]), [items]);
  const hasAnyIcon = useMemo(() => items.some((i) => i.icon != null), [items]);
  const hasAnyBadge = useMemo(() => items.some((i) => i.badge != null), [items]);

  const selected = useMemo(() => items.find((i) => i.value === value) ?? items[0], [items, value]);
  const iconOnlyTrigger = Boolean(compact && hasAnyIcon);

  const triggerTitle = useMemo(() => {
    if (!iconOnlyTrigger) return title;
    const label = selected?.label ?? String(value);
    if (title && label) return `${title} — ${label}`;
    return title ?? label;
  }, [iconOnlyTrigger, title, selected?.label, value]);

  useEffect(() => {
    if (!open) return;

    const updatePos = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const padding = 8;
      const width = Math.min(menuWidth, window.innerWidth - padding * 2);
      const left = Math.max(padding, Math.min(rect.left, window.innerWidth - width - padding));
      const bottom = Math.max(padding, window.innerHeight - rect.top + 6);
      setPos({ left, bottom, width });
    };

    const handlePointerDownCapture = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t) return;
      if (triggerRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      // Close without blocking the click: allows switching directly to another menu.
      setOpen(false);
    };

    updatePos();
    window.addEventListener('resize', updatePos);
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('pointerdown', handlePointerDownCapture, true);
    return () => {
      window.removeEventListener('resize', updatePos);
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('pointerdown', handlePointerDownCapture, true);
    };
  }, [open, menuWidth]);

  const handleSelect = (next: T) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <div className="relative flex-shrink-0">
      <button
        type="button"
        ref={triggerRef}
        disabled={disabled}
        title={undefined}
        data-title={triggerTitle}
        onMouseDown={(e) => {
          // Keep focus on the current editor (don’t focus the trigger).
          e.preventDefault();
          e.stopPropagation();
        }}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        className={`${TRIGGER_CLASS} ${disabled ? TRIGGER_DISABLED : TRIGGER_ENABLED} ${iconOnlyTrigger ? 'px-1' : ''}`}
        style={{ fontSize: '11px' }}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {hasAnyIcon && (
            <span
              className="inline-flex h-[14px] w-4 flex-shrink-0 items-center justify-center [&>svg]:block [&>svg]:h-[14px] [&>svg]:w-[14px]"
              aria-hidden
            >
              {selected?.icon ?? null}
            </span>
          )}
          <span
            className={`min-w-0 flex-1 truncate text-left leading-none ${iconOnlyTrigger ? 'sr-only' : ''}`}
          >
            {selected?.label ?? String(value)}
          </span>
          <span className="inline-flex h-[14px] flex-shrink-0 items-center justify-center text-gray-500" aria-hidden>
            <FiChevronDown size={14} />
          </span>
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              ref={menuRef}
              className="bg-white border border-gray-300 rounded-lg shadow-lg max-h-[70vh] overflow-y-auto"
              style={{
                position: 'fixed',
                left: pos.left,
                bottom: pos.bottom,
                width: pos.width,
                zIndex: menuZIndex,
              }}
              role="listbox"
              aria-label={ariaLabel}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
              onWheel={(e) => e.stopPropagation()}
            >
              {items.map((item) => {
                const isSelected = item.value === value;
                return (
                  <button
                    key={String(item.value)}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      // Clicking an option shouldn’t focus the button (keeps editor focus).
                      e.preventDefault();
                    }}
                    onClick={() => handleSelect(item.value)}
                    className={`w-full text-left text-sm px-3 py-2 whitespace-nowrap hover:bg-gray-100 flex items-center gap-2 ${
                      isSelected ? 'bg-blue-50 font-medium' : ''
                    }`}
                  >
                    {hasAnyIcon && (
                      <span className="inline-flex h-[14px] w-4 flex-shrink-0 items-center justify-center [&>svg]:block [&>svg]:h-[14px] [&>svg]:w-[14px]">
                        {item.icon ?? null}
                      </span>
                    )}
                    <span className="truncate flex-1 min-w-0">{item.label}</span>
                    {hasAnyBadge && (
                      <span className="ml-auto flex-shrink-0">{item.badge ?? null}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}
    </div>
  );
}
