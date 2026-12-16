import React, { useMemo } from 'react';
import { Calendar, Coffee, Utensils, Check, CheckSquare, RotateCcw, Plus } from 'lucide-react';
import { DAYS } from '../../../utils';
import { getCompatibleSlotsForClassShift } from '../constants';

/**
 * Matriz semanal interativa de horários ativos para uma turma.
 * Evolução do ClassForm com atalhos de produtividade por dia, por linha e "todas as aulas".
 */
const ClassScheduleMatrix = ({
  timeSlots = [],
  selectedShift,
  activeSlotsByDay = {},
  setActiveSlotsByDay,
}) => {
  const filteredSlots = useMemo(
    () => getCompatibleSlotsForClassShift(timeSlots, selectedShift),
    [timeSlots, selectedShift]
  );

  const lessonSlotIds = useMemo(
    () => filteredSlots.filter((s) => s.type === 'aula').map((s) => s.id),
    [filteredSlots]
  );

  const totalSelectedCount = useMemo(() => {
    return DAYS.reduce((sum, _, dayIdx) => {
      const ids = activeSlotsByDay[dayIdx] || [];
      return sum + ids.length;
    }, 0);
  }, [activeSlotsByDay]);

  const toggleSlotForDay = (slotId, dayIdx) => {
    setActiveSlotsByDay((prev) => {
      const next = { ...prev };
      const daySlots = next[dayIdx] || [];
      if (daySlots.includes(slotId)) {
        next[dayIdx] = daySlots.filter((id) => id !== slotId);
        if (next[dayIdx].length === 0) delete next[dayIdx];
      } else {
        next[dayIdx] = [...daySlots, slotId];
      }
      return next;
    });
  };

  const toggleSlotForAllDays = (slotId) => {
    const allHave = DAYS.every((_, dayIdx) => (activeSlotsByDay[dayIdx] || []).includes(slotId));
    setActiveSlotsByDay((prev) => {
      const next = { ...prev };
      DAYS.forEach((_, dayIdx) => {
        const daySlots = next[dayIdx] || [];
        if (allHave) {
          next[dayIdx] = daySlots.filter((id) => id !== slotId);
          if (next[dayIdx].length === 0) delete next[dayIdx];
        } else if (!daySlots.includes(slotId)) {
          next[dayIdx] = [...daySlots, slotId];
        }
      });
      return next;
    });
  };

  const toggleAllLessonsForDay = (dayIdx) => {
    if (lessonSlotIds.length === 0) return;
    const current = activeSlotsByDay[dayIdx] || [];
    const allLessonsSelected = lessonSlotIds.every((id) => current.includes(id));

    setActiveSlotsByDay((prev) => {
      const next = { ...prev };
      if (allLessonsSelected) {
        const remaining = current.filter((id) => !lessonSlotIds.includes(id));
        if (remaining.length === 0) {
          delete next[dayIdx];
        } else {
          next[dayIdx] = remaining;
        }
      } else {
        const merged = new Set([...current, ...lessonSlotIds]);
        next[dayIdx] = Array.from(merged);
      }
      return next;
    });
  };

  const selectAllLessons = () => {
    if (lessonSlotIds.length === 0) return;
    const next = {};
    DAYS.forEach((_, dayIdx) => {
      next[dayIdx] = [...lessonSlotIds];
    });
    setActiveSlotsByDay(next);
  };

  const clearAll = () => {
    setActiveSlotsByDay({});
  };

  if (filteredSlots.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-amber-200 bg-amber-50/70 p-6 text-center space-y-1.5">
        <p className="text-sm font-bold text-amber-900">
          Nenhum horário cadastrado para o turno &ldquo;{selectedShift}&rdquo;
        </p>
        <p className="text-xs text-amber-700">
          Vá em <strong>Configure os Horários</strong> no menu lateral para criar os horários deste
          turno.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Barra de ações rápidas */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide">
          <Calendar size={14} className="text-indigo-600" />
          <span>Horários Ativos na Semana</span>
          <span className="ml-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold normal-case">
            {totalSelectedCount} selecionado(s)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={selectAllLessons}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors"
          >
            <CheckSquare size={13} />
            Marcar todas as aulas
          </button>
          <button
            type="button"
            onClick={clearAll}
            disabled={totalSelectedCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 disabled:opacity-40 transition-colors"
          >
            <RotateCcw size={13} />
            Limpar
          </button>
        </div>
      </div>

      {/* Tabela interativa */}
      <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
        <div className="max-h-[340px] overflow-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="bg-slate-50 text-slate-600 sticky top-0 z-10 shadow-sm">
              <tr>
                <th className="px-3 py-2.5 font-bold border-b border-slate-200">Horário</th>
                {DAYS.map((day, dayIdx) => {
                  const dayCount = (activeSlotsByDay[dayIdx] || []).length;
                  return (
                    <th
                      key={day}
                      className="px-1.5 py-2 border-b border-l border-slate-200/80 text-center"
                    >
                      <button
                        type="button"
                        onClick={() => toggleAllLessonsForDay(dayIdx)}
                        className="w-full py-1 px-1.5 rounded-md hover:bg-indigo-50 hover:text-indigo-700 transition-colors flex flex-col items-center"
                        title={`Marcar/desmarcar todas as aulas de ${day}`}
                      >
                        <span className="font-bold uppercase text-[10px] tracking-wider">
                          {day.substring(0, 3)}
                        </span>
                        <span className="text-[10px] font-semibold text-indigo-600">
                          {dayCount}
                        </span>
                      </button>
                    </th>
                  );
                })}
                <th
                  className="px-2 py-2.5 font-bold text-center border-b border-l border-slate-200/80 text-[10px] uppercase tracking-wider"
                  title="Ativar ou desativar o horário em todos os dias"
                >
                  Todos
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSlots.map((slot, index) => {
                const isBreak = slot.type !== 'aula';
                const allDaysHaveSlot = DAYS.every((_, dayIdx) =>
                  (activeSlotsByDay[dayIdx] || []).includes(slot.id)
                );

                return (
                  <tr
                    key={slot.id}
                    className={`transition-colors ${
                      isBreak
                        ? 'bg-amber-50/40 hover:bg-amber-50/70'
                        : index % 2 === 0
                        ? 'bg-white hover:bg-slate-50/80'
                        : 'bg-slate-50/30 hover:bg-slate-50'
                    }`}
                  >
                    <td className="px-3 py-2 font-medium text-slate-700 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className={isBreak ? 'text-slate-500' : 'text-slate-800 font-semibold'}>
                          {slot.start} – {slot.end}
                        </span>
                        {slot.type === 'intervalo' && (
                          <span className="text-[10px] text-orange-700 bg-orange-100/80 px-1.5 py-0.5 rounded inline-flex items-center gap-1 w-fit mt-0.5 font-medium">
                            <Coffee size={9} /> Intervalo
                          </span>
                        )}
                        {slot.type === 'almoco' && (
                          <span className="text-[10px] text-red-700 bg-red-100/80 px-1.5 py-0.5 rounded inline-flex items-center gap-1 w-fit mt-0.5 font-medium">
                            <Utensils size={9} /> Almoço
                          </span>
                        )}
                        {slot.type === 'jantar' && (
                          <span className="text-[10px] text-indigo-700 bg-indigo-100/80 px-1.5 py-0.5 rounded inline-flex items-center gap-1 w-fit mt-0.5 font-medium">
                            <Utensils size={9} /> Jantar
                          </span>
                        )}
                      </div>
                    </td>

                    {DAYS.map((day, dayIdx) => {
                      const isSelected = (activeSlotsByDay[dayIdx] || []).includes(slot.id);
                      return (
                        <td
                          key={day}
                          className="p-1.5 border-l border-slate-100 text-center"
                        >
                          <button
                            type="button"
                            onClick={() => toggleSlotForDay(slot.id, dayIdx)}
                            aria-pressed={isSelected}
                            aria-label={`${day} ${slot.start}-${slot.end}`}
                            className={`w-full h-8 rounded-lg border transition-all flex items-center justify-center ${
                              isSelected
                                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                                : 'bg-white border-slate-200 text-transparent hover:border-indigo-300 hover:bg-indigo-50/50'
                            }`}
                          >
                            {isSelected && <Check size={14} className="stroke-[2.5]" />}
                          </button>
                        </td>
                      );
                    })}

                    <td className="px-2 py-1.5 border-l border-slate-100 text-center">
                      <button
                        type="button"
                        onClick={() => toggleSlotForAllDays(slot.id)}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors mx-auto border ${
                          allDaysHaveSlot
                            ? 'bg-emerald-100 text-emerald-700 border-emerald-200 hover:bg-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                        }`}
                        title={
                          allDaysHaveSlot
                            ? 'Desativar em todos os dias'
                            : 'Ativar em todos os dias'
                        }
                      >
                        {allDaysHaveSlot ? <Check size={14} /> : <Plus size={14} />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Dica: clique em <strong>SEG</strong>–<strong>SEX</strong> no cabeçalho para alternar o dia
        inteiro, ou use a coluna <strong>Todos</strong> para marcar a linha toda.
      </p>
    </div>
  );
};

export default ClassScheduleMatrix;
