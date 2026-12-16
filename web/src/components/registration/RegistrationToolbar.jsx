import React from 'react';
import { Search, X, Plus, Filter } from 'lucide-react';
import { SHIFTS } from './constants';

/**
 * Barra de ferramentas unificada para busca, filtros por turno/status e ação principal de criação.
 */
const RegistrationToolbar = ({
  searchTerm,
  onSearchChange,
  searchPlaceholder,
  selectedShiftFilter,
  onShiftFilterChange,
  extraFilter,
  addButtonLabel,
  onAddClick,
  totalCount,
  filteredCount,
}) => {
  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    selectedShiftFilter !== 'Todos' ||
    Boolean(extraFilter?.active);

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-sm space-y-3">
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        {/* Campo de busca */}
        <div className="relative flex-1">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full pl-9 pr-9 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded"
              title="Limpar busca"
              aria-label="Limpar busca"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Botão primário */}
        <button
          type="button"
          onClick={onAddClick}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-sm font-semibold shadow-sm transition-colors shrink-0"
        >
          <Plus size={16} />
          <span>{addButtonLabel}</span>
        </button>
      </div>

      {/* Filtros por turno + filtro contextual */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
            <Filter size={11} /> Turno:
          </span>
          <button
            type="button"
            onClick={() => onShiftFilterChange('Todos')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
              selectedShiftFilter === 'Todos'
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Todos
          </button>
          {SHIFTS.map((shift) => {
            const active = selectedShiftFilter === shift.value;
            return (
              <button
                key={shift.value}
                type="button"
                onClick={() => onShiftFilterChange(active ? 'Todos' : shift.value)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                  active
                    ? shift.activeClass
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {shift.shortLabel}
              </button>
            );
          })}

          {extraFilter && (
            <>
              <span className="h-4 w-px bg-slate-200 mx-1 hidden sm:inline-block" />
              <button
                type="button"
                onClick={extraFilter.onToggle}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors inline-flex items-center gap-1.5 ${
                  extraFilter.active
                    ? extraFilter.activeClass || 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {extraFilter.icon}
                <span>{extraFilter.label}</span>
                {typeof extraFilter.count === 'number' && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                      extraFilter.active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {extraFilter.count}
                  </span>
                )}
              </button>
            </>
          )}
        </div>

        {/* Contador de resultados */}
        <div className="text-xs text-slate-500 flex items-center gap-2 ml-auto">
          <span>
            Exibindo <strong className="text-slate-700">{filteredCount}</strong> de{' '}
            <strong className="text-slate-700">{totalCount}</strong>
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onShiftFilterChange('Todos');
                if (extraFilter?.active) extraFilter.onToggle();
              }}
              className="text-indigo-600 hover:text-indigo-800 font-medium underline underline-offset-2"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default RegistrationToolbar;
