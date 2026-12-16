import React, { useEffect, useState } from 'react';
import { Users, Plus, X, Save, AlertCircle, Copy, Layers } from 'lucide-react';
import { DAYS } from '../../../utils';
import { getCompatibleSlotsForClassShift } from '../constants';
import ShiftSelector from '../ShiftSelector';
import ClassScheduleMatrix from './ClassScheduleMatrix';

/**
 * Normaliza horários ativos de uma turma (migra legado activeSlots -> activeSlotsByDay).
 */
const extractSlotsByDay = (cls) => {
  if (!cls) return {};
  if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
    const clone = {};
    Object.entries(cls.activeSlotsByDay).forEach(([k, arr]) => {
      if (Array.isArray(arr) && arr.length > 0) {
        clone[k] = [...arr];
      }
    });
    return clone;
  }
  if (Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0) {
    const byDay = {};
    DAYS.forEach((_, idx) => {
      byDay[idx] = [...cls.activeSlots];
    });
    return byDay;
  }
  return {};
};

/**
 * Modal unificado para Criar (única ou em lote), Duplicar e Editar Turmas.
 */
const ClassModal = ({
  isOpen,
  editingClass,
  duplicatingClass,
  timeSlots = [],
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingClass);
  const isDuplicating = !isEditing && Boolean(duplicatingClass);

  const [bulkMode, setBulkMode] = useState(false);
  const [singleName, setSingleName] = useState('');
  const [batchNames, setBatchNames] = useState(['', '']);
  const [shift, setShift] = useState('Manhã');
  const [activeSlotsByDay, setActiveSlotsByDay] = useState({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    if (editingClass) {
      setBulkMode(false);
      setSingleName(editingClass.name || '');
      setBatchNames(['']);
      setShift(editingClass.shift || 'Manhã');
      setActiveSlotsByDay(extractSlotsByDay(editingClass));
    } else if (duplicatingClass) {
      setBulkMode(false);
      setSingleName(`${duplicatingClass.name} (Cópia)`);
      setBatchNames(['', '']);
      setShift(duplicatingClass.shift || 'Manhã');
      setActiveSlotsByDay(extractSlotsByDay(duplicatingClass));
    } else {
      setBulkMode(false);
      setSingleName('');
      setBatchNames(['', '']);
      setShift('Manhã');
      // Pré-seleciona automaticamente as aulas do turno Manhã ao criar nova turma para fluxo mais fluido
      const defaultLessonIds = getCompatibleSlotsForClassShift(timeSlots, 'Manhã')
        .filter((s) => s.type === 'aula')
        .map((s) => s.id);
      if (defaultLessonIds.length > 0) {
        const prefilled = {};
        DAYS.forEach((_, idx) => {
          prefilled[idx] = [...defaultLessonIds];
        });
        setActiveSlotsByDay(prefilled);
      } else {
        setActiveSlotsByDay({});
      }
    }
    setError('');
  }, [isOpen, editingClass, duplicatingClass, timeSlots]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleShiftChange = (newShift) => {
    setShift(newShift);
    setError('');

    // Mantém apenas slots compatíveis com o novo turno; se ficar vazio ao criar, pré-marca as aulas do novo turno
    const validSlotIds = new Set(
      getCompatibleSlotsForClassShift(timeSlots, newShift).map((s) => s.id)
    );
    const cleaned = {};
    let count = 0;
    Object.entries(activeSlotsByDay).forEach(([dayIdx, ids]) => {
      const kept = (ids || []).filter((id) => validSlotIds.has(id));
      if (kept.length > 0) {
        cleaned[dayIdx] = kept;
        count += kept.length;
      }
    });

    if (count === 0 && !isEditing) {
      const lessonIds = getCompatibleSlotsForClassShift(timeSlots, newShift)
        .filter((s) => s.type === 'aula')
        .map((s) => s.id);
      if (lessonIds.length > 0) {
        DAYS.forEach((_, idx) => {
          cleaned[idx] = [...lessonIds];
        });
      }
    }

    setActiveSlotsByDay(cleaned);
  };

  const handleSubmit = () => {
    const namesToSave = isEditing || !bulkMode
      ? [singleName.trim()].filter(Boolean)
      : batchNames.map((n) => n.trim()).filter(Boolean);

    if (namesToSave.length === 0) {
      setError('Informe o nome de pelo menos uma turma.');
      return;
    }

    const hasActiveSlots =
      Object.keys(activeSlotsByDay).length > 0 &&
      Object.values(activeSlotsByDay).some((arr) => Array.isArray(arr) && arr.length > 0);

    if (!hasActiveSlots) {
      setError(
        'Selecione pelo menos um horário ativo na grade semanal antes de salvar a turma.'
      );
      return;
    }

    onSave({
      isEditing,
      editingId: editingClass?.id || null,
      names: namesToSave,
      shift,
      activeSlotsByDay,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              {isDuplicating ? <Copy size={18} /> : <Users size={18} />}
            </div>
            <div>
              <h3 id="class-modal-title" className="font-bold text-slate-800 text-base">
                {isEditing
                  ? `Editar Turma — ${editingClass.name}`
                  : isDuplicating
                  ? `Duplicar Turma (${duplicatingClass.name})`
                  : 'Nova Turma'}
              </h3>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? 'Ajuste nome, turno e horários ativos da semana'
                  : 'Defina o turno e os horários ativos para uma ou várias turmas'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-medium flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isDuplicating && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-2.5 rounded-xl text-xs flex items-center gap-2">
              <Copy size={14} className="shrink-0 text-blue-600" />
              <span>
                Os horários de <strong>{duplicatingClass.name}</strong> foram copiados. Informe o(s)
                nome(s) da(s) nova(s) turma(s) abaixo.
              </span>
            </div>
          )}

          {/* Passo 1: Identificação */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                1. Identificação da Turma
              </label>

              {!isEditing && (
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setBulkMode(false)}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                      !bulkMode
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    Turma única
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBulkMode(true);
                      if (singleName.trim() && batchNames.every((n) => !n.trim())) {
                        setBatchNames([singleName.trim(), '']);
                      }
                    }}
                    className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors inline-flex items-center gap-1 ${
                      bulkMode
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    <Layers size={12} />
                    Várias turmas
                  </button>
                </div>
              )}
            </div>

            {isEditing || !bulkMode ? (
              <input
                type="text"
                autoFocus
                placeholder="Ex: 6º Ano A, 1ª Série EM..."
                value={singleName}
                onChange={(e) => {
                  setSingleName(e.target.value);
                  if (error) setError('');
                }}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {batchNames.map((name, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        autoFocus={idx === 0}
                        placeholder={`Turma ${idx + 1} (Ex: 6º Ano ${String.fromCharCode(65 + idx)})`}
                        value={name}
                        onChange={(e) => {
                          const updated = [...batchNames];
                          updated[idx] = e.target.value;
                          setBatchNames(updated);
                          if (error) setError('');
                        }}
                        className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                      />
                      {batchNames.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setBatchNames(batchNames.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Remover linha"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setBatchNames([...batchNames, ''])}
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
                  >
                    <Plus size={14} /> Adicionar mais uma turma
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Todas receberão o mesmo turno e horários abaixo
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Passo 2: Turno */}
          <ShiftSelector
            mode="single"
            value={shift}
            onChange={handleShiftChange}
            label="2. Turno da Turma"
            accentColor="indigo"
          />

          {/* Passo 3: Matriz de Horários */}
          <div className="pt-2 border-t border-slate-200">
            <ClassScheduleMatrix
              timeSlots={timeSlots}
              selectedShift={shift}
              activeSlotsByDay={activeSlotsByDay}
              setActiveSlotsByDay={(updater) => {
                setActiveSlotsByDay(updater);
                if (error) setError('');
              }}
            />
          </div>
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
            onClick={handleSubmit}
            className="px-5 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-2 transition-colors"
          >
            <Save size={16} />
            {isEditing
              ? 'Salvar Alterações'
              : bulkMode
              ? 'Criar Turmas'
              : 'Criar Turma'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ClassModal;
