import { describe, it, expect } from 'vitest';
import { validateSchedulePrerequisites } from '../src/services/preFlightValidator';
import { buildScopedData } from '../src/services/periodScopeService';

describe('validateSchedulePrerequisites', () => {
  it('detecta todas as pendências em um projeto vazio e detalha no log o motivo e o que fazer', () => {
    const result = validateSchedulePrerequisites({
      timeSlots: [],
      subjects: [],
      classes: [],
      teachers: [],
      activities: [],
      schedule: {},
    });

    expect(result.canGenerate).toBe(false);
    expect(result.blockingErrors.map((e) => e.id)).toEqual([
      'timeSlots',
      'subjects',
      'classes',
      'teachers',
      'activities',
    ]);
    const logText = result.logLines.join('\n');
    expect(logText).toContain('MOTIVO DA NÃO GERAÇÃO');
    expect(logText).toContain('Onde corrigir:');
    expect(logText).toContain('O que fazer:');
  });

  it('bloqueia turma sem horários ativos e emite avisos detalhados de sobrecarga de turma e professor', () => {
    const result = validateSchedulePrerequisites({
      timeSlots: [
        { id: 's0', start: '07:00', end: '07:50', type: 'aula', shift: 'Manhã' },
        { id: 's1', start: '07:50', end: '08:40', type: 'aula', shift: 'Manhã' },
      ],
      subjects: [{ id: 'sub-1', name: 'Matemática' }],
      classes: [
        {
          id: 'cls-1',
          name: '6º A',
          shift: 'Manhã',
          activeSlotsByDay: { 0: ['s0'], 1: ['s0'] }, // apenas 2 horários na semana
          activeSlots: [],
        },
        {
          id: 'cls-2',
          name: '6º B',
          shift: 'Manhã',
          activeSlotsByDay: {},
          activeSlots: [],
        },
      ],
      teachers: [
        {
          id: 'tea-1',
          name: 'Prof. João',
          shifts: ['Manhã'],
          unavailable: [
            'Segunda-0', 'Segunda-1',
            'Terça-0', 'Terça-1',
            'Quarta-0', 'Quarta-1',
            'Quinta-0', 'Quinta-1',
          ],
        },
      ],
      activities: [
        { id: 'act-1', teacherId: 'tea-1', subjectId: 'sub-1', classId: 'cls-1', quantity: 5 },
      ],
    });

    expect(result.canGenerate).toBe(false);
    expect(result.blockingErrors.map((e) => e.id)).toContain('classSlots');
    expect(result.warnings.map((w) => w.id)).toContain('classCapacity');
    expect(result.warnings.map((w) => w.id)).toContain('teacherCapacity');
  });

  it('libera a geração e orienta no log quando todos os pré-requisitos estão satisfeitos', () => {
    const result = validateSchedulePrerequisites({
      timeSlots: [
        { id: 's0', start: '07:00', end: '07:50', type: 'aula', shift: 'Manhã' },
        { id: 's1', start: '07:50', end: '08:40', type: 'aula', shift: 'Manhã' },
      ],
      subjects: [{ id: 'sub-1', name: 'Matemática' }],
      classes: [
        {
          id: 'cls-1',
          name: '6º A',
          shift: 'Manhã',
          activeSlotsByDay: {
            0: ['s0', 's1'],
            1: ['s0', 's1'],
            2: ['s0', 's1'],
          },
          activeSlots: [],
        },
      ],
      teachers: [{ id: 'tea-1', name: 'Prof. João', shifts: ['Manhã'], unavailable: [] }],
      activities: [
        { id: 'act-1', teacherId: 'tea-1', subjectId: 'sub-1', classId: 'cls-1', quantity: 4 },
      ],
    });

    expect(result.canGenerate).toBe(true);
    expect(result.blockingErrors).toHaveLength(0);
    expect(result.logLines.join('\n')).toContain('Gerar Grade');
  });

  it('permite validar um período independente sem ser bloqueado por turma incompleta de outro período', () => {
    const fullData = {
      timeSlots: [
        { id: 'm0', start: '07:00', end: '07:50', type: 'aula', shift: 'Manhã' },
        { id: 'm1', start: '07:50', end: '08:40', type: 'aula', shift: 'Manhã' },
        { id: 't0', start: '13:00', end: '13:50', type: 'aula', shift: 'Tarde' },
      ],
      subjects: [{ id: 'sub-1', name: 'Matemática' }],
      classes: [
        {
          id: 'cls-m1',
          name: '6º A',
          shift: 'Manhã',
          activeSlotsByDay: { 0: ['m0', 'm1'], 1: ['m0', 'm1'] },
          activeSlots: [],
        },
        {
          id: 'cls-t1',
          name: '6º B',
          shift: 'Tarde',
          activeSlotsByDay: {}, // sem horários definidos na Tarde
          activeSlots: [],
        },
      ],
      teachers: [{ id: 'tea-1', name: 'Prof. João', shifts: ['Manhã', 'Tarde'], unavailable: [] }],
      activities: [
        { id: 'act-1', teacherId: 'tea-1', subjectId: 'sub-1', classId: 'cls-m1', quantity: 4 },
      ],
      schedule: {},
    };

    // No escopo global, a turma da Tarde sem horários bloqueia
    const globalCheck = validateSchedulePrerequisites(fullData);
    expect(globalCheck.canGenerate).toBe(false);
    expect(globalCheck.blockingErrors.map((e) => e.id)).toContain('classSlots');

    // No escopo independente da Manhã, libera normalmente!
    const { scopedData, externalBlockedSlotsCount } = buildScopedData(fullData, 'Manhã');
    const morningCheck = validateSchedulePrerequisites(scopedData, {
      scopeShift: 'Manhã',
      externalBlockedSlotsCount,
    });
    expect(morningCheck.canGenerate).toBe(true);
    expect(morningCheck.blockingErrors).toHaveLength(0);
    expect(morningCheck.logLines.join('\n')).toContain('Período: Manhã');
  });
});
