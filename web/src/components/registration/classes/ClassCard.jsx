import React from 'react';
import {
  Users,
  Edit2,
  Trash2,
  Copy,
  AlertTriangle,
  Calendar,
} from 'lucide-react';
import { DAYS } from '../../../utils';
import {
  getBreakSlotMeta,
  getClassBreakSlots,
  getClassWeeklySummary,
  getShiftMeta,
} from '../constants';

/**
 * Card visual de Turma com mini-mapa de horários ativos (SEG-SEX) e barra de carga horária.
 */
const ClassCard = ({
  cls,
  timeSlots = [],
  stats = { weeklyLessons: 0, subjectCount: 0 },
  onEdit,
  onDuplicate,
  onDelete,
}) => {
  const shiftMeta = getShiftMeta(cls.shift);
  const ShiftIcon = shiftMeta.Icon;
  const summary = getClassWeeklySummary(cls, timeSlots);
  const breakSlots = getClassBreakSlots(cls, timeSlots);

  const capacity = summary.totalLessonSlots || summary.totalSlots;
  const fillPct = capacity > 0 ? Math.min(100, Math.round((stats.weeklyLessons / capacity) * 100)) : 0;
  const isOverloaded = capacity > 0 && stats.weeklyLessons > capacity;

  return (
    <div
      className={`bg-white rounded-xl border shadow-sm hover:shadow-md transition-all flex flex-col overflow-hidden ${
        !summary.hasActiveSlots
          ? 'border-amber-300 ring-1 ring-amber-100'
          : 'border-slate-200 hover:border-indigo-200'
      }`}
    >
      <div className="p-4 flex-1 flex flex-col gap-3.5">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-600 shrink-0">
              <Users size={18} />
            </div>
            <div className="min-w-0">
              <h4
                className="font-bold text-slate-800 text-sm sm:text-base truncate"
                title={cls.name}
              >
                {cls.name}
              </h4>
              <p className="text-[11px] text-slate-500">
                {stats.subjectCount} matéria(s) atribuída(s)
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${shiftMeta.badgeClass}`}
          >
            <ShiftIcon size={11} />
            {shiftMeta.shortLabel}
          </span>
        </div>

        {/* Mini-mapa semanal de horários ativos */}
        {summary.hasActiveSlots ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-500 inline-flex items-center gap-1">
                <Calendar size={12} className="text-slate-400" />
                Horários ativos por dia
              </span>
              <span className="font-bold text-indigo-700">
                {summary.totalLessonSlots} aula(s)/sem
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {DAYS.map((day, idx) => {
                const count = summary.dayLessonCounts[idx];
                const hasLessons = count > 0;
                return (
                  <div
                    key={day}
                    className={`rounded-lg py-1.5 px-1 text-center border transition-colors ${
                      hasLessons
                        ? 'bg-indigo-50/70 border-indigo-200/80 text-indigo-800'
                        : 'bg-slate-50 border-dashed border-slate-200 text-slate-400'
                    }`}
                    title={`${day}: ${count} horário(s) de aula ativo(s)`}
                  >
                    <div className="text-[9px] font-bold uppercase tracking-wider opacity-75">
                      {day.substring(0, 3)}
                    </div>
                    <div className="text-xs font-extrabold leading-tight mt-0.5">{count}</div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onEdit(cls)}
            className="w-full text-left bg-amber-50 hover:bg-amber-100/70 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 transition-colors"
          >
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-amber-900">Sem horários ativos configurados</p>
              <p className="text-amber-700 mt-0.5">
                Clique aqui para marcar os horários da semana antes de gerar a grade.
              </p>
            </div>
          </button>
        )}

        {/* Horários de intervalos, almoços e demais pausas (quando existir) */}
        {breakSlots.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-[11px] font-semibold text-slate-500">
              Intervalos e pausas
            </span>
            <div className="flex flex-wrap gap-1.5">
              {breakSlots.map((slot) => {
                const meta = getBreakSlotMeta(slot.type);
                const BreakIcon = meta.Icon;
                const timeRange = `${slot.start}–${slot.end}`;
                const shortDays =
                  slot.showDays && Array.isArray(slot.activeDays) && slot.activeDays.length > 0
                    ? slot.activeDays.map((dIdx) => DAYS[dIdx]?.substring(0, 3).toUpperCase()).filter(Boolean).join(', ')
                    : '';
                const fullDays =
                  slot.showDays && Array.isArray(slot.activeDays) && slot.activeDays.length > 0
                    ? ` (${slot.activeDays.map((dIdx) => DAYS[dIdx]).filter(Boolean).join(', ')})`
                    : '';

                return (
                  <span
                    key={slot.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}
                    title={`${meta.label}: ${slot.start} às ${slot.end}${fullDays}`}
                  >
                    <BreakIcon size={11} className="shrink-0" />
                    <span className="font-semibold">{meta.label}</span>
                    <span className="opacity-80">{timeRange}</span>
                    {shortDays && <span className="text-[10px] opacity-75">({shortDays})</span>}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* Progresso de atribuições */}
        {summary.hasActiveSlots && (
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-500">Carga atribuída</span>
              <span
                className={`font-semibold ${
                  isOverloaded
                    ? 'text-red-600'
                    : fillPct === 100
                    ? 'text-indigo-700'
                    : 'text-slate-700'
                }`}
              >
                {stats.weeklyLessons} / {capacity} aulas ({fillPct}%)
              </span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  isOverloaded
                    ? 'bg-red-500'
                    : fillPct === 100
                    ? 'bg-indigo-500'
                    : 'bg-indigo-500'
                }`}
                style={{ width: `${fillPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Rodapé de ações */}
      <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onEdit(cls)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 transition-colors"
          >
            <Edit2 size={13} />
            Editar e Horários
          </button>

          <button
            type="button"
            onClick={() => onDuplicate(cls)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50/50 transition-colors"
            title="Criar novas turmas copiando o turno e os horários desta turma"
          >
            <Copy size={13} />
            <span className="hidden sm:inline">Duplicar</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onDelete(cls)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
          title="Excluir turma"
          aria-label={`Excluir turma ${cls.name}`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};

export default ClassCard;
