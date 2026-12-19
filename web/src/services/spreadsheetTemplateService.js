import { saveAs } from 'file-saver';

/**
 * Prompt pronto para o usuário copiar e colar em qualquer IA (Gemini, ChatGPT, etc.)
 * junto com os dados da escola para gerar a planilha única do Google Planilhas.
 */
export const SPREADSHEET_AI_PROMPT = `Quero que você monte os dados da minha escola no formato exato de PLANILHA ÚNICA do Google Planilhas (Google Sheets) para importar no sistema "Grade Inteligente".

A planilha única deve ter 5 GUIAS (abas inferiores) com os NOMES EXATOS e CABEÇALHOS EXATOS abaixo:

1) Guia "1_Horarios"
Colunas: Inicio | Fim | Tipo | Turno
- Inicio e Fim no formato HH:MM (ex: 07:00, 07:50).
- Tipo deve ser exatamente um destes: Aula, Intervalo, Almoço, Jantar.
- Turno deve ser exatamente um destes: Manhã, Tarde, Noite, Integral (Manhã e Tarde), Integral (Tarde e Noite).

2) Guia "2_Turmas"
Colunas: Turma | Turno | Dias_Ativos | Horarios_Ativos
- Turma: nome único da turma (ex: 6º Ano A).
- Turno: um dos turnos válidos acima.
- Dias_Ativos: ex: Seg, Ter, Qua, Qui, Sex (ou deixe vazio para segunda a sexta).
- Horarios_Ativos: escreva "Todos" para ativar todas as aulas do turno, ou liste os horários de início separados por vírgula (ex: 07:00, 07:50, 09:00).

3) Guia "3_Professores"
Colunas: Professor | Turnos | Indisponivel
- Professor: nome completo ou identificador único do professor.
- Turnos: um ou mais turnos válidos separados por vírgula (ex: Manhã, Tarde). Deixe vazio se atuar em todos.
- Indisponivel: horários em que o professor NÃO pode dar aula (H. Extra Classe), separados por ponto e vírgula. Use "Dia HH:MM" ou "Dia Todos" (ex: Segunda 07:00; Quarta 07:50; Sexta Todos). Deixe vazio se disponível em todos.

4) Guia "4_Atribuicoes"
Colunas: Professor | Materia | Turma | Aulas_Semana | Aula_Dupla | Turnos_Materia
- Professor: EXATAMENTE o mesmo nome usado na guia "3_Professores".
- Materia: nome da disciplina (ex: Matemática).
- Turma: EXATAMENTE o mesmo nome usado na guia "2_Turmas".
- Aulas_Semana: número inteiro de aulas semanais (ex: 5).
- Aula_Dupla: "Sim" ou "Não".
- Turnos_Materia: opcional (deixe vazio ou informe os turnos válidos).

5) Guia "5_Sincronas" (opcional — só preencha se houver aulas simultâneas entre turmas)
Colunas: Materia | Regra | Turmas | Horarios
- Materia: nome da disciplina (mesmo da guia 4_Atribuicoes).
- Regra: nome descritivo do grupo (ex: 6º Anos Manhã).
- Turmas: nomes das turmas separados por vírgula.
- Horarios: dias e horários separados por ponto e vírgula (ex: Quarta 07:00; Quarta 07:50).

REGRAS DE VALIDAÇÃO OBRIGATÓRIAS:
- A soma de Aulas_Semana de cada turma na guia "4_Atribuicoes" NÃO pode ultrapassar o total de horários de aula ativos dessa turma na semana.
- Cada Professor e cada Turma citados em "4_Atribuicoes" devem existir com grafia idêntica em "3_Professores" e "2_Turmas".
- Entregue o resultado em:
  (A) Tabelas separadas por guia (prontas para copiar e colar no Google Planilhas), E
  (B) Um Google Apps Script pronto (Extensões → Apps Script no Google Planilhas) que cria automaticamente as 5 guias preenchidas com 1 clique.

AQUI ESTÃO OS DADOS DA MINHA ESCOLA:
[COLE AQUI SEUS HORÁRIOS, TURMAS, PROFESSORES, MATÉRIAS E CARGAS HORÁRIAS]`;

/**
 * Estiliza o cabeçalho de uma guia no ExcelJS.
 */
function styleHeaderRow(worksheet, colWidths = []) {
  const headerRow = worksheet.getRow(1);
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  colWidths.forEach((width, idx) => {
    worksheet.getColumn(idx + 1).width = width;
  });

  worksheet.views = [{ state: 'frozen', ySplit: 1 }];
}

