import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';
import { useBackInterceptor } from '../lib/backNavigation';

export interface OptionSelectItem<T extends string = string> {
  value: T;
  label: string;
  description?: string;
}

interface OptionSelectProps<T extends string = string> {
  label?: string;
  value: T;
  options: OptionSelectItem<T>[];
  onChange: (value: T) => void;
  title?: string;
  fitContent?: boolean;
  className?: string;
  triggerClassName?: string;
}

/**
 * Custom accessible selector modal that renders consistently across Android WebView
 * (including HyperOS) and desktop browsers without native select popup glitches.
 */
export function OptionSelect<T extends string = string>({
  label,
  value,
  options,
  onChange,
  title,
  fitContent = false,
  className = '',
  triggerClassName = '',
}: OptionSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((opt) => opt.value === value) || options[0];

  useBackInterceptor(open, 60, () => {
    setOpen(false);
    return true;
  });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className={`${fitContent ? 'inline-block max-w-full ' : ''}${label ? 'space-y-1 ' : ''}${className}`}>
      {label && <span className="text-[var(--muted)] block">{label}</span>}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`${
          fitContent ? 'w-auto max-w-full min-h-[34px] px-2.5 py-1 gap-1.5' : 'w-full min-h-[36px] px-2.5 py-1.5 gap-2'
        } rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] flex items-center justify-between text-left cursor-pointer hover:border-[var(--accent)]/50 transition-colors ${triggerClassName}`}
      >
        <span className="min-w-0 leading-snug break-words">{selected?.label ?? value}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" />
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center px-3 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] bg-black/80"
            role="dialog"
            aria-modal="true"
            aria-label={title || label}
            onClick={() => setOpen(false)}
          >
            <div
              className="isolate w-full max-w-sm max-h-[82vh] rounded-2xl border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--fg)] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-3 shrink-0">
                <h4 className="font-display text-sm font-semibold text-[var(--fg)] leading-snug break-words min-w-0">
                  {title || label}
                </h4>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close"
                  className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div
                role="listbox"
                className="flex-auto min-h-0 max-h-[66vh] overflow-y-auto overscroll-contain bg-[var(--surface)] p-2 space-y-1"
              >
                {options.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-[var(--muted)]">
                    No options available.
                  </p>
                ) : (
                  options.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                      }}
                      className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] border border-[var(--accent)]/50 text-[var(--fg)]'
                          : 'border border-transparent bg-transparent hover:bg-[var(--surface-2)] text-[var(--fg)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-snug text-[var(--fg)]">
                          {opt.label}
                        </div>
                        {opt.description && (
                          <div className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
                            {opt.description}
                          </div>
                        )}
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          active
                            ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-fg)]'
                            : 'border-[var(--border-strong)] bg-transparent'
                        }`}
                      >
                        {active && <Check className="w-3 h-3" />}
                      </span>
                    </button>
                  );
                })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
