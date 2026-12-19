import { describe, it, expect } from 'vitest';
import {
  buildTemplateWorkbook,
  SPREADSHEET_AI_PROMPT,
} from '../src/services/spreadsheetTemplateService';
import {
  parseGoogleDriveUrl,
  parseTimeCell,
  parseSpreadsheetBuffer,
  mergeImportedData,
} from '../src/services/spreadsheetImportService';
import { validateSchedulePrerequisites } from '../src/services/preFlightValidator';

describe('spreadsheetImportService & spreadsheetTemplateService', () => {
  it('extrai fileId corretamente de links do Google Sheets e Google Drive e rejeita domínios inválidos', () => {
    const sheets = parseGoogleDriveUrl(
      'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/edit#gid=0'
    );
    expect(sheets.valid).toBe(true);
    expect(sheets.kind).toBe('sheets');
    expect(sheets.fileId).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz');

    const drive = parseGoogleDriveUrl(
      'https://drive.google.com/file/d/9XyZaBcDeFgHiJkLmNoPqRsTuVw/view?usp=sharing'
    );
    expect(drive.valid).toBe(true);
    expect(drive.kind).toBe('drive');
    expect(drive.fileId).toBe('9XyZaBcDeFgHiJkLmNoPqRsTuVw');

    const driveOpen = parseGoogleDriveUrl(
      'https://drive.google.com/open?id=1234567890abcdef'
    );
    expect(driveOpen.valid).toBe(true);
    expect(driveOpen.fileId).toBe('1234567890abcdef');

    const badHost = parseGoogleDriveUrl('https://evil.example.com/spreadsheets/d/1234567890abcdef');
    expect(badHost.valid).toBe(false);
  });

  it('converte diferentes formatos de horário do Excel/Sheets para HH:MM', () => {
    expect(parseTimeCell('7:00')).toBe('07:00');
    expect(parseTimeCell('13:50')).toBe('13:50');
    expect(parseTimeCell(new Date(Date.UTC(1899, 11, 30, 7, 50)))).toBe('07:50');
    expect(parseTimeCell(7 / 24)).toBe('07:00');
    expect(parseTimeCell('invalido')).toBeNull();
  });

  it('gera a planilha modelo (.xlsx) com 5 guias e faz importação round-trip pronta para gerar grade', async () => {
    expect(SPREADSHEET_AI_PROMPT).toContain('1_Horarios');
    expect(SPREADSHEET_AI_PROMPT).toContain('4_Atribuicoes');

    const workbook = await buildTemplateWorkbook();
    const buffer = await workbook.xlsx.writeBuffer();
    const result = await parseSpreadsheetBuffer(buffer);

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.summary.lessonSlotsCount).toBe(5);
    expect(result.summary.classesCount).toBe(2);
    expect(result.summary.teachersCount).toBe(3);
    expect(result.summary.subjectsCount).toBe(4);
    expect(result.summary.activitiesCount).toBe(8);
    expect(result.summary.totalWeeklyLessons).toBe(28);
    expect(result.summary.syncRulesCount).toBe(1);

    // Verifica conversão de regra síncrona de exemplo na guia 5_Sincronas
    const syncSubject = result.data.subjects.find((s) => s.name === 'Orientação de Estudos');
    expect(syncSubject).toBeTruthy();
    expect(syncSubject.isSynchronous).toBe(true);
    expect(syncSubject.synchronousConfigs).toHaveLength(1);
    expect(syncSubject.synchronousConfigs[0]).toMatchObject({
      name: '6º Anos Manhã',
      days: ['Quarta'],
      timeSlots: ['Quarta-0', 'Quarta-1'],
      isActive: true,
    });
    expect(syncSubject.synchronousConfigs[0].classes).toHaveLength(2);

    // Verifica conversão de indisponibilidade (Fábio: Segunda 07:00 -> Segunda-0; Carlos: Sexta Todos -> 5 slots de aula)
    const fabio = result.data.teachers.find((t) => t.name === 'Fábio de Sousa');
    const carlos = result.data.teachers.find((t) => t.name === 'Carlos Silva');
    expect(fabio.unavailable).toEqual(['Segunda-0']);
    expect(carlos.unavailable).toHaveLength(5);
    expect(carlos.unavailable.every((k) => k.startsWith('Sexta-'))).toBe(true);

    // Garante que os dados importados passam 100% no validador pré-geração
    const preFlight = validateSchedulePrerequisites(result.data);
    expect(preFlight.canGenerate).toBe(true);
    expect(preFlight.blockingErrors).toHaveLength(0);
  });

  it('reporta erros precisos com guia e número da linha quando há referências inválidas', async () => {
    const workbook = await buildTemplateWorkbook();
    const wsAtrib = workbook.getWorksheet('4_Atribuicoes');
    wsAtrib.addRow(['Prof Inexistente', 'Física', '6º Ano A', 3, 'Não', 'Manhã']);
    wsAtrib.addRow(['Fábio de Sousa', 'Matemática', 'Turma Fantasma', 0, 'Não', 'Manhã']);

    const buffer = await workbook.xlsx.writeBuffer();
    const result = await parseSpreadsheetBuffer(buffer);

    expect(result.isValid).toBe(false);
    expect(result.errors.some((e) => e.includes('4_Atribuicoes') && e.includes('Prof Inexistente'))).toBe(true);
    expect(result.errors.some((e) => e.includes('4_Atribuicoes') && e.includes('Aulas_Semana inválido'))).toBe(true);
  });

  it('mescla dados importados sem duplicar entidades existentes pelo nome', async () => {
    const workbook = await buildTemplateWorkbook();
    const buffer = await workbook.xlsx.writeBuffer();
    const parsed = await parseSpreadsheetBuffer(buffer);

    const merged = mergeImportedData(parsed.data, parsed.data);
    expect(merged.timeSlots).toHaveLength(parsed.data.timeSlots.length);
    expect(merged.classes).toHaveLength(parsed.data.classes.length);
    expect(merged.teachers).toHaveLength(parsed.data.teachers.length);
    expect(merged.subjects).toHaveLength(parsed.data.subjects.length);
    expect(merged.activities).toHaveLength(parsed.data.activities.length * 2);
  });
});
