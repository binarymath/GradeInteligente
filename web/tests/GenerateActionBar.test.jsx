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
});
