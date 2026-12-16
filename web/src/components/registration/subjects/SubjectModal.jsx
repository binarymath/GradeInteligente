import React, { useEffect, useState } from 'react';
import { BookOpen, Check, Layers, Palette, X, AlertCircle } from 'lucide-react';
import { COLORS } from '../../../utils';
import { SUBJECT_COLOR_META, getSafeSubjectColor } from '../constants';
import ShiftSelector from '../ShiftSelector';

/**
 * Modal de criação e edição de Matéria com seletor de cor, turnos e toggle síncrono.
 */
const SubjectModal = ({
  isOpen,
  editingSubject,
  existingSubjects = [],
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingSubject);

  const [name, setName] = useState('');
  const [colorIndex, setColorIndex] = useState(0);
  const [shifts, setShifts] = useState([]);
  const [isSynchronous, setIsSynchronous] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingSubject) {
      setName(editingSubject.name || '');
      setColorIndex(
        typeof editingSubject.colorIndex === 'number' &&
          editingSubject.colorIndex >= 0 &&
          editingSubject.colorIndex < COLORS.length
          ? editingSubject.colorIndex
          : 0
      );
      setShifts(editingSubject.shifts || []);
      setIsSynchronous(Boolean(editingSubject.isSynchronous));
    } else {
      setName('');
      setColorIndex(existingSubjects.length % COLORS.length);
      setShifts([]);
      setIsSynchronous(false);
    }
    setError('');
  }, [isOpen, editingSubject, existingSubjects.length]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedColor = getSafeSubjectColor(colorIndex);
  const duplicateExists = existingSubjects.some(
    (s) =>
      s.id !== editingSubject?.id &&
      s.name.trim().toLowerCase() === name.trim().toLowerCase()
  );

  const handleSubmit = (openSyncAfter = false) => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome da matéria.');
      return;
    }

    onSave(
      {
        name: trimmed,
        colorIndex,
        shifts,
        isSynchronous,
      },
      { openSyncAfter }
    );
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl ${selectedColor.bg} border ${selectedColor.border} flex items-center justify-center transition-colors`}
            >
              <BookOpen size={18} className={selectedColor.text} />
            </div>
            <div>
              <h3 id="subject-modal-title" className="font-bold text-slate-800 text-base">
                {isEditing ? 'Editar Matéria' : 'Nova Matéria'}
              </h3>
              <p className="text-xs text-slate-500">
                Defina identificação, cor na grade e turnos permitidos
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
            aria-label="Fechar modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              {error}
            </div>
          )}

          {/* Nome */}
          <div>
            <label
              htmlFor="subject-name-input"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5"
            >
              Nome da Matéria *
            </label>
            <input
              id="subject-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmit(false);
              }}
              placeholder="Ex: Matemática, Língua Portuguesa, Biologia..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 transition-all"
            />
            {duplicateExists && (
              <p className="mt-1.5 text-xs text-amber-700 flex items-center gap-1">
                <AlertCircle size={13} /> Já existe uma matéria cadastrada com este nome.
              </p>
            )}
          </div>

          {/* Seletor de Cor */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
              <Palette size={13} className="text-slate-500" />
              Cor de Identificação
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              {SUBJECT_COLOR_META.map((meta, idx) => {
                const isSelected = colorIndex === idx;
                return (
                  <button
                    key={meta.name}
                    type="button"
                    onClick={() => setColorIndex(idx)}
                    title={meta.name}
                    aria-label={`Cor ${meta.name}`}
                    className={`w-8 h-8 rounded-full ${meta.swatch} flex items-center justify-center transition-all ${
                      isSelected
                        ? `ring-2 ring-offset-2 ${meta.ring} scale-110 shadow-sm`
                        : 'opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                  >
                    {isSelected && <Check size={15} className="text-white stroke-[3]" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Turnos */}
          <ShiftSelector
            mode="multiple"
            value={shifts}
            onChange={setShifts}
            label="Turnos Permitidos (Opcional)"
            helperText="Deixe desmarcado para permitir esta matéria em qualquer turno."
            accentColor="violet"
          />

          {/* Aula Síncrona */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <Layers size={15} className="text-blue-600" />
                  <span>Aula Síncrona</span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Ative quando esta matéria precisa ocorrer no mesmo horário para várias turmas
                  simultaneamente (ex: Orientação de Estudos ou Eletivas).
                </p>
              </div>
              <input
                type="checkbox"
                checked={isSynchronous}
                onChange={(e) => setIsSynchronous(e.target.checked)}
                className="mt-1 w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            Cancelar
          </button>

          {!isEditing && isSynchronous && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 inline-flex items-center gap-1.5 transition-colors"
            >
              <Layers size={15} />
              Criar e Configurar Síncrona
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Check size={16} />
            {isEditing ? 'Salvar Alterações' : 'Criar Matéria'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubjectModal;
