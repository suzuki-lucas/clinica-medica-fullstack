const { SpecialtyRepository } = require('../repositories/SpecialtyRepository');
const { AppError } = require('../errors/AppError');
const { normalizeSpecialtyName, normalizeText } = require('../utils/specialtyName');

function parseLimit(value) {
  if (value === undefined || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'INVALID_LIMIT', 'limit deve ser um inteiro entre 1 e 100.');
  }
  return limit;
}

class SpecialtyService {
  constructor(repository = new SpecialtyRepository()) {
    this.repository = repository;
  }

  async create(data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.');
    }

    const unknownFields = Object.keys(data).filter((field) => field !== 'name');
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    return this.repository.create(normalizeSpecialtyName(data.name));
  }

  async findAll(query = {}) {
    const limit = parseLimit(query.limit);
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

    const specialty = await this.repository.findById(id.trim());
    if (!specialty) {
      throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
    }

    return specialty;
  }

  async update(id, data = {}) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Informe o campo name para atualização.');
    }

    const unknownFields = Object.keys(data).filter((field) => field !== 'name');
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    return this.repository.updateName(id.trim(), normalizeSpecialtyName(data.name));
  }

  async delete(id) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    await this.repository.deleteIfUnused(id.trim());
  }
}

module.exports = { SpecialtyService };
