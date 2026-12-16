import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Clock,
  Users,
  Calendar,
  Layers,
  AlertCircle,
  Search,
} from 'lucide-react';
import { DAYS, getAllSlots, uid } from '../../../utils';
import SynchronousConfigService from '../../../services/SynchronousConfigService';
import { getSafeSubjectColor, getShiftMeta } from '../constants';

/**
 * Grade de seleção de horários para aulas síncronas (corrigida para 5 dias úteis).
 */
const SyncTimeGridSelector = ({ selectedSlots, onChange, lessonSlots }) => {
  const toggleSlot = (day, originalIndex) => {
    const key = `${day}-${originalIndex}`;
    const updated = selectedSlots.includes(key)
      ? selectedSlots.filter((k) => k !== key)
      : [...selectedSlots, key];
    onChange(updated);
  };

  const toggleDayColumn = (day) => {
    const keys = lessonSlots.map((s) => `${day}-${s.originalIndex}`);
    const allSelected = keys.length > 0 && keys.every((k) => selectedSlots.includes(k));
    if (allSelected) {
      onChange(selectedSlots.filter((k) => !keys.includes(k)));
    } else {
      const next = new Set(selectedSlots);
      keys.forEach((k) => next.add(k));
      onChange(Array.from(next));
    }
  };

  const toggleSlotRow = (originalIndex) => {
    const keys = DAYS.map((day) => `${day}-${originalIndex}`);
    const allSelected = keys.every((k) => selectedSlots.includes(k));
    if (allSelected) {
      onChange(selectedSlots.filter((k) => !keys.includes(k)));
    } else {
      const next = new Set(selectedSlots);
      keys.forEach((k) => next.add(k));
      onChange(Array.from(next));
    }
  };

  if (lessonSlots.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
        Nenhum horário do tipo &ldquo;Aula&rdquo; configurado. Acesse{' '}
        <strong>Configure os Horários</strong> primeiro.
      </div>
    );
  }

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden text-xs bg-white">
      <div className="grid grid-cols-[105px_repeat(5,minmax(0,1fr))] bg-slate-50 border-b border-slate-200">
        <div className="p-2.5 font-bold text-slate-500 text-center">Horário</div>
        {DAYS.map((day) => (
          <button
            key={day}
            type="button"
            onClick={() => toggleDayColumn(day)}
            className="p-2.5 font-bold text-center uppercase tracking-wider text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors border-l border-slate-200/70"
            title={`Alternar todos os horários de ${day}`}
          >
            {day.substring(0, 3)}
          </button>
        ))}
      </div>

      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
        {lessonSlots.map((slot, idx) => (
          <div
            key={slot.id || slot.originalIndex}
            className={`grid grid-cols-[105px_repeat(5,minmax(0,1fr))] ${
              idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'
            }`}
          >
            <button
              type="button"
              onClick={() => toggleSlotRow(slot.originalIndex)}
              className="px-2 py-2 border-r border-slate-100 text-[11px] font-medium text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 transition-colors flex flex-col items-center justify-center"
              title="Alternar este horário em todos os dias"
            >
              <span>
                {slot.start}–{slot.end}
              </span>
              {slot.shift && (
                <span className="text-[9px] text-slate-400 truncate max-w-full">
                  {getShiftMeta(slot.shift).shortLabel}
                </span>
              )}
            </button>

            {DAYS.map((day) => {
              const key = `${day}-${slot.originalIndex}`;
              const isSelected = selectedSlots.includes(key);
              return (
                <div
                  key={day}
                  className="p-1.5 border-l border-slate-100 flex items-center justify-center"
                >
                  <button
                    type="button"
                    onClick={() => toggleSlot(day, slot.originalIndex)}
                    className={`w-full h-7 rounded-md transition-all flex items-center justify-center font-bold ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'bg-slate-50 hover:bg-indigo-100 text-transparent border border-slate-200/80'
                    }`}
                    title={`${day} ${slot.start}-${slot.end}`}
                  >
                    {isSelected && <Check size={13} />}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

/**
 * Modal amplo e dedicado para gerenciar regras síncronas de uma Matéria.
 */
const SubjectSyncModal = ({ isOpen, subject, data, onUpdate, onClose }) => {
  const [editingConfig, setEditingConfig] = useState(null);
  const [classSearch, setClassSearch] = useState('');
  const [validationErrors, setValidationErrors] = useState([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setEditingConfig(null);
      setClassSearch('');
      setValidationErrors([]);
      setConfirmDeleteId(null);
    }
  }, [isOpen, subject?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (editingConfig) {
          setEditingConfig(null);
          setValidationErrors([]);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, editingConfig, onClose]);

  const configs = useMemo(
    () => (subject ? SynchronousConfigService.getSubjectConfigs(subject) || [] : []),
    [subject]
  );

  const lessonSlots = useMemo(
    () => getAllSlots(data.timeSlots || []).filter((s) => s.type === 'aula'),
    [data.timeSlots]
  );

  const filteredClasses = useMemo(() => {
    const term = classSearch.trim().toLowerCase();
    return (data.classes || []).filter(
      (c) => !term || c.name.toLowerCase().includes(term) || (c.shift || '').toLowerCase().includes(term)
    );
  }, [data.classes, classSearch]);

  if (!isOpen || !subject) return null;

  const color = getSafeSubjectColor(subject.colorIndex);

  const handleAddNew = () => {
    setValidationErrors([]);
    setEditingConfig({
      id: uid(),
      name: `Regra Síncrona ${configs.length + 1}`,
      days: [],
      timeSlots: [],
      classes: [],
      isActive: true,
    });
  };

  const handleEdit = (config) => {
    setValidationErrors([]);
    setEditingConfig({ ...config });
  };

  const handleConfirmDelete = (configId) => {
    const updatedConfigs = configs.filter((c) => c.id !== configId);
    onUpdate(subject.id, updatedConfigs);
    setConfirmDeleteId(null);
  };

  const handleSave = () => {
    if (!editingConfig) return;

    const derivedDays = new Set();
    editingConfig.timeSlots.forEach((key) => {
      const [day] = key.split('-');
      if (day) derivedDays.add(day);
    });

    const finalConfig = {
      ...editingConfig,
      days: Array.from(derivedDays),
    };

    const validation = SynchronousConfigService.validateConfig(finalConfig, data);
    if (!validation.isValid) {
      setValidationErrors(validation.errors);
      return;
    }

    const exists = configs.some((c) => c.id === finalConfig.id);
    const updatedConfigs = exists
      ? configs.map((c) => (c.id === finalConfig.id ? finalConfig : c))
      : [...configs, finalConfig];

    onUpdate(subject.id, updatedConfigs);
    setEditingConfig(null);
    setValidationErrors([]);
  };

  const toggleClass = (classId) => {
    if (!editingConfig) return;
    const exists = editingConfig.classes.includes(classId);
    setEditingConfig({
      ...editingConfig,
      classes: exists
        ? editingConfig.classes.filter((id) => id !== classId)
        : [...editingConfig.classes, classId],
    });
  };

  const selectAllFilteredClasses = () => {
    if (!editingConfig) return;
    const merged = new Set([...editingConfig.classes, ...filteredClasses.map((c) => c.id)]);
    setEditingConfig({ ...editingConfig, classes: Array.from(merged) });
  };

  const clearSelectedClasses = () => {
    if (!editingConfig) return;
    setEditingConfig({ ...editingConfig, classes: [] });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sync-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl ${color.bg} border ${color.border} flex items-center justify-center shrink-0`}
            >
              <Layers size={18} className={color.text} />
            </div>
            <div className="min-w-0">
              <h3 id="sync-modal-title" className="font-bold text-slate-800 text-base truncate">
                Aulas Síncronas — {subject.name}
              </h3>
              <p className="text-xs text-slate-500">
                Agrupe turmas que devem ter esta matéria no mesmo dia e horário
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
        <div className="p-6 overflow-y-auto space-y-4">
          {editingConfig ? (
            <div className="space-y-5">
              {validationErrors.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-xs text-red-700 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle size={14} /> Corrija os itens abaixo para salvar:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5">
                    {validationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                  Nome da Regra
                </label>
                <input
                  type="text"
                  value={editingConfig.name}
                  onChange={(e) => setEditingConfig({ ...editingConfig, name: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  placeholder="Ex: Turmas do 6º Ano - Manhã"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    1. Selecione os Horários ({editingConfig.timeSlots.length} selecionado(s))
                  </label>
                  {editingConfig.timeSlots.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEditingConfig({ ...editingConfig, timeSlots: [] })}
                      className="text-xs text-slate-500 hover:text-red-600 font-medium"
                    >
                      Limpar horários
                    </button>
                  )}
                </div>
                <SyncTimeGridSelector
                  selectedSlots={editingConfig.timeSlots}
                  onChange={(slots) => setEditingConfig({ ...editingConfig, timeSlots: slots })}
                  lessonSlots={lessonSlots}
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Dica: clique no nome do dia ou no horário para alternar toda a coluna/linha.
                </p>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                    2. Turmas Participantes ({editingConfig.classes.length} selecionada(s))
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectAllFilteredClasses}
                      className="text-indigo-600 hover:text-indigo-800 font-semibold"
                    >
                      Selecionar visíveis
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={clearSelectedClasses}
                      className="text-slate-500 hover:text-slate-700 font-medium"
                    >
                      Limpar
                    </button>
                  </div>
                </div>

                <div className="relative mb-2.5">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    placeholder="Filtrar turmas por nome ou turno..."
                    value={classSearch}
                    onChange={(e) => setClassSearch(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none"
                  />
                </div>

                {filteredClasses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-lg">
                    Nenhuma turma encontrada.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-1">
                    {filteredClasses.map((cls) => {
                      const isSelected = editingConfig.classes.includes(cls.id);
                      return (
                        <button
                          key={cls.id}
                          type="button"
                          onClick={() => toggleClass(cls.id)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all inline-flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                          }`}
                        >
                          <span>{cls.name}</span>
                          <span
                            className={`text-[10px] ${
                              isSelected ? 'text-indigo-200' : 'text-slate-400'
                            }`}
                          >
                            {getShiftMeta(cls.shift).shortLabel}
                          </span>
                          {isSelected && <Check size={12} />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {configs.length === 0 ? (
                <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/60">
                  <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
                    <Layers size={22} />
                  </div>
                  <h4 className="font-bold text-slate-700 text-sm">
                    Nenhuma regra síncrona criada ainda
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                    Crie uma regra para definir em quais horários e turmas a matéria{' '}
                    <strong>{subject.name}</strong> acontecerá ao mesmo tempo.
                  </p>
                  <button
                    type="button"
                    onClick={handleAddNew}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors"
                  >
                    <Plus size={16} />
                    Criar Primeira Regra
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 gap-3">
                    {configs.map((config) => {
                      const classNames = (config.classes || [])
                        .map((id) => data.classes.find((c) => c.id === id)?.name)
                        .filter(Boolean);
                      const isConfirming = confirmDeleteId === config.id;

                      return (
                        <div
                          key={config.id}
                          className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm hover:border-indigo-200 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1.5 min-w-0">
                            <h5 className="font-bold text-slate-800 text-sm">{config.name}</h5>
                            <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1">
                                <Users size={13} className="text-indigo-500" />
                                <strong>{config.classes.length}</strong> turma(s)
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Clock size={13} className="text-indigo-500" />
                                <strong>{config.timeSlots.length}</strong> horário(s)
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar size={13} className="text-indigo-500" />
                                {(config.days || []).join(', ') || 'Sem dias'}
                              </span>
                            </div>
                            {classNames.length > 0 && (
                              <div className="flex flex-wrap gap-1 pt-1">
                                {classNames.slice(0, 6).map((cName) => (
                                  <span
                                    key={cName}
                                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium"
                                  >
                                    {cName}
                                  </span>
                                ))}
                                {classNames.length > 6 && (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px]">
                                    +{classNames.length - 6}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {isConfirming ? (
                              <div className="flex items-center gap-1.5 bg-red-50 border border-red-200 px-2.5 py-1.5 rounded-lg">
                                <span className="text-xs font-medium text-red-700">Remover?</span>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmDelete(config.id)}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                                >
                                  Sim
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded bg-white text-slate-600 text-xs font-medium border border-slate-200 hover:bg-slate-50"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEdit(config)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 inline-flex items-center gap-1 transition-colors"
                                >
                                  <Edit2 size={13} /> Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(config.id)}
                                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                                  title="Remover regra"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddNew}
                    className="w-full py-2.5 border-2 border-dashed border-indigo-200 text-indigo-600 rounded-xl hover:bg-indigo-50/70 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Plus size={15} /> Adicionar Nova Regra Síncrona
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          {editingConfig ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingConfig(null);
                  setValidationErrors([]);
                }}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
              >
                <Check size={16} /> Salvar Regra
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-slate-800 hover:bg-slate-900 text-white transition-colors"
            >
              Concluir
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default SubjectSyncModal;
