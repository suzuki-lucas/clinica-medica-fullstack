const { AppointmentRepository } = require('../repositories/AppointmentRepository');
const { SpecialtyRepository } = require('../repositories/SpecialtyRepository');
const { AppError } = require('../errors/AppError');
const { STATUSES, TRANSITIONS, DOCTOR_ALLOWED } = require('../utils/appointmentStatus');
const {
  normalizeId,
  normalizeAppointmentCreateInput,
  normalizeAppointmentUpdateInput,
  parseListFilters,
} = require('../utils/appointment');

class AppointmentService {
  constructor(appointmentRepository, specialtyRepository) {
    this.appointments = appointmentRepository ?? new AppointmentRepository();
    this.specialties = specialtyRepository ?? new SpecialtyRepository();
  }

  async enrich(appointments) {
    if (appointments.length === 0) return [];

    const patientMap = await this.appointments.findPatientsByIds(
      appointments.map((appointment) => appointment.patientId),
    );
    const doctorMap = await this.appointments.findDoctorsByIds(
      appointments.map((appointment) => appointment.doctorId),
    );
    const specialtyMap = await this.specialties.findByIds(
      [...doctorMap.values()].map((doctor) => doctor.specialtyId),
    );

    return appointments.map((appointment) => {
      const patient = patientMap.get(appointment.patientId);
      const doctor = doctorMap.get(appointment.doctorId);
      const specialty = doctor ? specialtyMap.get(doctor.specialtyId) : undefined;

      if (!patient || !doctor || !specialty) {
        console.error(
          `[DATA_INTEGRITY_ERROR] Relação ausente para appointmentId=${appointment.id} ` +
            `patientId=${appointment.patientId} doctorId=${appointment.doctorId}`,
        );
        throw new AppError(
          500,
          'DATA_INTEGRITY_ERROR',
          'Inconsistência ao carregar os dados da consulta.',
        );
      }

      const { specialtyId, ...doctorSummary } = doctor;

      return {
        ...appointment,
        patient,
        doctor: { ...doctorSummary, specialty },
      };
    });
  }

  async create(data, user) {
    if (!user || !user.uid) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Não autenticado');
    }
    if (user.role === 'doctor') {
      throw new AppError(403, 'FORBIDDEN', 'Médico não agenda consultas.');
    }

    const normalized = normalizeAppointmentCreateInput(data);

    const created = await this.appointments.create({
      ...normalized,
      scheduledByUserId: user.uid,
      scheduledByUserName: user.name ?? user.email ?? null,
    });

    const [enriched] = await this.enrich([created]);
    return enriched;
  }

  async findAll(query = {}, user) {
    const filters = parseListFilters(query);

    if (user?.role === 'doctor') {
      if (!user.doctorId) {
        throw new AppError(403, 'FORBIDDEN', 'Médico sem vínculo com um cadastro.');
      }
      filters.doctorId = user.doctorId;
    }

    const appointments = await this.appointments.findAll(filters);
    return this.enrich(appointments);
  }

  async findById(id, user) {
    const appointmentId = normalizeId(id, 'id');

    const appointment = await this.appointments.findById(appointmentId);
    if (!appointment) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Consulta não encontrada.');
    }

    if (user?.role === 'doctor' && appointment.doctorId !== user.doctorId) {
      throw new AppError(403, 'FORBIDDEN', 'Você não pode ver esta consulta.');
    }

    const [enriched] = await this.enrich([appointment]);
    return enriched;
  }

  async changeStatus(id, data, user) {
    if (!user || !user.uid) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Não autenticado');
    }

    const appointmentId = normalizeId(id, 'id');

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Corpo da requisição inválido.');
    }
    const unknown = Object.keys(data).filter((field) => field !== 'status');
    if (unknown.length) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Existem campos não permitidos.', {
        fields: unknown,
      });
    }
    if (!STATUSES.includes(data.status)) {
      throw new AppError(400, 'INVALID_STATUS', 'Status inválido.', { allowed: STATUSES });
    }

    const to = data.status;

    const validate = (current) => {
      if (user.role === 'doctor') {
        if (!DOCTOR_ALLOWED.includes(to) || current.doctorId !== user.doctorId) {
          throw new AppError(403, 'FORBIDDEN', 'Você não pode alterar esta consulta.');
        }
      }

      if (!TRANSITIONS[current.status].includes(to)) {
        throw new AppError(
          409,
          'INVALID_STATUS_TRANSITION',
          'Não é possível mudar o status da consulta de um para o outro.',
          { from: current.status, to },
        );
      }

      if (to === 'no_show' && current.startsAt > new Date()) {
        throw new AppError(
          409,
          'NO_SHOW_BEFORE_START',
          'Só é possível marcar falta depois do horário da consulta.',
        );
      }
    };

    await this.appointments.changeStatus(appointmentId, { to, user, validate });
    return this.findById(appointmentId, user);
  }

  async cancel(id, user) {
    return this.changeStatus(id, { status: 'cancelled' }, user);
  }

  async update(id, data, user) {
    if (!user || !user.uid) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Não autenticado');
    }
    if (user.role === 'doctor') {
      throw new AppError(403, 'FORBIDDEN', 'Médico não edita consultas.');
    }

    const appointmentId = normalizeId(id, 'id');
    const changes = normalizeAppointmentUpdateInput(data);

    await this.appointments.update(appointmentId, changes);
    return this.findById(appointmentId, user);
  }
}

module.exports = { AppointmentService };