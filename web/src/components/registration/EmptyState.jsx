import React from 'react';
import { Plus, RotateCcw } from 'lucide-react';

/**
 * Estado vazio informativo para listas sem itens ou buscas sem resultado.
 */
const EmptyState = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  isFiltered = false,
  onClearFilters,
}) => {
  return (
    <div className="bg-white rounded-xl border-2 border-dashed border-slate-200 px-6 py-12 text-center flex flex-col items-center justify-center">
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
          <Icon size={24} />
        </div>
      )}
      <h4 className="text-base font-bold text-slate-800">{title}</h4>
      <p className="text-sm text-slate-500 max-w-md mt-1">{description}</p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        {isFiltered && onClearFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-sm font-medium transition-colors"
          >
            <RotateCcw size={15} />
            Limpar filtros
          </button>
        ) : null}

        {actionLabel && onAction ? (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors"
          >
            <Plus size={16} />
            {actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
};

export default EmptyState;
