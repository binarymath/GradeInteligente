import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import DataInputSection from '../src/components/DataInputSection';
import {
  getSafeSubjectColor,
  getClassWeeklySummary,
  getClassBreakSlots,
  getBreakSlotMeta,
  getTeacherUnavailableSummary,
  getCompatibleSlotsForEntityShifts,
} from '../src/components/registration/constants';

const SAMPLE_TIME_SLOTS = [
  { id: 'slot-0', start: '07:00', end: '07:50', type: 'aula', shift: 'Manhã' },
  { id: 'slot-1', start: '07:50', end: '08:40', type: 'aula', shift: 'Manhã' },
  { id: 'slot-2', start: '08:40', end: '09:00', type: 'intervalo', shift: 'Manhã' },
  { id: 'slot-3', start: '09:00', end: '09:50', type: 'aula', shift: 'Manhã' },
  { id: 'slot-4', start: '13:00', end: '13:50', type: 'aula', shift: 'Tarde' },
];

const createSampleData = () => ({
  timeSlots: SAMPLE_TIME_SLOTS,
  subjects: [
    {
      id: 'sub-1',
      name: 'Matemática',
      colorIndex: 1,
      unavailable: [],
      preferred: [],
      shifts: ['Manhã'],
      isSynchronous: false,
      synchronousConfigs: [],
    },
    {
      id: 'sub-2',
      name: 'Orientação de Estudos',
      colorIndex: 99, // fora do limite para testar fallback seguro
      unavailable: [],
      preferred: [],
      shifts: ['Manhã', 'Tarde'],
      isSynchronous: true,
      synchronousConfigs: [],
    },
  ],
  classes: [
    {
      id: 'cls-1',
      name: '6º Ano A',
      shift: 'Manhã',
      activeSlotsByDay: {
        0: ['slot-0', 'slot-1', 'slot-3'],
        1: ['slot-0', 'slot-1', 'slot-3'],
        2: ['slot-0', 'slot-1'],
        3: ['slot-0', 'slot-1', 'slot-3'],
        4: ['slot-0', 'slot-1', 'slot-3'],
      },
      activeSlots: [],
    },
    {
      id: 'cls-2',
      name: '7º Ano B',
      shift: 'Tarde',
      activeSlotsByDay: {},
      activeSlots: [],
    },
  ],
  teachers: [
    {
      id: 'tea-1',
      name: 'Maria Almeida',
      shifts: ['Manhã'],
      unavailable: ['Segunda-0', 'Quarta-3'],
    },
  ],
  activities: [
    {
      id: 'act-1',
      teacherId: 'tea-1',
      subjectId: 'sub-1',
      classId: 'cls-1',
      quantity: 4,
      doubleLesson: true,
    },
  ],
  schedule: {},
});

const Harness = ({ initialData, initialSubView = 'subjects', onDataChange }) => {
  const [data, setDataState] = useState(initialData);
  const [subView, setSubView] = useState(initialSubView);

  const setData = (updater) => {
    setDataState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (onDataChange) onDataChange(next);
      return next;
    });
  };

  return (
    <DataInputSection
      data={data}
      setData={setData}
      subView={subView}
      setSubView={setSubView}
      calendarSettings={{
        schoolYearStart: '2026-02-01',
        schoolYearEnd: '2026-12-15',
        events: [],
      }}
    />
  );
};

