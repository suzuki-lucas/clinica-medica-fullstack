const { AppError } = require('../errors/AppError');

const { STATUSES } = require('./appointmentStatus');

const NOTES_MAX_LENGTH = 500;

const APPOINTMENT_TYPES = {
  consultation: { label: 'Consulta', durationMinutes: 30 },
  return: { label: 'Retorno', durationMinutes: 10 },
};
const DEFAULT_APPOINTMENT_TYPE = 'consultation';

const BUSINESS_OPEN_TIME = '07:00';
const BUSINESS_CLOSE_TIME = '18:00';

const CREATE_ALLOWED_FIELDS = new Set(['patientId', 'doctorId', 'date', 'time', 'type', 'notes']);

const ID_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function validationError(message, field) {
  return new AppError(400, 'VALIDATION_ERROR', message, field ? { field } : undefined);
}

function getClinicTimeZone() {
  return process.env.CLINIC_TIMEZONE || 'America/Sao_Paulo';
}

function getAppointmentDuration(type = DEFAULT_APPOINTMENT_TYPE) {
  return APPOINTMENT_TYPES[type]?.durationMinutes ?? APPOINTMENT_TYPES[DEFAULT_APPOINTMENT_TYPE].durationMinutes;
}

function computeEndsAt(startsAt, durationMinutes) {
  return new Date(startsAt.getTime() + durationMinutes * 60 * 1000);
}

// ---------------------------------------------------------------------------
// Data e hora no fuso da clínica (sem biblioteca externa)
// ---------------------------------------------------------------------------

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // confere se a data existe de verdade (ex.: 2026-02-31 não existe)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// 0 = domingo, 1 = segunda, ..., 5 = sexta, 6 = sábado
function isWeekday(date) {
  const day = new Date(`${date}T12:00:00Z`).getUTCDay();
  return day >= 1 && day <= 5;
}

function assertBusinessHours(date, time) {
  if (!isWeekday(date)) {
    throw new AppError(
      400,
      'OUT_OF_BUSINESS_HOURS',
      'Agendamentos são permitidos apenas de segunda a sexta-feira.',
      { field: 'date' },
    );
  }
  if (time < BUSINESS_OPEN_TIME || time > BUSINESS_CLOSE_TIME) {
    throw new AppError(
      400,
      'OUT_OF_BUSINESS_HOURS',
      `O horário de agendamento deve ser entre ${BUSINESS_OPEN_TIME} e ${BUSINESS_CLOSE_TIME}.`,
      { field: 'time' },
    );
  }
}

// diferença (em ms) entre o horário local do fuso e o UTC, naquele instante
function timeZoneOffsetMs(instantMs, timeZone) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const parts = {};
  for (const part of formatter.formatToParts(new Date(instantMs))) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }

  const localAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return localAsUtc - Math.floor(instantMs / 1000) * 1000;
}

// converte "YYYY-MM-DD" + "HH:mm" (horário da clínica) em um Date UTC
function clinicLocalToUtc(date, time, timeZone = getClinicTimeZone()) {
  const [year, month, day] = date.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute);

  const firstOffset = timeZoneOffsetMs(wallClockAsUtc, timeZone);
  let result = wallClockAsUtc - firstOffset;

  // reconfere o offset no instante encontrado (cobre mudança de horário de verão)
  const secondOffset = timeZoneOffsetMs(result, timeZone);
  if (secondOffset !== firstOffset) {
    result = wallClockAsUtc - secondOffset;
  }

  return new Date(result);
}

function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function formatTimeFromDate(date, timeZone = getClinicTimeZone()) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

// ---------------------------------------------------------------------------
// Normalizadores de campos
// ---------------------------------------------------------------------------

function normalizeId(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw validationError(`O campo ${field} é obrigatório.`, field);
  }

  const id = value.trim();
  // evita ids que quebrariam o caminho do documento no Firestore
  if (!ID_REGEX.test(id) || /^__.*__$/.test(id)) {
    throw validationError(`O campo ${field} é inválido.`, field);
  }
  return id;
}

function normalizeDate(value) {
  if (typeof value !== 'string' || !isValidDate(value.trim())) {
    throw validationError('date deve estar no formato YYYY-MM-DD e ser uma data válida.', 'date');
  }
  return value.trim();
}

function normalizeTime(value) {
  if (typeof value !== 'string' || !TIME_REGEX.test(value.trim())) {
    throw validationError('time deve estar no formato HH:mm (24 horas).', 'time');
  }
  return value.trim();
}

function normalizeType(value, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw validationError('O campo type é obrigatório.', 'type');
    }
    return DEFAULT_APPOINTMENT_TYPE;
  }

  if (typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(APPOINTMENT_TYPES, value.trim())) {
    throw validationError(
      `type deve ser: ${Object.keys(APPOINTMENT_TYPES).join(' ou ')}.`,
      'type',
    );
  }
  return value.trim();
}

function normalizeNotes(value) {
  if (value === undefined || value === null) return null;

  if (typeof value !== 'string') {
    throw validationError('notes deve ser um texto.', 'notes');
  }

  const notes = value.trim();
  if (notes.length > NOTES_MAX_LENGTH) {
    throw validationError(`notes deve ter no máximo ${NOTES_MAX_LENGTH} caracteres.`, 'notes');
  }
  return notes === '' ? null : notes;
}

// ---------------------------------------------------------------------------
// Criação
// ---------------------------------------------------------------------------

