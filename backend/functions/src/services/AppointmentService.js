const { AppointmentRepository } = require('../repositories/AppointmentRepository');
const { SpecialtyRepository } = require('../repositories/SpecialtyRepository');
const { AppError } = require('../errors/AppError');
const {
  normalizeId,
  normalizeAppointmentCreateInput,
  parseListFilters,
} = require('../utils/appointment');

class AppointmentService {
  constructor(appointmentRepository, specialtyRepository) {
    this.appointments = appointmentRepository ?? new AppointmentRepository();
    this.specialties = specialtyRepository ?? new SpecialtyRepository();
  }

  // Acrescenta resumo de paciente, médico e especialidade (leitura em lote, sem N+1)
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

  // user vem do authMiddleware (req.user). O agendador nunca vem do corpo da requisição.
  async create(data, user) {
    if (!user || !user.uid) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Não autenticado');
    }

    const normalized = normalizeAppointmentCreateInput(data);

    const created = await this.appointments.create({
      ...normalized,
      scheduledByUserId: user.uid,
    });

    const [enriched] = await this.enrich([created]);
    return enriched;
  }

  async findAll(query = {}) {
    const filters = parseListFilters(query);
    const appointments = await this.appointments.findAll(filters);
    return this.enrich(appointments);
  }

  async findById(id) {
    const appointmentId = normalizeId(id, 'id');

    const appointment = await this.appointments.findById(appointmentId);
    if (!appointment) {
      throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Consulta não encontrada.');
    }

    const [enriched] = await this.enrich([appointment]);
    return enriched;
  }

  /*
   * ============================================================================
   * PRÓXIMA ENTREGA: UPDATE (remarcação) E CANCELAMENTO
   * ============================================================================
   * - update(id, data, user): whitelist patientId, doctorId, date, time, notes;
   *   trocar o slot de forma atômica quando médico/horário mudarem.
   * - cancel(id, user): scheduled -> cancelled, preenche cancelledAt/cancelledByUserId
   *   e libera o slot (apaga appointmentSlots/{doctorId+startsAt}).
   */
}

module.exports = { AppointmentService };
