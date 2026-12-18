import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  Layout, Settings, Clock, BookOpen, Calendar, Menu, X, ChevronLeft, ChevronRight, Upload, Download, AlertTriangle, Info, Edit3, Rocket, ChevronUp, ChevronDown, Printer, FileSpreadsheet
} from 'lucide-react';
import { DAYS } from './utils';
import { migrateData } from './services/DataMigration';
import { exportExcel } from './services/exporters';
import { cleanSchedule } from './services/scheduleHelpers';
import SidebarItem from './components/SidebarItem';
import TimeSettingsSection from './components/TimeSettingsSection';
import DataInputSection from './components/DataInputSection';
import ActivitiesSection from './components/ActivitiesSection';
import { useDisplayPeriods } from './hooks/useDisplayPeriods';
import TimetableSection from './components/TimetableSection';
import AgendaSection from './components/AgendaSection';
import AboutSection from './components/AboutSection';
import ManualEditSection from './components/ManualEditSection';
import ExportButtons from './components/ExportButtons';
import GenerateActionBar from './components/GenerateActionBar';
import GoogleSheetImportModal from './components/import/GoogleSheetImportModal';
import { useGradeData } from './hooks/useGradeData';

import { exportBackup, importBackup } from './services/stateService';
import { generateScheduleAsync, smartRepairAsync } from './services/scheduleService';
import { generateScheduleWithSolver } from './services/solverService';
import { validateSchedulePrerequisites } from './services/preFlightValidator';
import { isTeacherCompatibleWithShiftFilter } from './services/studyScheduleHelper';
import { mergeImportedData } from './services/spreadsheetImportService';
import {
  SCOPE_ALL,
  getAvailablePeriodsSummary,
  buildScopedData,
  mergeScopedSchedule,
  findCrossPeriodConflicts,
  parseScheduleKey,
} from './services/periodScopeService';

const GENERATION_SCOPE_STORAGE_KEY = 'grade_generation_scope';

