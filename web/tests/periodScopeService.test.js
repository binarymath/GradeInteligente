import { describe, it, expect, vi } from 'vitest';
import {
  SCOPE_ALL,
  parseScheduleKey,
  getAvailablePeriodsSummary,
  splitScheduleByScope,
  computeExternalTeacherBlockedSlots,
  buildScopedData,
  mergeScopedSchedule,
  findCrossPeriodConflicts,
} from '../src/services/periodScopeService';
import ScheduleManager from '../src/models/ScheduleManager';
import { smartRepairAsync } from '../src/services/scheduleService';
import { LIMITS } from '../src/constants/schedule';

function buildMultiPeriodData() {
  const timeSlots = [
    { id: 'm0', start: '07:30', end: '08:20', type: 'aula', shift: 'Manhã' },
    { id: 'm1', start: '08:20', end: '09:10', type: 'aula', shift: 'Manhã' },
    { id: 't0', start: '13:30', end: '14:20', type: 'aula', shift: 'Tarde' },
    { id: 't1', start: '14:20', end: '15:10', type: 'aula', shift: 'Tarde' },
    // Slot integral que sobrepõe m0 no relógio (07:30-08:20)
    { id: 'i0', start: '07:45', end: '08:35', type: 'aula', shift: 'Integral (Manhã e Tarde)' },
    { id: 'i1', start: '15:10', end: '16:00', type: 'aula', shift: 'Integral (Manhã e Tarde)' },
  ];

  const subjects = [
    {
      id: 'sub-mat',
      name: 'Matemática',
      isSynchronous: true,
      synchronousConfigs: [
        { id: 'sync-1', isActive: true, classes: ['cls-m1', 'cls-t1'], timeSlots: ['Segunda-0'] },
      ],
    },
    { id: 'sub-port', name: 'Português' },
  ];

  const classes = [
    {
      id: 'cls-m1',
      name: '6º A',
      shift: 'Manhã',
      activeSlotsByDay: {
        0: ['m0', 'm1'],
        1: ['m0', 'm1'],
        2: ['m0', 'm1'],
      },
    },
    {
      id: 'cls-t1',
      name: '6º B',
      shift: 'Tarde',
      activeSlotsByDay: {
        0: ['t0', 't1'],
        1: ['t0', 't1'],
        2: ['t0', 't1'],
      },
    },
    {
      id: 'cls-i1',
      name: '7º Integral',
      shift: 'Integral (Manhã e Tarde)',
      activeSlotsByDay: {
        0: ['i0', 'i1'],
        1: ['i0', 'i1'],
      },
    },
  ];

  const teachers = [
    { id: 'tea-joao-1', name: 'Prof. João', shifts: ['Manhã', 'Tarde', 'Integral (Manhã e Tarde)'], unavailable: [] },
    // Mesmo nome em outro ID para testar proteção de segunda camada
    { id: 'tea-joao-2', name: '  prof. joão ', shifts: ['Integral (Manhã e Tarde)'], unavailable: [] },
    { id: 'tea-maria', name: 'Profa. Maria', shifts: ['Tarde'], unavailable: [] },
  ];

  const activities = [
    { id: 'act-m1', classId: 'cls-m1', subjectId: 'sub-mat', teacherId: 'tea-joao-1', quantity: 2 },
    { id: 'act-t1', classId: 'cls-t1', subjectId: 'sub-mat', teacherId: 'tea-joao-1', quantity: 2 },
    { id: 'act-t2', classId: 'cls-t1', subjectId: 'sub-port', teacherId: 'tea-maria', quantity: 2 },
    { id: 'act-i1', classId: 'cls-i1', subjectId: 'sub-mat', teacherId: 'tea-joao-2', quantity: 2 },
  ];

  const schedule = {
    'cls-m1-Segunda-0': {
      classId: 'cls-m1',
      subjectId: 'sub-mat',
      teacherId: 'tea-joao-1',
      dayIdx: 0,
      slotIdx: 0,
      timeKey: 'Segunda-0',
    },
    'cls-m1-Terça-1': {
      classId: 'cls-m1',
      subjectId: 'sub-mat',
      teacherId: 'tea-joao-1',
      dayIdx: 1,
      slotIdx: 1,
      timeKey: 'Terça-1',
    },
    'cls-t1-Segunda-2': {
      classId: 'cls-t1',
      subjectId: 'sub-mat',
      teacherId: 'tea-joao-1',
      dayIdx: 0,
      slotIdx: 2,
      timeKey: 'Segunda-2',
    },
  };

  return { timeSlots, subjects, classes, teachers, activities, schedule };
}

