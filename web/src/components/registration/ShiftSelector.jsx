import React from 'react';
import { Check } from 'lucide-react';
import { SHIFTS } from './constants';

/**
 * Seletor visual de turnos reutilizável.
 * Suporta modo múltiplo (Professores / Matérias) e modo único (Turmas).
 */
const ShiftSelector = ({
  mode = 'multiple',
  value,
  onChange,
  label = 'Turnos',
  helperText,
  accentColor = 'indigo',
}) => {
  const isMultiple = mode === 'multiple';
  const selectedList = isMultiple ? (Array.isArray(value) ? value : []) : [value];

  const activeStyles = {
    indigo: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
    blue: 'bg-blue-600 text-white border-blue-600 shadow-sm',
    violet: 'bg-violet-600 text-white border-violet-600 shadow-sm',
  }[accentColor] || 'bg-indigo-600 text-white border-indigo-600 shadow-sm';

  const handleToggle = (shiftValue) => {
    if (isMultiple) {
      const exists = selectedList.includes(shiftValue);
      onChange(
        exists
          ? selectedList.filter((s) => s !== shiftValue)
          : [...selectedList, shiftValue]
      );
    } else {
      onChange(shiftValue);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
          {label}
        </label>
        {isMultiple && selectedList.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-medium text-slate-500 hover:text-indigo-600 transition-colors"
          >
            Liberar todos os turnos
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {SHIFTS.map((shift) => {
          const Icon = shift.Icon;
          const isActive = selectedList.includes(shift.value);

          return (
            <button
              key={shift.value}
              type="button"
              onClick={() => handleToggle(shift.value)}
              className={`px-3 py-2.5 rounded-lg border text-xs font-medium transition-all flex items-center justify-between gap-2 text-left ${
                isActive
                  ? activeStyles
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Icon size={14} className={isActive ? 'text-white shrink-0' : 'text-slate-400 shrink-0'} />
                <span className="truncate">{shift.value}</span>
              </span>
              {isActive && <Check size={14} className="shrink-0" />}
            </button>
          );
        })}
      </div>

      {helperText && (
        <p className="mt-2 text-[11px] text-slate-500">{helperText}</p>
      )}
    </div>
  );
};

export default ShiftSelector;
