import React, { useEffect, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

/**
 * Modal de confirmação de exclusão com diagnóstico de impacto em atribuições e grade.
 */
const ConfirmDeleteModal = ({
  isOpen,
  entityLabel,
  itemName,
  linkedActivitiesCount = 0,
  linkedScheduleCount = 0,
  onConfirm,
  onClose,
}) => {
  const [removeLinked, setRemoveLinked] = useState(true);

  useEffect(() => {
    if (isOpen) {
      setRemoveLinked(true);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasLinks = linkedActivitiesCount > 0 || linkedScheduleCount > 0;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-red-700">
            <div className="w-8 h-8 rounded-full bg-red-100 flex items-center justify-center">
              <AlertTriangle size={18} />
            </div>
            <h3 id="confirm-delete-title" className="font-bold text-base">
              Excluir {entityLabel}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-red-400 hover:text-red-600 p-1 rounded-lg transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700 leading-relaxed">
            Tem certeza que deseja excluir{' '}
            <strong className="text-slate-900">&ldquo;{itemName}&rdquo;</strong>? Esta ação não
            pode ser desfeita.
          </p>

          {hasLinks && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-amber-900">
                Vínculos encontrados no projeto:
              </p>
              <ul className="text-xs text-amber-800 space-y-1 list-disc list-inside">
                {linkedActivitiesCount > 0 && (
                  <li>
                    <strong>{linkedActivitiesCount}</strong> atribuição(ões) cadastrada(s)
                  </li>
                )}
                {linkedScheduleCount > 0 && (
                  <li>
                    <strong>{linkedScheduleCount}</strong> aula(s) alocada(s) na grade atual
                  </li>
                )}
              </ul>

              <label className="flex items-start gap-2 pt-2 border-t border-amber-200/80 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeLinked}
                  onChange={(e) => setRemoveLinked(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs text-amber-900 leading-snug">
                  Remover também as atribuições e aulas da grade vinculadas a este cadastro (recomendado para evitar dados órfãos).
                </span>
              </label>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => onConfirm({ removeLinked: hasLinks ? removeLinked : false })}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-red-600 hover:bg-red-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Trash2 size={15} />
            Confirmar Exclusão
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDeleteModal;
