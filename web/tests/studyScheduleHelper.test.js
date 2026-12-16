import { describe, it, expect } from 'vitest';
import {
  getSlotDurationMinutes,
  getStudyTeachersForSlot,
  buildStudyScheduleMatrix,
} from '../src/services/studyScheduleHelper';

const TIME_SLOTS = [
  { id: 's0', start: '07:00', end: '07:50', type: 'aula', shift: 'Manhã' },
  { id: 's1', start: '07:50', end: '08:40', type: 'aula', shift: 'Manhã' },
  { id: 's2', start: '08:40', end: '09:00', type: 'intervalo', shift: 'Manhã' },
  { id: 's3', start: '19:00', end: '19:50', type: 'aula', shift: 'Noite' },
  { id: 's4', start: '07:00', end: '07:50', type: 'aula', shift: 'Integral (Manhã e Tarde)' },
];

const TEACHERS = [
  { id: 't1', name: 'Fábio de Sousa', shifts: ['Manhã'], unavailable: [] },
  { id: 't2', name: 'Maria Almeida', shifts: ['Integral (Manhã e Tarde)'], unavailable: ['Segunda-1'] },
  { id: 't3', name: 'Carlos Noite', shifts: ['Noite'], unavailable: [] },
  { id: 't4', name: 'Ana Livre', shifts: [], unavailable: [] },
];

const SCHEDULE = {
  'c1-Segunda-0': { classId: 'c1', teacherId: 't1', subjectId: 'sub1', timeKey: 'Segunda-0' },
};