/**
 * Constrói um Workbook ExcelJS no formato oficial de Planilha Única com 5 guias.
 */
export async function buildTemplateWorkbook() {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Grade Inteligente';
  workbook.created = new Date();

  // ── Guia 1: 1_Horarios ────────────────────────────────────────────────────
  const wsHorarios = workbook.addWorksheet('1_Horarios');
  wsHorarios.addRow(['Inicio', 'Fim', 'Tipo', 'Turno']);
  [
    ['07:00', '07:50', 'Aula', 'Manhã'],
    ['07:50', '08:40', 'Aula', 'Manhã'],
    ['08:40', '09:00', 'Intervalo', 'Manhã'],
    ['09:00', '09:50', 'Aula', 'Manhã'],
    ['09:50', '10:40', 'Aula', 'Manhã'],
    ['10:40', '11:30', 'Aula', 'Manhã'],
  ].forEach((r) => wsHorarios.addRow(r));
  styleHeaderRow(wsHorarios, [14, 14, 16, 28]);

  // ── Guia 2: 2_Turmas ──────────────────────────────────────────────────────
  const wsTurmas = workbook.addWorksheet('2_Turmas');
  wsTurmas.addRow(['Turma', 'Turno', 'Dias_Ativos', 'Horarios_Ativos']);
  [
    ['6º Ano A', 'Manhã', 'Seg, Ter, Qua, Qui, Sex', 'Todos'],
    ['6º Ano B', 'Manhã', 'Seg, Ter, Qua, Qui, Sex', 'Todos'],
  ].forEach((r) => wsTurmas.addRow(r));
  styleHeaderRow(wsTurmas, [22, 28, 28, 36]);

  // ── Guia 3: 3_Professores ─────────────────────────────────────────────────
  const wsProfessores = workbook.addWorksheet('3_Professores');
  wsProfessores.addRow(['Professor', 'Turnos', 'Indisponivel']);
  [
    ['Fábio de Sousa', 'Manhã', 'Segunda 07:00'],
    ['Maria Almeida', 'Manhã', ''],
    ['Carlos Silva', 'Manhã', 'Sexta Todos'],
  ].forEach((r) => wsProfessores.addRow(r));
  styleHeaderRow(wsProfessores, [26, 28, 36]);

  // ── Guia 4: 4_Atribuicoes ─────────────────────────────────────────────────
  const wsAtribuicoes = workbook.addWorksheet('4_Atribuicoes');
  wsAtribuicoes.addRow([
    'Professor',
    'Materia',
    'Turma',
    'Aulas_Semana',
    'Aula_Dupla',
    'Turnos_Materia',
  ]);
  [
    ['Fábio de Sousa', 'Matemática', '6º Ano A', 5, 'Sim', 'Manhã'],
    ['Fábio de Sousa', 'Matemática', '6º Ano B', 5, 'Sim', 'Manhã'],
    ['Maria Almeida', 'Português', '6º Ano A', 5, 'Sim', 'Manhã'],
    ['Maria Almeida', 'Português', '6º Ano B', 5, 'Sim', 'Manhã'],
    ['Carlos Silva', 'História', '6º Ano A', 2, 'Não', 'Manhã'],
    ['Carlos Silva', 'História', '6º Ano B', 2, 'Não', 'Manhã'],
    ['Fábio de Sousa', 'Orientação de Estudos', '6º Ano A', 2, 'Não', 'Manhã'],
    ['Maria Almeida', 'Orientação de Estudos', '6º Ano B', 2, 'Não', 'Manhã'],
  ].forEach((r) => wsAtribuicoes.addRow(r));
  styleHeaderRow(wsAtribuicoes, [24, 26, 18, 16, 14, 26]);

  // ── Guia 5: 5_Sincronas (Opcional) ────────────────────────────────────────
  const wsSincronas = workbook.addWorksheet('5_Sincronas');
  wsSincronas.addRow(['Materia', 'Regra', 'Turmas', 'Horarios']);
  [
    ['Orientação de Estudos', '6º Anos Manhã', '6º Ano A, 6º Ano B', 'Quarta 07:00; Quarta 07:50'],
  ].forEach((r) => wsSincronas.addRow(r));
  styleHeaderRow(wsSincronas, [26, 24, 30, 34]);

  return workbook;
}

/**
 * Gera e faz download da planilha modelo .xlsx pronta para subir no Google Drive.
 */
export async function downloadTemplateSpreadsheet() {
  const workbook = await buildTemplateWorkbook();
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  saveAs(blob, 'GradeInteligente_Modelo.xlsx');
}
