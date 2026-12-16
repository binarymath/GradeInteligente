import React from 'react';
import {
  Clock,
  Edit2,
  Trash2,
  CheckCircle2,
  Ban,
  BookOpen,
  Users,
} from 'lucide-react';
import {
  getShiftMeta,
  getTeacherAvatar,
  getTeacherUnavailableSummary,
} from '../constants';

/**
 * Card compacto e escaneável de Professor.
 * A matriz completa de disponibilidade abre sob demanda no TeacherAvailabilityModal.
 */
const TeacherCard = ({
  teacher,
  stats = { weeklyLessons: 0, classCount: 0 },
  onOpenAvailability,
  onEdit,
  onDelete,
}) => {
  const avatar = getTeacherAvatar(teacher.name);
  const shifts = teacher.shifts || [];
  const unavailableSummary = getTeacherUnavailableSummary(teacher);

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all flex flex-col overflow-hidden">
      <div className="p-4 flex-1 flex flex-col gap-3.5">
        {/* Cabeçalho com avatar e nome */}
        <div className="flex items-start gap-3">
          <div
            className={`w-11 h-11 rounded-full border font-extrabold text-sm flex items-center justify-center shrink-0 ${avatar.paletteClass}`}
          >
            {avatar.initials}
          </div>
          <div className="min-w-0 flex-1">
            <h4
              className="font-bold text-slate-800 text-sm sm:text-base truncate"
              title={teacher.name}
            >
              {teacher.name}
            </h4>
            <div className="flex flex-wrap gap-1 mt-1">
              {shifts.length > 0 ? (
                shifts.map((shiftValue) => {
                  const meta = getShiftMeta(shiftValue);
                  return (
                    <span
                      key={shiftValue}
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border ${meta.badgeClass}`}
                    >
                      {meta.shortLabel}
                    </span>
                  );
                })
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
                  Todos os turnos
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Resumo de Disponibilidade / H. Extra Classe */}
        {unavailableSummary.totalBlocked === 0 ? (
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3 py-2.5 flex items-center gap-2 text-xs text-emerald-800">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span className="font-medium">Disponível em todos os horários</span>
          </div>
        ) : (
          <div className="rounded-xl bg-rose-50/70 border border-rose-200/80 px-3 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-rose-800">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Ban size={14} className="text-rose-600 shrink-0" />
                {unavailableSummary.totalBlocked} bloqueio(s) (H. Extra)
              </span>
            </div>
            <div className="flex flex-wrap gap-1">
              {unavailableSummary.blockedDays.map((d) => (
                <span
                  key={d.day}
                  className="px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700 text-[10px] font-bold"
                  title={`${d.day}: ${d.count} horário(s) indisponível(is)`}
                >
                  {d.short} {d.count}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Resumo de Atribuições */}
        <div className="bg-slate-50 rounded-lg border border-slate-100 px-3 py-2 flex items-center justify-between text-xs text-slate-600 mt-auto">
          <span className="inline-flex items-center gap-1.5">
            <BookOpen size={13} className="text-slate-400" />
            <strong className="text-slate-800">{stats.weeklyLessons}</strong> aula(s)/sem
          </span>
          <span className="h-3.5 w-px bg-slate-200" />
          <span className="inline-flex items-center gap-1.5">
            <Users size={13} className="text-slate-400" />
            <strong className="text-slate-800">{stats.classCount}</strong> turma(s)
          </span>
        </div>
      </div>

      {/* Rodapé de ações */}
      <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenAvailability(teacher)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 transition-colors"
          >
            <Clock size={13} />
            Disponibilidade
          </button>

          <button
            type="button"
            onClick={() => onEdit(teacher)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-colors"
          >
            <Edit2 size={13} />
            Editar
          </button>
        </div>

        <button
          type="button"
          onClick={() => onDelete(teacher)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
          title="Excluir professor"
          aria-label={`Excluir professor ${teacher.name}`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};

export default TeacherCard;
