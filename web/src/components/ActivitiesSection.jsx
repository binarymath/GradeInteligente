import React, { useState, useMemo } from 'react';
import { BookOpen, Users, Layout, Plus, Layers, Search, Trash2, Pencil, Clock, Check, X, Ban, CheckCircle2 } from 'lucide-react';
import { uid } from '../utils';
import { useDebounce } from '../hooks/useDebounce';
import {
  getTeacherAvatar,
  getSafeSubjectColor,
  getShiftMeta,
  getTeacherUnavailableSummary,
} from './registration/constants';

const ActivitiesSection = ({ data, setData }) => {
  const [newActivity, setNewActivity] = useState({ teacherId: '', subjectId: '', classId: '', quantity: '', doubleLesson: false });
  const [multipleActivities, setMultipleActivities] = useState([{ subjectId: '', classId: '', quantity: '', doubleLesson: false }]);
  // IA removida: mantemos somente estados necessários ao formulário
  const [filter, setFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');
  const [editingActivityId, setEditingActivityId] = useState(null);
  const [editActivity, setEditActivity] = useState({ teacherId: '', subjectId: '', classId: '', quantity: 2, doubleLesson: false });
  const [bulkMode, setBulkMode] = useState(false);

  const debouncedFilter = useDebounce(filter, 300);

  const totalLessons = useMemo(() =>
    data.activities.reduce((acc, curr) => acc + (Number(curr.quantity) || 0), 0),
    [data.activities]
  );

  const uniqueTeachers = useMemo(() =>
    new Set(data.activities.map(a => a.teacherId)).size,
    [data.activities]
  );

  const uniqueClasses = useMemo(() =>
    new Set(data.activities.map(a => a.classId)).size,
    [data.activities]
  );

  // Estatísticas por professor
  const teacherStats = useMemo(() => {
    if (!teacherFilter) return null;
    const teacherActivities = data.activities.filter(a => a.teacherId === teacherFilter);
    return {
      totalLessons: teacherActivities.reduce((acc, curr) => acc + (Number(curr.quantity) || 0), 0),
      activitiesCount: teacherActivities.length,
      classesCount: new Set(teacherActivities.map(a => a.classId)).size
    };
  }, [teacherFilter, data.activities]);

  const filteredActivities = useMemo(() => {
    let activities = data.activities;

    // Filtro por professor
    if (teacherFilter) {
      activities = activities.filter(a => a.teacherId === teacherFilter);
    }

    // Filtro por texto
    if (!debouncedFilter) return activities;
    const searchLower = debouncedFilter.toLowerCase();
    return activities.filter(act => {
      const tName = data.teachers.find(t => t.id === act.teacherId)?.name.toLowerCase() || '';
      const sName = data.subjects.find(s => s.id === act.subjectId)?.name.toLowerCase() || '';
      const cName = data.classes.find(c => c.id === act.classId)?.name.toLowerCase() || '';
      return tName.includes(searchLower) || sName.includes(searchLower) || cName.includes(searchLower);
    });
  }, [debouncedFilter, teacherFilter, data.activities, data.teachers, data.subjects, data.classes]);

  // Agrupa atividades filtradas por professor para exibição detalhada em cards ("Enturmados")
  const groupedByTeacher = useMemo(() => {
    const teacherMap = new Map((data.teachers || []).map(t => [t.id, t]));
    const groups = new Map();

    filteredActivities.forEach(act => {
      const key = act.teacherId || '__sem_professor__';
      if (!groups.has(key)) {
        const teacher = teacherMap.get(act.teacherId) || {
          id: key,
          name: 'Sem professor definido',
          shifts: [],
          unavailable: [],
        };
        groups.set(key, {
          teacher,
          activities: [],
          totalLessons: 0,
          classIds: new Set(),
          subjectIds: new Set(),
        });
      }
      const group = groups.get(key);
      group.activities.push(act);
      group.totalLessons += Number(act.quantity) || 0;
      if (act.classId) group.classIds.add(act.classId);
      if (act.subjectId) group.subjectIds.add(act.subjectId);
    });

    return Array.from(groups.values()).sort((a, b) =>
      a.teacher.name.localeCompare(b.teacher.name)
    );
  }, [filteredActivities, data.teachers]);

  const handleAddActivity = () => {
    if (bulkMode) {
      // Modo múltiplo: cria várias atividades para o mesmo professor
      if (!newActivity.teacherId) return;
      const validActivities = multipleActivities.filter(act => act.subjectId && act.classId && act.quantity);
      if (validActivities.length === 0) return;

      const newActivities = validActivities.map(act => ({
        id: uid(),
        teacherId: newActivity.teacherId,
        subjectId: act.subjectId,
        classId: act.classId,
        quantity: act.quantity,
        doubleLesson: act.doubleLesson,
        split: 1
      }));

      setData(prev => ({
        ...prev,
        activities: [...prev.activities, ...newActivities]
      }));

      setNewActivity({ teacherId: '', subjectId: '', classId: '', quantity: '', doubleLesson: false });
      setMultipleActivities([{ subjectId: '', classId: '', quantity: '', doubleLesson: false }]);
      setBulkMode(false);
    } else {
      // Modo simples: cria uma única atividade
      if (!newActivity.teacherId || !newActivity.subjectId || !newActivity.classId) return;
      setData(prev => ({
        ...prev,
        activities: [...prev.activities, { ...newActivity, id: uid(), split: 1 }]
      }));
      setNewActivity({ teacherId: '', subjectId: '', classId: '', quantity: '', doubleLesson: false });
    }
  };

  const startEditActivity = (act) => {
    setEditingActivityId(act.id);
    setEditActivity({
      teacherId: act.teacherId,
      subjectId: act.subjectId,
      classId: act.classId,
      quantity: act.quantity,
      doubleLesson: act.doubleLesson || false
    });
  };

  const cancelEditActivity = () => {
    setEditingActivityId(null);
    setEditActivity({ teacherId: '', subjectId: '', classId: '', quantity: 2, doubleLesson: false });
  };

  const saveEditActivity = () => {
    if (!editActivity.teacherId || !editActivity.subjectId || !editActivity.classId) return;
    setData(prev => ({
      ...prev,
      activities: prev.activities.map(a => a.id === editingActivityId ? { ...a, ...editActivity } : a)
    }));
    cancelEditActivity();
  };

  return (
    <div className="flex flex-col gap-6 h-auto min-h-0 pb-10">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 shrink-0">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center gap-4">
          <div className="p-3 bg-blue-50 text-blue-600 rounded-lg"><BookOpen size={24} /></div>
          <div>
            <p className="text-xs text-slate-500 font-medium uppercase">Total de Aulas</p>
            <h3 className="text-2xl font-bold text-slate-700">{totalLessons}</h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg"><Users size={24} /></div>
          <div>
            <p className="text-xs text-slate-500 font-medium uppercase">Professores Alocados</p>
            <h3 className="text-2xl font-bold text-slate-700">{uniqueTeachers} <span className="text-sm font-normal text-slate-400">/ {data.teachers.length}</span></h3>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg"><Layout size={24} /></div>
          <div>
            <p className="text-xs text-slate-500 font-medium uppercase">Turmas Atendidas</p>
            <h3 className="text-2xl font-bold text-slate-700">{uniqueClasses} <span className="text-sm font-normal text-slate-400">/ {data.classes.length}</span></h3>
          </div>
        </div>
      </div>

      {/* Filtro por Professor */}
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
          <div className="flex-1">
            <label htmlFor="teacher-filter" className="text-xs font-semibold text-slate-600 mb-1 block">Filtrar por Professor</label>
            <select
              id="teacher-filter"
              value={teacherFilter}
              onChange={e => setTeacherFilter(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Escolha o professor</option>
              {data.teachers.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          {teacherFilter && teacherStats && (
            <div className="flex gap-3 sm:gap-4 flex-wrap">
              <div className="bg-blue-50 px-4 py-2 rounded-lg border border-blue-200">
                <p className="text-[10px] text-blue-600 font-semibold uppercase">Qtde. Aulas</p>
                <p className="text-xl font-bold text-blue-700">{teacherStats.totalLessons}</p>
              </div>
              <div className="bg-emerald-50 px-4 py-2 rounded-lg border border-emerald-200">
                <p className="text-[10px] text-emerald-600 font-semibold uppercase">Atribuições</p>
                <p className="text-xl font-bold text-emerald-700">{teacherStats.activitiesCount}</p>
              </div>
              <div className="bg-indigo-50 px-4 py-2 rounded-lg border border-indigo-200">
                <p className="text-[10px] text-indigo-600 font-semibold uppercase">Turmas</p>
                <p className="text-xl font-bold text-indigo-700">{teacherStats.classesCount}</p>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="bg-gradient-to-br from-white to-slate-50 p-6 rounded-2xl shadow-sm border border-slate-200 shrink-0 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none [mask-image:radial-gradient(circle_at_30%_20%,white,transparent)] bg-[linear-gradient(120deg,rgba(99,102,241,0.08)_0%,rgba(99,102,241,0)_60%)]"></div>
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5 relative z-10">
          <div>
            <h2 className="text-xl font-extrabold text-slate-800 tracking-tight flex items-center gap-2"><Plus size={18} className="text-blue-600" /> Nova Atividade</h2>
            <p className="text-xs text-slate-500 mt-1 flex items-center gap-1"><BookOpen size={12} className="text-slate-400" /> Vincule Professor, Matéria e Turma abaixo.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setBulkMode(!bulkMode)}
              className={`text-xs px-3 py-2 rounded-lg font-medium transition-all flex items-center gap-1 ${bulkMode ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}`}
            >
              <Layers size={14} />
              {bulkMode ? 'Modo Múltiplo Ativo' : 'Cadastro Múltiplo'}
            </button>
            <div className="hidden md:flex items-center gap-2 text-[10px] text-slate-400">
              <span className="inline-flex items-center gap-1"><Layers size={12} className="text-purple-500" /> Aulas Duplas</span>
            </div>
          </div>
        </div>
        {!bulkMode ? (
          // MODO SIMPLES: Um formulário único
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-5 relative z-10">
            <div className="xl:col-span-3 group">
              <label htmlFor="new-activity-teacher" className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1"><Users size={12} className="text-blue-500" /> Professor</label>
              <div className="relative">
                <select
                  id="new-activity-teacher"
                  className="peer w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white/80 backdrop-blur-sm transition-all focus:border-blue-500"
                  value={newActivity.teacherId}
                  onChange={e => setNewActivity({ ...newActivity, teacherId: e.target.value })}
                  aria-label="Selecionar professor"
                >
                  <option value="">Selecione...</option>
                  {data.teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none opacity-40"><Users size={16} /></div>
              </div>
            </div>
            <div className="xl:col-span-3 group">
              <label htmlFor="new-activity-subject" className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1"><BookOpen size={12} className="text-emerald-500" /> Matéria</label>
              <div className="relative">
                <select
                  id="new-activity-subject"
                  className="peer w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white/80 backdrop-blur-sm transition-all focus:border-emerald-500"
                  value={newActivity.subjectId}
                  onChange={e => setNewActivity({ ...newActivity, subjectId: e.target.value })}
                  aria-label="Selecionar matéria"
                >
                  <option value="">Selecione...</option>
                  {data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none opacity-40"><BookOpen size={16} /></div>
              </div>
            </div>
            <div className="xl:col-span-2 group">
              <label htmlFor="new-activity-class" className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1"><Layout size={12} className="text-indigo-500" /> Turma</label>
              <div className="relative">
                <select
                  id="new-activity-class"
                  className="peer w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-white/80 backdrop-blur-sm transition-all focus:border-indigo-500"
                  value={newActivity.classId}
                  onChange={e => setNewActivity({ ...newActivity, classId: e.target.value })}
                  aria-label="Selecionar turma"
                >
                  <option value="">Selecione...</option>
                  {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <div className="absolute inset-y-0 right-2 flex items-center pointer-events-none opacity-40"><Layout size={16} /></div>
              </div>
            </div>
            <div className="xl:col-span-2 relative group">
              <label htmlFor="new-activity-quantity" className="text-[11px] font-semibold text-slate-600 mb-1 flex items-center justify-between">
                <span className="flex items-center gap-1"><Layers size={12} className="text-purple-500" /> Qtd. Aulas</span>
              </label>
              <input
                id="new-activity-quantity"
                type="number"
                min="1"
                max="10"
                placeholder="0"
                aria-label="Quantidade de aulas semanais"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-purple-500 bg-white/80 backdrop-blur-sm transition-all font-semibold text-center tracking-wide"
                value={newActivity.quantity}
                onChange={e => { const val = e.target.value; setNewActivity({ ...newActivity, quantity: val === '' ? '' : parseInt(val) }); }}
              />
            </div>
            <div className="xl:col-span-2 flex flex-col items-center gap-4">
              <div className="flex items-center gap-2 -mt-1">
                <input
                  type="checkbox"
                  id="doubleLesson"
                  checked={newActivity.doubleLesson}
                  onChange={e => setNewActivity({ ...newActivity, doubleLesson: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                />
                <label
                  htmlFor="doubleLesson"
                  className={`text-[11px] font-semibold flex items-center gap-1 cursor-pointer px-2 py-1 rounded transition-colors ${newActivity.doubleLesson ? 'bg-purple-100 text-purple-700 border border-purple-300' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  <Layers size={12} className={newActivity.doubleLesson ? 'text-purple-600' : 'text-purple-500'} /> Aula dupla
                </label>
              </div>
              <button onClick={handleAddActivity} className="group mx-auto bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl px-6 py-3 text-sm font-bold tracking-wide hover:from-blue-500 hover:to-indigo-500 transition-all flex items-center justify-center gap-2 shadow-md hover:shadow-xl active:scale-[0.97]">
                <Plus size={18} className="group-hover:rotate-12 transition-transform" /> Adicionar
              </button>
            </div>
          </div>
        ) : (
          // MODO MÚLTIPLO: Professor único + múltiplas atribuições
          <div className="space-y-4 relative z-10">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <label htmlFor="bulk-teacher" className="text-xs font-semibold text-blue-700 mb-2 flex items-center gap-1">
                <Users size={14} className="text-blue-600" /> Professor (aplicado a todas as atribuições)
              </label>
              <select
                id="bulk-teacher"
                className="w-full border border-blue-300 rounded-lg px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                value={newActivity.teacherId}
                onChange={e => setNewActivity({ ...newActivity, teacherId: e.target.value })}
              >
                <option value="">Selecione o professor...</option>
                {data.teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>

            <div className="space-y-3">
              {multipleActivities.map((act, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 bg-white/80 rounded-lg border border-slate-200">
                  <div className="md:col-span-4">
                    <label className="text-[10px] font-semibold text-slate-600 mb-1 block">Matéria</label>
                    <select
                      className="w-full border border-slate-300 rounded px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      value={act.subjectId}
                      onChange={e => {
                        const updated = [...multipleActivities];
                        updated[idx].subjectId = e.target.value;
                        setMultipleActivities(updated);
                      }}
                    >
                      <option value="">Selecione...</option>
                      {data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="text-[10px] font-semibold text-slate-600 mb-1 block">Turma</label>
                    <select
                      className="w-full border border-slate-300 rounded px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                      value={act.classId}
                      onChange={e => {
                        const updated = [...multipleActivities];
                        updated[idx].classId = e.target.value;
                        setMultipleActivities(updated);
                      }}
                    >
                      <option value="">Selecione...</option>
                      {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] font-semibold text-slate-600 mb-1 block">Qtd. Aulas</label>
                    <input
                      type="number"
                      min="1"
                      max="10"
                      placeholder="0"
                      className="w-full border border-slate-300 rounded px-2 py-2 text-sm outline-none focus:ring-2 focus:ring-purple-500 text-center font-semibold"
                      value={act.quantity}
                      onChange={e => {
                        const updated = [...multipleActivities];
                        updated[idx].quantity = e.target.value === '' ? '' : parseInt(e.target.value);
                        setMultipleActivities(updated);
                      }}
                    />
                  </div>
                  <div className="md:col-span-2 flex items-end gap-2">
                    <label className="flex items-center gap-1 cursor-pointer text-xs">
                      <input
                        type="checkbox"
                        checked={act.doubleLesson}
                        onChange={e => {
                          const updated = [...multipleActivities];
                          updated[idx].doubleLesson = e.target.checked;
                          setMultipleActivities(updated);
                        }}
                        className="h-3 w-3 rounded border-slate-300 text-purple-600"
                      />
                      <span className="text-[10px]">Dupla</span>
                    </label>
                    {multipleActivities.length > 1 && (
                      <button
                        onClick={() => setMultipleActivities(multipleActivities.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-500 transition-colors p-1"
                        title="Remover"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex gap-3">
                <button
                  onClick={() => setMultipleActivities([...multipleActivities, { subjectId: '', classId: '', quantity: '', doubleLesson: false }])}
                  className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 px-3 py-2 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  <Plus size={14} /> Adicionar outra atribuição
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleAddActivity}
                className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-xl px-6 py-3 text-sm font-bold hover:from-blue-500 hover:to-indigo-500 transition-all flex items-center gap-2 shadow-md hover:shadow-xl"
              >
                <Plus size={18} /> Salvar Todas as Atribuições
              </button>
            </div>
          </div>
        )}
        <div className="mt-6 rounded-lg bg-white/60 backdrop-blur p-3 border border-slate-200 text-[11px] flex flex-wrap gap-3">
          <div className="flex items-center gap-1"><Users size={12} className="text-blue-500" /> <span className="font-medium">{newActivity.teacherId ? data.teachers.find(t => t.id === newActivity.teacherId)?.name : 'Professor não selecionado'}</span></div>

          {!bulkMode ? (
            <>
              <div className="flex items-center gap-1"><BookOpen size={12} className="text-emerald-500" /> <span className="font-medium">{newActivity.subjectId ? data.subjects.find(s => s.id === newActivity.subjectId)?.name : 'Matéria não selecionada'}</span></div>
              <div className="flex items-center gap-1"><Layout size={12} className="text-indigo-500" /> <span className="font-medium">{newActivity.classId ? data.classes.find(c => c.id === newActivity.classId)?.name : 'Turma não selecionada'}</span></div>
              <div className="flex items-center gap-1"><Layers size={12} className="text-purple-500" /> <span className="font-medium">{newActivity.quantity || 0} aulas</span></div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1"><Layers size={12} className="text-purple-500" /> <span className="font-medium">{multipleActivities.filter(a => a.subjectId && a.classId).length} atribuições configuradas</span></div>
              <div className="flex items-center gap-1"><BookOpen size={12} className="text-emerald-500" /> <span className="font-medium">Total: {multipleActivities.reduce((acc, curr) => acc + (Number(curr.quantity) || 0), 0)} aulas</span></div>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-0">
        <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="font-bold text-slate-800 text-lg">Enturmados</h3>
            <span className="bg-indigo-100 text-indigo-700 text-xs font-bold px-2.5 py-0.5 rounded-full">
              {groupedByTeacher.length} professor(es) • {filteredActivities.length} atribuição(ões)
            </span>
          </div>
          <div className="relative w-full sm:w-72">
            <input
              type="text"
              placeholder="Buscar por professor, matéria, turma..."
              className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none bg-white"
              value={filter}
              onChange={e => setFilter(e.target.value)}
            />
            <div className="absolute left-3 top-2.5 text-slate-400">
              <Search size={16} />
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-slate-50/40">
          {groupedByTeacher.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-white rounded-xl border-2 border-dashed border-slate-200">
              <div className="flex flex-col items-center gap-2">
                <Users size={40} className="opacity-25 mb-1" />
                <p className="font-semibold text-slate-600">Nenhum professor enturmado encontrado</p>
                <p className="text-xs text-slate-400">Adicione novas atribuições no formulário acima ou ajuste o filtro.</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {groupedByTeacher.map(({ teacher, activities, totalLessons: teacherLessons, classIds, subjectIds }) => {
                const avatar = getTeacherAvatar(teacher.name);
                const shifts = teacher.shifts || [];
                const unavailableSummary = getTeacherUnavailableSummary(teacher);

                return (
                  <div
                    key={teacher.id}
                    className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all flex flex-col overflow-hidden"
                  >
                    {/* Cabeçalho com detalhes do Professor */}
                    <div className="p-4 bg-gradient-to-r from-slate-50 to-white border-b border-slate-100 space-y-3">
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

                      {/* Métricas detalhadas do professor */}
                      <div className="grid grid-cols-3 gap-2 pt-1">
                        <div className="bg-indigo-50/70 border border-indigo-100 rounded-lg px-2.5 py-1.5 text-center">
                          <span className="block text-[10px] font-semibold text-indigo-600 uppercase">Carga</span>
                          <span className="text-sm font-extrabold text-indigo-800">{teacherLessons} aulas</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-center">
                          <span className="block text-[10px] font-semibold text-slate-500 uppercase">Turmas</span>
                          <span className="text-sm font-extrabold text-slate-800">{classIds.size}</span>
                        </div>
                        <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 text-center">
                          <span className="block text-[10px] font-semibold text-slate-500 uppercase">Matérias</span>
                          <span className="text-sm font-extrabold text-slate-800">{subjectIds.size}</span>
                        </div>
                      </div>

                      {/* Resumo de disponibilidade do professor */}
                      <div className="flex items-center justify-between text-[11px] pt-0.5">
                        {unavailableSummary.totalBlocked === 0 ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 size={13} className="text-emerald-600" />
                            Disponível em todos os horários
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                            <Ban size={13} className="text-rose-500" />
                            {unavailableSummary.totalBlocked} bloqueio(s) (H. Extra)
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Lista de turmas/matérias atribuídas a este professor */}
                    <div className="p-3.5 space-y-2.5 flex-1 bg-white">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-0.5">
                        Turmas e Matérias Enturmadas ({activities.length})
                      </p>
                      {activities.map((act) => {
                        const subject = data.subjects.find(s => s.id === act.subjectId);
                        const cls = data.classes.find(c => c.id === act.classId);
                        const subjectColor = getSafeSubjectColor(subject?.colorIndex);
                        const isEditing = editingActivityId === act.id;

                        if (isEditing) {
                          return (
                            <div
                              key={act.id}
                              className="p-3 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-2.5"
                            >
                              <div className="grid grid-cols-1 gap-2">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Professor</label>
                                  <select
                                    className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white outline-none focus:border-indigo-500"
                                    value={editActivity.teacherId}
                                    onChange={e => setEditActivity({ ...editActivity, teacherId: e.target.value })}
                                  >
                                    <option value="">Prof...</option>
                                    {data.teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                                  </select>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Matéria</label>
                                    <select
                                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white outline-none focus:border-indigo-500"
                                      value={editActivity.subjectId}
                                      onChange={e => setEditActivity({ ...editActivity, subjectId: e.target.value })}
                                    >
                                      <option value="">Mat...</option>
                                      {data.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                  </div>
                                  <div>
                                    <label className="text-[10px] font-bold text-slate-600 block mb-0.5">Turma</label>
                                    <select
                                      className="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-xs bg-white outline-none focus:border-indigo-500"
                                      value={editActivity.classId}
                                      onChange={e => setEditActivity({ ...editActivity, classId: e.target.value })}
                                    >
                                      <option value="">Tur...</option>
                                      {data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <label className="text-[10px] font-bold text-slate-600">Aulas:</label>
                                    <input
                                      type="number"
                                      min="1"
                                      max="10"
                                      className="w-16 border border-slate-300 rounded-lg px-2 py-1 text-xs text-center font-semibold bg-white"
                                      value={editActivity.quantity}
                                      onChange={e => setEditActivity({ ...editActivity, quantity: e.target.value === '' ? '' : parseInt(e.target.value, 10) })}
                                    />
                                  </div>
                                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editActivity.doubleLesson}
                                      onChange={e => setEditActivity({ ...editActivity, doubleLesson: e.target.checked })}
                                      className="h-3.5 w-3.5 rounded border-slate-300 text-purple-600"
                                    />
                                    <span>Aula dupla</span>
                                  </label>
                                </div>
                              </div>
                              <div className="flex justify-end gap-1.5 pt-1 border-t border-indigo-100">
                                <button
                                  type="button"
                                  onClick={cancelEditActivity}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                                >
                                  <X size={12} /> Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={saveEditActivity}
                                  className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                                >
                                  <Check size={12} /> Salvar
                                </button>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={act.id}
                            className="p-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-indigo-200 transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${subjectColor.swatch}`} />
                                <span className="font-semibold text-xs text-slate-800 truncate">
                                  {subject?.name || 'Matéria removida'}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 pl-4">
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                                  {cls?.name || 'Turma removida'}
                                </span>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                  <Clock size={10} className="text-slate-400" />
                                  {act.quantity} aula(s)
                                </span>
                                {act.doubleLesson && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-semibold">
                                    <Layers size={10} /> Dupla
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEditActivity(act)}
                                className="text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg transition-colors"
                                title="Editar atribuição"
                                aria-label="Editar atribuição"
                              >
                                <Pencil size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setData(prev => ({ ...prev, activities: prev.activities.filter(a => a.id !== act.id) }))}
                                className="text-slate-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                                title="Excluir atribuição"
                                aria-label="Excluir atribuição"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ActivitiesSection;
