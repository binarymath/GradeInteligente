import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import GenerateActionBar from '../src/components/GenerateActionBar';

describe('GenerateActionBar', () => {
  let container;
  let root;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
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

  it('oculta Análise e Ajuste quando não há grade e dispara Flash por padrão', () => {
    const onVerify = vi.fn();
    const onGenerateLocal = vi.fn();
    const onGenerateCsp = vi.fn();
    const onSmartRepair = vi.fn();

    act(() => {
      root.render(
        <GenerateActionBar
          hasSchedule={false}
          allocatedCount={0}
          generating={false}
          repairing={false}
          cspFailed={false}
          onVerify={onVerify}
          onGenerateLocal={onGenerateLocal}
          onGenerateCsp={onGenerateCsp}
          onSmartRepair={onSmartRepair}
          onOpenManualEdit={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Sem grade');
    expect(container.textContent).toContain('Verificar');
    expect(container.textContent).toContain('Gerar Grade Flash');
    expect(container.textContent).not.toContain('Análise e Ajuste');

    const primaryBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Gerar Grade Flash')
    );
    act(() => {
      primaryBtn.click();
    });
    expect(onGenerateCsp).toHaveBeenCalledTimes(1);
    expect(onGenerateLocal).not.toHaveBeenCalled();
  });

  it('permite trocar o motor para Local via Split Button e exibe Análise e Ajuste quando existe grade', () => {
    const onGenerateLocal = vi.fn();
    const onGenerateCsp = vi.fn();
    const onSmartRepair = vi.fn();

    act(() => {
      root.render(
        <GenerateActionBar
          hasSchedule={true}
          allocatedCount={24}
          generating={false}
          repairing={false}
          cspFailed={true}
          onVerify={vi.fn()}
          onGenerateLocal={onGenerateLocal}
          onGenerateCsp={onGenerateCsp}
          onSmartRepair={onSmartRepair}
          onOpenManualEdit={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain('24 aula(s) na grade');
    expect(container.textContent).toContain('Análise e Ajuste');
    expect(container.textContent).toContain('Edição Manual');

    const menuToggle = container.querySelector('button[aria-label="Escolher motor de geração"]');
    act(() => {
      menuToggle.click();
    });

    const localOption = Array.from(container.querySelectorAll('button[role="menuitem"]')).find((b) =>
      b.textContent.includes('Gerar Grade Local')
    );
    expect(localOption).toBeTruthy();

    act(() => {
      localOption.click();
    });

    expect(onGenerateLocal).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('grade_preferred_engine')).toBe('local');
    expect(container.textContent).toContain('Regerar Local');
  });

  it('permite escolher período independente ou todo o horário junto e adapta ações ao escopo selecionado', () => {
    const onChangeScope = vi.fn();
    const onSmartRepair = vi.fn();
    const periodSummary = {
      total: {
        shift: 'Todos',
        classCount: 2,
        expectedLessons: 20,
        allocatedLessons: 10,
        hasSchedule: true,
        isComplete: false,
      },
      periods: [
        {
          shift: 'Manhã',
          classCount: 1,
          expectedLessons: 10,
          allocatedLessons: 10,
          hasSchedule: true,
          isComplete: true,
        },
        {
          shift: 'Tarde',
          classCount: 1,
          expectedLessons: 10,
          allocatedLessons: 0,
          hasSchedule: false,
          isComplete: false,
        },
      ],
    };

    // Escopo em "Tarde" (sem grade ainda, mas Manhã tem 10 aulas)
    act(() => {
      root.render(
        <GenerateActionBar
          hasSchedule={true}
          allocatedCount={10}
          selectedScope="Tarde"
          onChangeScope={onChangeScope}
          periodSummary={periodSummary}
          generating={false}
          repairing={false}
          cspFailed={false}
          onVerify={vi.fn()}
          onGenerateLocal={vi.fn()}
          onGenerateCsp={vi.fn()}
          onSmartRepair={onSmartRepair}
          onOpenManualEdit={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Tarde: sem grade');
    expect(container.textContent).toContain('10 em outros períodos');
    expect(container.textContent).toContain('Gerar Flash · Tarde');
    expect(container.textContent).toContain('Período independente');
    // Como Tarde não tem aulas ainda, Análise e Ajuste fica oculta para Tarde
    expect(container.textContent).not.toContain('Análise e Ajuste');

    // Clicar em "Manhã" dispara onChangeScope('Manhã')
    const manhaBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Manhã')
    );
    act(() => {
      manhaBtn.click();
    });
    expect(onChangeScope).toHaveBeenCalledWith('Manhã');

    // Renderizando em "Manhã" (que já tem 10 aulas), Análise e Ajuste aparece e o botão vira Regerar Flash · Manhã
    act(() => {
      root.render(
        <GenerateActionBar
          hasSchedule={true}
          allocatedCount={10}
          selectedScope="Manhã"
          onChangeScope={onChangeScope}
          periodSummary={periodSummary}
          generating={false}
          repairing={false}
          cspFailed={false}
          onVerify={vi.fn()}
          onGenerateLocal={vi.fn()}
          onGenerateCsp={vi.fn()}
          onSmartRepair={onSmartRepair}
          onOpenManualEdit={vi.fn()}
        />
      );
    });

    expect(container.textContent).toContain('Manhã: 10 aula(s)');
    expect(container.textContent).toContain('Regerar Flash · Manhã');
    expect(container.textContent).toContain('Análise e Ajuste');

    const repairBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Análise e Ajuste')
    );
    act(() => {
      repairBtn.click();
    });
    expect(onSmartRepair).toHaveBeenCalledTimes(1);

    // Voltar para "Todo o horário"
    const allBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Todo o horário')
    );
    act(() => {
      allBtn.click();
    });
    expect(onChangeScope).toHaveBeenCalledWith('Todos');
  });
});
