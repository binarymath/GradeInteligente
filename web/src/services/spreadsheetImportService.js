import { uid, DAYS, COLORS } from '../utils';
import { classifySlotShift, computeSlotShift } from '../utils/time';
import { validateSchedulePrerequisites } from './preFlightValidator';

const ALLOWED_GOOGLE_HOSTS = new Set(['docs.google.com', 'drive.google.com']);
const SHEETS_PATH_RE = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,120})/;
const DRIVE_FILE_PATH_RE = /\/file\/d\/([a-zA-Z0-9_-]{10,120})/;
const FILE_ID_RE = /^[a-zA-Z0-9_-]{10,120}$/;

/**
 * Normaliza texto para comparação tolerante (sem acento, minúsculo, espaços colapsados).
 */
export function normalizeText(str) {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Valida e extrai { kind, fileId } de um link do Google Planilhas ou Google Drive.
 */
export function parseGoogleDriveUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, error: 'Cole o link da planilha do Google Drive ou Google Planilhas.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: 'URL inválida. Copie o link completo começando com https://' };
  }

  if (!ALLOWED_GOOGLE_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      error: 'Use um link oficial do Google Planilhas (docs.google.com) ou Google Drive (drive.google.com).',
    };
  }

  const sheetsMatch = parsed.pathname.match(SHEETS_PATH_RE);
  if (sheetsMatch) {
    return { valid: true, kind: 'sheets', fileId: sheetsMatch[1], url: rawUrl.trim() };
  }

  const driveMatch = parsed.pathname.match(DRIVE_FILE_PATH_RE);
  if (driveMatch) {
    return { valid: true, kind: 'drive', fileId: driveMatch[1], url: rawUrl.trim() };
  }

  const queryId = parsed.searchParams.get('id');
  if (queryId && FILE_ID_RE.test(queryId)) {
    return { valid: true, kind: 'drive', fileId: queryId, url: rawUrl.trim() };
  }

  return {
    valid: false,
    error: 'Não foi possível identificar o ID da planilha nesse link. Copie o link pelo botão "Compartilhar".',
  };
}

/**
 * Extrai valor textual limpo de uma célula do ExcelJS (suporta richText, fórmula, Date e números).
 */
function extractCellRawValue(cellValue) {
  if (cellValue === null || cellValue === undefined) return '';
  if (typeof cellValue === 'object') {
    if (cellValue instanceof Date) return cellValue;
    if (Array.isArray(cellValue.richText)) {
      return cellValue.richText.map((part) => part.text || '').join('');
    }
    if (cellValue.result !== undefined) {
      return extractCellRawValue(cellValue.result);
    }
    if (typeof cellValue.text === 'string') return cellValue.text;
    if (typeof cellValue.hyperlink === 'string') return cellValue.text || cellValue.hyperlink;
    return String(cellValue);
  }
  return cellValue;
}

/**
 * Converte valores de horário do Excel/Google Sheets ("07:00", Date, fração 0..1) para "HH:MM".
 */
