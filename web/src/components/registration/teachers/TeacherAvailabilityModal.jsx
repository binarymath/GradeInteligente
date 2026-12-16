import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  X,
  Check,
  Ban,
  RotateCcw,
  Coffee,
  Utensils,
} from 'lucide-react';
import { DAYS, getAllSlots } from '../../../utils';
import {
  getCompatibleSlotsForEntityShifts,
  getShiftMeta,
  getTeacherAvatar,
} from '../constants';

/**
 * Modal interativo dedicado para gerenciar a disponibilidade (H. Extra Classe) de um Professor.
 * Exibe intervalos/refeições como divisores visuais não-clicáveis e preserva `originalIndex` nas chaves `${day}-${idx}`.
 */
const TeacherAvailabilityModal = ({
  isOpen,
  teacher,
  timeSlots = [],
  onSave,
  onClose,
}) => {
  const [draftUnavailable, setDraftUnavailable] = useState([]);

  useEffect(() => {
    if (isOpen && teacher) {
      setDraftUnavailable([...(teacher.unavailable || [])]);
    }
  }, [isOpen, teacher]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const allSlots = useMemo(() => getAllSlots(timeSlots || []), [timeSlots]);

  const compatibleSlots = useMemo(
    () => (teacher ? getCompatibleSlotsForEntityShifts(allSlots, teacher.shifts || []) : []),
    [allSlots, teacher]
  );

  const compatibleLessonSlots = useMemo(
    () => compatibleSlots.filter((s) => s.type === 'aula'),
    [compatibleSlots]
  );

  const totalVisibleCells = compatibleLessonSlots.length * DAYS.length;
  const blockedVisibleCount = useMemo(() => {
    let count = 0;
    compatibleLessonSlots.forEach((slot) => {
      DAYS.forEach((day) => {
        if (draftUnavailable.includes(`${day}-${slot.originalIndex}`)) {
          count += 1;
        }
      });
    });
    return count;
  }, [compatibleLessonSlots, draftUnavailable]);

  if (!isOpen || !teacher) return null;

  const avatar = getTeacherAvatar(teacher.name);

  const toggleCell = (day, slotOriginalIndex) => {
    const key = `${day}-${slotOriginalIndex}`;
    setDraftUnavailable((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleDayColumn = (day) => {
    const keys = compatibleLessonSlots.map((slot) => `${day}-${slot.originalIndex}`);
    if (keys.length === 0) return;
    const allBlocked = keys.every((k) => draftUnavailable.includes(k));
    if (allBlocked) {
      setDraftUnavailable((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setDraftUnavailable((prev) => {
        const next = new Set(prev);
        keys.forEach((k) => next.add(k));
        return Array.from(next);
      });
    }
  };

  const toggleSlotRow = (slotOriginalIndex) => {
    const keys = DAYS.map((day) => `${day}-${slotOriginalIndex}`);
    const allBlocked = keys.every((k) => draftUnavailable.includes(k));
    if (allBlocked) {
      setDraftUnavailable((prev) => prev.filter((k) => !keys.includes(k)));
    } else {
      setDraftUnavailable((prev) => {
        const next = new Set(prev);
        keys.forEach((k) => next.add(k));
        return Array.from(next);
      });
    }
  };

  const handleClearAll = () => {
    setDraftUnavailable([]);
  };

  const handleSave = () => {
    onSave(teacher.id, draftUnavailable);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="availability-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full border font-extrabold text-sm flex items-center justify-center shrink-0 ${avatar.paletteClass}`}
            >
              {avatar.initials}
            </div>
            <div className="min-w-0">
              <h3
                id="availability-modal-title"
                className="font-bold text-slate-800 text-base truncate"
              >
                Disponibilidade — {teacher.name}
              </h3>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <span className="text-xs text-slate-500">
                  Clique nos horários para marcar <strong>H. Extra Classe</strong> (indisponível)
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors shrink-0"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Barra de legenda + resumo + ação limpar */}
        <div className="px-6 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-600">
              <span className="w-4 h-4 rounded bg-white border border-slate-300 inline-block" />
              Disponível ({Math.max(0, totalVisibleCells - blockedVisibleCount)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
              <span className="w-4 h-4 rounded bg-rose-100 border border-rose-300 inline-flex items-center justify-center">
                <Ban size={10} />
              </span>
              Indisponível ({blockedVisibleCount})
            </span>
          </div>

          <button
            type="button"
            onClick={handleClearAll}
            disabled={draftUnavailable.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 transition-colors"
          >
            <RotateCcw size={13} />
            Liberar todos os horários
          </button>
        </div>

        {/* Grade */}
        <div className="p-5 overflow-y-auto flex-1">
          {compatibleLessonSlots.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-amber-200 bg-amber-50/70 p-8 text-center space-y-1.5">
              <Clock size={24} className="text-amber-500 mx-auto" />
              <p className="text-sm font-bold text-amber-900">
                Nenhum horário de aula compatível com os turnos deste professor
              </p>
              <p className="text-xs text-amber-700 max-w-md mx-auto">
                Verifique os turnos configurados para <strong>{teacher.name}</strong> ou cadastre
                horários em <strong>Configure os Horários</strong>.
              </p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              <div className="overflow-x-auto">
                <div className="min-w-[520px]">
                  {/* Cabeçalho dos dias */}
                  <div className="grid grid-cols-[115px_repeat(5,minmax(0,1fr))] bg-slate-50 border-b border-slate-200">
                    <div className="px-3 py-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center">
                      Horário
                    </div>
                    {DAYS.map((day) => {
                      const dayBlockedCount = compatibleLessonSlots.filter((s) =>
                        draftUnavailable.includes(`${day}-${s.originalIndex}`)
                      ).length;
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDayColumn(day)}
                          className="py-2 px-1 border-l border-slate-200/70 hover:bg-rose-50 hover:text-rose-700 transition-colors flex flex-col items-center justify-center"
                          title={`Bloquear ou liberar todo o dia de ${day}`}
                        >
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                            {day.substring(0, 3)}
                          </span>
                          <span
                            className={`text-[10px] font-semibold ${
                              dayBlockedCount > 0 ? 'text-rose-600' : 'text-slate-400'
                            }`}
                          >
                            {dayBlockedCount > 0 ? `${dayBlockedCount} bloq.` : 'livre'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Linhas */}
                  <div className="divide-y divide-slate-100">
                    {compatibleSlots.map((slot) => {
                      const isBreak = slot.type !== 'aula';

                      if (isBreak) {
                        const breakLabel =
                          slot.type === 'intervalo'
                            ? 'Intervalo'
                            : slot.type === 'almoco'
                            ? 'Almoço'
                            : 'Jantar';
                        const BreakIcon = slot.type === 'intervalo' ? Coffee : Utensils;
                        return (
                          <div
                            key={slot.id || slot.originalIndex}
                            className="bg-amber-50/50 px-3 py-1.5 flex items-center justify-center gap-2 text-[11px] font-semibold text-amber-800/80"
                          >
                            <BreakIcon size={12} className="text-amber-600" />
                            <span>
                              {breakLabel} ({slot.start} – {slot.end})
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={slot.id || slot.originalIndex}
                          className="grid grid-cols-[115px_repeat(5,minmax(0,1fr))] hover:bg-slate-50/60 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSlotRow(slot.originalIndex)}
                            className="px-3 py-2 text-left hover:bg-rose-50 hover:text-rose-700 transition-colors flex flex-col justify-center"
                            title={`Bloquear ou liberar ${slot.start}–${slot.end} em todos os dias`}
                          >
                            <span className="text-xs font-semibold text-slate-700">
                              {slot.start}–{slot.end}
                            </span>
                            {slot.shift && (
                              <span className="text-[10px] text-slate-400 truncate">
                                {getShiftMeta(slot.shift).shortLabel}
                              </span>
                            )}
                          </button>

                          {DAYS.map((day) => {
                            const key = `${day}-${slot.originalIndex}`;
                            const isUnavailable = draftUnavailable.includes(key);
                            return (
                              <div
                                key={day}
                                className="p-1.5 border-l border-slate-100 flex items-center justify-center"
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleCell(day, slot.originalIndex)}
                                  aria-pressed={isUnavailable}
                                  title={`${day} ${slot.start}-${slot.end}: ${
                                    isUnavailable ? 'Indisponível (clique para liberar)' : 'Disponível (clique para bloquear)'
                                  }`}
                                  className={`w-full h-9 rounded-lg border text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
                                    isUnavailable
                                      ? 'bg-rose-100 border-rose-300 text-rose-700 hover:bg-rose-200/80 shadow-sm'
                                      : 'bg-white border-slate-200 text-slate-400 hover:border-indigo-300 hover:bg-indigo-50/40 hover:text-indigo-600'
                                  }`}
                                >
                                  {isUnavailable ? (
                                    <>
                                      <Ban size={13} />
                                      <span className="text-[11px]">Indisp.</span>
                                    </>
                                  ) : (
                                    <span className="text-[10px] opacity-0 hover:opacity-100">
                                      Livre
                                    </span>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 mt-3">
            Dica: clique no nome do dia no cabeçalho para bloquear/liberar o dia inteiro, ou no
            horário à esquerda para alternar a semana toda.
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Check size={16} />
            Salvar Disponibilidade
          </button>
        </div>
      </div>
    </div>
  );
};

export default TeacherAvailabilityModal;
