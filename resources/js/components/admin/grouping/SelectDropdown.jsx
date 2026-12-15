import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';

export default function SelectDropdown({
  value,
  onChange,
  options = [],
  placeholder = 'Pilih...',
  ariaLabel,
  active = false,
  className = '',
  buttonHeight = 'h-9',
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : placeholder;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full ${buttonHeight} px-3 text-xs rounded-lg border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#247844]/25 focus:border-[#247844] ${
          active
            ? 'border-[#247844] bg-[#f4faf6] text-[#18251c]'
            : 'border-[#dce4dd] bg-[#fcfefc] text-[#18251c] hover:bg-white'
        }`}
      >
        <span className={`truncate ${!selectedOption ? 'text-[#5d6a61]' : 'font-medium text-[#18251c]'}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#5d6a61] shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[#dce4dd] bg-white p-1 shadow-lg"
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={String(opt.value)}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#e5f2ea] text-[#21432e] font-semibold'
                    : 'text-[#18251c] hover:bg-[#f4f7f4]'
                }`}
              >
                <span className="leading-snug">{opt.label}</span>
                {isSelected && <Check className="w-3.5 h-3.5 text-[#247844] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