describe('Helpers da Seção de Cadastro (constants.js)', () => {
  it('retorna fallback seguro para colorIndex inválido', () => {
    const safe = getSafeSubjectColor(99);
    expect(safe.index).toBe(0);
    expect(safe.bar).toBe('bg-sky-500');
  });

  it('calcula corretamente o resumo semanal de aulas da turma', () => {
    const sample = createSampleData();
    const summary = getClassWeeklySummary(sample.classes[0], sample.timeSlots);
    expect(summary.hasActiveSlots).toBe(true);
    expect(summary.totalLessonSlots).toBe(14);
    expect(summary.dayLessonCounts).toEqual([3, 3, 2, 3, 3]);

    const emptySummary = getClassWeeklySummary(sample.classes[1], sample.timeSlots);
    expect(emptySummary.hasActiveSlots).toBe(false);
    expect(emptySummary.totalLessonSlots).toBe(0);
  });

  it('resume bloqueios do professor por dia', () => {
    const summary = getTeacherUnavailableSummary({
      unavailable: ['Segunda-0', 'Segunda-1', 'Quarta-3'],
    });
    expect(summary.totalBlocked).toBe(3);
    expect(summary.blockedDays).toEqual([
      { day: 'Segunda', short: 'SEG', count: 2 },
      { day: 'Quarta', short: 'QUA', count: 1 },
    ]);
  });

  it('filtra slots compatíveis preservando originalIndex', () => {
    const indexed = SAMPLE_TIME_SLOTS.map((s, originalIndex) => ({ ...s, originalIndex }));
    const morningSlots = getCompatibleSlotsForEntityShifts(indexed, ['Manhã']);
    expect(morningSlots.map((s) => s.originalIndex)).toEqual([0, 1, 2, 3]);
  });

  it('identifica intervalos, almoços, jantares e pausas customizadas da turma quando existirem', () => {
    const extendedSlots = [
      ...SAMPLE_TIME_SLOTS,
      { id: 'slot-lunch', start: '12:00', end: '13:00', type: 'almoco', shift: 'Integral (Manhã e Tarde)' },
      { id: 'slot-dinner', start: '19:00', end: '19:30', type: 'jantar', shift: 'Noite' },
      { id: 'slot-custom', start: '15:00', end: '15:20', type: 'lanche', shift: 'Integral (Manhã e Tarde)' },
    ];

    const sample = createSampleData();
    // 6º Ano A (Manhã) tem Intervalo 08:40–09:00 no turno
    const morningBreaks = getClassBreakSlots(sample.classes[0], extendedSlots);
    expect(morningBreaks).toHaveLength(1);
    expect(morningBreaks[0]).toMatchObject({ type: 'intervalo', start: '08:40', end: '09:00' });

    // 7º Ano B (Tarde) não tem pausas cadastradas no turno da Tarde
    const afternoonBreaks = getClassBreakSlots(sample.classes[1], extendedSlots);
    expect(afternoonBreaks).toHaveLength(0);

    // Turma Integral com pausas explícitas em dias específicos
    const integralClass = {
      id: 'cls-int',
      name: '1ª Série Integral',
      shift: 'Integral (Manhã e Tarde)',
      activeSlotsByDay: {
        0: ['slot-0', 'slot-lunch'],
        1: ['slot-0', 'slot-lunch', 'slot-custom'],
        2: ['slot-0', 'slot-lunch'],
      },
    };
    const explicitBreaks = getClassBreakSlots(integralClass, extendedSlots);
    expect(explicitBreaks.map((b) => b.type)).toEqual(['almoco', 'lanche']);
    expect(explicitBreaks[0].showDays).toBe(false);
    expect(explicitBreaks[1].showDays).toBe(true);
    expect(explicitBreaks[1].activeDays).toEqual([1]);

    // Metadados de rótulo
    expect(getBreakSlotMeta('intervalo').label).toBe('Intervalo');
    expect(getBreakSlotMeta('almoco').label).toBe('Almoço');
    expect(getBreakSlotMeta('jantar').label).toBe('Jantar');
    expect(getBreakSlotMeta('lanche').label).toBe('Lanche');
  });
});