describe('studyScheduleHelper (Horário de Estudo)', () => {
  it('calcula corretamente a duração em minutos de um slot de 50 min', () => {
    expect(getSlotDurationMinutes(TIME_SLOTS[0])).toBe(50);
    expect(getSlotDurationMinutes(TIME_SLOTS[2])).toBe(20);
    expect(getSlotDurationMinutes({})).toBeNull();
  });

  it('retorna apenas professores fora da grade e compatíveis com o turno no horário', () => {
    const list = getStudyTeachersForSlot({
      dayIdx: 0,
      slotIndex: 0,
      slot: TIME_SLOTS[0],
      timeSlots: TIME_SLOTS,
      teachers: TEACHERS,
      schedule: SCHEDULE,
      filterShift: 'Manhã',
    });

    expect(list.map((i) => i.teacher.id)).toEqual(['t4', 't2']);
  });

  it('garante que professor em outra turma no mesmo horário (mesmo em índice/turno diferente) NUNCA apareça', () => {
    // Fábio está dando aula no slot 4 (07:00-07:50 Integral); não pode aparecer livre no slot 0 (07:00-07:50 Manhã)
    const overlapSchedule = {
      'turma-integral-6a-Segunda-4': {
        classId: 'turma-integral-6a',
        teacherId: 't1',
        subjectId: 'sub1',
      },
    };

    const listAtSlot0 = getStudyTeachersForSlot({
      dayIdx: 0,
      slotIndex: 0,
      slot: TIME_SLOTS[0],
      timeSlots: TIME_SLOTS,
      teachers: TEACHERS,
      schedule: overlapSchedule,
      filterShift: 'Todos',
    });

    expect(listAtSlot0.some((i) => i.teacher.id === 't1')).toBe(false);
  });

  it('garante exclusão por nome duplicado caso o mesmo professor esteja alocado em turma sob outro ID', () => {
    const teachersWithDup = [
      ...TEACHERS,
      { id: 't1-dup', name: 'Fábio de Sousa', shifts: ['Manhã'], unavailable: [] },
    ];

    const list = getStudyTeachersForSlot({
      dayIdx: 0,
      slotIndex: 0,
      slot: TIME_SLOTS[0],
      timeSlots: TIME_SLOTS,
      teachers: teachersWithDup,
      schedule: SCHEDULE,
      filterShift: 'Manhã',
    });

    expect(list.some((i) => i.teacher.name === 'Fábio de Sousa')).toBe(false);
  });

  it('não retorna professores em slots de intervalo, H. Extra (unavailable) ou evento fixo', () => {
    expect(
      getStudyTeachersForSlot({
        dayIdx: 0,
        slotIndex: 2,
        slot: TIME_SLOTS[2],
        timeSlots: TIME_SLOTS,
        teachers: TEACHERS,
        schedule: SCHEDULE,
      })
    ).toEqual([]);

    // Segunda-1: Maria Almeida tem unavailable
    const listSlot1 = getStudyTeachersForSlot({
      dayIdx: 0,
      slotIndex: 1,
      slot: TIME_SLOTS[1],
      timeSlots: TIME_SLOTS,
      teachers: TEACHERS,
      schedule: SCHEDULE,
      filterShift: 'Manhã',
    });
    expect(listSlot1.some((i) => i.teacher.id === 't2')).toBe(false);

    // Evento fixo para Ana Livre
    const listWithFixed = getStudyTeachersForSlot({
      dayIdx: 0,
      slotIndex: 0,
      slot: TIME_SLOTS[0],
      timeSlots: TIME_SLOTS,
      teachers: TEACHERS,
      schedule: SCHEDULE,
      teacherFixedEvents: [{ teacherId: 't4', dayIdx: 0, slotIdx: 0, title: 'Reunião' }],
      filterShift: 'Manhã',
    });
    expect(listWithFixed.map((i) => i.teacher.id)).toEqual(['t2']);
  });

  it('constrói matriz semanal completa para Todos os Professores (selectedTeacherIds = null) e respeita lista vazia', () => {
    const matrix = buildStudyScheduleMatrix({
      data: {
        timeSlots: TIME_SLOTS.slice(0, 4),
        teachers: TEACHERS,
        schedule: SCHEDULE,
      },
      filterShift: 'Manhã',
      selectedTeacherIds: null,
    });

    expect(matrix.visibleSlots).toHaveLength(3);
    expect(matrix.analyzedTeachersCount).toBe(3);

    const fabio = matrix.teacherTotals.find((t) => t.teacher.id === 't1');
    const maria = matrix.teacherTotals.find((t) => t.teacher.id === 't2');
    const ana = matrix.teacherTotals.find((t) => t.teacher.id === 't4');

    expect(fabio.studyCount).toBe(9);
    expect(maria.studyCount).toBe(9);
    expect(ana.studyCount).toBe(10);
    expect(matrix.totalStudyWindows).toBe(28);

    const emptyMatrix = buildStudyScheduleMatrix({
      data: {
        timeSlots: TIME_SLOTS.slice(0, 4),
        teachers: TEACHERS,
        schedule: SCHEDULE,
      },
      filterShift: 'Manhã',
      selectedTeacherIds: [],
    });
    expect(emptyMatrix.analyzedTeachersCount).toBe(0);
    expect(emptyMatrix.totalStudyWindows).toBe(0);
  });

  it('filtra professores em Horário de Estudo por Disciplinas (via activities e schedule)', () => {
    const matrixMat = buildStudyScheduleMatrix({
      data: {
        timeSlots: TIME_SLOTS.slice(0, 4),
        teachers: TEACHERS,
        activities: [
          { id: 'a1', teacherId: 't2', subjectId: 'sub-port', classId: 'c1', quantity: 2 },
        ],
        schedule: SCHEDULE, // t1 leciona sub1
      },
      filterShift: 'Manhã',
      selectedTeacherIds: null,
      selectedSubjectIds: ['sub-port'],
    });

    // Apenas Maria Almeida (t2) leciona sub-port
    expect(matrixMat.analyzedTeachersCount).toBe(1);
    expect(matrixMat.teacherTotals.map((t) => t.teacher.id)).toEqual(['t2']);
    expect(matrixMat.cells['0-0'].map((i) => i.teacher.id)).toEqual(['t2']);
  });
});