function normalizeAppointmentCreateInput(data, now = new Date()) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw validationError('Corpo da requisição inválido.');
  }

  const unknownFields = Object.keys(data).filter((field) => !CREATE_ALLOWED_FIELDS.has(field));
  if (unknownFields.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
      fields: unknownFields,
    });
  }

  const patientId = normalizeId(data.patientId, 'patientId');
  const doctorId = normalizeId(data.doctorId, 'doctorId');
  const date = normalizeDate(data.date);
  const time = normalizeTime(data.time);
  const type = normalizeType(data.type);
  const notes = normalizeNotes(data.notes);

  assertBusinessHours(date, time);

  const startsAt = clinicLocalToUtc(date, time);
  if (startsAt.getTime() <= now.getTime()) {
    throw new AppError(
      400,
      'APPOINTMENT_IN_THE_PAST',
      'Não é possível agendar uma consulta no passado.',
    );
  }

  const durationMinutes = getAppointmentDuration(type);
  const endsAt = computeEndsAt(startsAt, durationMinutes);

  return { patientId, doctorId, date, time, type, durationMinutes, startsAt, endsAt, notes };
}

// ---------------------------------------------------------------------------
// Edição
// ---------------------------------------------------------------------------

function normalizeAppointmentUpdateInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw validationError('Corpo da requisição inválido.');
  }

  const keys = Object.keys(data);
  if (keys.length === 0) {
    throw validationError('Informe ao menos um campo para atualizar.');
  }

  const unknownFields = keys.filter((field) => !CREATE_ALLOWED_FIELDS.has(field));
  if (unknownFields.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
      fields: unknownFields,
    });
  }

  const changes = {};
  if (Object.prototype.hasOwnProperty.call(data, 'patientId')) {
    changes.patientId = normalizeId(data.patientId, 'patientId');
  }
  if (Object.prototype.hasOwnProperty.call(data, 'doctorId')) {
    changes.doctorId = normalizeId(data.doctorId, 'doctorId');
  }
  if (Object.prototype.hasOwnProperty.call(data, 'date')) {
    changes.date = normalizeDate(data.date);
  }
  if (Object.prototype.hasOwnProperty.call(data, 'time')) {
    changes.time = normalizeTime(data.time);
  }
  if (Object.prototype.hasOwnProperty.call(data, 'type')) {
    changes.type = normalizeType(data.type, { required: true });
  }
  if (Object.prototype.hasOwnProperty.call(data, 'notes')) {
    changes.notes = normalizeNotes(data.notes);
  }

  return changes;
}

// ---------------------------------------------------------------------------
// Listagem
// ---------------------------------------------------------------------------

function parseLimit(value) {
  if (value === undefined || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'INVALID_LIMIT', 'limit deve ser um inteiro entre 1 e 100.');
  }
  return limit;
}

function optionalFilter(query, name) {
  const value = query[name];
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new AppError(400, 'INVALID_FILTER', `Filtro ${name} inválido.`, { field: name });
  }
  return value.trim() || undefined;
}

function parseListFilters(query = {}) {
  const limit = parseLimit(query.limit);

  const fromDate = optionalFilter(query, 'from');
  const toDate = optionalFilter(query, 'to');
  const status = optionalFilter(query, 'status');
  const type = optionalFilter(query, 'type');
  const doctorIdRaw = optionalFilter(query, 'doctorId');
  const patientIdRaw = optionalFilter(query, 'patientId');

  if (fromDate !== undefined && !isValidDate(fromDate)) {
    throw new AppError(400, 'INVALID_FILTER', 'from deve estar no formato YYYY-MM-DD.', {
      field: 'from',
    });
  }
  if (toDate !== undefined && !isValidDate(toDate)) {
    throw new AppError(400, 'INVALID_FILTER', 'to deve estar no formato YYYY-MM-DD.', {
      field: 'to',
    });
  }
  if (fromDate && toDate && fromDate > toDate) {
    throw new AppError(400, 'INVALID_PERIOD', 'from não pode ser posterior a to.');
  }
  if (status !== undefined && !STATUSES.includes(status)) {
    throw new AppError(
      400,
      'INVALID_FILTER',
      `status deve ser: ${STATUSES.join(' ou ')}.`,
      { field: 'status' },
    );
  }
  if (type !== undefined && !Object.prototype.hasOwnProperty.call(APPOINTMENT_TYPES, type)) {
    throw new AppError(
      400,
      'INVALID_FILTER',
      `type deve ser: ${Object.keys(APPOINTMENT_TYPES).join(' ou ')}.`,
      { field: 'type' },
    );
  }

  return {
    // from = início do dia; to = início do dia seguinte (limite exclusivo, então o dia "to" entra inteiro)
    from: fromDate ? clinicLocalToUtc(fromDate, '00:00') : undefined,
    to: toDate ? clinicLocalToUtc(addDays(toDate, 1), '00:00') : undefined,
    status,
    type,
    doctorId: doctorIdRaw ? normalizeId(doctorIdRaw, 'doctorId') : undefined,
    patientId: patientIdRaw ? normalizeId(patientIdRaw, 'patientId') : undefined,
    limit,
  };
}

module.exports = {
  STATUSES,
  NOTES_MAX_LENGTH,
  APPOINTMENT_TYPES,
  DEFAULT_APPOINTMENT_TYPE,
  BUSINESS_OPEN_TIME,
  BUSINESS_CLOSE_TIME,
  getClinicTimeZone,
  getAppointmentDuration,
  computeEndsAt,
  isValidDate,
  isWeekday,
  assertBusinessHours,
  clinicLocalToUtc,
  addDays,
  formatTimeFromDate,
  normalizeId,
  normalizeAppointmentCreateInput,
  normalizeAppointmentUpdateInput,
  parseLimit,
  parseListFilters,
};