export function parseTimeCell(raw) {
  const val = extractCellRawValue(raw);
  if (val === '' || val === null || val === undefined) return null;

  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const hh = String(val.getUTCHours()).padStart(2, '0');
    const mm = String(val.getUTCMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  if (typeof val === 'number' && val >= 0 && val < 1) {
    const totalMinutes = Math.round(val * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  const str = String(val).trim();
  const match = str.match(/^(\d{1,2})\s*[:hH]\s*(\d{2})(?::\d{2})?$/);
  if (!match) return null;
  const h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Normaliza rótulo de Tipo de Horário.
 */
function normalizeSlotType(raw) {
  const n = normalizeText(extractCellRawValue(raw));
  if (!n || n === 'aula') return 'aula';
  if (n.startsWith('interv') || n === 'recreio') return 'intervalo';
  if (n.startsWith('almoc')) return 'almoco';
  if (n.startsWith('jant')) return 'jantar';
  return null;
}

/**
 * Normaliza rótulo de Turno para os valores oficiais do Grade Inteligente.
 */
export function normalizeShiftLabel(raw) {
  const n = normalizeText(extractCellRawValue(raw));
  if (!n) return '';
  if (n === 'manha' || n === 'matutino') return 'Manhã';
  if (n === 'tarde' || n === 'vespertino') return 'Tarde';
  if (n === 'noite' || n === 'noturno') return 'Noite';
  if (
    n === 'integral (manha e tarde)' ||
    n === 'integral manha e tarde' ||
    n === 'integral m+t' ||
    n === 'integral (m+t)' ||
    n === 'integral'
  ) {
    return 'Integral (Manhã e Tarde)';
  }
  if (
    n === 'integral (tarde e noite)' ||
    n === 'integral tarde e noite' ||
    n === 'integral t+n' ||
    n === 'integral (t+n)'
  ) {
    return 'Integral (Tarde e Noite)';
  }
  return null;
}

function parseShiftList(raw) {
  const str = String(extractCellRawValue(raw) ?? '').trim();
  if (!str) return { shifts: [], invalid: [] };
  const parts = str
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const shifts = [];
  const invalid = [];
  parts.forEach((p) => {
    const norm = normalizeShiftLabel(p);
    if (norm) {
      if (!shifts.includes(norm)) shifts.push(norm);
    } else {
      invalid.push(p);
    }
  });
  return { shifts, invalid };
}

function parseDayToken(token) {
  const n = normalizeText(token);
  if (!n) return -1;
  if (n.startsWith('seg')) return 0;
  if (n.startsWith('ter')) return 1;
  if (n.startsWith('qua')) return 2;
  if (n.startsWith('qui')) return 3;
  if (n.startsWith('sex')) return 4;
  return -1;
}

function parseDaysList(raw) {
  const str = String(extractCellRawValue(raw) ?? '').trim();
  if (!str || normalizeText(str) === 'todos') {
    return [0, 1, 2, 3, 4];
  }
  const indices = new Set();
  str
    .split(/[;,]/)
    .map((p) => p.trim())
    .filter(Boolean)
    .forEach((token) => {
      if (token.includes('-')) {
        const [a, b] = token.split('-').map((x) => parseDayToken(x));
        if (a >= 0 && b >= a) {
          for (let i = a; i <= b; i++) indices.add(i);
          return;
        }
      }
      const idx = parseDayToken(token);
      if (idx >= 0) indices.add(idx);
    });
  return indices.size > 0 ? Array.from(indices).sort((a, b) => a - b) : [0, 1, 2, 3, 4];
}

function parseBooleanCell(raw) {
  const n = normalizeText(extractCellRawValue(raw));
  return ['sim', 's', 'true', '1', 'yes', 'x'].includes(n);
}

/**
 * Localiza uma guia do workbook de forma flexível (ignora número prefixo, acento e caixa).
 */
function findWorksheet(workbook, candidates) {
  const normalizedCandidates = candidates.map((c) => normalizeText(c));
  return (
    workbook.worksheets.find((ws) => {
      const wsName = normalizeText(ws.name);
      if (normalizedCandidates.includes(wsName)) return true;
      const stripped = wsName.replace(/^\d+[\s_-]*/, '');
      return normalizedCandidates.includes(stripped);
    }) || null
  );
}

/**
 * Converte uma guia do ExcelJS em linhas mapeadas por nome de cabeçalho normalizado.
 */
function readSheetRows(worksheet) {
  if (!worksheet) return [];
  const headerRow = worksheet.getRow(1);
  const colToKey = new Map();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const key = normalizeText(extractCellRawValue(cell.value)).replace(/\s+/g, '_');
    if (key) colToKey.set(colNumber, key);
  });

  const rows = [];
  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    const row = worksheet.getRow(rowNumber);
    const record = { __rowNumber: rowNumber };
    let hasContent = false;

    colToKey.forEach((key, colNumber) => {
      const raw = extractCellRawValue(row.getCell(colNumber).value);
      if (raw !== '' && raw !== null && raw !== undefined) {
        hasContent = true;
      }
      record[key] = raw;
    });

    if (hasContent) {
      rows.push(record);
    }
  }
  return rows;
}

function getField(row, keys) {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== '') return row[k];
  }
  return '';
}