describe('DataInputSection (Cadastro reconstruído em Cards)', () => {
  let container;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  const renderApp = (initialSubView = 'subjects', onDataChange) => {
    const initialData = createSampleData();
    act(() => {
      root.render(
        <Harness
          initialData={initialData}
          initialSubView={initialSubView}
          onDataChange={onDataChange}
        />
      );
    });
  };

  const clickButtonByText = (text) => {
    const buttons = Array.from(container.querySelectorAll('button'));
    const target = buttons.find((b) => b.textContent.includes(text));
    expect(target, `Botão contendo "${text}" não encontrado`).toBeTruthy();
    act(() => {
      target.click();
    });
    return target;
  };

  it('renderiza cards de matérias, contadores KPI e abre/cancela modal sem erros', () => {
    renderApp('subjects');

    expect(container.textContent).toContain('Matemática');
    expect(container.textContent).toContain('Orientação de Estudos');
    expect(container.textContent).toContain('Nenhuma regra síncrona configurada');
    expect(container.textContent).toContain('1 sem horários ativos');

    // Abre modal de criação e cancela (corrige antigo bug de ReferenceError)
    clickButtonByText('Nova Matéria');
    expect(container.textContent).toContain('Cor de Identificação');
    clickButtonByText('Cancelar');
    expect(container.textContent).not.toContain('Cor de Identificação');
  });

  it('permite criar nova matéria com cor escolhida e excluir com confirmação e limpeza de vínculos', () => {
    let latestData = null;
    renderApp('subjects', (d) => {
      latestData = d;
    });

    clickButtonByText('Nova Matéria');
    const nameInput = container.querySelector('#subject-name-input');
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(nameInput, 'História');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const roseSwatch = container.querySelector('button[aria-label="Cor Rosa"]');
    act(() => {
      roseSwatch.click();
    });

    clickButtonByText('Criar Matéria');

    expect(latestData.subjects.some((s) => s.name === 'História' && s.colorIndex === 5)).toBe(true);
    expect(container.textContent).toContain('História');

    // Excluir Matemática (que possui 1 atividade vinculada)
    const deleteBtn = container.querySelector('button[aria-label="Excluir matéria Matemática"]');
    act(() => {
      deleteBtn.click();
    });

    expect(container.textContent).toContain('Vínculos encontrados no projeto');
    clickButtonByText('Confirmar Exclusão');

    expect(latestData.subjects.some((s) => s.id === 'sub-1')).toBe(false);
    expect(latestData.activities.length).toBe(0);
  });

  it('exibe cards de turmas com resumo semanal, alerta de turma sem horários e salva sem alert()', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    let latestData = null;
    renderApp('classes', (d) => {
      latestData = d;
    });

    expect(container.textContent).toContain('6º Ano A');
    expect(container.textContent).toContain('14 aula(s)/sem');
    expect(container.textContent).toContain('Intervalos e pausas');
    expect(container.textContent).toContain('Intervalo');
    expect(container.textContent).toContain('08:40–09:00');
    expect(container.textContent).toContain('7º Ano B');
    expect(container.textContent).toContain('Sem horários ativos configurados');

    // Duplicar 6º Ano A
    const dupBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Duplicar')
    );
    act(() => {
      dupBtn.click();
    });
    expect(container.textContent).toContain('Duplicar Turma (6º Ano A)');

    clickButtonByText('Criar Turma');

    expect(alertSpy).not.toHaveBeenCalled();
    expect(latestData.classes.length).toBe(3);
    expect(latestData.classes[2].name).toBe('6º Ano A (Cópia)');
  });

  it('exibe card compacto de professor e salva disponibilidade preservando originalIndex', () => {
    let latestData = null;
    renderApp('teachers', (d) => {
      latestData = d;
    });

    expect(container.textContent).toContain('Maria Almeida');
    expect(container.textContent).toContain('2 bloqueio(s) (H. Extra)');

    // Abrir modal de disponibilidade
    clickButtonByText('Disponibilidade');
    expect(container.textContent).toContain('Disponibilidade — Maria Almeida');
    // Intervalo aparece como divisor visual
    expect(container.textContent).toContain('Intervalo (08:40 – 09:00)');

    // Marcar Terça-1 (slot-1 tem originalIndex = 1)
    const tuesdayCell = container.querySelector('button[title*="Terça 07:50-08:40"]');
    expect(tuesdayCell).toBeTruthy();
    act(() => {
      tuesdayCell.click();
    });

    clickButtonByText('Salvar Disponibilidade');

    const updatedTeacher = latestData.teachers.find((t) => t.id === 'tea-1');
    expect(updatedTeacher.unavailable).toContain('Terça-1');
    expect(updatedTeacher.unavailable).toContain('Segunda-0');
    expect(updatedTeacher.unavailable).toContain('Quarta-3');
  });

  it('abre modal de Aula Síncrona com grade de 5 dias úteis e validação inline', () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    renderApp('subjects');

    // Abrir modal Síncrona da segunda matéria
    const syncButtons = Array.from(container.querySelectorAll('button')).filter(
      (b) => b.textContent.trim() === 'Síncrona'
    );
    act(() => {
      syncButtons[1].click();
    });

    expect(container.textContent).toContain('Aulas Síncronas — Orientação de Estudos');
    clickButtonByText('Criar Primeira Regra');

    // Tentar salvar vazio -> exibe validação inline sem window.alert
    clickButtonByText('Salvar Regra');
    expect(alertSpy).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Corrija os itens abaixo para salvar');
  });
});
