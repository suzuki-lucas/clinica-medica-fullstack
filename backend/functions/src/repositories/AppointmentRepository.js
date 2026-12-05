const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');
const { RELEASE_SLOT } = require('../utils/appointmentStatus');

// Chave determinística do slot: um médico não pode ter dois slots no mesmo instante.
// O doctorId é validado (letras, números, _ e -) antes de chegar aqui.
function buildSlotKey(doctorId, startsAt) {
  return `slot_${doctorId}_${startsAt.getTime()}`;
}

function toAppointment(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  return {
    id: snapshot.id,
    patientId: data.patientId,
    doctorId: data.doctorId,
    date: data.date,
    time: data.time,
    startsAt: data.startsAt?.toDate().toISOString() ?? null,
    status: data.status,
    notes: data.notes ?? null,
    scheduledByUserId: data.scheduledByUserId ?? null,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
    cancelledAt: data.cancelledAt?.toDate().toISOString() ?? null,
    cancelledByUserId: data.cancelledByUserId ?? null,
    scheduledByUserName: data.scheduledByUserName ?? null,
    statusHistory: (data.statusHistory ?? []).map((h) => ({
      from: h.from ?? null,
      to: h.to,
      byUserId: h.byUserId ?? null,
      byUserName: h.byUserName ?? null,
      at: h.at?.toDate().toISOString() ?? null,
    })),
  };
}

class AppointmentRepository {
  constructor() {
    this.appointments = db.collection('appointments');
    this.slots = db.collection('appointmentSlots');
    this.patients = db.collection('patients');
    this.doctors = db.collection('doctors');
  }

  async findById(id) {
    const snapshot = await this.appointments.doc(id).get();
    return toAppointment(snapshot);
  }

    async findAll({ from, to, status, doctorId, patientId, limit }) {
    const hasEqualityFilter = Boolean(status || doctorId || patientId);

    // Só período: intervalo + ordenação no mesmo campo, não precisa de índice composto
    if (!hasEqualityFilter) {
      let query = this.appointments;
      if (from) query = query.where('startsAt', '>=', Timestamp.fromDate(from));
      if (to) query = query.where('startsAt', '<', Timestamp.fromDate(to));

      const snapshot = await query.orderBy('startsAt', 'asc').limit(limit).get();
      return snapshot.docs.map(toAppointment);
    }

    // Com paciente/médico/status: o Firestore filtra só por igualdade (sem índice composto)
    // e o período, a ordenação e o limite são aplicados aqui
    let query = this.appointments;
    if (status) query = query.where('status', '==', status);
    if (doctorId) query = query.where('doctorId', '==', doctorId);
    if (patientId) query = query.where('patientId', '==', patientId);

    const snapshot = await query.get();
    const fromMs = from ? from.getTime() : null;
    const toMs = to ? to.getTime() : null;

    return snapshot.docs
      .map(toAppointment)
      .filter((appointment) => {
        const startsAtMs = Date.parse(appointment.startsAt);
        if (fromMs !== null && startsAtMs < fromMs) return false;
        if (toMs !== null && startsAtMs >= toMs) return false;
        return true;
      })
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
      .slice(0, limit);
  }

  // Resumo do paciente (sem CPF, telefone ou endereço)
  async findPatientsByIds(ids) {
    const uniqueIds = [...new Set(ids)].filter(Boolean);
    if (uniqueIds.length === 0) return new Map();

    const snapshots = await db.getAll(...uniqueIds.map((id) => this.patients.doc(id)));
    const map = new Map();

    for (const doc of snapshots) {
      if (doc.exists) {
        map.set(doc.id, { id: doc.id, name: doc.data().name });
      }
    }
    return map;
  }

  async findDoctorsByIds(ids) {
    const uniqueIds = [...new Set(ids)].filter(Boolean);
    if (uniqueIds.length === 0) return new Map();

    const snapshots = await db.getAll(...uniqueIds.map((id) => this.doctors.doc(id)));
    const map = new Map();

    for (const doc of snapshots) {
      if (doc.exists) {
        const data = doc.data();
        map.set(doc.id, {
          id: doc.id,
          name: data.name,
          crm: data.crm,
          specialtyId: data.specialtyId,
        });
      }
    }
    return map;
  }

  // Cria a consulta e reserva o slot do médico na MESMA transação.
  // Se duas requisições tentarem o mesmo médico/horário ao mesmo tempo, só uma passa.
  async create(data) {
    const appointmentRef = this.appointments.doc();
    const patientRef = this.patients.doc(data.patientId);
    const doctorRef = this.doctors.doc(data.doctorId);
    const slotRef = this.slots.doc(buildSlotKey(data.doctorId, data.startsAt));

    await db.runTransaction(async (transaction) => {
      // Todas as leituras antes de qualquer escrita
      const patientSnapshot = await transaction.get(patientRef);
      const doctorSnapshot = await transaction.get(doctorRef);
      const slotSnapshot = await transaction.get(slotRef);

      if (!patientSnapshot.exists) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
      }

      if (!doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      if (slotSnapshot.exists) {
        throw new AppError(
          409,
          'APPOINTMENT_SLOT_TAKEN',
          'O médico já possui uma consulta agendada neste horário.',
        );
      }

      const now = FieldValue.serverTimestamp();
      const startsAt = Timestamp.fromDate(data.startsAt);

      transaction.create(appointmentRef, {
        patientId: data.patientId,
        doctorId: data.doctorId,
        date: data.date,
        time: data.time,
        startsAt,
        status: 'scheduled',
        notes: data.notes,
        scheduledByUserId: data.scheduledByUserId,
        scheduledByUserName: data.scheduledByUserName ?? null,
        scheduledByUserName: data.scheduledByUserName ?? null,
        statusHistory: [
          {
            from: null,
            to: 'scheduled',
            byUserId: data.scheduledByUserId,
            byUserName: data.scheduledByUserName ?? null,
            at: Timestamp.now(),
          },
        ],
        createdAt: now,
        updatedAt: now,
      });

      transaction.create(slotRef, {
        doctorId: data.doctorId,
        startsAt,
        appointmentId: appointmentRef.id,
        createdAt: now,
      });
    });

        return this.findById(appointmentRef.id);
  }

  // Troca o status numa transação: confere a regra, grava o histórico
  // e libera o horário do médico se foi cancelada ou faltou.
  async changeStatus(id, { to, user, validate }) {
    const ref = this.appointments.doc(id);

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) {
        throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Consulta não encontrada.');
      }

      const current = snapshot.data();
      const startsAt = current.startsAt.toDate();

      validate({ status: current.status, doctorId: current.doctorId, startsAt });

      // serverTimestamp não funciona dentro de array, por isso Timestamp.now()
      const entry = {
        from: current.status,
        to,
        byUserId: user.uid,
        byUserName: user.name ?? user.email ?? null,
        at: Timestamp.now(),
      };

      const changes = {
        status: to,
        updatedAt: FieldValue.serverTimestamp(),
        statusHistory: [...(current.statusHistory ?? []), entry],
      };

      if (to === 'cancelled') {
        changes.cancelledAt = FieldValue.serverTimestamp();
        changes.cancelledByUserId = user.uid;
      }

      transaction.update(ref, changes);

      if (RELEASE_SLOT.includes(to)) {
        transaction.delete(this.slots.doc(buildSlotKey(current.doctorId, startsAt)));
      }
    });

    return this.findById(id);
  }
}

module.exports = { AppointmentRepository };