function getCompatibleLessonSlotsForClass(timeSlots, classShift) {
  return timeSlots.filter((slot) => {
    if (slot.type !== 'aula') return false;
    const sShift = computeSlotShift(slot);
    if (classShift === 'Integral (Manhã e Tarde)') {
      return sShift === 'Manhã' || sShift === 'Tarde' || sShift === 'Integral (Manhã e Tarde)';
    }
    if (classShift === 'Integral (Tarde e Noite)') {
      return sShift === 'Tarde' || sShift === 'Noite' || sShift === 'Integral (Tarde e Noite)';
    }
    return sShift === classShift;
  });
}

/**
 * Faz o parse e a validação completa de um ArrayBuffer .xlsx (Google Sheets ou upload local)
 * para o formato nativo de `AppData` do Grade Inteligente.
 */
export async function parseSpreadsheetBuffer(arrayBuffer) {
  const ExcelJSModule = await import('exceljs');
  const ExcelJS = ExcelJSModule.default || ExcelJSModule;
  const workbook = new ExcelJS.Workbook();

  try {
    await workbook.xlsx.load(arrayBuffer);
  } catch {
    return {
      isValid: false,
      errors: [
        'Não foi possível ler o arquivo como planilha .xlsx válida. Verifique se a planilha está no formato do Google Planilhas ou Excel (.xlsx).',
      ],
      warnings: [],
      data: null,
      summary: null,
    };
  }

  const errors = [];
  const warnings = [];

  const wsHorarios = findWorksheet(workbook, ['1_horarios', 'horarios', 'horario']);
  const wsTurmas = findWorksheet(workbook, ['2_turmas', 'turmas', 'turma', 'classes']);
  const wsProfessores = findWorksheet(workbook, ['3_professores', 'professores', 'professor']);
  const wsAtribuicoes = findWorksheet(workbook, ['4_atribuicoes', 'atribuicoes', 'atribuicao', 'atividades']);
  const wsSincronas = findWorksheet(workbook, ['5_sincronas', 'sincronas', 'sincrona']);

  if (!wsHorarios) errors.push('Guia obrigatória "1_Horarios" não encontrada na planilha.');
  if (!wsTurmas) errors.push('Guia obrigatória "2_Turmas" não encontrada na planilha.');
  if (!wsProfessores) errors.push('Guia obrigatória "3_Professores" não encontrada na planilha.');
  if (!wsAtribuicoes) errors.push('Guia obrigatória "4_Atribuicoes" não encontrada na planilha.');

  if (errors.length > 0) {
    return { isValid: false, errors, warnings, data: null, summary: null };
  }

  // ── 1. Parse 1_Horarios ───────────────────────────────────────────────────
  const timeSlots = [];
  const horarioRows = readSheetRows(wsHorarios);
  if (horarioRows.length === 0) {
    errors.push('Guia "1_Horarios": nenhum horário preenchido.');
  }

  horarioRows.forEach((row) => {
    const start = parseTimeCell(getField(row, ['inicio', 'start', 'hora_inicio']));
    const end = parseTimeCell(getField(row, ['fim', 'end', 'hora_fim']));
    const type = normalizeSlotType(getField(row, ['tipo', 'type']));
    const rawShift = getField(row, ['turno', 'shift']);
    const normalizedShift = rawShift ? normalizeShiftLabel(rawShift) : '';

    if (!start || !end) {
      errors.push(`1_Horarios (linha ${row.__rowNumber}): informe Inicio e Fim válidos no formato HH:MM.`);
      return;
    }
    if (toMinutes(end) <= toMinutes(start)) {
      errors.push(`1_Horarios (linha ${row.__rowNumber}): horário Fim (${end}) deve ser maior que Inicio (${start}).`);
      return;
    }
    if (!type) {
      errors.push(
        `1_Horarios (linha ${row.__rowNumber}): Tipo inválido ("${rawShift || row.tipo}"). Use Aula, Intervalo, Almoço ou Jantar.`
      );
      return;
    }
    if (rawShift && normalizedShift === null) {
      errors.push(`1_Horarios (linha ${row.__rowNumber}): Turno "${rawShift}" inválido.`);
      return;
    }

    const slot = {
      id: uid(),
      start,
      end,
      type,
      shift: normalizedShift || classifySlotShift(start),
    };
    timeSlots.push(slot);
  });

  // Mapa rápido por horário de início (ex: "07:00" -> lista de { slot, index })
  const slotsByStart = new Map();
  timeSlots.forEach((slot, index) => {
    if (!slotsByStart.has(slot.start)) slotsByStart.set(slot.start, []);
    slotsByStart.get(slot.start).push({ slot, index });
  });

  // ── 2. Parse 2_Turmas ─────────────────────────────────────────────────────
  const classes = [];
  const classByNormName = new Map();
  const turmaRows = readSheetRows(wsTurmas);
  if (turmaRows.length === 0) {
    errors.push('Guia "2_Turmas": nenhuma turma preenchida.');
  }

  turmaRows.forEach((row) => {
    const name = String(getField(row, ['turma', 'nome', 'classe', 'class'])).trim();
    const rawShift = getField(row, ['turno', 'shift']);
    const shift = rawShift ? normalizeShiftLabel(rawShift) : 'Manhã';

    if (!name) {
      errors.push(`2_Turmas (linha ${row.__rowNumber}): nome da Turma está vazio.`);
      return;
    }
    if (shift === null) {
      errors.push(`2_Turmas (linha ${row.__rowNumber}): Turno "${rawShift}" inválido para "${name}".`);
      return;
    }

    const normName = normalizeText(name);
    if (classByNormName.has(normName)) {
      warnings.push(`2_Turmas (linha ${row.__rowNumber}): turma duplicada "${name}" ignorada.`);
      return;
    }

    const activeDays = parseDaysList(getField(row, ['dias_ativos', 'dias']));
    const rawActiveTimes = String(getField(row, ['horarios_ativos', 'horarios'])).trim();
    const compatibleLessonSlots = getCompatibleLessonSlotsForClass(timeSlots, shift);

    const activeSlotsByDay = {};

    if (!rawActiveTimes || normalizeText(rawActiveTimes) === 'todos') {
      const slotIds = compatibleLessonSlots.map((s) => s.id);
      if (slotIds.length > 0) {
        activeDays.forEach((dayIdx) => {
          activeSlotsByDay[dayIdx] = [...slotIds];
        });
      }
    } else if (rawActiveTimes.includes(': ') || rawActiveTimes.includes(';')) {
      // Suporta formato por dia: "Seg-Qui: Todos; Sex: 07:00, 07:50"
      const segments = rawActiveTimes.split(';').map((s) => s.trim()).filter(Boolean);
      let matchedPerDay = false;

      segments.forEach((seg) => {
        const colonIdx = seg.indexOf(':');
        // Verifica se antes do ":" há um dia (e não um horário como 07:00)
        const prefix = colonIdx > 0 ? seg.slice(0, colonIdx).trim() : '';
        if (prefix && !/^\d{1,2}$/.test(prefix)) {
          matchedPerDay = true;
          const segDays = parseDaysList(prefix);
          const timesPart = seg.slice(colonIdx + 1).trim();
          const ids =
            normalizeText(timesPart) === 'todos'
              ? compatibleLessonSlots.map((s) => s.id)
              : timesPart
                  .split(',')
                  .map((t) => parseTimeCell(t))
                  .filter(Boolean)
                  .map((hhmm) => compatibleLessonSlots.find((s) => s.start === hhmm)?.id)
                  .filter(Boolean);

          if (ids.length > 0) {
            segDays.forEach((dIdx) => {
              activeSlotsByDay[dIdx] = [...ids];
            });
          }
        }
      });

      if (!matchedPerDay) {
        const requestedTimes = rawActiveTimes
          .split(/[;,]/)
          .map((t) => parseTimeCell(t))
          .filter(Boolean);
        const ids = compatibleLessonSlots
          .filter((s) => requestedTimes.includes(s.start))
          .map((s) => s.id);
        if (ids.length > 0) {
          activeDays.forEach((dIdx) => {
            activeSlotsByDay[dIdx] = [...ids];
          });
        }
      }
    } else {
      const requestedTimes = rawActiveTimes
        .split(',')
        .map((t) => parseTimeCell(t))
        .filter(Boolean);
      const ids = compatibleLessonSlots
        .filter((s) => requestedTimes.includes(s.start))
        .map((s) => s.id);
      if (ids.length > 0) {
        activeDays.forEach((dIdx) => {
          activeSlotsByDay[dIdx] = [...ids];
        });
      }
    }

    if (Object.keys(activeSlotsByDay).length === 0) {
      warnings.push(
        `2_Turmas (linha ${row.__rowNumber}): nenhum horário ativo compatível encontrado para "${name}" (${shift}).`
      );
    }

    const clsObj = {
      id: uid(),
      name,
      shift,
      activeSlotsByDay,
      activeSlots: [],
    };
    classes.push(clsObj);
    classByNormName.set(normName, clsObj);
  });

  // ── 3. Parse 3_Professores ────────────────────────────────────────────────
  const teachers = [];
  const teacherByNormName = new Map();
  const profRows = readSheetRows(wsProfessores);
  if (profRows.length === 0) {
    errors.push('Guia "3_Professores": nenhum professor preenchido.');
  }

  profRows.forEach((row) => {
    const name = String(getField(row, ['professor', 'nome', 'docente', 'teacher'])).trim();
    if (!name) {
      errors.push(`3_Professores (linha ${row.__rowNumber}): nome do Professor está vazio.`);
      return;
    }

    const normName = normalizeText(name);
    if (teacherByNormName.has(normName)) {
      warnings.push(`3_Professores (linha ${row.__rowNumber}): professor duplicado "${name}" ignorado.`);
      return;
    }

    const { shifts, invalid: invalidShifts } = parseShiftList(getField(row, ['turnos', 'turno', 'shifts']));
    if (invalidShifts.length > 0) {
      warnings.push(
        `3_Professores (linha ${row.__rowNumber}): turno(s) ignorado(s) para "${name}": ${invalidShifts.join(', ')}.`
      );
    }

    const unavailableSet = new Set();
    const rawUnavailable = String(
      getField(row, ['indisponivel', 'indisponivel_h_extra', 'h_extra', 'restricoes'])
    ).trim();

    if (rawUnavailable) {
      const entries = rawUnavailable
        .split(';')
        .map((e) => e.trim())
        .filter(Boolean);

      entries.forEach((entry) => {
        const tokens = entry.split(/\s+/).filter(Boolean);
        const dayIdx = parseDayToken(tokens[0]);
        if (dayIdx === -1) {
          warnings.push(
            `3_Professores (linha ${row.__rowNumber}): restrição "${entry}" de "${name}" não reconhecida (use ex: "Segunda 07:00" ou "Sexta Todos").`
          );
          return;
        }
        const dayLabel = DAYS[dayIdx];
        const rest = tokens.slice(1).join(' ').trim();

        if (!rest || normalizeText(rest) === 'todos' || normalizeText(rest) === 'todo') {
          timeSlots.forEach((slot, idx) => {
            if (slot.type === 'aula') {
              unavailableSet.add(`${dayLabel}-${idx}`);
            }
          });
        } else {
          const timeList = rest
            .split(',')
            .map((t) => parseTimeCell(t))
            .filter(Boolean);
          if (timeList.length === 0) {
            warnings.push(
              `3_Professores (linha ${row.__rowNumber}): horário inválido na restrição "${entry}" de "${name}".`
            );
            return;
          }
          timeList.forEach((hhmm) => {
            const matched = slotsByStart.get(hhmm) || [];
            if (matched.length === 0) {
              warnings.push(
                `3_Professores (linha ${row.__rowNumber}): horário "${hhmm}" não encontrado na guia 1_Horarios para "${name}".`
              );
              return;
            }
            matched.forEach(({ index }) => unavailableSet.add(`${dayLabel}-${index}`));
          });
        }
      });
    }

    const teacherObj = {
      id: uid(),
      name,
      shifts,
      unavailable: Array.from(unavailableSet),
    };
    teachers.push(teacherObj);
    teacherByNormName.set(normName, teacherObj);
  });

  // ── 4. Parse 4_Atribuicoes (e auto-cadastro de Matérias) ──────────────────
  const subjects = [];
  const subjectByNormName = new Map();
  const activities = [];
  const atribRows = readSheetRows(wsAtribuicoes);
  if (atribRows.length === 0) {
    errors.push('Guia "4_Atribuicoes": nenhuma atribuição preenchida.');
  }

  atribRows.forEach((row) => {
    const profName = String(getField(row, ['professor', 'docente', 'teacher'])).trim();
    const subjName = String(getField(row, ['materia', 'disciplina', 'subject'])).trim();
    const clsName = String(getField(row, ['turma', 'classe', 'class'])).trim();
    const rawQty = getField(row, ['aulas_semana', 'aulas', 'quantidade', 'qtd', 'carga']);
    const quantity = parseInt(String(rawQty).trim(), 10);
    const doubleLesson = parseBooleanCell(getField(row, ['aula_dupla', 'dupla', 'double']));
    const { shifts: subjectShifts } = parseShiftList(getField(row, ['turnos_materia', 'turnos']));

    if (!profName || !subjName || !clsName) {
      errors.push(
        `4_Atribuicoes (linha ${row.__rowNumber}): Professor, Materia e Turma são obrigatórios.`
      );
      return;
    }

    if (Number.isNaN(quantity) || quantity <= 0) {
      errors.push(
        `4_Atribuicoes (linha ${row.__rowNumber}): Aulas_Semana inválido ("${rawQty}"). Informe um número maior que zero.`
      );
      return;
    }

    const teacher = teacherByNormName.get(normalizeText(profName));
    if (!teacher) {
      errors.push(
        `4_Atribuicoes (linha ${row.__rowNumber}): Professor "${profName}" não encontrado na guia 3_Professores.`
      );
      return;
    }

    const cls = classByNormName.get(normalizeText(clsName));
    if (!cls) {
      errors.push(
        `4_Atribuicoes (linha ${row.__rowNumber}): Turma "${clsName}" não encontrada na guia 2_Turmas.`
      );
      return;
    }

    const normSubj = normalizeText(subjName);
    let subject = subjectByNormName.get(normSubj);
    if (!subject) {
      subject = {
        id: uid(),
        name: subjName,
        colorIndex: subjects.length % COLORS.length,
        unavailable: [],
        preferred: [],
        shifts: [...subjectShifts],
        isSynchronous: false,
        synchronousConfigs: [],
      };
      subjects.push(subject);
      subjectByNormName.set(normSubj, subject);
    } else if (subjectShifts.length > 0) {
      const merged = new Set([...(subject.shifts || []), ...subjectShifts]);
      subject.shifts = Array.from(merged);
    }

    activities.push({
      id: uid(),
      teacherId: teacher.id,
      subjectId: subject.id,
      classId: cls.id,
      quantity,
      doubleLesson,
      split: 1,
    });
  });

  // ── 5. Parse 5_Sincronas (Opcional) ───────────────────────────────────────
  let syncRulesCount = 0;
  if (wsSincronas) {
    const syncRows = readSheetRows(wsSincronas);
    syncRows.forEach((row) => {
      const subjName = String(getField(row, ['materia', 'disciplina'])).trim();
      const ruleName = String(getField(row, ['regra', 'nome'])).trim() || `Regra ${syncRulesCount + 1}`;
      const rawTurmas = String(getField(row, ['turmas', 'classes'])).trim();
      const rawHorarios = String(getField(row, ['horarios', 'horario'])).trim();

      if (!subjName || !rawTurmas || !rawHorarios) return;

      const subject = subjectByNormName.get(normalizeText(subjName));
      if (!subject) {
        warnings.push(
          `5_Sincronas (linha ${row.__rowNumber}): Matéria "${subjName}" não encontrada em 4_Atribuicoes.`
        );
        return;
      }

      const classIds = rawTurmas
        .split(/[;,]/)
        .map((t) => classByNormName.get(normalizeText(t))?.id)
        .filter(Boolean);

      const timeSlotKeys = [];
      const derivedDays = new Set();
      rawHorarios
        .split(';')
        .map((h) => h.trim())
        .filter(Boolean)
        .forEach((item) => {
          const parts = item.split(/\s+/).filter(Boolean);
          const dayIdx = parseDayToken(parts[0]);
          const hhmm = parseTimeCell(parts[1]);
          if (dayIdx >= 0 && hhmm) {
            const matched = slotsByStart.get(hhmm) || [];
            if (matched.length > 0) {
              const dayLabel = DAYS[dayIdx];
              derivedDays.add(dayLabel);
              timeSlotKeys.push(`${dayLabel}-${matched[0].index}`);
            }
          }
        });

      if (classIds.length === 0 || timeSlotKeys.length === 0) {
        warnings.push(
          `5_Sincronas (linha ${row.__rowNumber}): turmas ou horários inválidos para regra "${ruleName}".`
        );
        return;
      }

      subject.isSynchronous = true;
      subject.synchronousConfigs.push({
        id: uid(),
        name: ruleName,
        classes: classIds,
        days: Array.from(derivedDays),
        timeSlots: timeSlotKeys,
        isActive: true,
      });
      syncRulesCount += 1;
    });
  }

  const normalizedData = {
    timeSlots,
    subjects,
    classes,
    teachers,
    activities,
    schedule: {},
    scheduleConflicts: [],
  };

  // Executa validador pré-geração para incluir alertas de capacidade/consistência na prévia
  const preFlight = validateSchedulePrerequisites(normalizedData);
  preFlight.warnings.forEach((w) => {
    warnings.push(`${w.label}${w.items?.length ? ` (${w.items.slice(0, 3).join('; ')})` : ''}`);
  });

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    data: normalizedData,
    summary: {
      timeSlotsCount: timeSlots.length,
      lessonSlotsCount: timeSlots.filter((s) => s.type === 'aula').length,
      subjectsCount: subjects.length,
      classesCount: classes.length,
      teachersCount: teachers.length,
      activitiesCount: activities.length,
      totalWeeklyLessons: activities.reduce((sum, a) => sum + a.quantity, 0),
      syncRulesCount,
    },
  };
}