describe('periodScopeService', () => {
  it('parseScheduleKey lida com classId contendo hífens', () => {
    const parsed = parseScheduleKey('cls-man-6a-Quarta-3');
    expect(parsed).toEqual({
      classId: 'cls-man-6a',
      dayStr: 'Quarta',
      dayIdx: 2,
      slotIdx: 3,
    });
  });

  it('getAvailablePeriodsSummary agrupa turmas, atribuídas e alocadas por período na ordem padrão', () => {
    const data = buildMultiPeriodData();
    const summary = getAvailablePeriodsSummary(data);

    expect(summary.total.classCount).toBe(3);
    expect(summary.total.expectedLessons).toBe(8);
    expect(summary.total.allocatedLessons).toBe(3);

    expect(summary.periods.map((p) => p.shift)).toEqual([
      'Manhã',
      'Tarde',
      'Integral (Manhã e Tarde)',
    ]);

    const manha = summary.periods[0];
    expect(manha).toMatchObject({
      classCount: 1,
      expectedLessons: 2,
      allocatedLessons: 2,
      hasSchedule: true,
      isComplete: true,
    });

    const tarde = summary.periods[1];
    expect(tarde).toMatchObject({
      classCount: 1,
      expectedLessons: 4,
      allocatedLessons: 1,
      hasSchedule: true,
      isComplete: false,
    });

    const integral = summary.periods[2];
    expect(integral).toMatchObject({
      classCount: 1,
      expectedLessons: 2,
      allocatedLessons: 0,
      hasSchedule: false,
      isComplete: false,
    });
  });

  it('splitScheduleByScope separa corretamente o período alvo dos demais preservados', () => {
    const data = buildMultiPeriodData();
    const split = splitScheduleByScope(data, 'Tarde');

    expect(split.isScoped).toBe(true);
    expect(split.targetClasses.map((c) => c.id)).toEqual(['cls-t1']);
    expect(Object.keys(split.targetSchedule)).toEqual(['cls-t1-Segunda-2']);
    expect(Object.keys(split.preservedSchedule).sort()).toEqual([
      'cls-m1-Segunda-0',
      'cls-m1-Terça-1',
    ]);
  });

  it('computeExternalTeacherBlockedSlots bloqueia slot exato, slot com sobreposição de horário e professores com mesmo nome', () => {
    const data = buildMultiPeriodData();
    const { preservedSchedule } = splitScheduleByScope(data, 'Integral (Manhã e Tarde)');

    const blocked = computeExternalTeacherBlockedSlots(
      preservedSchedule,
      data.teachers,
      data.timeSlots
    );

    // Prof. João está em m0 (07:30-08:20) na Segunda -> bloqueia slot 0 E slot 4 (i0: 07:45-08:35)
    // E também bloqueia slot 1 (m1: 08:20-09:10) na Terça -> bloqueia slot 1 E slot 4 (i0: 07:45-08:35)
    // E também propaga para tea-joao-2 (mesmo nome)
    expect(blocked.get('tea-joao-1').has('Segunda-0')).toBe(true);
    expect(blocked.get('tea-joao-1').has('Segunda-4')).toBe(true);
    expect(blocked.get('tea-joao-2').has('Segunda-4')).toBe(true);
    expect(blocked.get('tea-joao-2').has('Terça-4')).toBe(true);
    expect(blocked.get('tea-joao-2').has('Segunda-2')).toBe(true);
    // Slot 5 (15:10-16:00) não sobrepõe nenhum horário da Manhã/Tarde ocupado
    expect(blocked.get('tea-joao-2').has('Segunda-5')).toBe(false);
  });

  it('buildScopedData isola turmas, atividades e synchronousConfigs sem mutar o objeto original', () => {
    const data = buildMultiPeriodData();
    const origUnavailableLen = data.teachers[1].unavailable.length;
    const origSyncClasses = [...data.subjects[0].synchronousConfigs[0].classes];

    const built = buildScopedData(data, 'Integral (Manhã e Tarde)', {
      includeTargetSchedule: false,
    });

    expect(built.scopedData.classes.map((c) => c.id)).toEqual(['cls-i1']);
    expect(built.scopedData.activities.map((a) => a.id)).toEqual(['act-i1']);
    expect(built.scopedData.timeSlots).toHaveLength(data.timeSlots.length);
    // synchronousConfig não tem cls-i1 -> removido no clone
    expect(built.scopedData.subjects[0].isSynchronous).toBe(false);
    expect(built.scopedData.subjects[0].synchronousConfigs).toEqual([]);
    // tea-joao-2 recebeu os bloqueios dos períodos preservados
    const scopedJoao2 = built.scopedData.teachers.find((t) => t.id === 'tea-joao-2');
    expect(scopedJoao2.unavailable).toContain('Segunda-4');
    expect(scopedJoao2.unavailable).toContain('Terça-4');

    // Original intacto (sem mutação)
    expect(data.teachers[1].unavailable).toHaveLength(origUnavailableLen);
    expect(data.subjects[0].synchronousConfigs[0].classes).toEqual(origSyncClasses);
  });

  it('mergeScopedSchedule substitui apenas o período alvo e preserva os demais', () => {
    const data = buildMultiPeriodData();
    const newTardeSchedule = {
      'cls-t1-Quarta-3': {
        classId: 'cls-t1',
        subjectId: 'sub-port',
        teacherId: 'tea-maria',
        dayIdx: 2,
        slotIdx: 3,
        timeKey: 'Quarta-3',
      },
    };

    const merged = mergeScopedSchedule(
      data.schedule,
      newTardeSchedule,
      'Tarde',
      data.classes,
      data.timeSlots
    );

    expect(merged['cls-m1-Segunda-0']).toBeDefined();
    expect(merged['cls-m1-Terça-1']).toBeDefined();
    expect(merged['cls-t1-Segunda-2']).toBeUndefined(); // antigo da Tarde substituído
    expect(merged['cls-t1-Quarta-3']).toBeDefined(); // novo da Tarde inserido

    // No modo Todos, substitui tudo
    const replacedAll = mergeScopedSchedule(
      data.schedule,
      newTardeSchedule,
      SCOPE_ALL,
      data.classes,
      data.timeSlots
    );
    expect(Object.keys(replacedAll)).toEqual(['cls-t1-Quarta-3']);
  });

  it('integração ScheduleManager: gerar Integral após Manhã preserva Manhã e evita sobreposição de professor', () => {
    const data = buildMultiPeriodData();
    const { scopedData } = buildScopedData(data, 'Integral (Manhã e Tarde)', {
      includeTargetSchedule: false,
    });

    const manager = new ScheduleManager(scopedData, LIMITS);
    const result = manager.generate();

    // Deve alocar as 2 aulas de cls-i1 nos únicos slots livres do Prof. João (Segunda-5 e Terça-5),
    // evitando Segunda-4 e Terça-4 que sobrepõem a Manhã!
    const keys = Object.keys(result.schedule);
    expect(keys).toHaveLength(2);
    expect(keys.sort()).toEqual(['cls-i1-Segunda-5', 'cls-i1-Terça-5']);

    const merged = mergeScopedSchedule(
      data.schedule,
      result.schedule,
      'Integral (Manhã e Tarde)',
      data.classes,
      data.timeSlots
    );
    // Manhã e Tarde continuam intactas
    expect(merged['cls-m1-Segunda-0']).toBeDefined();
    expect(merged['cls-m1-Terça-1']).toBeDefined();
    expect(merged['cls-t1-Segunda-2']).toBeDefined();
    // E zero conflitos entre Integral e os demais períodos
    const cross = findCrossPeriodConflicts(
      result.schedule,
      splitScheduleByScope(data, 'Integral (Manhã e Tarde)').preservedSchedule,
      data
    );
    expect(cross).toHaveLength(0);
  });

  it('integração smartRepairAsync: ajustar período independente corrige pendências e conflito entre períodos sem alterar outros períodos', async () => {
    const data = buildMultiPeriodData();
    // Inserir uma aula no Integral em conflito de horário com Manhã (Segunda-4 sobrepõe m0 Segunda-0 para Prof. João)
    // e deixar 1 aula pendente (act-i1 pede 2)
    data.schedule['cls-i1-Segunda-4'] = {
      classId: 'cls-i1',
      subjectId: 'sub-mat',
      teacherId: 'tea-joao-2',
      dayIdx: 0,
      slotIdx: 4,
      timeKey: 'Segunda-4',
    };

    let latestData = data;
    const setData = vi.fn((updater) => {
      latestData = typeof updater === 'function' ? updater(latestData) : updater;
    });
    const setLog = vi.fn();
    const setRepairing = vi.fn();

    await smartRepairAsync(latestData, setData, setLog, setRepairing, {
      scopeShift: 'Integral (Manhã e Tarde)',
    });

    // Manhã e Tarde devem continuar EXATAMENTE intactas
    expect(latestData.schedule['cls-m1-Segunda-0']).toEqual(data.schedule['cls-m1-Segunda-0']);
    expect(latestData.schedule['cls-m1-Terça-1']).toEqual(data.schedule['cls-m1-Terça-1']);
    expect(latestData.schedule['cls-t1-Segunda-2']).toEqual(data.schedule['cls-t1-Segunda-2']);

    // Conflito em Segunda-4 deve ter sido removido do Integral e realocado sem conflito (slot 5)
    expect(latestData.schedule['cls-i1-Segunda-4']).toBeUndefined();
    const integralKeys = Object.keys(latestData.schedule).filter((k) => k.startsWith('cls-i1-'));
    expect(integralKeys.length).toBeGreaterThanOrEqual(1);
    expect(integralKeys.every((k) => k.endsWith('-5'))).toBe(true);
    expect(setRepairing).toHaveBeenLastCalledWith(false);
  });
});
