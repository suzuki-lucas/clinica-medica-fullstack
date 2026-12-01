const { AppError } = require('../errors/AppError');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeText(value) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR');
}

function normalizeCrmText(value) {
  return value
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
}

function normalizeCrm(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'CRM é obrigatório.', { field: 'crm' });
  }

  const crm = value.trim().replace(/\s+/g, ' ');
  const normalizedCrm = normalizeCrmText(crm);

  if (normalizedCrm.length < 4 || normalizedCrm.length > 30) {
    throw new AppError(400, 'VALIDATION_ERROR', 'CRM inválido.', { field: 'crm' });
  }

  return { crm, normalizedCrm };
}

function normalizeDoctorName(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Nome do médico é obrigatório.', { field: 'name' });
  }

  const name = value.trim().replace(/\s+/g, ' ');

  if (name.length < 2 || name.length > 150) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'O nome deve possuir entre 2 e 150 caracteres.',
      { field: 'name' },
    );
  }

  return {
    name,
    normalizedName: normalizeText(name),
  };
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'E-mail é obrigatório.', { field: 'email' });
  }

  const email = value.trim().toLowerCase();

  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'E-mail inválido.', { field: 'email' });
  }

  return email;
}

function normalizePhone(value) {
  if (typeof value !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Telefone é obrigatório.', { field: 'phone' });
  }

  const trimmed = value.trim();
  const hasPlusPrefix = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');

  if (digits.length < 8 || digits.length > 15) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Telefone inválido.', { field: 'phone' });
  }

  return hasPlusPrefix ? `+${digits}` : digits;
}

function normalizeSpecialtyId(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Especialidade é obrigatória.', {
      field: 'specialtyId',
    });
  }

  return value.trim();
}

function normalizeOptionalUserId(value) {
  if (value === undefined || value === null) return undefined;

  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'userId inválido.', { field: 'userId' });
  }

  return value.trim();
}

function normalizeDoctorCreateInput(data) {
  const { crm, normalizedCrm } = normalizeCrm(data.crm);
  const { name, normalizedName } = normalizeDoctorName(data.name);
  const specialtyId = normalizeSpecialtyId(data.specialtyId);
  const phone = normalizePhone(data.phone);
  const email = normalizeEmail(data.email);
  const userId = normalizeOptionalUserId(data.userId);

  const normalized = {
    crm,
    normalizedCrm,
    name,
    normalizedName,
    specialtyId,
    phone,
    email,
  };

  if (userId !== undefined) {
    normalized.userId = userId;
  }

  return normalized;
}

/*
 * PRÓXIMA ENTREGA (UPDATE):
 * Normaliza apenas os campos presentes no PATCH, sem gerar propriedades undefined no Firestore.
 *
function normalizeDoctorUpdateInput(data) {
  const normalized = {};

  if (Object.prototype.hasOwnProperty.call(data, 'crm')) {
    const { crm, normalizedCrm } = normalizeCrm(data.crm);
    normalized.crm = crm;
    normalized.normalizedCrm = normalizedCrm;
  }

  if (Object.prototype.hasOwnProperty.call(data, 'name')) {
    const { name, normalizedName } = normalizeDoctorName(data.name);
    normalized.name = name;
    normalized.normalizedName = normalizedName;
  }

  if (Object.prototype.hasOwnProperty.call(data, 'specialtyId')) {
    normalized.specialtyId = normalizeSpecialtyId(data.specialtyId);
  }

  if (Object.prototype.hasOwnProperty.call(data, 'phone')) {
    normalized.phone = normalizePhone(data.phone);
  }

  if (Object.prototype.hasOwnProperty.call(data, 'email')) {
    normalized.email = normalizeEmail(data.email);
  }

  return normalized;
}
*/

module.exports = {
  normalizeText,
  normalizeCrmText,
  normalizeCrm,
  normalizeDoctorName,
  normalizeEmail,
  normalizePhone,
  normalizeSpecialtyId,
  normalizeOptionalUserId,
  normalizeDoctorCreateInput,
  // normalizeDoctorUpdateInput, // PRÓXIMA ENTREGA (UPDATE)
};