/**
 * Baixa a planilha do Google Drive/Sheets via proxy backend (/api/import_sheet).
 */
export async function fetchGoogleSpreadsheetBuffer(rawUrl) {
  const parsed = parseGoogleDriveUrl(rawUrl);
  if (!parsed.valid) {
    throw new Error(parsed.error);
  }

  const isLocalDev =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  const endpoints = isLocalDev
    ? ['/api/import_sheet', 'http://127.0.0.1:8000/api/import_sheet']
    : ['/api/import_sheet'];

  let lastError = 'Não foi possível contactar o servidor de importação.';

  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: parsed.url }),
      });

      if (response.ok) {
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > 0) return buffer;
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const errPayload = await response.json();
        throw new Error(errPayload.error || `Erro HTTP ${response.status}`);
      }

      lastError = `Erro HTTP ${response.status} em ${endpoint}`;
    } catch (err) {
      // Se for erro de permissão/validação explícito retornado pela API, para imediatamente
      if (err?.message && !err.message.includes('Failed to fetch') && !err.message.includes('NetworkError')) {
        throw err;
      }
      lastError =
        'Falha de conexão com o servidor de importação. Em desenvolvimento, mantenha o backend ativo com `npm run dev:solver` (ou use a aba "Enviar arquivo .xlsx").';
    }
  }

  throw new Error(lastError);
}

