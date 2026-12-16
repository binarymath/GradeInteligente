import React, { useEffect, useState } from 'react';
import { GraduationCap, Check, X, Clock, AlertCircle } from 'lucide-react';
import ShiftSelector from '../ShiftSelector';

/**
 * Modal de criação e edição de Professor (Nome + Turnos).
 */
const TeacherModal = ({
  isOpen,
  editingTeacher,
  existingTeachers = [],
  onSave,
  onClose,
}) => {
  const isEditing = Boolean(editingTeacher);

  const [name, setName] = useState('');
  const [shifts, setShifts] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingTeacher) {
      setName(editingTeacher.name || '');
      setShifts(editingTeacher.shifts || []);
    } else {
      setName('');
      setShifts([]);
    }
    setError('');
  }, [isOpen, editingTeacher]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const duplicateExists = existingTeachers.some(
    (t) =>
      t.id !== editingTeacher?.id &&
      t.name.trim().toLowerCase() === name.trim().toLowerCase()
  );

  const handleSubmit = (openAvailabilityAfter = false) => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Informe o nome do professor.');
      return;
    }

    onSave(
      {
        name: trimmed,
        shifts,
      },
      { openAvailabilityAfter }
    );
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="teacher-modal-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center">
              <GraduationCap size={18} />
            </div>
            <div>
              <h3 id="teacher-modal-title" className="font-bold text-slate-800 text-base">
                {isEditing ? 'Editar Professor' : 'Novo Professor'}
              </h3>
              <p className="text-xs text-slate-500">
                Informe o nome e os turnos em que o docente pode lecionar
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
        <div className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3.5 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="teacher-name-input"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5"
            >
              Nome do Professor *
            </label>
            <input
              id="teacher-name-input"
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
              placeholder="Ex: Prof. Carlos Silva"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
            {duplicateExists && (
              <p className="mt-1.5 text-xs text-amber-700 flex items-center gap-1">
                <AlertCircle size={13} /> Já existe um professor cadastrado com este nome.
              </p>
            )}
          </div>

          <ShiftSelector
            mode="multiple"
            value={shifts}
            onChange={setShifts}
            label="Turnos de Atuação (Opcional)"
            helperText="Se nenhum turno for selecionado, o professor ficará disponível para todos os horários cadastrados."
            accentColor="blue"
          />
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

          {!isEditing && (
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 inline-flex items-center gap-1.5 transition-colors"
            >
              <Clock size={15} />
              Salvar e Definir Disponibilidade
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSubmit(false)}
            className="px-4 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm inline-flex items-center gap-1.5 transition-colors"
          >
            <Check size={16} />
            {isEditing ? 'Salvar Alterações' : 'Cadastrar Professor'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TeacherModal;
