import React, { useEffect, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  Link2,
  Upload,
  Download,
  Copy,
  Check,
  X,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Rocket,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import {
  SPREADSHEET_AI_PROMPT,
  downloadTemplateSpreadsheet,
} from '../../services/spreadsheetTemplateService';
import {
  fetchGoogleSpreadsheetBuffer,
  parseSpreadsheetBuffer,
} from '../../services/spreadsheetImportService';

const LAST_LINK_STORAGE_KEY = 'grade_last_sheet_link';

/**
 * Modal assistente para importar Planilha Única do Google Drive / Sheets (com guias)
 * ou arquivo .xlsx local, com download de modelo, cópia de prompt para IA e pré-visualização.
 */
const GoogleSheetImportModal = ({
  isOpen,
  hasExistingData = false,
  onBackupBeforeReplace,
  onConfirmImport,
  onClose,
}) => {
  const [sourceMode, setSourceMode] = useState('link'); // 'link' | 'file'
  const [sheetUrl, setSheetUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [parseResult, setParseResult] = useState(null);
  const [importStrategy, setImportStrategy] = useState('replace'); // 'replace' | 'merge'
  const [autoBackup, setAutoBackup] = useState(true);
  const [promptCopied, setPromptCopied] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem(LAST_LINK_STORAGE_KEY);
      if (saved) setSheetUrl(saved);
    } catch {
      // ignore storage errors
    }
    setFetchError('');
    setParseResult(null);
    setLoading(false);
    setImportStrategy('replace');
    setAutoBackup(hasExistingData);
    setSelectedFileName('');
  }, [isOpen, hasExistingData]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleCopyPrompt = async () => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(SPREADSHEET_AI_PROMPT);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = SPREADSHEET_AI_PROMPT;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setPromptCopied(true);
      setTimeout(() => setPromptCopied(false), 3000);
    } catch {
      setShowPromptPreview(true);
    }
  };

  const handleLoadFromLink = async () => {
    setFetchError('');
    setParseResult(null);
    setLoading(true);
    try {
      const buffer = await fetchGoogleSpreadsheetBuffer(sheetUrl);
      const result = await parseSpreadsheetBuffer(buffer);
      setParseResult(result);
      try {
        localStorage.setItem(LAST_LINK_STORAGE_KEY, sheetUrl.trim());
      } catch {
        // ignore
      }
    } catch (err) {
      setFetchError(err?.message || 'Erro ao carregar a planilha do Google Drive.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setFetchError('');
    setParseResult(null);
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      const result = await parseSpreadsheetBuffer(buffer);
      setParseResult(result);
    } catch (err) {
      setFetchError(err?.message || 'Não foi possível ler o arquivo selecionado.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyImport = () => {
    if (!parseResult?.isValid || !parseResult?.data) return;
    if (importStrategy === 'replace' && autoBackup && hasExistingData && onBackupBeforeReplace) {
      onBackupBeforeReplace();
    }
    onConfirmImport(parseResult.data, { strategy: importStrategy });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4"
      onClick={() => !loading && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-sheet-import-title"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 id="google-sheet-import-title" className="font-bold text-slate-800 text-base">
                Importar Planilha (Google Drive / Excel)
              </h3>
              <p className="text-xs text-slate-500">
                Planilha única com as guias 1_Horarios, 2_Turmas, 3_Professores e 4_Atribuicoes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Ferramentas rápidas: Baixar Modelo + Copiar Prompt */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-slate-700">
                  Precisa montar a planilha no formato correto?
                </p>
                <p className="text-[11px] text-slate-500">
                  Baixe o modelo pronto com as 5 guias ou copie o prompt para gerar com IA.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadTemplateSpreadsheet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-100 transition-colors"
                >
                  <Download size={14} className="text-indigo-600" />
                  Baixar Modelo (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    promptCopied
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300'
                  }`}
                >
                  {promptCopied ? <Check size={14} /> : <Copy size={14} />}
                  {promptCopied ? 'Prompt Copiado!' : 'Copiar Prompt para IA'}
                </button>
              </div>
            </div>

            <div className="pt-1 border-t border-slate-200/70 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                Guias esperadas na planilha única: <strong>1_Horarios</strong> • <strong>2_Turmas</strong> • <strong>3_Professores</strong> • <strong>4_Atribuicoes</strong> • <em>5_Sincronas (opcional)</em>
              </span>
              <button
                type="button"
                onClick={() => setShowPromptPreview((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 shrink-0 ml-2"
              >
                {showPromptPreview ? 'Ocultar prompt' : 'Ver prompt'}
                {showPromptPreview ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
            </div>

            {showPromptPreview && (
              <textarea
                readOnly
                rows={8}
                value={SPREADSHEET_AI_PROMPT}
                onFocus={(e) => e.target.select()}
                className="w-full text-[11px] font-mono bg-white border border-slate-200 rounded-lg p-3 text-slate-700 outline-none focus:border-indigo-400"
              />
            )}
          </div>

          {/* Seletor de origem: Link Google Drive vs Arquivo .xlsx */}
          <div className="space-y-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setSourceMode('link');
                  setFetchError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  sourceMode === 'link'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                <Link2 size={14} />
                Link do Google Drive / Sheets
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('file');
                  setFetchError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  sourceMode === 'file'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-800'
                }`}
              >
                <Upload size={14} />
                Enviar arquivo .xlsx
              </button>
            </div>

            {sourceMode === 'link' ? (
              <div className="space-y-2">
                <label
                  htmlFor="google-sheet-url-input"
                  className="block text-xs font-bold text-slate-700 uppercase tracking-wide"
                >
                  Link da Planilha no Google Drive
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="google-sheet-url-input"
                    type="url"
                    value={sheetUrl}
                    onChange={(e) => {
                      setSheetUrl(e.target.value);
                      if (fetchError) setFetchError('');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !loading && sheetUrl.trim()) {
                        handleLoadFromLink();
                      }
                    }}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  <button
                    type="button"
                    onClick={handleLoadFromLink}
                    disabled={loading || !sheetUrl.trim()}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Carregando...
                      </>
                    ) : (
                      <span>Carregar Planilha</span>
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  No Google Drive, abra a planilha → <strong>Compartilhar</strong> → altere para{' '}
                  <strong>&ldquo;Qualquer pessoa com o link&rdquo; (Leitor)</strong> e cole o link acima.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={loading}
                  className="w-full py-8 px-4 border-2 border-dashed border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/30 rounded-xl transition-colors flex flex-col items-center justify-center gap-2 text-center"
                >
                  {loading ? (
                    <Loader2 size={24} className="animate-spin text-indigo-600" />
                  ) : (
                    <Upload size={24} className="text-indigo-500" />
                  )}
                  <span className="text-sm font-semibold text-slate-700">
                    {selectedFileName
                      ? `Arquivo selecionado: ${selectedFileName}`
                      : 'Clique para selecionar a planilha (.xlsx)'}
                  </span>
                  <span className="text-xs text-slate-400">
                    Ideal para planilhas privadas ou uso sem servidor
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Erro de carregamento / rede / permissão */}
          {fetchError && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle size={16} className="text-red-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">{fetchError}</div>
            </div>
          )}

          {/* Pré-visualização e diagnóstico do parse */}
          {parseResult && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              {parseResult.isValid ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
                      <CheckCircle2 size={18} className="text-indigo-600" />
                      <span>Planilha validada com sucesso!</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setParseResult(null)}
                      className="text-xs text-slate-500 hover:text-slate-700 inline-flex items-center gap-1"
                    >
                      <RotateCcw size={12} /> Limpar prévia
                    </button>
                  </div>

                  {/* Resumo numérico */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">Horários</span>
                      <span className="text-lg font-extrabold text-slate-800">
                        {parseResult.summary.lessonSlotsCount}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">Turmas</span>
                      <span className="text-lg font-extrabold text-slate-800">
                        {parseResult.summary.classesCount}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">Professores</span>
                      <span className="text-lg font-extrabold text-slate-800">
                        {parseResult.summary.teachersCount}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-center">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">Matérias</span>
                      <span className="text-lg font-extrabold text-slate-800">
                        {parseResult.summary.subjectsCount}
                      </span>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-2.5 text-center col-span-2 sm:col-span-1">
                      <span className="block text-[10px] font-bold uppercase text-slate-400">Aulas/Sem</span>
                      <span className="text-lg font-extrabold text-indigo-700">
                        {parseResult.summary.totalWeeklyLessons}
                      </span>
                    </div>
                  </div>

                  {/* Modo de importação (quando já existem dados) */}
                  {hasExistingData && (
                    <div className="pt-2 border-t border-slate-200 space-y-2.5">
                      <p className="text-xs font-bold text-slate-700">Como deseja aplicar estes dados?</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <label
                          className={`p-3 rounded-lg border cursor-pointer flex items-start gap-2 text-xs transition-colors ${
                            importStrategy === 'replace'
                              ? 'bg-indigo-50/60 border-indigo-300 text-indigo-950'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name="importStrategy"
                            checked={importStrategy === 'replace'}
                            onChange={() => setImportStrategy('replace')}
                            className="mt-0.5 text-indigo-600"
                          />
                          <div>
                            <div className="font-bold">Substituir dados atuais</div>
                            <div className="text-[11px] text-slate-500">
                              Carrega exatamente os dados da planilha (recomendado).
                            </div>
                          </div>
                        </label>

                        <label
                          className={`p-3 rounded-lg border cursor-pointer flex items-start gap-2 text-xs transition-colors ${
                            importStrategy === 'merge'
                              ? 'bg-indigo-50/60 border-indigo-300 text-indigo-950'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <input
                            type="radio"
                            name="importStrategy"
                            checked={importStrategy === 'merge'}
                            onChange={() => setImportStrategy('merge')}
                            className="mt-0.5 text-indigo-600"
                          />
                          <div>
                            <div className="font-bold">Mesclar com projeto atual</div>
                            <div className="text-[11px] text-slate-500">
                              Mantém o que já existe e adiciona novos registros.
                            </div>
                          </div>
                        </label>
                      </div>

                      {importStrategy === 'replace' && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer pt-1">
                          <input
                            type="checkbox"
                            checked={autoBackup}
                            onChange={(e) => setAutoBackup(e.target.checked)}
                            className="rounded text-indigo-600"
                          />
                          <span>Baixar backup (.json) do projeto atual automaticamente antes de substituir</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-red-800 font-bold text-sm">
                    <AlertCircle size={17} />
                    <span>
                      Encontrados {parseResult.errors.length} erro(s) na planilha — corrija e carregue novamente:
                    </span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-red-700 space-y-1 max-h-44 overflow-y-auto">
                    {parseResult.errors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Avisos não-bloqueantes */}
              {parseResult.warnings && parseResult.warnings.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-amber-900 font-bold text-xs">
                    <AlertTriangle size={15} className="text-amber-600" />
                    <span>Avisos ({parseResult.warnings.length}):</span>
                  </div>
                  <ul className="list-disc list-inside text-xs text-amber-800 space-y-0.5 max-h-32 overflow-y-auto">
                    {parseResult.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70 transition-colors"
          >
            Cancelar
          </button>

          {parseResult?.isValid && (
            <button
              type="button"
              onClick={handleApplyImport}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors"
            >
              <Rocket size={15} />
              Importar e Ir para Gerar Grade
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default GoogleSheetImportModal;