/**
 * Mescla dados importados com o projeto atual evitando duplicidades por nome/horário.
 */
export function mergeImportedData(currentData = {}, importedData = {}) {
  const nextTimeSlots = [...(currentData.timeSlots || [])];
  const slotKeyToId = new Map(
    nextTimeSlots.map((s) => [`${s.start}|${s.end}|${s.type}|${s.shift || ''}`, s.id])
  );
  const importedSlotIdMap = new Map();

  (importedData.timeSlots || []).forEach((slot) => {
    const key = `${slot.start}|${slot.end}|${slot.type}|${slot.shift || ''}`;
    if (slotKeyToId.has(key)) {
      importedSlotIdMap.set(slot.id, slotKeyToId.get(key));
    } else {
      nextTimeSlots.push(slot);
      slotKeyToId.set(key, slot.id);
      importedSlotIdMap.set(slot.id, slot.id);
    }
  });

  const nextSubjects = [...(currentData.subjects || [])];
  const subjectNameToId = new Map(nextSubjects.map((s) => [normalizeText(s.name), s.id]));
  const importedSubjectIdMap = new Map();

  (importedData.subjects || []).forEach((subj) => {
    const norm = normalizeText(subj.name);
    if (subjectNameToId.has(norm)) {
      importedSubjectIdMap.set(subj.id, subjectNameToId.get(norm));
    } else {
      nextSubjects.push(subj);
      subjectNameToId.set(norm, subj.id);
      importedSubjectIdMap.set(subj.id, subj.id);
    }
  });

  const nextClasses = [...(currentData.classes || [])];
  const classNameToId = new Map(nextClasses.map((c) => [normalizeText(c.name), c.id]));
  const importedClassIdMap = new Map();

  (importedData.classes || []).forEach((cls) => {
    const norm = normalizeText(cls.name);
    if (classNameToId.has(norm)) {
      importedClassIdMap.set(cls.id, classNameToId.get(norm));
    } else {
      const remappedByDay = {};
      Object.entries(cls.activeSlotsByDay || {}).forEach(([dayIdx, ids]) => {
        remappedByDay[dayIdx] = (ids || []).map((id) => importedSlotIdMap.get(id) || id);
      });
      nextClasses.push({ ...cls, activeSlotsByDay: remappedByDay });
      classNameToId.set(norm, cls.id);
      importedClassIdMap.set(cls.id, cls.id);
    }
  });

  const nextTeachers = [...(currentData.teachers || [])];
  const teacherNameToId = new Map(nextTeachers.map((t) => [normalizeText(t.name), t.id]));
  const importedTeacherIdMap = new Map();

  (importedData.teachers || []).forEach((teacher) => {
    const norm = normalizeText(teacher.name);
    if (teacherNameToId.has(norm)) {
      importedTeacherIdMap.set(teacher.id, teacherNameToId.get(norm));
    } else {
      nextTeachers.push(teacher);
      teacherNameToId.set(norm, teacher.id);
      importedTeacherIdMap.set(teacher.id, teacher.id);
    }
  });

  const nextActivities = [...(currentData.activities || [])];
  (importedData.activities || []).forEach((act) => {
    nextActivities.push({
      ...act,
      teacherId: importedTeacherIdMap.get(act.teacherId) || act.teacherId,
      subjectId: importedSubjectIdMap.get(act.subjectId) || act.subjectId,
      classId: importedClassIdMap.get(act.classId) || act.classId,
    });
  });

  return {
    ...currentData,
    timeSlots: nextTimeSlots,
    subjects: nextSubjects,
    classes: nextClasses,
    teachers: nextTeachers,
    activities: nextActivities,
  };
}
