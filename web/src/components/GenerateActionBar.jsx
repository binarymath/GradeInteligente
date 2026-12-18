import React, { useState, useRef, useEffect } from 'react';
import {
  ShieldCheck,
  Wand2,
  Zap,
  Play,
  ChevronDown,
  Check,
  Edit3,
  Loader2,
  Layers,
  Lock,
} from 'lucide-react';
import { getShiftMeta } from './registration/constants';
import { SCOPE_ALL } from '../services/periodScopeService';

const ENGINE_STORAGE_KEY = 'grade_preferred_engine';

const getInitialEngine = () => {
  try {
    const saved = localStorage.getItem(ENGINE_STORAGE_KEY);
    if (saved === 'flash' || saved === 'local') return saved;
  } catch {
    // ignore storage errors
  }
  return 'flash';
};

/**
 * Barra de ações clean e contextual para a tela "Gerar Grade".
 * Unifica os motores de geração (Flash CSP e Local) em um Split Button limpo,
 * permite escolher entre gerar/ajustar todo o horário junto ou por período independente,
 * e exibe ações secundárias conforme o estado atual da grade no escopo selecionado.
 */
const GenerateActionBar = ({
  hasSchedule,
  allocatedCount = 0,
  selectedScope = SCOPE_ALL,
  onChangeScope,
  periodSummary = null,
  generating,
  repairing,
  cspFailed,
  onVerify,
  onGenerateLocal,
  onGenerateCsp,
  onSmartRepair,
  onOpenManualEdit,
}) => {
  const [preferredEngine, setPreferredEngine] = useState(getInitialEngine);
  const [menuOpen, setMenuOpen] = useState(false);
  const splitRef = useRef(null);

  const isBusy = Boolean(generating || repairing);
  const isScoped = Boolean(selectedScope && selectedScope !== SCOPE_ALL);
  const periods = periodSummary?.periods || [];
  const activePeriodInfo = isScoped
    ? periods.find((p) => p.shift === selectedScope) || null
    : periodSummary?.total || null;

  const scopeAllocatedCount = isScoped
    ? activePeriodInfo?.allocatedLessons ?? 0
    : allocatedCount;
  const scopeHasSchedule = isScoped ? scopeAllocatedCount > 0 : Boolean(hasSchedule);
  const otherPeriodsAllocatedCount = isScoped
    ? Math.max(0, allocatedCount - scopeAllocatedCount)
    : 0;

  const activeShiftMeta = isScoped ? getShiftMeta(selectedScope) : null;
  const scopeShortLabel = activeShiftMeta?.shortLabel || selectedScope;

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (splitRef.current && !splitRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const persistEngine = (engine) => {
    setPreferredEngine(engine);
    try {
      localStorage.setItem(ENGINE_STORAGE_KEY, engine);
    } catch {
      // ignore storage errors
    }
  };

  const runEngine = (engine) => {
    persistEngine(engine);
    setMenuOpen(false);
    if (engine === 'flash') {
      onGenerateCsp();
    } else {
      onGenerateLocal();
    }
  };

  const primaryLabel = generating
    ? isScoped
      ? `Gerando ${scopeShortLabel}...`
      : preferredEngine === 'flash'
      ? 'Gerando Flash...'
      : 'Gerando Grade...'
    : isScoped
    ? preferredEngine === 'flash'
      ? scopeHasSchedule
        ? `Regerar Flash · ${scopeShortLabel}`
        : `Gerar Flash · ${scopeShortLabel}`
      : scopeHasSchedule
      ? `Regerar Local · ${scopeShortLabel}`
      : `Gerar Local · ${scopeShortLabel}`
    : preferredEngine === 'flash'
    ? scopeHasSchedule
      ? 'Regerar Flash'
      : 'Gerar Grade Flash'
    : scopeHasSchedule
    ? 'Regerar Local'
    : 'Gerar Grade';

  return (
    <div className="bg-white px-4 py-3 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Título e pílula de status discreta */}
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-base sm:text-lg font-bold text-slate-800">Gerar Grade</h2>

          {isBusy ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Loader2 size={12} className="animate-spin" />
              {repairing
                ? isScoped
                  ? `Analisando ${scopeShortLabel}...`
                  : 'Analisando...'
                : isScoped
                ? `Processando ${scopeShortLabel}...`
                : 'Processando...'}
            </span>
          ) : isScoped ? (
            <>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                  scopeHasSchedule
                    ? activeShiftMeta?.badgeClass || 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    : 'bg-transparent text-slate-500 border-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    scopeHasSchedule ? 'bg-current' : 'bg-slate-400'
                  }`}
                />
                {scopeHasSchedule
                  ? `${scopeShortLabel}: ${scopeAllocatedCount} aula(s)`
                  : `${scopeShortLabel}: sem grade`}
              </span>
              {otherPeriodsAllocatedCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-50 text-slate-500 border border-slate-200">
                  <Lock size={10} />
                  {otherPeriodsAllocatedCount} em outros períodos
                </span>
              )}
            </>
          ) : scopeHasSchedule ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-transparent text-slate-600 border border-slate-200">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
              {allocatedCount} aula(s) na grade
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-transparent text-slate-500 border border-slate-200">
              Sem grade
            </span>
          )}
        </div>

        {/* Grupo de ações clean */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Secundário Clean: Verificar */}
          <button
            type="button"
            onClick={onVerify}
            disabled={isBusy}
            aria-busy={generating}
            title={
              isScoped
                ? `Verifica os dados e a consistência da grade do período ${selectedScope}`
                : 'Verifica os dados e a consistência da grade no log'
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <ShieldCheck size={15} className="text-slate-500" />
            <span>Verificar</span>
          </button>

          {/* Secundário Contextual: Análise e Ajuste (somente quando existe grade no escopo) */}
          {scopeHasSchedule && (
            <button
              type="button"
              onClick={onSmartRepair}
              disabled={isBusy}
              aria-busy={repairing}
              title={
                isScoped
                  ? `Analisa e ajusta apenas o período ${selectedScope}, mantendo os demais períodos intactos`
                  : 'Analisa a grade atual e corrige pendências automaticamente'
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-white text-slate-700 border border-slate-200 hover:bg-indigo-50/60 hover:text-indigo-700 hover:border-indigo-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {repairing ? (
                <Loader2 size={15} className="animate-spin text-indigo-600" />
              ) : (
                <Wand2 size={15} className="text-indigo-500" />
              )}
              <span>{repairing ? 'Analisando...' : 'Análise e Ajuste'}</span>
            </button>
          )}

          {/* Contextual: Edição Manual (quando CSP falhar) */}
          {cspFailed && (
            <button
              type="button"
              onClick={onOpenManualEdit}
              disabled={isBusy}
              title="Abre a edição manual para ajustes finais"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Edit3 size={15} />
              <span>Edição Manual</span>
            </button>
          )}

          {/* Primário: Split Button (Gerar Grade Flash / Local) */}
          <div className="relative inline-flex rounded-lg shadow-sm" ref={splitRef}>
            <button
              type="button"
              onClick={() => runEngine(preferredEngine)}
              disabled={isBusy}
              aria-busy={generating}
              title={
                preferredEngine === 'flash'
                  ? isScoped
                    ? `Gera apenas o período ${selectedScope} com o motor CSP (preserva demais períodos)`
                    : 'Gera a grade usando o motor CSP com OR-Tools'
                  : isScoped
                  ? `Gera apenas o período ${selectedScope} com o motor local (preserva demais períodos)`
                  : 'Gera a grade pelo motor local no navegador'
              }
              className="inline-flex items-center gap-1.5 pl-4 pr-3 py-2 rounded-l-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {generating ? (
                <Loader2 size={15} className="animate-spin" />
              ) : preferredEngine === 'flash' ? (
                <Zap size={15} />
              ) : (
                <Play size={14} />
              )}
              <span>{primaryLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              disabled={isBusy}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Escolher motor de geração"
              title="Escolher motor de geração"
              className="px-2.5 py-2 rounded-r-lg bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white border-l border-indigo-500/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center"
            >
              <ChevronDown
                size={15}
                className={`transition-transform duration-150 ${menuOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1.5 w-72 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden py-1.5"
              >
                <div className="px-3.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Motor de Geração
                  </span>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 truncate max-w-[140px]">
                    {isScoped ? scopeShortLabel : 'Todo o horário'}
                  </span>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runEngine('flash')}
                  className={`w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                    preferredEngine === 'flash' ? 'bg-indigo-50/40' : ''
                  }`}
                >
                  <div className="mt-0.5 p-1.5 rounded-lg bg-indigo-50 text-indigo-600 shrink-0">
                    <Zap size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Gerar Grade Flash
                      </span>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        Recomendado
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Motor CSP (OR-Tools) — mais rápido e preciso para grades complexas.
                    </p>
                  </div>
                  {preferredEngine === 'flash' && (
                    <Check size={14} className="text-indigo-600 shrink-0 mt-1" />
                  )}
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => runEngine('local')}
                  className={`w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5 ${
                    preferredEngine === 'local' ? 'bg-indigo-50/40' : ''
                  }`}
                >
                  <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 text-slate-600 shrink-0">
                    <Play size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">
                        Gerar Grade Local
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      Executa 100% no navegador sem precisar do servidor Python.
                    </p>
                  </div>
                  {preferredEngine === 'local' && (
                    <Check size={14} className="text-indigo-600 shrink-0 mt-1" />
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Seletor de Escopo: Todo o horário junto ou por Período independente */}
      {typeof onChangeScope === 'function' && (
        <div
          className="border-t border-slate-100 pt-2.5 flex flex-wrap items-center justify-between gap-2"
          role="group"
          aria-label="Escopo de geração e ajuste por período"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 mr-1 inline-flex items-center gap-1">
              <Layers size={12} className="text-slate-400" />
              Escopo:
            </span>

            {/* Opção: Todo o horário junto */}
            <button
              type="button"
              disabled={isBusy}
              aria-pressed={!isScoped}
              onClick={() => onChangeScope(SCOPE_ALL)}
              title="Gera, verifica ou ajusta todos os períodos juntos de uma só vez"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                !isScoped
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
              }`}
            >
              <span>Todo o horário</span>
              {periodSummary?.total && periodSummary.total.expectedLessons > 0 && (
                <span
                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                    !isScoped
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-500 border border-slate-200'
                  }`}
                >
                  {periodSummary.total.allocatedLessons}/{periodSummary.total.expectedLessons}
                </span>
              )}
            </button>

            {/* Opções por Período independente */}
            {periods.map((period) => {
              const meta = getShiftMeta(period.shift);
              const Icon = meta.Icon;
              const isSelected = selectedScope === period.shift;
              const dotClass = period.isComplete
                ? isSelected
                  ? 'bg-emerald-200'
                  : 'bg-emerald-500'
                : period.hasSchedule
                ? isSelected
                  ? 'bg-amber-200'
                  : 'bg-amber-500'
                : isSelected
                ? 'bg-white/60'
                : 'bg-slate-300';

              return (
                <button
                  key={period.shift}
                  type="button"
                  disabled={isBusy}
                  aria-pressed={isSelected}
                  onClick={() => onChangeScope(period.shift)}
                  title={`Gerar/ajustar apenas ${period.shift} (${period.classCount} turma(s) · ${period.allocatedLessons}/${period.expectedLessons} aulas) preservando os demais períodos`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                    isSelected
                      ? meta.activeClass
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <Icon size={12} className="shrink-0" />
                  <span>{meta.shortLabel}</span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                    {period.expectedLessons > 0
                      ? `${period.allocatedLessons}/${period.expectedLessons}`
                      : `${period.classCount}t`}
                  </span>
                </button>
              );
            })}

            {periods.length === 0 && (
              <span className="text-[11px] text-slate-400 ml-1">
                Cadastre turmas para liberar seleção por período independente
              </span>
            )}
          </div>

          {/* Indicador contextual do modo ativo */}
          {isScoped ? (
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full"
              title="Ao gerar ou ajustar neste modo, os demais períodos permanecem intactos e professores já ocupados em outros períodos não sofrerão conflitos"
            >
              <Lock size={11} />
              Período independente · demais preservados
            </span>
          ) : periods.length > 1 ? (
            <span className="text-[11px] text-slate-400">
              Todos os {periods.length} períodos juntos
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default GenerateActionBar;