const App = () => {
  // ── Estado global: persistência gerida pelo useGradeData via TanStack Query ──
  const { data, setData, calendarSettings, setCalendarSettings, isLoading } = useGradeData();


  // Restauração de navegação salva no localStorage (view, subView, viewMode, selectedEntity, sidebarOpen)
  const getInitialNav = () => {
    try {
      const raw = localStorage.getItem('app_nav');
      if (raw) {
        const parsed = JSON.parse(raw);
        // Always start collapsed (mobile/tablet/desktop)
        const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 1024;
        return {
          view: parsed.view || 'about',
          subView: parsed.subView || 'teachers',
          viewMode: parsed.viewMode || 'class',
          selectedEntity: parsed.selectedEntity || '',
          sidebarOpen: false
        };
      }
    } catch (e) {
      // ignore and fall back to defaults
    }
    // Default first load: open "Sobre o Sistema" (about) and sidebar collapsed
    return { view: 'about', subView: 'subjects', viewMode: 'class', selectedEntity: '', sidebarOpen: false };
  };
  const initialNav = getInitialNav();
  // Default view changed to 'generate' so Grade Inteligente is homepage
  const [view, setView] = useState(initialNav.view);
  const [subView, setSubView] = useState(initialNav.subView);
  const [sidebarOpen, setSidebarOpen] = useState(initialNav.sidebarOpen);
  const [generating, setGenerating] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [cspFailed, setCspFailed] = useState(false);
  const [isVerified, setIsVerified] = useState(false); // Controla se já verificou a grade
  const [hasVerifiedOnce, setHasVerifiedOnce] = useState(false);
  const [generationLog, setGenerationLog] = useState([]);
  const [viewMode, setViewMode] = useState(initialNav.viewMode);
  const [selectedEntities, setSelectedEntities] = useState(Array.isArray(initialNav.selectedEntity) ? initialNav.selectedEntity : (initialNav.selectedEntity ? [initialNav.selectedEntity] : []));
  const [filteredClassIds, setFilteredClassIds] = useState(null); // null = ALL, [] = NONE
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isClassFilterOpen, setIsClassFilterOpen] = useState(false); // Toggle for the class filter dropdown
  const dropdownRef = useRef(null);
  const classFilterRef = useRef(null); // Ref for Class Filter dropdown
  const workerRef = useRef(null);       // Ref para o Web Worker de geração de grade

  // Fechar dropdowns ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event) => {
      // Main Dropdown
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
      // Class Filter Dropdown
      if (classFilterRef.current && !classFilterRef.current.contains(event.target)) {
        setIsClassFilterOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);
  const [selectedShift, setSelectedShift] = useState('Todos');
  const [generationScope, setGenerationScope] = useState(() => {
    try {
      return localStorage.getItem(GENERATION_SCOPE_STORAGE_KEY) || SCOPE_ALL;
    } catch {
      return SCOPE_ALL;
    }
  });
  const [studyTeacherFilter, setStudyTeacherFilter] = useState(null); // null = Todos os Professores, [] = Nenhum
  const [isSheetImportOpen, setIsSheetImportOpen] = useState(false);
  // calendarSettings e setCalendarSettings agora vêm do useGradeData hook (acima)

  const periodSummary = useMemo(() => getAvailablePeriodsSummary(data), [data]);

  const handleChangeGenerationScope = useCallback((nextScope) => {
    const resolved = nextScope || SCOPE_ALL;
    setGenerationScope(resolved);
    try {
      localStorage.setItem(GENERATION_SCOPE_STORAGE_KEY, resolved);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (generationScope === SCOPE_ALL) return;
    const exists = periodSummary.periods.some((p) => p.shift === generationScope);
    if (!exists) {
      handleChangeGenerationScope(SCOPE_ALL);
    }
  }, [generationScope, periodSummary.periods, handleChangeGenerationScope]);

  const [showLog, setShowLog] = useState(true);


  const fileInputRef = useRef(null);
  const logContainerRef = useRef(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 1024);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 1024;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
      else setSidebarOpen(false); // Desktop starts collapsed
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Hook para calcular períodos de exibição (usado para exportação e visualização)
  const displayPeriods = useDisplayPeriods({
    data,
    viewMode,
    selectedEntity: selectedEntities[0]
  });

  const prevLogLength = useRef(0);

  // Auto-scroll inteligente: Topo ao iniciar, Fundo ao adicionar
  useEffect(() => {
    if (logContainerRef.current && generationLog.length > 0) {
      setTimeout(() => {
        if (logContainerRef.current) {
          // Se o log foi resetado (estava vazio e agora tem conteúdo), rolar para o topo (Título)
          if (prevLogLength.current === 0) {
            logContainerRef.current.scrollTop = 0;
          } else {
            // Se já tinha conteúdo e cresceu, rolar para o fundo (Acompanhar log)
            logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
          }
          prevLogLength.current = generationLog.length;
        }
      }, 100);
    } else if (generationLog.length === 0) {
      prevLogLength.current = 0;
    }
  }, [generationLog]);

  // Persiste navegação para manter a página/visualização após reload
  useEffect(() => {
    try {
      const nav = { view, subView, viewMode, selectedEntity: selectedEntities[0] || '', sidebarOpen }; // Manter compatibilidade com selectedEntity singular por enquanto no storage se quiser, ou mudar para selectedEntities
      localStorage.setItem('app_nav', JSON.stringify(nav));
    } catch (e) {
      // ignore quota or serialization errors
    }
  }, [view, subView, viewMode, selectedEntities, sidebarOpen]);

  // 🔴 FIX: Reset isVerified quando dados de config mudam (não quando schedule muda)
  useEffect(() => {
    // Se usuário alterou turmas, professores, matérias ou atividades, a grade atual pode estar inválida
    // Logo, precisa verificar novamente antes de regenerar
    setIsVerified(false);
  }, [
    data.classes?.length,
    data.teachers?.length,
    data.subjects?.length,
    data.activities?.length,
    data.timeSlots?.length
  ]);

  // 🔴 FIX 2.0: Reset isVerified quando schedule é modificada manualmente
  useEffect(() => {
    // Se usuário editou manualmente a grade em "Edição Manual", a verificação anterior fica inválida
    setIsVerified(false);
  }, [Object.keys(data.schedule || {}).length]); // Monitora mudanças na quantidade de aulas

  // ✅ REMOVIDO: useEffect de carregamento do localStorage (useGradeData hook via TanStack Query)
  // ✅ REMOVIDO: useEffect de salvamento de `data` (useGradeData hook via persistQueryClient)
  // ✅ REMOVIDO: useEffect de salvamento de `calendarSettings` (useGradeData hook via persistQueryClient)

  const handleExportState = useCallback(() => {
    // Exporta versão 2 com dados e configurações de calendário
    const backup = {
      version: 2,
      data: data,
      calendarSettings: calendarSettings,
      exportedAt: new Date().toISOString()
    };
    exportBackup(backup);
  }, [data, calendarSettings]);

  const handleImportState = useCallback((e) => {
    setGenerationLog([]); // Limpar log ao iniciar restauração
    const file = e.target.files[0];
    if (!file) return;

    importBackup(file, (rawParsed) => {
      // Verifica se é o formato novo (v2) ou legado (v1 direct data)
      let importedData = rawParsed;
      let importedCalendar = null;

      if (rawParsed.version === 2 && rawParsed.data) {
        importedData = rawParsed.data;
        importedCalendar = rawParsed.calendarSettings;
      }

      // 1. Migrar para garantir formato atual (v1 data -> v2 structures)
      let newData = migrateData(importedData);

      if (newData) {
        // 2. Limpar (apenas se tiver dados mínimos válidos, senão cleanSchedule protege)
        if (newData.schedule) {
          const cleaned = cleanSchedule(newData);
          newData.schedule = cleaned;
        }
        setData(newData);
      }

      // 3. Restaurar configurações de calendário se existirem
      if (importedCalendar) {
        setCalendarSettings(prev => ({ ...prev, ...importedCalendar }));
      }
    });
    setIsVerified(false); // Ao restaurar, volta para modo "Verificar"

    // Reset input value to allow re-importing same file if needed
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleConfirmSheetImport = useCallback((importedData, { strategy } = {}) => {
    setData((prev) =>
      strategy === 'merge' ? mergeImportedData(prev, importedData) : importedData
    );
    setSelectedEntities([]);
    setStudyTeacherFilter(null);
    setIsVerified(false);
    setHasVerifiedOnce(true);
    setShowLog(true);
    setGenerationLog([
      '✅ Planilha importada com sucesso!',
      `   • ${(importedData.timeSlots || []).filter((s) => s.type === 'aula').length} horário(s) de aula | ${(importedData.subjects || []).length} matéria(s) | ${(importedData.classes || []).length} turma(s) | ${(importedData.teachers || []).length} professor(es)`,
      `   • ${(importedData.activities || []).length} atribuição(ões) (${(importedData.activities || []).reduce((sum, a) => sum + (Number(a.quantity) || 0), 0)} aula(s)/semana)`,
      '',
      '💡 Próximo passo: clique em "Gerar Grade Flash" (ou "Gerar Grade Local") acima para gerar a grade.',
    ]);
    setView('generate');
  }, [setData]);

  const verifySchedule = useCallback(() => {
    const {
      isScoped,
      scopedData,
      preservedSchedule,
      externalBlockedSlotsCount,
    } = buildScopedData(data, generationScope, { includeTargetSchedule: true });
    const headerMsg = isScoped
      ? `🔍 Verificando grade do período: ${generationScope}...`
      : '🔍 Verificando grade restaurada...';

    setShowLog(true);
    setGenerating(true);
    setGenerationLog([headerMsg]);

    setTimeout(() => {
      // Forçar rolagem para o topo ao iniciar
      if (logContainerRef.current) {
        logContainerRef.current.scrollTop = 0;
      }

      const log = [headerMsg];
      const targetSchedule = scopedData.schedule || {};
      const preservedCount = Object.keys(preservedSchedule || {}).length;

      if (Object.keys(targetSchedule).length === 0) {
        const preCheck = validateSchedulePrerequisites(scopedData, {
          scopeShift: generationScope,
          externalBlockedSlotsCount,
        });
        setShowLog(true);
        setGenerationLog(preCheck.logLines);
        setIsVerified(preCheck.canGenerate);
        setHasVerifiedOnce(true);
        setGenerating(false);
        return;
      }

      if (isScoped && preservedCount > 0) {
        log.push(`🔒 ${preservedCount} aula(s) em outros períodos (preservadas neste escopo).`);
      }

      // PRÉ-PROCESSAR: Criar mapas para lookups O(1) em vez de O(n)
      const classMap = new Map((scopedData.classes || []).map(c => [c.id, c]));
      const subjectMap = new Map((scopedData.subjects || []).map(s => [s.id, s]));
      const teacherMap = new Map((scopedData.teachers || []).map(t => [t.id, t]));

      // Mapeamento extra para verificar conflito por NOME (Segunda Camada)
      const teacherNameMap = new Map(); // name -> id (apenas para referência reversa se precisar)
      (scopedData.teachers || []).forEach(t => {
        if (t.name) teacherNameMap.set(t.name.trim(), t.id);
      });

      const totalSlots = Object.keys(targetSchedule).length;
      log.push(
        isScoped
          ? `✅ Período ${generationScope} contém ${totalSlots} aula(s) alocada(s).`
          : `✅ Grade contém ${totalSlots} aula(s) alocada(s).`
      );

      // Validar se alguma aula foi colocada fora do horário permitido da turma
      const invalidSlots = [];
      for (const [key, entry] of Object.entries(targetSchedule)) {
        const { classId, dayStr, dayIdx, slotIdx } = parseScheduleKey(key, entry);
        const classData = classMap.get(classId);
        const slot = scopedData.timeSlots[slotIdx];

        if (!classData || !slot || Number.isNaN(slotIdx)) continue;

        const slotId = slot.id || String(slotIdx);
        let allowed = true;

        if (classData.activeSlotsByDay && Object.keys(classData.activeSlotsByDay).length > 0) {
          const activeForDay = dayIdx >= 0 ? classData.activeSlotsByDay[dayIdx] : null;
          if (!activeForDay || !activeForDay.includes(slotId)) {
            allowed = false;
          }
        } else if (classData.activeSlots && Array.isArray(classData.activeSlots) && classData.activeSlots.length > 0) {
          if (!classData.activeSlots.includes(slotId)) {
            allowed = false;
          }
        }

        if (!allowed) {
          const className = classData?.name || classId;
          const subjectName = subjectMap.get(entry.subjectId)?.name || entry.subjectId;
          const timeLabel = `${dayStr} ${slot.start || '?'}-${slot.end || '?'}`;
          invalidSlots.push(`${className} - ${subjectName} em ${timeLabel}`);
        }
      }

      if (invalidSlots.length > 0) {
        log.push('⚠️ Há aulas em horários/dias não permitidos para a turma:');
        invalidSlots.slice(0, 10).forEach(item => log.push(`   • ${item}`));
        if (invalidSlots.length > 10) {
          log.push(`   ... mais ${invalidSlots.length - 10} ocorrência(s).`);
        }
      }

      // 🔴 FIX: Detectar aulas alocadas em turmas SEM horários definidos
      const classesWithAulesButNoSlots = [];
      const classesWithAules = new Set();
      
      for (const [key, entry] of Object.entries(targetSchedule)) {
        classesWithAules.add(entry.classId);
      }
      
      for (const classId of classesWithAules) {
        const classData = classMap.get(classId);
        if (!classData) continue;
        
        const hasActiveSlotsByDay = classData.activeSlotsByDay && Object.keys(classData.activeSlotsByDay).length > 0;
        const hasActiveSlots = classData.activeSlots && Array.isArray(classData.activeSlots) && classData.activeSlots.length > 0;
        
        // Se turma não tem horários definidos mas tem aulas, é um problema!
        if (!hasActiveSlotsByDay && !hasActiveSlots) {
          classesWithAulesButNoSlots.push(classData.name || classId);
        }
      }
      
      if (classesWithAulesButNoSlots.length > 0) {
        log.push('');
        log.push('🚨 ERRO CRÍTICO: Aulas alocadas em turmas SEM horários definidos!');
        log.push('As seguintes turmas têm aulas, mas não têm horários ativos:');
        classesWithAulesButNoSlots.forEach(name => log.push(`   • ${name}`));
        log.push('');
        log.push('⚠️ Essas aulas são INVÁLIDAS e não devem estar na grade.');
        log.push('🔧 Solução:');
        log.push('   1. Edite cada turma em "Dados" → "Turmas"');
        log.push('   2. Marque os horários permitidos para cada turma');
        log.push('   3. Regenere a grade com "Gerar Grade" ou "Gerar Grade Flash"');
      }

      // === CONFLITOS COM OUTROS PERÍODOS (modo independente) ===
      if (isScoped && preservedCount > 0) {
        const crossConflicts = findCrossPeriodConflicts(targetSchedule, preservedSchedule, data);
        if (crossConflicts.length > 0) {
          log.push('');
          log.push(`🚨 CONFLITOS COM OUTROS PERÍODOS (${crossConflicts.length}):`);
          crossConflicts.slice(0, 10).forEach((c) => {
            log.push(
              `   • Prof. ${c.teacherName} em ${c.dayLabel}: ${c.targetClassName} (${c.targetTimeLabel}) conflita com ${c.preservedClassName} (${c.preservedTimeLabel})`
            );
          });
          if (crossConflicts.length > 10) {
            log.push(`   ... mais ${crossConflicts.length - 10} conflito(s).`);
          }
          log.push(`   💡 Use "Análise e Ajuste" em ${generationScope} para realocar sem alterar os outros períodos.`);
        }
      }

      // === SEGUNDA CAMADA: VERIFICAÇÃO DE CONFLITO POR NOME DE PROFESSOR ===
      const allocationsByName = {}; // Key: "TeacherName|Day|Slot" -> [ {class, subject} ... ]
      const nameConflicts = [];

      for (const [key, entry] of Object.entries(targetSchedule)) {
        if (!entry.teacherId) continue;

        const teacher = teacherMap.get(entry.teacherId);
        if (!teacher || !teacher.name) continue; // Pula se não achou professor ou sem nome

        const teacherName = teacher.name.trim(); // Normaliza nome

        const { dayIdx, slotIdx } = parseScheduleKey(key, entry);
        if (dayIdx === undefined || dayIdx === -1 || slotIdx === undefined || isNaN(slotIdx)) continue;

        const timeKey = `${dayIdx}-${slotIdx}`;
        const checkKey = `${teacherName}|${timeKey}`;

        if (!allocationsByName[checkKey]) {
          allocationsByName[checkKey] = [];
        }

        allocationsByName[checkKey].push({
          classId: entry.classId,
          subjectId: entry.subjectId,
          key: key
        });
      }

      for (const [checkKey, entries] of Object.entries(allocationsByName)) {
        if (entries.length > 1) {
          const [tName, tKey] = checkKey.split('|');
          const [dIdxStr, sIdxStr] = tKey.split('-');
          const dIdx = parseInt(dIdxStr);
          const sIdx = parseInt(sIdxStr);

          const slotLabel = scopedData.timeSlots[sIdx]
            ? `${scopedData.timeSlots[sIdx].start}-${scopedData.timeSlots[sIdx].end}`
            : `Slot ${sIdx}`;
          const dayLabel = DAYS[dIdx];

          const classesInvolved = entries.map(e => classMap.get(e.classId)?.name || e.classId).join(', ');

          nameConflicts.push(`Prof. ${tName} em ${dayLabel} ${slotLabel} (Turmas: ${classesInvolved})`);
        }
      }

      if (nameConflicts.length > 0) {
        log.push('');
        log.push('🚨 CONFLITOS DE PROFESSOR (POR NOME):');
        log.push('   O mesmo professor está alocado em mais de uma turma no mesmo horário.');
        nameConflicts.forEach(c => log.push(`   • ${c}`));
        log.push('   💡 Use "Análise e Ajuste" para remover as duplicatas automaticamente.');
      }

      // Coletar todas as alocações por (matéria-turma-professor)
      const makeActivityKey = (classId, subjectId, teacherId) => `${classId}::${subjectId}::${teacherId || 'none'}`;
      const parseActivityKey = (key) => {
        const [classId, subjectId, teacherId] = key.split('::');
        return { classId, subjectId, teacherId };
      };

      const allocations = {};
      for (const [key, entry] of Object.entries(targetSchedule)) {
        if (!entry.classId || !entry.subjectId) {
          continue;
        }
        const actKey = makeActivityKey(entry.classId, entry.subjectId, entry.teacherId);
        if (!allocations[actKey]) {
          allocations[actKey] = [];
        }
        allocations[actKey].push({ key, entry });
      }

      // Verifica pendências baseado em (matéria-turma-professor)
      const demandMap = {};
      for (const activity of scopedData.activities) {
        const key = makeActivityKey(activity.classId, activity.subjectId, activity.teacherId);
        if (!demandMap[key]) demandMap[key] = { totalNeeded: 0, activity };
        demandMap[key].totalNeeded += Number(activity.quantity) || 0;
      }

      let pending = 0;
      let excess = 0;
      const excessDetails = [];
      const pendingDetails = [];

      for (const [key, demand] of Object.entries(demandMap)) {
        const allocated = allocations[key]?.length || 0;
        if (allocated < demand.totalNeeded) {
          const missing = demand.totalNeeded - allocated;
          pending += missing;
          const { classId, subjectId, teacherId } = parseActivityKey(key);
          const className = classMap.get(classId)?.name || classId;
          const subjectName = subjectMap.get(subjectId)?.name || subjectId;
          const teacherName = teacherId !== 'none'
            ? (teacherMap.get(teacherId)?.name || teacherId)
            : 'Sem professor';
          pendingDetails.push({
            subject: subjectName,
            class: className,
            teacher: teacherName,
            allocated,
            expected: demand.totalNeeded,
            missing
          });
        } else if (allocated > demand.totalNeeded) {
          const excessQty = allocated - demand.totalNeeded;
          excess += excessQty;
          const { classId, subjectId, teacherId } = parseActivityKey(key);
          const className = classMap.get(classId)?.name || classId;
          const subjectName = subjectMap.get(subjectId)?.name || subjectId;
          const teacherName = teacherId !== 'none'
            ? (teacherMap.get(teacherId)?.name || teacherId)
            : 'Sem professor';

          // Coletar localização (dia/horário) das aulas excedentes
          const locations = allocations[key].map(alloc => {
            const { dayStr, slotIdx } = parseScheduleKey(alloc.key, alloc.entry);
            const slot = scopedData.timeSlots[slotIdx];
            const dayName = targetSchedule[alloc.key]?.dayLabel || dayStr || 'Dia?';
            return `${dayName} ${slot?.start || '?'}-${slot?.end || '?'}`;
          });

          excessDetails.push({
            subject: subjectName,
            class: className,
            teacher: teacherName,
            allocated,
            expected: demand.totalNeeded,
            excessQty,
            locations
          });
        }
      }

      if (pending > 0) {
        log.push(`⚠️ ${pending} aula(s) pendente(s):`);
        pendingDetails.forEach(d => {
          log.push(`   • ${d.subject} - ${d.class}: ${d.allocated}/${d.expected} (faltam ${d.missing}) - Prof: ${d.teacher}`);
        });
      }

      if (excess > 0) {
        log.push(`⚠️ ${excess} aula(s) excedente(s):`);
        excessDetails.forEach(d => {
          log.push(`   • ${d.subject} - ${d.class} (Prof: ${d.teacher}): ${d.allocated} alocada(s), ${d.expected} esperada(s)`);
          log.push(`      Excesso: ${d.excessQty} aula(s) em: ${d.locations.join(', ')}`);
        });
      }

      if (pending === 0 && excess === 0) {
        log.push(
          isScoped
            ? `✅ Grade do período ${generationScope} está completa e balanceada!`
            : '✅ Grade está completa e balanceada!'
        );
      } else {
        log.push('💡 Use "Análise e Ajuste" para corrigir pendências/excessos.');
      }

      // === ANÁLISE DE SATISFAÇÃO POR ENTIDADE ===
      // Mostrar apenas se estiver tudo perfeito para não poluir
      if (pending === 0 && excess === 0) {
        log.push('');
        log.push(`📋 ANÁLISE DE SATISFAÇÃO${isScoped ? ` (${generationScope})` : ''}`);

        // Satisfação por Professor
        log.push('');
        log.push('👨‍🏫 Status por Professor:');
        const teacherStatus = new Map();
        for (const activity of scopedData.activities) {
          const teacherId = activity.teacherId || 'nenhum';
          if (!teacherStatus.has(teacherId)) {
            const t = teacherMap.get(teacherId);
            teacherStatus.set(teacherId, {
              name: t?.name || teacherId,
              expected: 0,
              allocated: 0
            });
          }
          const qty = Number(activity.quantity) || 0;
          teacherStatus.get(teacherId).expected += qty;
        }

        for (const [key, entry] of Object.entries(allocations)) {
          const { teacherId } = parseActivityKey(key);
          const actualTeacherId = teacherId === 'none' ? 'nenhum' : teacherId;
          if (teacherStatus.has(actualTeacherId)) {
            teacherStatus.get(actualTeacherId).allocated += entry.length;
          }
        }

        for (const [_, status] of teacherStatus) {
          const pct = status.expected > 0 ? Math.round((status.allocated / status.expected) * 100) : 100;
          const emoji = pct === 100 ? '✅' : pct >= 80 ? '⚠️' : '❌';
          log.push(`   ${emoji} ${status.name}: ${status.allocated}/${status.expected} aulas (${pct}%)`);
        }

        // Satisfação por Disciplina
        log.push('');
        log.push('📚 Status por Disciplina:');
        const subjectStatus = new Map();
        for (const activity of scopedData.activities) {
          const subjectId = activity.subjectId;
          if (!subjectStatus.has(subjectId)) {
            const s = subjectMap.get(subjectId);
            subjectStatus.set(subjectId, { name: s?.name || subjectId, expected: 0, allocated: 0 });
          }
          const qty = Number(activity.quantity) || 0;
          subjectStatus.get(subjectId).expected += qty;
        }

        for (const [key, entry] of Object.entries(allocations)) {
          const { subjectId } = parseActivityKey(key);
          if (subjectStatus.has(subjectId)) {
            subjectStatus.get(subjectId).allocated += entry.length;
          }
        }

        for (const [_, status] of subjectStatus) {
          const pct = status.expected > 0 ? Math.round((status.allocated / status.expected) * 100) : 100;
          const emoji = pct === 100 ? '✅' : pct >= 80 ? '⚠️' : '❌';
          log.push(`   ${emoji} ${status.name}: ${status.allocated}/${status.expected} aulas (${pct}%)`);
        }

        // Satisfação por Turma
        log.push('');
        log.push('🏫 Status por Turma (Aulas + Disciplinas):');
        const classStatus = new Map();
        const classSubjects = new Map(); // Rastrear disciplinas únicas por turma

        for (const activity of scopedData.activities) {
          const classId = activity.classId;
          if (!classStatus.has(classId)) {
            const c = classMap.get(classId);
            classStatus.set(classId, { name: c?.name || classId, expected: 0, allocated: 0 });
            classSubjects.set(classId, new Set());
          }
          const qty = Number(activity.quantity) || 0;
          classStatus.get(classId).expected += qty;
          classSubjects.get(classId).add(activity.subjectId);
        }

        for (const [key, entry] of Object.entries(allocations)) {
          const { classId } = parseActivityKey(key);
          if (classStatus.has(classId)) {
            classStatus.get(classId).allocated += entry.length;
          }
        }

        for (const [classId, status] of classStatus) {
          const pct = status.expected > 0 ? Math.round((status.allocated / status.expected) * 100) : 100;
          const emoji = pct === 100 ? '✅' : pct >= 80 ? '⚠️' : '❌';
          const uniqueSubjects = classSubjects.get(classId)?.size || 0;
          log.push(`   ${emoji} ${status.name}: ${status.allocated}/${status.expected} aulas | ${uniqueSubjects} disciplina(s)`);
        }
      }

      // === ANÁLISE DE SLOTS LIVRES ===
      const slotsDetails = [];

      // Contar slots usados por turma (otimizado)
      const usedByClass = new Map();
      for (const entry of Object.values(targetSchedule)) {
        if (entry.classId) {
          usedByClass.set(entry.classId, (usedByClass.get(entry.classId) || 0) + 1);
        }
      }

      // Calcular slots livres por turma
      let totalPossible = 0;
      let totalUsed = 0;
      const freeSlotsWarn = [];
      for (const cls of (scopedData.classes || [])) {
        // Total de slots = contagem REAL de slots permitidos por dia, não soma de IDs
        let totalSlots = 0;
        if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
          // activeSlotsByDay[dayIdx] é um ARRAY de IDs permitidos, contar o .length de cada
          for (const daySlots of Object.values(cls.activeSlotsByDay)) {
            if (Array.isArray(daySlots)) {
              totalSlots += daySlots.length;
            }
          }
        } else if (cls.activeSlots && Array.isArray(cls.activeSlots)) {
          // Fallback legado: activeSlots aplicável a todos os dias
          totalSlots = cls.activeSlots.length * DAYS.length;
        } else {
          // Sem informação: assumir 7 aulas/dia
          totalSlots = 7 * DAYS.length;
        }

        const usedSlots = usedByClass.get(cls.id) || 0;
        const freeSlots = totalSlots - usedSlots;

        totalPossible += totalSlots;
        totalUsed += usedSlots;

        const pct = totalSlots > 0 ? Math.round((usedSlots / totalSlots) * 100) : 0;
        slotsDetails.push(`   ${cls.name}: ${usedSlots}/${totalSlots} ocupado(s) (${freeSlots} livre(s), ${100 - pct}% disponível)`);

        // Se há slots livres, marcar para alerta específico
        if (freeSlots > 0) {
          freeSlotsWarn.push(`${cls.name}: ${freeSlots} slot(s) livre(s)`);
        }
      }

      if (pending === 0 && excess === 0) {
        log.push('');
        log.push('📊 ANÁLISE DE SLOTS:');
        slotsDetails.forEach(line => log.push(line));

        if (totalPossible > 0) {
          const gridPct = Math.round((totalUsed / totalPossible) * 100);
          const freeTotal = totalPossible - totalUsed;
          log.push(`   TOTAL: ${totalUsed}/${totalPossible} slots ocupados (${freeTotal} livres, ${100 - gridPct}% capacidade disponível)`);
        }
      }

      if (freeSlotsWarn.length > 0) {
        log.push('⚠️ Slots livres não utilizados (verifique se deveriam virar pendência):');
        freeSlotsWarn.slice(0, 10).forEach(item => log.push(`   • ${item}`));
        if (freeSlotsWarn.length > 10) {
          log.push(`   ... mais ${freeSlotsWarn.length - 10} turma(s) com slots livres.`);
        }
      }

      // Mapa diário por turma no escopo
      const dailyCountByClass = new Map();
      for (const cls of (scopedData.classes || [])) {
        dailyCountByClass.set(cls.id, Array(DAYS.length).fill(0));
      }

      for (const [scheduleKey, entry] of Object.entries(targetSchedule)) {
        const { classId, dayIdx } = parseScheduleKey(scheduleKey, entry);
        if (classId && dayIdx >= 0 && dayIdx < DAYS.length && dailyCountByClass.has(classId)) {
          const arr = dailyCountByClass.get(classId);
          arr[dayIdx] = (arr[dayIdx] || 0) + 1;
        }
      }
      log.push('');
      log.push('🗓️ Aulas por dia:');
      for (const cls of (scopedData.classes || [])) {
        // Recalcular com validação: apenas contar aulas que estão em slots permitidos
        const dailyByDay = Array(DAYS.length).fill(0);
        const validAllocations = new Map(); // rastrear o que é válido

        for (const [scheduleKey, entry] of Object.entries(targetSchedule)) {
          if (entry.classId !== cls.id) continue;

          const { dayIdx, slotIdx } = parseScheduleKey(scheduleKey, entry);
          if (dayIdx < 0 || dayIdx >= DAYS.length || Number.isNaN(slotIdx)) continue;

          const slot = scopedData.timeSlots[slotIdx];
          if (!slot) continue;

          const slotId = slot.id || String(slotIdx);
          let isValidForDay = false;

          // Validar se slot está permitido neste dia específico
          if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
            const activeForDay = cls.activeSlotsByDay[dayIdx];
            if (activeForDay && Array.isArray(activeForDay) && activeForDay.includes(slotId)) {
              isValidForDay = true;
            }
          } else if (cls.activeSlots && Array.isArray(cls.activeSlots) && cls.activeSlots.includes(slotId)) {
            // Fallback: se só tem activeSlots (sem dia específico), é válido se está em activeSlots
            isValidForDay = true;
          }

          if (isValidForDay) {
            dailyByDay[dayIdx]++;
            validAllocations.set(scheduleKey, true);
          }
        }

        const weekly = dailyByDay.reduce((a, b) => a + b, 0);
        const parts = dailyByDay.map((n, idx) => `${DAYS[idx].slice(0, 3)}:${n}`);

        // Calcular esperado corretamente
        let expectedPerDay = 7;
        let expectedWeekly = 35;
        if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
          const firstDaySlots = Object.values(cls.activeSlotsByDay)[0];
          expectedPerDay = Array.isArray(firstDaySlots) ? firstDaySlots.length : 7;
          expectedWeekly = 0;
          for (const daySlots of Object.values(cls.activeSlotsByDay)) {
            if (Array.isArray(daySlots)) expectedWeekly += daySlots.length;
          }
        } else if (cls.activeSlots && Array.isArray(cls.activeSlots)) {
          expectedPerDay = cls.activeSlots.length;
          expectedWeekly = expectedPerDay * DAYS.length;
        }

        log.push(`   ${cls.name}: ${weekly}/${expectedWeekly} semanais | ${parts.join(' ')}`);
      }

      log.push('');
      log.push('Legenda: ✅ = 100% | ⚠️ = 80-99% | ❌ = < 80%');

      setGenerationLog(log);
      setIsVerified(true); // Marca como verificado
      setHasVerifiedOnce(true);
      setGenerating(false);
    }, 100);
  }, [data, generationScope]);

  const generateSchedule = useCallback(() => {
    const {
      isScoped,
      scopedData,
      preservedSchedule,
      externalBlockedSlotsCount,
    } = buildScopedData(data, generationScope, { includeTargetSchedule: false });

    const preCheck = validateSchedulePrerequisites(scopedData, {
      scopeShift: generationScope,
      externalBlockedSlotsCount,
    });
    if (!preCheck.canGenerate) {
      setShowLog(true);
      setGenerationLog(preCheck.logLines);
      setIsVerified(false);
      return;
    }

    setShowLog(true);
    setIsVerified(true); // Ao gerar, marca como verificado
    setHasVerifiedOnce(true);

    // Terminar worker anterior (se o utilizador clicou novamente antes de terminar)
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    // Limpar apenas o escopo alvo imediatamente (preserva os demais períodos quando independente)
    setData(prev => ({
      ...prev,
      schedule: isScoped
        ? mergeScopedSchedule(prev.schedule, {}, generationScope, prev.classes, prev.timeSlots)
        : {},
      scheduleConflicts: [],
    }));

    // Pass clean scoped data to the generator to ensure no ghost conflicts
    const cleanData = { ...scopedData, schedule: {}, scheduleConflicts: [] };
    workerRef.current = generateScheduleAsync(
      cleanData,
      setData,
      setGenerationLog,
      setGenerating,
      {
        scopeShift: generationScope,
        preservedCount: Object.keys(preservedSchedule || {}).length,
      }
    );
  }, [data, setData, generationScope]);

  const generateScheduleCsp = useCallback(async () => {
    const {
      isScoped,
      scopedData,
      preservedSchedule,
      externalBlockedSlotsCount,
    } = buildScopedData(data, generationScope, { includeTargetSchedule: false });

    const preCheck = validateSchedulePrerequisites(scopedData, {
      scopeShift: generationScope,
      externalBlockedSlotsCount,
    });
    if (!preCheck.canGenerate) {
      setShowLog(true);
      setGenerationLog(preCheck.logLines);
      setIsVerified(false);
      return;
    }

    setShowLog(true);
    // Terminar worker local anterior para evitar concorrência de engines
    if (workerRef.current) {
      workerRef.current.terminate();
      workerRef.current = null;
    }

    const preservedCount = Object.keys(preservedSchedule || {}).length;
    setCspFailed(false);
    setGenerating(true);
    setGenerationLog(
      isScoped
        ? [
            `🧠 Iniciando geração com Motor CSP (OR-Tools) — Período: ${generationScope}...`,
            ...(preservedCount > 0
              ? [
                  `🔒 ${preservedCount} aula(s) de outros períodos serão preservadas${
                    externalBlockedSlotsCount > 0
                      ? ` (${externalBlockedSlotsCount} horário(s) de professor(es) bloqueados para evitar conflitos)`
                      : ''
                  }.`,
                ]
              : []),
          ]
        : ['🧠 Iniciando geração com Motor CSP (OR-Tools via API Python)...']
    );

    try {
      const cleanData = { ...scopedData, schedule: {}, scheduleConflicts: [] };
      const schedule = await generateScheduleWithSolver(cleanData, (line) => {
        setGenerationLog(prev => [...prev, line]);
      });

      setData(prev => ({
        ...prev,
        schedule: isScoped
          ? mergeScopedSchedule(prev.schedule, schedule, generationScope, prev.classes, prev.timeSlots)
          : schedule,
        scheduleConflicts: [],
      }));
      setIsVerified(true);
      setHasVerifiedOnce(true);
      const scopeCount = Object.keys(schedule).length;
      setGenerationLog(prev => [
        ...prev,
        isScoped
          ? `🎯 Grade do período ${generationScope} gerada com sucesso via CSP (demais períodos preservados).`
          : '🎯 Grade gerada com sucesso via CSP.',
        isScoped
          ? `📦 Alocações em ${generationScope}: ${scopeCount} | Total na escola: ${preservedCount + scopeCount}`
          : `📦 Total de alocações: ${scopeCount}`
      ]);
    } catch (error) {
      setCspFailed(true);
      setGenerationLog(prev => [
        ...prev,
        `❌ Erro no Motor CSP: ${error?.message || 'Falha desconhecida.'}`,
        '➡️ Caso necessário, use Edição Manual para ajustes finais.'
      ]);
      setIsVerified(false);
    } finally {
      setGenerating(false);
    }
  }, [data, setData, generationScope]);

  // Cleanup: terminar worker se o componente for desmontado durante uma geração
  useEffect(() => {
    return () => {
      if (workerRef.current) {
        workerRef.current.terminate();
        workerRef.current = null;
      }
    };
  }, []);

  const handleSmartRepair = useCallback(() => {
    setShowLog(true);
    return smartRepairAsync(data, setData, setGenerationLog, setRepairing, {
      scopeShift: generationScope,
    });
  }, [data, setData, generationScope]);

  const hasSchedule = Object.keys(data.schedule || {}).length > 0;
  const flashButtonLabel = generating ? 'Gerando Grade Flash...' : 'Gerar Grade Flash';
  const legacyButtonLabel = generating ? 'Gerando Grade...' : 'Gerar Grade';
  const verifyButtonLabel = generating ? 'Verificando...' : 'Verificar';
  const repairButtonLabel = repairing ? 'Analisando...' : 'Análise e Ajuste';
  const actionButtonClass = 'bg-blue-900 text-white px-4 py-2 rounded hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors';
  const actionButtonCompactClass = 'bg-blue-900 text-white px-3 py-1.5 text-xs rounded hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors';
  const actionCaptionClass = 'text-[11px] leading-snug text-slate-500 max-w-[13rem]';

  const isElectron = typeof window !== 'undefined' && window.grade;

  return (
    <div className="flex h-screen bg-slate-100 font-sans text-slate-900 overflow-hidden">
      {/* Overlay para fechar sidebar em mobile/tablet */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/30 z-40"
          onClick={() => setSidebarOpen(false)}
          aria-label="Fechar menu"
        />
      )}
      <aside className={`bg-white border-r border-slate-200 flex flex-col shadow-lg transition-all duration-300 ease-in-out ${isMobile ? (sidebarOpen ? 'w-64 z-50' : 'w-0') : sidebarOpen ? 'w-64' : 'w-16'} lg:relative shrink-0`}>
        <div className={`border-b border-slate-100 flex items-center ${sidebarOpen ? 'p-6 justify-between' : 'p-3 justify-center'} overflow-hidden whitespace-nowrap ${isMobile && !sidebarOpen ? 'hidden' : ''}`}>
          <div className="flex items-center gap-2 text-indigo-700 mb-1">
            <Layout className="w-6 h-6 shrink-0" />
            {sidebarOpen && (
              <div className="flex flex-col">
                <span className="font-extrabold text-xl tracking-tight leading-none">Grade Inteligente</span>
                <span className="text-[10px] uppercase tracking-widest text-indigo-400 font-bold mt-0.5">Atualizado em {__BUILD_DATE__}</span>
              </div>
            )}
          </div>
          {sidebarOpen && isMobile && (
            <button onClick={() => setSidebarOpen(false)} className="text-slate-400 hover:text-slate-600" title="Fechar">
              <X size={20} />
            </button>
          )}
          {sidebarOpen && !isMobile && (
            <button onClick={() => setSidebarOpen(false)} className="text-slate-400 hover:text-slate-600" title="Colapsar">
              <ChevronLeft size={20} />
            </button>
          )}
          {!sidebarOpen && !isMobile && (
            <button onClick={() => setSidebarOpen(true)} className="text-slate-400 hover:text-slate-600" title="Expandir">
              <ChevronRight size={20} />
            </button>
          )}
        </div>
        {/* Botão de toggle lateral (desktop) */}
        {!isMobile && (
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title={sidebarOpen ? 'Colapsar' : 'Expandir'}
            className={`absolute top-1/2 -translate-y-1/2 right-[-14px] bg-white border border-slate-200 shadow-sm rounded-full p-1 text-slate-500 hover:text-slate-700 hover:border-slate-300 transition-colors ${sidebarOpen ? '' : ''} ${isMobile && !sidebarOpen ? 'hidden' : ''}`}
            aria-label={sidebarOpen ? 'Colapsar menu lateral' : 'Expandir menu lateral'}
          >
            {sidebarOpen ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
          </button>
        )}
        <div className={`flex-1 py-4 space-y-1 overflow-hidden whitespace-nowrap overflow-y-auto ${isMobile && !sidebarOpen ? 'hidden' : ''}`}>
          {sidebarOpen && <div className="px-4 pb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">Menu Principal</div>}
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Info} label="Sobre o Sistema" active={view === 'about'} onClick={() => { setView('about'); if (isMobile) setSidebarOpen(false); }} />
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Clock} label="Configure os Horários" active={view === 'data' && subView === 'timeSettings'} onClick={() => { setView('data'); setSubView('timeSettings'); if (isMobile) setSidebarOpen(false); }} />
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Settings} label="Cadastro" active={view === 'data' && subView !== 'timeSettings'} onClick={() => { setView('data'); setSubView('subjects'); if (isMobile) setSidebarOpen(false); }} />
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={BookOpen} label="Atribuições" active={view === 'activities'} onClick={() => { setView('activities'); if (isMobile) setSidebarOpen(false); }} />
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Rocket} label="Gerar/Visualizar" active={view === 'generate'} onClick={() => { setView('generate'); if (isMobile) setSidebarOpen(false); }} />
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Edit3} label="Edição Manual" active={view === 'manualEdit'} onClick={() => { setView('manualEdit'); if (isMobile) setSidebarOpen(false); }} />
          <div className="my-4 border-t border-slate-100"></div>
          {sidebarOpen && <div className="px-4 pb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">Operações</div>}
          <SidebarItem collapsed={!sidebarOpen && !isMobile} icon={Calendar} label="Agenda e Grade" active={view === 'agenda'} onClick={() => { setView('agenda'); if (isMobile) setSidebarOpen(false); }} />
          <div className="my-4 border-t border-slate-100"></div>
          {sidebarOpen && <div className="px-4 pb-2 text-xs font-bold text-slate-400 uppercase tracking-wider">Contato</div>}
          <a href="https://github.com/binarymath" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-2.5 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 rounded-md transition-colors mx-2">
            <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
            </svg>
            {sidebarOpen && <span className="font-medium">GitHub</span>}
          </a>
          <a href="https://www.linkedin.com/in/fabiomatech/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-4 py-2.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700 rounded-md transition-colors mx-2">
            <svg className="w-5 h-5 shrink-0" fill="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
            </svg>
            {sidebarOpen && <span className="font-medium">LinkedIn</span>}
          </a>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-slate-100 transition-all duration-300">
        <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 lg:px-8 shadow-sm z-0 relative shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            {isMobile && !sidebarOpen && (
              <button onClick={() => setSidebarOpen(true)} className="p-2 -ml-2 text-slate-500 hover:bg-slate-100 rounded-md" title="Abrir menu">
                <Menu size={24} />
              </button>
            )}
            <h1 className="text-lg font-bold text-slate-800 flex items-center gap-2 truncate">
              {view === 'about' ? 'Sobre o Sistema' : view === 'data' && subView === 'timeSettings' ? 'Configuração de Horários' : view === 'data' ? 'Dados Institucionais' : view === 'activities' ? 'Atribuições' : view === 'manualEdit' ? 'Edição Manual da Grade' : view === 'agenda' ? 'Agenda e Grade' : 'Gerar/Visualizar Grade'}
              <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-700 ml-2">
                {__BUILD_DATE__}
              </span>
            </h1>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Status da API e Configuração */}

            <button
              type="button"
              onClick={() => setIsSheetImportOpen(true)}
              className="flex items-center gap-1.5 bg-white text-slate-700 border border-slate-200 px-3 py-1.5 rounded-lg hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-200 transition-colors text-sm font-medium shadow-sm"
              title="Importar Planilha do Google Drive / Excel"
            >
              <FileSpreadsheet size={16} className="text-indigo-600" />
              <span className="hidden md:inline">Importar Planilha</span>
            </button>
            <input type="file" ref={fileInputRef} onChange={handleImportState} style={{ display: 'none' }} accept=".json" />
            <button onClick={() => fileInputRef.current.click()} className="flex items-center gap-2 bg-blue-900 text-white px-3 py-1.5 rounded-lg hover:bg-blue-800 transition-colors text-sm font-medium" title="Importar Backup"><Upload size={16} /> <span className="hidden sm:inline">Restaurar</span></button>
            <button onClick={handleExportState} className="flex items-center gap-2 bg-blue-900 text-white px-3 py-1.5 rounded-lg hover:bg-blue-800 transition-colors text-sm font-medium" title="Salvar Backup"><Download size={16} /> <span className="hidden sm:inline">Backup</span></button>
          </div>
        </header>
        <div className="flex-1 p-2 lg:p-4 overflow-y-auto">
          {view === 'about' && <AboutSection />}
          {view === 'data' && subView === 'timeSettings' && <TimeSettingsSection data={data} setData={setData} />}
          {view === 'data' && subView !== 'timeSettings' && <DataInputSection data={data} setData={setData} subView={subView} setSubView={setSubView} calendarSettings={calendarSettings} onOpenSheetImport={() => setIsSheetImportOpen(true)} />}
          {view === 'activities' && <ActivitiesSection data={data} setData={setData} />}
          {view === 'manualEdit' && <ManualEditSection data={data} setData={setData} />}
          {view === 'generate' && (
            <div className="flex flex-col gap-4">
              <GenerateActionBar
                hasSchedule={hasSchedule}
                allocatedCount={Object.keys(data.schedule || {}).length}
                selectedScope={generationScope}
                onChangeScope={handleChangeGenerationScope}
                periodSummary={periodSummary}
                generating={generating}
                repairing={repairing}
                cspFailed={cspFailed}
                onVerify={verifySchedule}
                onGenerateLocal={generateSchedule}
                onGenerateCsp={generateScheduleCsp}
                onSmartRepair={handleSmartRepair}
                onOpenManualEdit={() => setView('manualEdit')}
              />
              {generationLog.length > 0 && (
                <div className="flex flex-col">
                  <div className="flex justify-end items-center mb-2">
                    <button
                      onClick={() => setShowLog(!showLog)}
                      className="flex items-center gap-1 text-slate-500 hover:text-indigo-600 text-xs font-semibold uppercase tracking-wider transition-colors"
                    >
                      {showLog ? (
                        <>
                          <ChevronUp size={14} /> Ocultar Log
                        </>
                      ) : (
                        <>
                          <ChevronDown size={14} /> Mostrar Log
                        </>
                      )}
                    </button>
                  </div>

                  {showLog && (
                    <div
                      ref={logContainerRef}
                      className="bg-gradient-to-br from-slate-900 to-slate-800 text-slate-100 p-4 rounded-lg border-l-4 border-emerald-500 shadow-lg max-h-96 overflow-y-auto"
                      role="log"
                      aria-live="polite"
                      aria-label="Log de geração da grade"
                    >
                      <div className="mb-3 font-bold text-emerald-400 text-sm">📋 Log de Operação:</div>
                      {generationLog.map((logLine, i) => {
                        // Colorir diferentes tipos de mensagens
                        let textColor = 'text-slate-300';
                        let bgColor = '';
                        let fontWeight = '';

                        if (!logLine || typeof logLine !== 'string') return null;

                        if (logLine.includes('✅')) {
                          textColor = 'text-emerald-300';
                          fontWeight = 'font-semibold';
                        } else if (logLine.includes('❌') || logLine.includes('⚠️')) {
                          textColor = 'text-orange-300';
                          fontWeight = 'font-semibold';
                        } else if (logLine.includes('🧹')) {
                          textColor = 'text-blue-300';
                          fontWeight = 'font-semibold';
                        } else if (logLine.includes('💡')) {
                          textColor = 'text-amber-300';
                        } else if (logLine.includes('📍')) {
                          textColor = 'text-cyan-300';
                          fontWeight = 'font-medium';
                        } else if (logLine.includes('•')) {
                          textColor = 'text-slate-400';
                          bgColor = 'bg-slate-800/50';
                        } else if (logLine.includes('🔧') || logLine.includes('⏳')) {
                          textColor = 'text-violet-300';
                          fontWeight = 'font-semibold';
                        }

                        return (
                          <div
                            key={i}
                            className={`text-xs py-1 px-2 ${textColor} ${bgColor} ${fontWeight} leading-relaxed`}
                            style={{ fontFamily: 'menlo, monospace' }}
                          >
                            {logLine}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
              
              <div className="mt-8 mb-6">
                <ExportButtons 
                  viewMode={viewMode}
                  selectedEntities={selectedEntities}
                  data={data}
                  displayPeriods={displayPeriods}
                  filteredClassIds={filteredClassIds}
                  calendarSettings={calendarSettings}
                  filterShift={selectedShift}
                  studyTeacherIds={studyTeacherFilter}
                />
              </div>

              {(() => {
                const dropdownOptions = (
                  viewMode === 'class'
                    ? data.classes.filter(c => selectedShift === 'Todos' ? true : c.shift === selectedShift)
                    : (viewMode === 'teacher' || viewMode === 'study')
                      ? data.teachers.filter(t => isTeacherCompatibleWithShiftFilter(t, selectedShift))
                      : viewMode === 'day'
                        ? DAYS.map(d => ({ id: d, name: d }))
                        : data.subjects
                ).slice().sort((a, b) => {
                  if (viewMode === 'day') return DAYS.indexOf(a.name) - DAYS.indexOf(b.name);
                  return a.name.localeCompare(b.name);
                });

                const allLabel =
                  viewMode === 'class'
                    ? 'Todas as Turmas'
                    : (viewMode === 'teacher' || viewMode === 'study')
                      ? 'Todos os Professores'
                      : viewMode === 'day'
                        ? 'Todos os Dias'
                        : 'Todas as Matérias';

                const isStudyMode = viewMode === 'study';
                const activeIds = isStudyMode ? studyTeacherFilter : selectedEntities;
                const isAllSelected = isStudyMode
                  ? studyTeacherFilter === null || (dropdownOptions.length > 0 && dropdownOptions.every(o => studyTeacherFilter.includes(o.id)))
                  : (dropdownOptions.length > 0 && dropdownOptions.every(o => selectedEntities.includes(o.id)));

                const dropdownDisplayText = isAllSelected
                  ? allLabel
                  : !activeIds || activeIds.length === 0
                    ? (isStudyMode ? 'Nenhum Professor' : 'Selecione...')
                    : activeIds.length === 1
                      ? (dropdownOptions.find(o => o.id === activeIds[0])?.name ||
                          (viewMode === 'class' ? data.classes.find(c => c.id === activeIds[0])?.name :
                            (viewMode === 'teacher' || viewMode === 'study') ? data.teachers.find(t => t.id === activeIds[0])?.name :
                              viewMode === 'day' ? activeIds[0] :
                                data.subjects.find(s => s.id === activeIds[0])?.name) || '1 selecionado')
                      : `${activeIds.length} selecionados`;

                return (
              <div className="flex flex-wrap gap-6 mb-4 items-end">
                <div className="flex flex-col">
                  <label className="text-xs font-semibold text-slate-600 mb-1">Visualizar Grade</label>
                  <select
                    value={viewMode}
                    onChange={e => {
                      const nextMode = e.target.value;
                      setViewMode(nextMode);
                      setSelectedEntities([]);
                      setStudyTeacherFilter(null);
                    }}
                    className="border p-2 rounded text-sm bg-white shadow-sm"
                  >
                    <option value="class">Turmas</option>
                    <option value="teacher">Professores</option>
                    <option value="subject">Matérias</option>
                    <option value="day">Dias da Semana</option>
                    <option value="study">Horário de Estudo</option>
                  </select>
                </div>
                <div className="flex flex-col">
                  <label className="text-xs font-semibold text-slate-600 mb-1">Turno</label>
                  <select
                    value={selectedShift}
                    onChange={e => {
                      setSelectedShift(e.target.value);
                      if (viewMode === 'study') {
                        setStudyTeacherFilter(null);
                      }
                    }}
                    className="border p-2 rounded text-sm bg-white shadow-sm min-w-[180px]"
                  >
                    <option value="Todos">Todos</option>
                    <option value="Manhã">Manhã</option>
                    <option value="Tarde">Tarde</option>
                    <option value="Noite">Noite</option>
                    <option value="Integral (Manhã e Tarde)">Integral (Manhã e Tarde)</option>
                    <option value="Integral (Tarde e Noite)">Integral (Tarde e Noite)</option>
                  </select>
                </div>
                <div className="flex flex-col relative" ref={dropdownRef}>
                  <label className="text-xs font-semibold text-slate-600 mb-1">
                    {viewMode === 'class'
                      ? 'Selecione Turmas'
                      : viewMode === 'teacher'
                        ? 'Selecione Professores'
                        : viewMode === 'study'
                          ? 'Filtrar Professores'
                          : viewMode === 'day'
                            ? 'Selecione Dias'
                            : 'Selecione Matérias'}
                  </label>

                  <button
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    className="border p-2 rounded text-sm bg-white shadow-sm min-w-[220px] text-left flex justify-between items-center"
                  >
                    <span className="truncate">{dropdownDisplayText}</span>
                    <ChevronDown size={14} className="text-slate-400" />
                  </button>

                  {isDropdownOpen && (
                    <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl z-50 max-h-64 overflow-y-auto p-2">
                      <div className="flex justify-between items-center mb-2 px-1">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Opções</span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              if (isStudyMode) {
                                setStudyTeacherFilter(null);
                              } else {
                                setSelectedEntities(dropdownOptions.map(i => i.id));
                              }
                            }}
                            className="text-xs text-indigo-600 hover:underline"
                          >
                            Todos
                          </button>
                          <button
                            onClick={() => {
                              if (isStudyMode) {
                                setStudyTeacherFilter([]);
                              } else {
                                setSelectedEntities([]);
                              }
                            }}
                            className="text-xs text-indigo-600 hover:underline"
                          >
                            Limpar
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1">
                        {dropdownOptions.map(item => {
                          const isChecked = isStudyMode
                            ? (studyTeacherFilter === null || studyTeacherFilter.includes(item.id))
                            : selectedEntities.includes(item.id);
                          return (
                            <label key={item.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => {
                                  if (isStudyMode) {
                                    setStudyTeacherFilter(prev => {
                                      if (prev === null) {
                                        return dropdownOptions.filter(o => o.id !== item.id).map(o => o.id);
                                      }
                                      if (prev.includes(item.id)) {
                                        return prev.filter(id => id !== item.id);
                                      }
                                      const next = [...prev, item.id];
                                      return next.length === dropdownOptions.length ? null : next;
                                    });
                                  } else {
                                    setSelectedEntities(prev =>
                                      prev.includes(item.id)
                                        ? prev.filter(id => id !== item.id)
                                        : [...prev, item.id]
                                    );
                                  }
                                }}
                                className="rounded text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="text-sm text-slate-700">{item.name}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* --- SECONDARY DROPDOWN: FILTER CLASSES (Day Mode Only) --- */}
                {viewMode === 'day' && (
                  <div className="flex flex-col relative" ref={classFilterRef}>
                    <label className="text-xs font-semibold text-slate-600 mb-1">Filtrar Turmas</label>
                    <button
                      onClick={() => setIsClassFilterOpen(!isClassFilterOpen)}
                      className="border p-2 rounded text-sm bg-white shadow-sm min-w-[200px] text-left flex justify-between items-center"
                    >
                      <span className="truncate">
                        {filteredClassIds === null
                          ? 'Todas as Turmas'
                          : filteredClassIds.length === 0
                            ? 'Nenhuma Turma'
                            : `${filteredClassIds.length} turmas selecionadas`}
                      </span>
                      <ChevronDown size={14} className="text-slate-400" />
                    </button>

                    {isClassFilterOpen && (
                      <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-slate-200 rounded-lg shadow-xl z-50 max-h-64 overflow-y-auto p-2">
                        <div className="flex justify-between items-center mb-2 px-1">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Turmas</span>
                          <div className="flex gap-2">
                            <button
                              onClick={() => setFilteredClassIds([])}
                              className="text-xs text-indigo-600 hover:underline"
                            >
                              Limpar
                            </button>
                            <button
                              onClick={() => setFilteredClassIds(null)}
                              className="text-xs text-indigo-600 hover:underline"
                            >
                              Todas
                            </button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          {data.classes.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(cls => {
                            const isChecked = filteredClassIds === null || filteredClassIds.includes(cls.id);
                            return (
                              <label key={cls.id} className="flex items-center gap-2 px-2 py-1.5 hover:bg-slate-50 rounded cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setFilteredClassIds(prev => {
                                      if (prev === null) {
                                        return data.classes.filter(c => c.id !== cls.id).map(c => c.id);
                                      }
                                      if (prev.includes(cls.id)) {
                                        return prev.filter(id => id !== cls.id);
                                      } else {
                                        return [...prev, cls.id];
                                      }
                                    });
                                  }}
                                  className="rounded text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="text-sm text-slate-700">{cls.name}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Botão Global de Impressão */}
                {/* Botões de Exportação movidos para o Header */}
              </div>
                );
              })()}

              {/* Renderização das Grades Selecionadas */}
              {viewMode === 'study' ? (
                <div className="flex flex-col gap-8 print:gap-8 printable-content">
                  <div className="printable-block break-inside-avoid">
                    <TimetableSection
                      data={data}
                      viewMode="study"
                      selectedEntity="study"
                      calendarSettings={calendarSettings}
                      setCalendarSettings={setCalendarSettings}
                      filterShift={selectedShift}
                      studyTeacherIds={studyTeacherFilter}
                      showAgendaControls={false}
                    />
                  </div>
                </div>
              ) : selectedEntities.length > 0 ? (
                <div className="flex flex-col gap-8 print:gap-8 printable-content">
                  {selectedEntities.map(entityId => (
                    <div key={entityId} className="printable-block break-inside-avoid">
                      <TimetableSection
                        data={data}
                        viewMode={viewMode}
                        selectedEntity={entityId}
                        calendarSettings={calendarSettings}
                        setCalendarSettings={setCalendarSettings}
                        filterShift={selectedShift}
                        filteredClassIds={filteredClassIds} // PASSING THE FILTER (null or array)
                        showAgendaControls={false}
                      />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-12 bg-slate-50 border border-slate-200 rounded-lg border-dashed">
                  <p className="text-slate-500">Selecione pelo menos uma {viewMode === 'class' ? 'turma' : viewMode === 'teacher' ? 'professor' : viewMode === 'day' ? 'dia' : 'matéria'} para visualizar.</p>
                </div>
              )}
            </div>
          )}

          {view === 'agenda' && (
            <AgendaSection
              data={data}
              calendarSettings={calendarSettings}
              setCalendarSettings={setCalendarSettings}
            />
          )}
        </div>
      </main>

      <GoogleSheetImportModal
        isOpen={isSheetImportOpen}
        hasExistingData={
          (data.timeSlots?.length || 0) > 0 ||
          (data.classes?.length || 0) > 0 ||
          (data.teachers?.length || 0) > 0 ||
          (data.activities?.length || 0) > 0
        }
        onBackupBeforeReplace={handleExportState}
        onConfirmImport={handleConfirmSheetImport}
        onClose={() => setIsSheetImportOpen(false)}
      />
    </div>
  );
};

export default App;
