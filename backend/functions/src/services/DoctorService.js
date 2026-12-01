const { DoctorRepository } = require('../repositories/DoctorRepository');
const { SpecialtyRepository } = require('../repositories/SpecialtyRepository');
const { AppError } = require('../errors/AppError');
const {
  normalizeText,
  normalizeCrmText,
  normalizeDoctorCreateInput,
  // normalizeDoctorUpdateInput, // PRÓXIMA ENTREGA (UPDATE)
} = require('../utils/doctor');

const CREATE_ALLOWED_FIELDS = new Set([
  'crm',
  'name',
  'specialtyId',
  'phone',
  'email',
  'userId',
]);

/*
const UPDATE_ALLOWED_FIELDS = new Set([
  'crm',
  'name',
  'specialtyId',
  'phone',
  'email',
]);
*/

function parseLimit(value) {
  if (value === undefined || value === '') return 20;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError(400, 'INVALID_LIMIT', 'limit deve ser um inteiro entre 1 e 100.');
  }
  return limit;
}

class DoctorService {
  constructor(doctorRepository, specialtyRepository) {
    this.doctors = doctorRepository ?? new DoctorRepository();
    this.specialties = specialtyRepository ?? new SpecialtyRepository();
  }

  async enrich(doctors) {
    if (doctors.length === 0) return [];

    const specialtyIds = [...new Set(doctors.map((doctor) => doctor.specialtyId))];
    const specialtyMap = await this.specialties.findByIds(specialtyIds);

    return doctors.map((doctor) => {
      const specialty = specialtyMap.get(doctor.specialtyId);
      if (!specialty) {
        console.error(
          `[DATA_INTEGRITY_ERROR] Especialidade ausente para doctorId=${doctor.id} specialtyId=${doctor.specialtyId}`,
        );
        throw new AppError(
          500,
          'DATA_INTEGRITY_ERROR',
          'Inconsistência ao carregar a especialidade do médico.',
        );
      }

      return {
        ...doctor,
        specialty,
      };
    });
  }

  async create(data = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.');
    }

    const unknownFields = Object.keys(data).filter((field) => !CREATE_ALLOWED_FIELDS.has(field));
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    const normalized = normalizeDoctorCreateInput(data);
    const created = await this.doctors.create(normalized);
    const [enriched] = await this.enrich([created]);
    return enriched;
  }

  async findAll(query = {}) {
    const limit = parseLimit(query.limit);

    const hasName = typeof query.name === 'string' && query.name.trim() !== '';
    const hasCrm = typeof query.crm === 'string' && query.crm.trim() !== '';

    if (hasName && hasCrm) {
      throw new AppError(
        400,
        'INVALID_FILTER_COMBINATION',
        'Não é permitido filtrar por name e crm simultaneamente.',
      );
    }

    let normalizedName;
    if (hasName) {
      normalizedName = normalizeText(query.name);
    }

    let normalizedCrm;
    if (hasCrm) {
      normalizedCrm = normalizeCrmText(query.crm);
      if (!normalizedCrm) {
        throw new AppError(400, 'INVALID_FILTER', 'Filtro crm inválido.');
      }
    }

    let specialtyId;
    if (typeof query.specialtyId === 'string' && query.specialtyId.trim() !== '') {
      specialtyId = query.specialtyId.trim();
    }

    const doctors = await this.doctors.findAll({
      normalizedName,
      normalizedCrm,
      specialtyId,
      limit,
    });

    return this.enrich(doctors);
  }

  async findById(id) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    const doctor = await this.doctors.findById(id.trim());
    if (!doctor) {
      throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
    }

    const [enriched] = await this.enrich([doctor]);
    return enriched;
  }

  /*
   * ============================================================================
   * PRÓXIMA ENTREGA: UPDATE, VÍNCULO DE USUÁRIO E DELETE
   * ============================================================================
   *
  async update(id, data = {}) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data) || Object.keys(data).length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Informe ao menos um campo para atualização.');
    }

    if (Object.prototype.hasOwnProperty.call(data, 'userId')) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Use o endpoint PATCH /api/doctors/:id/user-link para alterar userId.',
        { field: 'userId' },
      );
    }

    const unknownFields = Object.keys(data).filter((field) => !UPDATE_ALLOWED_FIELDS.has(field));
    if (unknownFields.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknownFields,
      });
    }

    const changes = normalizeDoctorUpdateInput(data);
    const updated = await this.doctors.update(id.trim(), changes);
    const [enriched] = await this.enrich([updated]);
    return enriched;
  }

  async updateUserLink(id, data = {}) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.');
    }

    const keys = Object.keys(data);
    if (keys.length !== 1 || keys[0] !== 'userId') {
      throw new AppError(400, 'VALIDATION_ERROR', 'O corpo deve conter exatamente o campo userId.');
    }

    const { userId } = data;
    if (userId !== null && (typeof userId !== 'string' || !userId.trim())) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'userId deve ser uma string não vazia ou null.',
        { field: 'userId' },
      );
    }

    const normalizedUserId = userId === null ? null : userId.trim();
    const updated = await this.doctors.updateUserLink(id.trim(), normalizedUserId);
    const [enriched] = await this.enrich([updated]);
    return enriched;
  }

  async delete(id) {
    if (!id || typeof id !== 'string' || !id.trim()) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ID obrigatório.');
    }

    await this.doctors.deleteIfUnused(id.trim());
  }
  */
}

module.exports = { DoctorService };
