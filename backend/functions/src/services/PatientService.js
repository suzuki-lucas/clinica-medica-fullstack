const { PatientRepository } = require('../repositories/PatientRepository');
const { AppError } = require('../errors/AppError');

const ALLOWED_FIELDS = ['name', 'cpf', 'birthDate', 'email', 'phone', 'address'];

// --- funções auxiliares ---

function onlyDigits(value) {
  return String(value).replace(/\D/g, '');
}

// tira acento e deixa minúsculo (pra busca por nome funcionar)
function normalizeText(text) {
  return text
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// validação de CPF com os dois dígitos verificadores
function isValidCpf(cpf) {
  if (cpf.length !== 11) return false;
  if (/^(\d)\1+$/.test(cpf)) return false; // 111.111.111-11 etc. não vale

  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) {
      sum += Number(cpf[i]) * (size + 1 - i);
    }
    const digit = ((sum * 10) % 11) % 10;
    if (digit !== Number(cpf[size])) return false;
  }
  return true;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // confere se a data existe de verdade (ex: 2020-02-31 não existe)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// data de hoje no fuso da clínica, no formato YYYY-MM-DD
function todayInClinic() {
  const timeZone = process.env.CLINIC_TIMEZONE || 'America/Sao_Paulo';
  return new Date().toLocaleDateString('en-CA', { timeZone });
}

function requireString(value, field, max) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', `O campo ${field} é obrigatório.`);
  }
  if (value.trim().length > max) {
    throw new AppError(400, 'VALIDATION_ERROR', `O campo ${field} passou de ${max} caracteres.`);
  }
  return value.trim();
}

function parseLimit(value) {
  if (value === undefined || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'INVALID_LIMIT', 'limit deve ser um inteiro entre 1 e 100.');
  }
  return limit;
}

// --- service ---

class PatientService {
  constructor(repository = new PatientRepository()) {
    this.repository = repository;
  }

  async create(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.');
    }

    // não deixa passar campo que não existe no paciente
    const unknownFields = Object.keys(body).filter((f) => !ALLOWED_FIELDS.includes(f));
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    const name = requireString(body.name, 'name', 120);
    const address = requireString(body.address, 'address', 255);

    const cpf = onlyDigits(requireString(body.cpf, 'cpf', 20));
    if (!isValidCpf(cpf)) {
      throw new AppError(400, 'INVALID_CPF', 'CPF inválido.');
    }

    const birthDate = requireString(body.birthDate, 'birthDate', 10);
    if (!isValidDate(birthDate)) {
      throw new AppError(400, 'INVALID_BIRTH_DATE', 'birthDate deve estar no formato YYYY-MM-DD.');
    }
    if (birthDate > todayInClinic()) {
      throw new AppError(400, 'INVALID_BIRTH_DATE', 'A data de nascimento não pode ser futura.');
    }

    const phone = onlyDigits(requireString(body.phone, 'phone', 20));
    if (phone.length < 10 || phone.length > 11) {
      throw new AppError(400, 'INVALID_PHONE', 'Telefone deve ter 10 ou 11 dígitos (com DDD).');
    }

    // email é opcional, mas se vier tem que ser válido
    let email = null;
    if (body.email !== undefined && body.email !== null && body.email !== '') {
      email = requireString(body.email, 'email', 120).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new AppError(400, 'INVALID_EMAIL', 'Email inválido.');
      }
    }

    return this.repository.create({
      name,
      normalizedName: normalizeText(name),
      cpf,
      birthDate,
      email,
      phone,
      address,
    });
  }

  async findAll(query = {}) {
    const limit = parseLimit(query.limit);

    // filtro por CPF (exato) tem prioridade sobre o de nome
    if (typeof query.cpf === 'string' && query.cpf.trim() !== '') {
      const patient = await this.repository.findByCpf(onlyDigits(query.cpf));
      return patient ? [patient] : [];
    }

    let namePrefix;
    if (typeof query.name === 'string' && query.name.trim() !== '') {
      namePrefix = normalizeText(query.name);
    }

    return this.repository.findAll({ namePrefix, limit });
  }

  async findById(id) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    const patient = await this.repository.findById(id.trim());
    if (!patient) {
      throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
    }
    return patient;
  }

  async update(id, body) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Informe ao menos um campo para atualização.');
    }

    const unknownFields = Object.keys(body).filter((f) => !ALLOWED_FIELDS.includes(f));
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    const changes = {};

    if (Object.prototype.hasOwnProperty.call(body, 'name')) {
      const name = requireString(body.name, 'name', 120);
      changes.name = name;
      changes.normalizedName = normalizeText(name);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'address')) {
      changes.address = requireString(body.address, 'address', 255);
    }

    if (Object.prototype.hasOwnProperty.call(body, 'cpf')) {
      const cpf = onlyDigits(requireString(body.cpf, 'cpf', 20));
      if (!isValidCpf(cpf)) {
        throw new AppError(400, 'INVALID_CPF', 'CPF inválido.');
      }
      changes.cpf = cpf;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'birthDate')) {
      const birthDate = requireString(body.birthDate, 'birthDate', 10);
      if (!isValidDate(birthDate)) {
        throw new AppError(400, 'INVALID_BIRTH_DATE', 'birthDate deve estar no formato YYYY-MM-DD.');
      }
      if (birthDate > todayInClinic()) {
        throw new AppError(400, 'INVALID_BIRTH_DATE', 'A data de nascimento não pode ser futura.');
      }
      changes.birthDate = birthDate;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'phone')) {
      const phone = onlyDigits(requireString(body.phone, 'phone', 20));
      if (phone.length < 10 || phone.length > 11) {
        throw new AppError(400, 'INVALID_PHONE', 'Telefone deve ter 10 ou 11 dígitos (com DDD).');
      }
      changes.phone = phone;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'email')) {
      if (body.email === null || body.email === '') {
        changes.email = null;
      } else {
        const email = requireString(body.email, 'email', 120).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          throw new AppError(400, 'INVALID_EMAIL', 'Email inválido.');
        }
        changes.email = email;
      }
    }

    return this.repository.update(id.trim(), changes);
  }

  async delete(id) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    await this.repository.deleteIfUnused(id.trim());
  }

}

module.exports = { PatientService };