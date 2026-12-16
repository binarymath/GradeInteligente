import React from 'react';
import {
  BookOpen,
  Edit2,
  Trash2,
  Layers,
  Download,
  Settings,
  Users,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { getSafeSubjectColor, getShiftMeta } from '../constants';
import SynchronousConfigService from '../../../services/SynchronousConfigService';

/**
 * Card visual de Matéria.
 */
const SubjectCard = ({
  subject,
  stats = { weeklyLessons: 0, classCount: 0 },
  onEdit,
  onOpenSync,
  onExport,
  onDelete,
}) => {
  const color = getSafeSubjectColor(subject.colorIndex);
  const shifts = subject.shifts || [];
  const syncConfigs = SynchronousConfigService.getSubjectConfigs(subject) || [];
  const activeSyncCount = syncConfigs.filter((c) => c.isActive !== false).length;
  const syncNeedsSetup = Boolean(subject.isSynchronous) && syncConfigs.length === 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all flex flex-col overflow-hidden group">
      {/* Barra superior colorida da matéria */}
      <div className={`h-1.5 w-full ${color.bar}`} />

      <div className="p-4 flex-1 flex flex-col gap-3">
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl ${color.bg} border ${color.border} flex items-center justify-center shrink-0`}
            >
              <BookOpen size={18} className={color.text} />
            </div>
            <div className="min-w-0">
              <h4
                className="font-bold text-slate-800 text-sm sm:text-base truncate"
                title={subject.name}
              >
                {subject.name}
              </h4>
              <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                {subject.isSynchronous ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                    <Layers size={10} />
                    Aula Síncrona
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400">Matéria regular</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Turnos */}
        <div className="flex flex-wrap gap-1.5">
          {shifts.length > 0 ? (
            shifts.map((shiftValue) => {
              const meta = getShiftMeta(shiftValue);
              return (
                <span
                  key={shiftValue}
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}
                >
                  {meta.shortLabel}
                </span>
              );
            })
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-500 border border-slate-200">
              Todos os turnos
            </span>
          )}
        </div>

        {/* Métricas de atribuição */}
        <div className="bg-slate-50 rounded-lg border border-slate-100 px-3 py-2 flex items-center justify-between text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={13} className="text-slate-400" />
            <strong className="text-slate-800">{stats.weeklyLessons}</strong> aula(s)/sem
          </span>
          <span className="h-3.5 w-px bg-slate-200" />
          <span className="inline-flex items-center gap-1.5">
            <Users size={13} className="text-slate-400" />
            <strong className="text-slate-800">{stats.classCount}</strong> turma(s)
          </span>
        </div>

        {/* Status síncrono (quando habilitado) */}
        {subject.isSynchronous && (
          <div
            className={`rounded-lg px-3 py-2 text-xs border flex items-center justify-between gap-2 ${
              syncNeedsSetup
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-blue-50/70 border-blue-200/80 text-blue-800'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
              {syncNeedsSetup ? (
                <>
                  <AlertCircle size={13} className="shrink-0 text-amber-600" />
                  <span className="truncate">Nenhuma regra síncrona configurada</span>
                </>
              ) : (
                <>
                  <Layers size={13} className="shrink-0 text-blue-600" />
                  <span className="truncate">
                    <strong>{activeSyncCount}</strong> regra(s) síncrona(s) ativa(s)
                  </span>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => onOpenSync(subject)}
              className="text-[11px] font-bold underline underline-offset-2 shrink-0 hover:opacity-80"
            >
              Configurar
            </button>
          </div>
        )}
      </div>

      {/* Rodapé de ações */}
      <div className="px-3.5 py-2.5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            onClick={() => onEdit(subject)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-indigo-300 hover:text-indigo-700 hover:bg-indigo-50/50 transition-colors"
          >
            <Edit2 size={13} />
            Editar
          </button>

          <button
            type="button"
            onClick={() => onOpenSync(subject)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              subject.isSynchronous
                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                : 'bg-white text-slate-600 border-slate-200 hover:border-blue-300 hover:text-blue-700 hover:bg-blue-50/50'
            }`}
            title="Configurar horários e turmas síncronas"
          >
            <Settings size={13} />
            Síncrona
          </button>

          <button
            type="button"
            onClick={() => onExport(subject)}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 border border-transparent hover:border-emerald-200 transition-colors"
            title="Exportar relatório de aulas da matéria"
          >
            <Download size={13} />
            <span className="hidden sm:inline">Relatório</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onDelete(subject)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
          title="Excluir matéria"
          aria-label={`Excluir matéria ${subject.name}`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
};

export default SubjectCard;
