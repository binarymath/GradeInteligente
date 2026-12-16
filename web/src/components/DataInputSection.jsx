import React, { useMemo, useState, useCallback, useEffect } from 'react';
import {
  BookOpen,
  Users,
  GraduationCap,
  Layers,
  AlertTriangle,
  Clock,
  Ban,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import { uid } from '../utils';
import {
  SHIFTS,
  getShiftMeta,
  getClassWeeklySummary,
} from './registration/constants';
import RegistrationToolbar from './registration/RegistrationToolbar';
import EmptyState from './registration/EmptyState';
import ConfirmDeleteModal from './registration/ConfirmDeleteModal';
import ToastBanner from './registration/ToastBanner';
import SubjectCard from './registration/subjects/SubjectCard';
import SubjectModal from './registration/subjects/SubjectModal';
import SubjectSyncModal from './registration/subjects/SubjectSyncModal';
import SubjectExportModal from './registration/subjects/SubjectExportModal';
import ClassCard from './registration/classes/ClassCard';
import ClassModal from './registration/classes/ClassModal';
import TeacherCard from './registration/teachers/TeacherCard';
import TeacherModal from './registration/teachers/TeacherModal';
import TeacherAvailabilityModal from './registration/teachers/TeacherAvailabilityModal';

const DataInputSection = ({
  data,
  setData,
  subView,
  setSubView,
  calendarSettings,
  onOpenSheetImport,
}) => {
  const activeTab = ['subjects', 'classes', 'teachers'].includes(subView)
    ? subView
    : 'subjects';

  // Filtros e busca
  const [searchTerm, setSearchTerm] = useState('');
  const [shiftFilter, setShiftFilter] = useState('Todos');
  const [onlySpecialFilter, setOnlySpecialFilter] = useState(false);

  // Modais de Matérias
  const [subjectModalState, setSubjectModalState] = useState({ open: false, editing: null });
  const [syncModalSubjectId, setSyncModalSubjectId] = useState(null);
  const [exportSubject, setExportSubject] = useState(null);

  // Modais de Turmas
  const [classModalState, setClassModalState] = useState({
    open: false,
    editing: null,
    duplicating: null,
  });

  // Modais de Professores
  const [teacherModalState, setTeacherModalState] = useState({ open: false, editing: null });
  const [availabilityTeacherId, setAvailabilityTeacherId] = useState(null);

  // Modal de confirmação de exclusão e Toast
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: 'subject'|'class'|'teacher', item }
  const [toast, setToast] = useState(null);

  // Limpa filtros ao trocar de aba
  useEffect(() => {
    setSearchTerm('');
    setShiftFilter('Todos');
    setOnlySpecialFilter(false);
  }, [activeTab]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const subjects = data.subjects || [];
  const classes = data.classes || [];
  const teachers = data.teachers || [];
  const activities = data.activities || [];
  const timeSlots = data.timeSlots || [];
  const schedule = data.schedule || {};

  // ── Estatísticas agregadas de atribuições (O(N)) ──────────────────────────
  const { subjectStatsMap, classStatsMap, teacherStatsMap } = useMemo(() => {
    const sMap = new Map();
    const cMap = new Map();
    const tMap = new Map();

    activities.forEach((act) => {
      const qty = Number(act.quantity) || 0;

      if (act.subjectId) {
        if (!sMap.has(act.subjectId)) {
          sMap.set(act.subjectId, { weeklyLessons: 0, classIds: new Set() });
        }
        const entry = sMap.get(act.subjectId);
        entry.weeklyLessons += qty;
        if (act.classId) entry.classIds.add(act.classId);
      }

      if (act.classId) {
        if (!cMap.has(act.classId)) {
          cMap.set(act.classId, { weeklyLessons: 0, subjectIds: new Set() });
        }
        const entry = cMap.get(act.classId);
        entry.weeklyLessons += qty;
        if (act.subjectId) entry.subjectIds.add(act.subjectId);
      }

      if (act.teacherId) {
        if (!tMap.has(act.teacherId)) {
          tMap.set(act.teacherId, { weeklyLessons: 0, classIds: new Set() });
        }
        const entry = tMap.get(act.teacherId);
        entry.weeklyLessons += qty;
        if (act.classId) entry.classIds.add(act.classId);
      }
    });

    const finalize = (map, setKey, outKey) => {
      const result = new Map();
      map.forEach((val, key) => {
        result.set(key, { weeklyLessons: val.weeklyLessons, [outKey]: val[setKey].size });
      });
      return result;
    };

    return {
      subjectStatsMap: finalize(sMap, 'classIds', 'classCount'),
      classStatsMap: finalize(cMap, 'subjectIds', 'subjectCount'),
      teacherStatsMap: finalize(tMap, 'classIds', 'classCount'),
    };
  }, [activities]);

  // ── Indicadores KPI das abas ──────────────────────────────────────────────
  const syncSubjectsCount = useMemo(
    () => subjects.filter((s) => s.isSynchronous).length,
    [subjects]
  );

  const classesWithoutSlotsCount = useMemo(
    () => classes.filter((c) => !getClassWeeklySummary(c, timeSlots).hasActiveSlots).length,
    [classes, timeSlots]
  );

  const teachersWithRestrictionsCount = useMemo(
    () => teachers.filter((t) => (t.unavailable || []).length > 0).length,
    [teachers]
  );

  // ── Listas filtradas ──────────────────────────────────────────────────────
  const normalizedSearch = searchTerm.trim().toLowerCase();

  const filteredSubjects = useMemo(() => {
    return subjects.filter((subject) => {
      if (normalizedSearch && !subject.name.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      if (shiftFilter !== 'Todos') {
        const entityShifts = subject.shifts || [];
        if (entityShifts.length > 0 && !entityShifts.includes(shiftFilter)) {
          return false;
        }
      }
      if (onlySpecialFilter && !subject.isSynchronous) {
        return false;
      }
      return true;
    });
  }, [subjects, normalizedSearch, shiftFilter, onlySpecialFilter]);

  const filteredClasses = useMemo(() => {
    return classes.filter((cls) => {
      if (normalizedSearch && !cls.name.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      if (shiftFilter !== 'Todos' && cls.shift !== shiftFilter) {
        return false;
      }
      if (onlySpecialFilter && getClassWeeklySummary(cls, timeSlots).hasActiveSlots) {
        return false;
      }
      return true;
    });
  }, [classes, normalizedSearch, shiftFilter, onlySpecialFilter, timeSlots]);

  const groupedFilteredClasses = useMemo(() => {
    const groups = new Map();
    SHIFTS.forEach((s) => groups.set(s.value, []));

    filteredClasses.forEach((cls) => {
      const key = cls.shift || 'Sem turno';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(cls);
    });

    return Array.from(groups.entries()).filter(([, list]) => list.length > 0);
  }, [filteredClasses]);

  const filteredTeachers = useMemo(() => {
    return teachers.filter((teacher) => {
      if (normalizedSearch && !teacher.name.toLowerCase().includes(normalizedSearch)) {
        return false;
      }
      if (shiftFilter !== 'Todos') {
        const entityShifts = teacher.shifts || [];
        if (entityShifts.length > 0 && !entityShifts.includes(shiftFilter)) {
          return false;
        }
      }
      if (onlySpecialFilter && (teacher.unavailable || []).length === 0) {
        return false;
      }
      return true;
    });
  }, [teachers, normalizedSearch, shiftFilter, onlySpecialFilter]);

  // ── Handlers: Matérias ────────────────────────────────────────────────────
  const handleSaveSubject = (formValues, { openSyncAfter } = {}) => {
    if (subjectModalState.editing) {
      const targetId = subjectModalState.editing.id;
      setData((prev) => ({
        ...prev,
        subjects: (prev.subjects || []).map((s) =>
          s.id === targetId
            ? {
                ...s,
                name: formValues.name,
                colorIndex: formValues.colorIndex,
                shifts: formValues.shifts,
                isSynchronous: formValues.isSynchronous,
              }
            : s
        ),
      }));
      setSubjectModalState({ open: false, editing: null });
      showToast(`Matéria "${formValues.name}" atualizada com sucesso.`);
    } else {
      const newId = uid();
      const newSubject = {
        id: newId,
        name: formValues.name,
        colorIndex: formValues.colorIndex,
        unavailable: [],
        preferred: [],
        shifts: formValues.shifts,
        isSynchronous: formValues.isSynchronous,
        synchronousConfigs: [],
      };
      setData((prev) => ({
        ...prev,
        subjects: [...(prev.subjects || []), newSubject],
      }));
      setSubjectModalState({ open: false, editing: null });
      showToast(`Matéria "${formValues.name}" criada com sucesso.`);
      if (openSyncAfter) {
        setSyncModalSubjectId(newId);
      }
    }
  };

  const handleUpdateSyncConfigs = (subjectId, newConfigs) => {
    setData((prev) => ({
      ...prev,
      subjects: (prev.subjects || []).map((s) =>
        s.id === subjectId
          ? {
              ...s,
              synchronousConfigs: newConfigs,
              isSynchronous: newConfigs.length > 0 ? true : s.isSynchronous,
            }
          : s
      ),
    }));
    showToast('Configurações de aula síncrona atualizadas.');
  };

  // ── Handlers: Turmas ──────────────────────────────────────────────────────
  const handleSaveClass = ({ isEditing, editingId, names, shift, activeSlotsByDay }) => {
    if (isEditing && editingId) {
      const updatedName = names[0];
      setData((prev) => ({
        ...prev,
        classes: (prev.classes || []).map((c) =>
          c.id === editingId
            ? {
                ...c,
                name: updatedName,
                shift,
                activeSlotsByDay,
                // Limpa activeSlots legado para evitar conflito com activeSlotsByDay
                activeSlots: [],
              }
            : c
        ),
      }));
      setClassModalState({ open: false, editing: null, duplicating: null });
      showToast(`Turma "${updatedName}" atualizada com sucesso.`);
    } else {
      const created = names.map((name) => ({
        id: uid(),
        name,
        shift,
        activeSlotsByDay: JSON.parse(JSON.stringify(activeSlotsByDay)),
        activeSlots: [],
      }));
      setData((prev) => ({
        ...prev,
        classes: [...(prev.classes || []), ...created],
      }));
      setClassModalState({ open: false, editing: null, duplicating: null });
      showToast(
        created.length === 1
          ? `Turma "${created[0].name}" criada com sucesso.`
          : `${created.length} turmas criadas com sucesso.`
      );
    }
  };

  // ── Handlers: Professores ─────────────────────────────────────────────────
  const handleSaveTeacher = (formValues, { openAvailabilityAfter } = {}) => {
    if (teacherModalState.editing) {
      const targetId = teacherModalState.editing.id;
      setData((prev) => ({
        ...prev,
        teachers: (prev.teachers || []).map((t) =>
          t.id === targetId
            ? {
                ...t,
                name: formValues.name,
                shifts: formValues.shifts,
              }
            : t
        ),
      }));
      setTeacherModalState({ open: false, editing: null });
      showToast(`Professor "${formValues.name}" atualizado com sucesso.`);
    } else {
      const newId = uid();
      const newTeacher = {
        id: newId,
        name: formValues.name,
        shifts: formValues.shifts,
        unavailable: [],
      };
      setData((prev) => ({
        ...prev,
        teachers: [...(prev.teachers || []), newTeacher],
      }));
      setTeacherModalState({ open: false, editing: null });
      showToast(`Professor "${formValues.name}" cadastrado com sucesso.`);
      if (openAvailabilityAfter) {
        setAvailabilityTeacherId(newId);
      }
    }
  };

  const handleSaveTeacherAvailability = (teacherId, updatedUnavailable) => {
    setData((prev) => ({
      ...prev,
      teachers: (prev.teachers || []).map((t) =>
        t.id === teacherId ? { ...t, unavailable: updatedUnavailable } : t
      ),
    }));
    setAvailabilityTeacherId(null);
    showToast('Disponibilidade do professor salva com sucesso.');
  };

  // ── Handler: Exclusão segura com diagnóstico de vínculos ──────────────────
  const deleteImpact = useMemo(() => {
    if (!deleteTarget) return { activitiesCount: 0, scheduleCount: 0 };
    const { type, item } = deleteTarget;
    const field =
      type === 'subject' ? 'subjectId' : type === 'class' ? 'classId' : 'teacherId';

    const activitiesCount = activities.filter((a) => a[field] === item.id).length;
    const scheduleCount = Object.values(schedule).filter((e) => e && e[field] === item.id).length;
    return { activitiesCount, scheduleCount };
  }, [deleteTarget, activities, schedule]);

  const handleConfirmDelete = ({ removeLinked }) => {
    if (!deleteTarget) return;
    const { type, item } = deleteTarget;
    const field =
      type === 'subject' ? 'subjectId' : type === 'class' ? 'classId' : 'teacherId';

    setData((prev) => {
      const next = { ...prev };

      if (type === 'subject') {
        next.subjects = (prev.subjects || []).filter((s) => s.id !== item.id);
      } else if (type === 'class') {
        next.classes = (prev.classes || []).filter((c) => c.id !== item.id);
        if (removeLinked) {
          next.subjects = (prev.subjects || []).map((s) => {
            if (!Array.isArray(s.synchronousConfigs) || s.synchronousConfigs.length === 0) {
              return s;
            }
            return {
              ...s,
              synchronousConfigs: s.synchronousConfigs.map((cfg) => ({
                ...cfg,
                classes: (cfg.classes || []).filter((cid) => cid !== item.id),
              })),
            };
          });
        }
      } else if (type === 'teacher') {
        next.teachers = (prev.teachers || []).filter((t) => t.id !== item.id);
      }

      if (removeLinked) {
        next.activities = (prev.activities || []).filter((a) => a[field] !== item.id);
        if (prev.schedule) {
          const cleanedSchedule = {};
          Object.entries(prev.schedule).forEach(([k, entry]) => {
            if (entry && entry[field] !== item.id) {
              cleanedSchedule[k] = entry;
            }
          });
          next.schedule = cleanedSchedule;
        }
      }

      return next;
    });

    const label = type === 'subject' ? 'Matéria' : type === 'class' ? 'Turma' : 'Professor';
    showToast(`${label} "${item.name}" excluído(a).`, 'info');
    setDeleteTarget(null);
  };

  // Objetos vivos para modais por ID
  const activeSyncSubject = useMemo(
    () => subjects.find((s) => s.id === syncModalSubjectId) || null,
    [subjects, syncModalSubjectId]
  );

  const activeAvailabilityTeacher = useMemo(
    () => teachers.find((t) => t.id === availabilityTeacherId) || null,
    [teachers, availabilityTeacherId]
  );

  const clearAllFilters = () => {
    setSearchTerm('');
    setShiftFilter('Todos');
    setOnlySpecialFilter(false);
  };

  const hasFiltersApplied =
    Boolean(normalizedSearch) || shiftFilter !== 'Todos' || onlySpecialFilter;

  // ── Abas KPI ──────────────────────────────────────────────────────────────
  const tabCards = [
    {
      id: 'subjects',
      label: 'Matérias',
      count: subjects.length,
      subtitle:
        syncSubjectsCount > 0
          ? `${syncSubjectsCount} aula(s) síncrona(s)`
          : 'Disciplinas e regras síncronas',
      Icon: BookOpen,
      activeBorder: 'border-indigo-500 ring-2 ring-indigo-100 bg-indigo-50/40',
      iconActive: 'bg-indigo-600 text-white',
      iconIdle: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'classes',
      label: 'Turmas',
      count: classes.length,
      subtitle:
        classesWithoutSlotsCount > 0
          ? `${classesWithoutSlotsCount} sem horários ativos`
          : 'Turnos e grade semanal ativa',
      hasWarning: classesWithoutSlotsCount > 0,
      Icon: Users,
      activeBorder: 'border-indigo-500 ring-2 ring-indigo-100 bg-indigo-50/40',
      iconActive: 'bg-indigo-600 text-white',
      iconIdle: 'bg-blue-50 text-blue-600',
    },
    {
      id: 'teachers',
      label: 'Professores',
      count: teachers.length,
      subtitle:
        teachersWithRestrictionsCount > 0
          ? `${teachersWithRestrictionsCount} com restrição (H. Extra)`
          : 'Docentes e disponibilidade',
      Icon: GraduationCap,
      activeBorder: 'border-indigo-500 ring-2 ring-indigo-100 bg-indigo-50/40',
      iconActive: 'bg-indigo-600 text-white',
      iconIdle: 'bg-emerald-50 text-emerald-600',
    },
  ];

  return (
    <div className="space-y-5 max-w-7xl mx-auto">
      {onOpenSheetImport && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-xl border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-600">
            Cadastre manualmente nos cards abaixo ou importe todos os dados de uma só vez via planilha.
          </p>
          <button
            type="button"
            onClick={onOpenSheetImport}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition-colors shrink-0"
          >
            <FileSpreadsheet size={14} />
            Importar do Google Drive / Excel
          </button>
        </div>
      )}

      {/* Navegação em Cards KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {tabCards.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              aria-pressed={isActive}
              className={`text-left p-4 rounded-xl border transition-all flex items-center gap-3.5 ${
                isActive
                  ? `${tab.activeBorder} shadow-sm`
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60 shadow-sm'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  isActive ? tab.iconActive : tab.iconIdle
                }`}
              >
                <Icon size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`font-bold text-sm sm:text-base ${
                      isActive ? 'text-indigo-950' : 'text-slate-700'
                    }`}
                  >
                    {tab.label}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </div>
                <p
                  className={`text-xs mt-0.5 truncate ${
                    tab.hasWarning ? 'text-amber-700 font-semibold' : 'text-slate-500'
                  }`}
                >
                  {tab.hasWarning && '⚠ '}
                  {tab.subtitle}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Aviso se ainda não há horários configurados */}
      {timeSlots.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-amber-900">
            <Clock size={18} className="text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-xs sm:text-sm">
              <strong>Nenhum horário configurado ainda.</strong> Cadastre os períodos em{' '}
              <em>Configure os Horários</em> para habilitar as matrizes de Turmas e Professores.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSubView('timeSettings')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shrink-0 transition-colors"
          >
            Configurar Horários
            <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* ── ABA MATÉRIAS ──────────────────────────────────────────────────── */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <RegistrationToolbar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Buscar matéria pelo nome..."
            selectedShiftFilter={shiftFilter}
            onShiftFilterChange={setShiftFilter}
            extraFilter={{
              label: 'Síncronas',
              active: onlySpecialFilter,
              onToggle: () => setOnlySpecialFilter((v) => !v),
              count: syncSubjectsCount,
              icon: <Layers size={12} />,
              activeClass: 'bg-blue-600 text-white border-blue-600',
            }}
            addButtonLabel="Nova Matéria"
            onAddClick={() => setSubjectModalState({ open: true, editing: null })}
            totalCount={subjects.length}
            filteredCount={filteredSubjects.length}
          />

          {filteredSubjects.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={
                subjects.length === 0
                  ? 'Nenhuma matéria cadastrada'
                  : 'Nenhuma matéria encontrada'
              }
              description={
                subjects.length === 0
                  ? 'Comece adicionando as disciplinas da escola. Você poderá definir cores, turnos permitidos e regras de aulas síncronas.'
                  : 'Tente ajustar o termo de busca ou remover os filtros ativos.'
              }
              actionLabel="Nova Matéria"
              onAction={() => setSubjectModalState({ open: true, editing: null })}
              isFiltered={hasFiltersApplied}
              onClearFilters={clearAllFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredSubjects.map((subject) => (
                <SubjectCard
                  key={subject.id}
                  subject={subject}
                  stats={subjectStatsMap.get(subject.id)}
                  onEdit={(s) => setSubjectModalState({ open: true, editing: s })}
                  onOpenSync={(s) => setSyncModalSubjectId(s.id)}
                  onExport={(s) => setExportSubject(s)}
                  onDelete={(s) => setDeleteTarget({ type: 'subject', item: s })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── ABA TURMAS ────────────────────────────────────────────────────── */}
      {activeTab === 'classes' && (
        <div className="space-y-5">
          <RegistrationToolbar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Buscar turma pelo nome..."
            selectedShiftFilter={shiftFilter}
            onShiftFilterChange={setShiftFilter}
            extraFilter={
              classesWithoutSlotsCount > 0 || onlySpecialFilter
                ? {
                    label: 'Sem horários',
                    active: onlySpecialFilter,
                    onToggle: () => setOnlySpecialFilter((v) => !v),
                    count: classesWithoutSlotsCount,
                    icon: <AlertTriangle size={12} />,
                    activeClass: 'bg-amber-600 text-white border-amber-600',
                  }
                : null
            }
            addButtonLabel="Nova Turma"
            onAddClick={() =>
              setClassModalState({ open: true, editing: null, duplicating: null })
            }
            totalCount={classes.length}
            filteredCount={filteredClasses.length}
          />

          {filteredClasses.length === 0 ? (
            <EmptyState
              icon={Users}
              title={
                classes.length === 0
                  ? 'Nenhuma turma cadastrada'
                  : 'Nenhuma turma encontrada'
              }
              description={
                classes.length === 0
                  ? 'Crie uma turma individualmente ou várias turmas em lote compartilhando o mesmo turno e horários ativos.'
                  : 'Nenhuma turma corresponde aos filtros aplicados.'
              }
              actionLabel="Nova Turma"
              onAction={() =>
                setClassModalState({ open: true, editing: null, duplicating: null })
              }
              isFiltered={hasFiltersApplied}
              onClearFilters={clearAllFilters}
            />
          ) : (
            <div className="space-y-6">
              {groupedFilteredClasses.map(([shiftName, shiftClasses]) => {
                const shiftMeta = getShiftMeta(shiftName);
                const ShiftIcon = shiftMeta.Icon;
                return (
                  <section key={shiftName} className="space-y-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${shiftMeta.headerBg}`}
                      >
                        <ShiftIcon size={13} />
                        {shiftName}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">
                        {shiftClasses.length} turma(s)
                      </span>
                      <div className="flex-1 h-px bg-slate-200" />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {shiftClasses.map((cls) => (
                        <ClassCard
                          key={cls.id}
                          cls={cls}
                          timeSlots={timeSlots}
                          stats={classStatsMap.get(cls.id)}
                          onEdit={(c) =>
                            setClassModalState({ open: true, editing: c, duplicating: null })
                          }
                          onDuplicate={(c) =>
                            setClassModalState({ open: true, editing: null, duplicating: c })
                          }
                          onDelete={(c) => setDeleteTarget({ type: 'class', item: c })}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── ABA PROFESSORES ───────────────────────────────────────────────── */}
      {activeTab === 'teachers' && (
        <div className="space-y-4">
          <RegistrationToolbar
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            searchPlaceholder="Buscar professor pelo nome..."
            selectedShiftFilter={shiftFilter}
            onShiftFilterChange={setShiftFilter}
            extraFilter={{
              label: 'Com restrições',
              active: onlySpecialFilter,
              onToggle: () => setOnlySpecialFilter((v) => !v),
              count: teachersWithRestrictionsCount,
              icon: <Ban size={12} />,
              activeClass: 'bg-rose-600 text-white border-rose-600',
            }}
            addButtonLabel="Novo Professor"
            onAddClick={() => setTeacherModalState({ open: true, editing: null })}
            totalCount={teachers.length}
            filteredCount={filteredTeachers.length}
          />

          {filteredTeachers.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title={
                teachers.length === 0
                  ? 'Nenhum professor cadastrado'
                  : 'Nenhum professor encontrado'
              }
              description={
                teachers.length === 0
                  ? 'Cadastre os professores, seus turnos de atuação e configure seus horários de indisponibilidade (H. Extra Classe) de forma visual.'
                  : 'Tente alterar a busca ou limpar os filtros ativos.'
              }
              actionLabel="Novo Professor"
              onAction={() => setTeacherModalState({ open: true, editing: null })}
              isFiltered={hasFiltersApplied}
              onClearFilters={clearAllFilters}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredTeachers.map((teacher) => (
                <TeacherCard
                  key={teacher.id}
                  teacher={teacher}
                  stats={teacherStatsMap.get(teacher.id)}
                  onOpenAvailability={(t) => setAvailabilityTeacherId(t.id)}
                  onEdit={(t) => setTeacherModalState({ open: true, editing: t })}
                  onDelete={(t) => setDeleteTarget({ type: 'teacher', item: t })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── MODAIS ────────────────────────────────────────────────────────── */}
      <SubjectModal
        isOpen={subjectModalState.open}
        editingSubject={subjectModalState.editing}
        existingSubjects={subjects}
        onSave={handleSaveSubject}
        onClose={() => setSubjectModalState({ open: false, editing: null })}
      />

      <SubjectSyncModal
        isOpen={Boolean(activeSyncSubject)}
        subject={activeSyncSubject}
        data={data}
        onUpdate={handleUpdateSyncConfigs}
        onClose={() => setSyncModalSubjectId(null)}
      />

      {exportSubject && (
        <SubjectExportModal
          subject={exportSubject}
          data={data}
          onClose={() => setExportSubject(null)}
          calendarSettings={calendarSettings}
        />
      )}

      <ClassModal
        isOpen={classModalState.open}
        editingClass={classModalState.editing}
        duplicatingClass={classModalState.duplicating}
        timeSlots={timeSlots}
        onSave={handleSaveClass}
        onClose={() =>
          setClassModalState({ open: false, editing: null, duplicating: null })
        }
      />

      <TeacherModal
        isOpen={teacherModalState.open}
        editingTeacher={teacherModalState.editing}
        existingTeachers={teachers}
        onSave={handleSaveTeacher}
        onClose={() => setTeacherModalState({ open: false, editing: null })}
      />

      <TeacherAvailabilityModal
        isOpen={Boolean(activeAvailabilityTeacher)}
        teacher={activeAvailabilityTeacher}
        timeSlots={timeSlots}
        onSave={handleSaveTeacherAvailability}
        onClose={() => setAvailabilityTeacherId(null)}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        entityLabel={
          deleteTarget?.type === 'subject'
            ? 'Matéria'
            : deleteTarget?.type === 'class'
            ? 'Turma'
            : 'Professor'
        }
        itemName={deleteTarget?.item?.name || ''}
        linkedActivitiesCount={deleteImpact.activitiesCount}
        linkedScheduleCount={deleteImpact.scheduleCount}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <ToastBanner toast={toast} onDismiss={dismissToast} />
    </div>
  );
};

export default DataInputSection;
