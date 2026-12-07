'use client';

import { ChevronDown, X } from 'lucide-react';

interface FilterChipProps {
  label: string;
  icon?: React.ReactNode;
  isActive?: boolean;
  isSelected?: boolean;
  hasDropdown?: boolean;
  onClear?: () => void;
  onClick?: () => void;
  /** Show only the icon (the label stays as the accessible name). */
  iconOnly?: boolean;
  className?: string;
}

export function FilterChip({
  label,
  icon,
  isActive = false,
  isSelected = false,
  hasDropdown = false,
  onClear,
  onClick,
  iconOnly = false,
  className = '',
}: FilterChipProps) {
  const stateClass = isActive ? 'active' : isSelected ? 'selected' : '';

  return (
    <button
      onClick={onClick}
      className={`filter-chip ${stateClass} ${iconOnly ? 'icon-only' : ''} ${className}`}
      type="button"
      aria-label={iconOnly ? label : undefined}
    >
      {icon && <span className="flex-shrink-0">{icon}</span>}
      {!iconOnly && <span>{label}</span>}

      {iconOnly ? null : isSelected && onClear ? (
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onClear();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onClear();
            }
          }}
          className="flex-shrink-0 -mr-1 p-0.5 rounded-full hover:bg-[var(--color-accent)] hover:text-[var(--color-on-accent)] transition-colors cursor-pointer"
          aria-label="Clear filter"
        >
          <X className="w-3.5 h-3.5" />
        </span>
      ) : hasDropdown ? (
        <ChevronDown className="w-4 h-4 flex-shrink-0 -mr-1" />
      ) : null}
    </button>
  );
}
