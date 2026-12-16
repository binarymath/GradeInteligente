import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, X, ChevronDown, Check } from 'lucide-react';
import { DAYS } from '../../../utils';

/**
 * Modal de relatório e exportação CSV de aulas previstas para uma matéria.
 */
const SubjectExportModal = ({ subject, data, onClose, calendarSettings }) => {
  const settings = calendarSettings || {
    schoolYearStart: `${new Date().getFullYear()}-01-01`,
    schoolYearEnd: `${new Date().getFullYear()}-12-31`,
    events: [],
  };

  const [start, setStart] = useState(settings.schoolYearStart || '');
  const [end, setEnd] = useState(settings.schoolYearEnd || '');
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const parseDate = (str) => {
    if (!str) return null;
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  };

  const fmt = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;

  const schoolStart = useMemo(
    () => parseDate(settings.schoolYearStart),
    [settings.schoolYearStart]
  );
  const schoolEnd = useMemo(() => parseDate(settings.schoolYearEnd), [settings.schoolYearEnd]);
  const events = useMemo(
    () =>
      (settings.events || []).map((e) => ({
        start: parseDate(e.start),
        end: parseDate(e.end || e.start),
      })),
    [settings.events]
  );

  const isExcluded = (date) =>
    events.some(({ start: evStart, end: evEnd }) => evStart && evEnd && date >= evStart && date <= evEnd);

  const clampRange = (s, e) => {
    let rs = s ? new Date(s) : schoolStart;
    let re = e ? new Date(e) : schoolEnd;
    if (rs && schoolStart && rs < schoolStart) rs = new Date(schoolStart);
    if (re && schoolEnd && re > schoolEnd) re = new Date(schoolEnd);
    return [rs, re];
  };

  const getFirstWeekdayOnOrAfter = (date, targetWeekday) => {
    const d = new Date(date);
    const diff = (targetWeekday - d.getDay() + 7) % 7;
    d.setDate(d.getDate() + diff);
    return d;
  };

  const toggleClassSelection = (classId) => {
    setSelectedClasses((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const getDropdownLabel = () => {
    if (selectedClasses.length === 0 || selectedClasses.length === data.classes.length) {
      return 'Todas as Turmas';
    }
    if (selectedClasses.length === 1) {
      return data.classes.find((c) => c.id === selectedClasses[0])?.name || '1 turma';
    }
    return `${selectedClasses.length} turmas selecionadas`;
  };

  const countData = useMemo(() => {
    if (!schoolStart || !schoolEnd) return { total: 0, byClass: {} };
    const [rs, re] = clampRange(parseDate(start), parseDate(end));
    if (!rs || !re) return { total: 0, byClass: {} };

    const byClass = {};
    let total = 0;

    Object.entries(data.schedule || {}).forEach(([key, slot]) => {
      if (slot.subjectId !== subject.id) return;

      const parts = key.split('-');
      const dayIdx = DAYS.indexOf(parts[1]);
      const slotIdx = parseInt(parts[2], 10);
      if (dayIdx === -1) return;
      const timeSlot = data.timeSlots[slotIdx];
      if (!timeSlot || timeSlot.type !== 'aula') return;

      if (selectedClasses.length > 0 && !selectedClasses.includes(slot.classId)) return;

      const jsWeekday = (dayIdx + 1) % 7;
      const first = getFirstWeekdayOnOrAfter(rs, jsWeekday);

      for (let cursor = new Date(first); cursor <= re; cursor.setDate(cursor.getDate() + 7)) {
        if (cursor < rs) continue;
        if (isExcluded(cursor)) continue;

        if (!byClass[slot.classId]) byClass[slot.classId] = { lessons: 0, dates: new Set() };
        byClass[slot.classId].lessons += 1;
        byClass[slot.classId].dates.add(fmt(cursor));
        total += 1;
      }
    });

    return { total, byClass };
  }, [data.schedule, data.timeSlots, subject.id, start, end, schoolStart, schoolEnd, selectedClasses, events]);

  const exportExcel = () => {
    const BOM = '\uFEFF';
    let csvContent = BOM + `Relatório de Aulas - ${subject.name}\n`;
    csvContent += `Período,${start || fmt(schoolStart)} a ${end || fmt(schoolEnd)}\n\n`;
    csvContent += 'Turma,Aulas\n';

    const classesToExport =
      selectedClasses.length > 0
        ? data.classes.filter((c) => selectedClasses.includes(c.id))
        : data.classes;

    [...classesToExport]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((cls) => {
        const count = countData.byClass[cls.id]?.lessons || 0;
        csvContent += `${cls.name},${count}\n`;
      });

    csvContent += `TOTAL,${countData.total}\n`;

    const encodedUri = encodeURI('data:text/csv;charset=utf-8,' + csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const safeName = subject.name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    link.setAttribute('download', `aulas_${safeName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-50 px-5 py-4 border-b border-slate-200 flex justify-between items-center">
          <h3 className="font-bold text-slate-800 flex items-center gap-2 text-base">
            <Download size={18} className="text-emerald-600" />
            Relatório: {subject.name}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col">
              <label className="text-xs font-bold text-slate-600 mb-1">Início</label>
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              />
            </div>
            <div className="flex flex-col">
              <label className="text-xs font-bold text-slate-600 mb-1">Fim</label>
              <input
                type="date"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className="border border-slate-300 rounded-lg px-3 py-2 text-sm focus:border-indigo-500 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col relative" ref={dropdownRef}>
            <label className="text-xs font-bold text-slate-600 mb-1">Filtrar Turmas</label>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-slate-50 flex justify-between items-center hover:bg-white transition-colors"
            >
              <span className="truncate text-slate-700">{getDropdownLabel()}</span>
              <ChevronDown size={15} className="text-slate-400 shrink-0" />
            </button>
            {isDropdownOpen && (
              <div className="absolute top-full left-0 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-50 max-h-48 overflow-y-auto py-1">
                <button
                  type="button"
                  className="w-full px-3 py-2 border-b border-slate-100 hover:bg-slate-50 flex items-center gap-2 text-left"
                  onClick={() => {
                    setSelectedClasses([]);
                    setIsDropdownOpen(false);
                  }}
                >
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center ${
                      selectedClasses.length === 0
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {selectedClasses.length === 0 && <Check size={11} />}
                  </div>
                  <span className="text-sm font-semibold text-indigo-700">Todas as Turmas</span>
                </button>
                {data.classes.map((cls) => {
                  const checked = selectedClasses.includes(cls.id);
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-left"
                      onClick={() => toggleClassSelection(cls.id)}
                    >
                      <div
                        className={`w-4 h-4 rounded border flex items-center justify-center ${
                          checked
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300'
                        }`}
                      >
                        {checked && <Check size={11} />}
                      </div>
                      <span className="text-sm text-slate-700">{cls.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-emerald-50/70 p-4 rounded-xl border border-emerald-200 text-center">
            <span className="text-xs font-medium text-emerald-700 block">
              Total Estimado no Período
            </span>
            <span className="text-3xl font-extrabold text-emerald-900 mt-0.5 block">
              {countData.total}
            </span>
            <span className="text-xs text-emerald-600 block">aulas na grade atual</span>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg transition-colors"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={exportExcel}
            className="px-4 py-2 text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700 rounded-lg flex items-center gap-2 shadow-sm transition-colors"
          >
            <Download size={16} /> Baixar CSV / Excel
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubjectExportModal;
