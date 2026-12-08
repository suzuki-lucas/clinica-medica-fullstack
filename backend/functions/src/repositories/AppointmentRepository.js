const { FieldValue, Timestamp } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');
const { RELEASE_SLOT, EDITABLE_STATUSES } = require('../utils/appointmentStatus');
const {
  DEFAULT_APPOINTMENT_TYPE,
  getAppointmentDuration,
  computeEndsAt,
  assertBusinessHours,
  clinicLocalToUtc,
  formatTimeFromDate,
} = require('../utils/appointment');

// Travas determinísticas por médico/dia e por paciente/dia para serializar agendamentos concorrentes.
function buildDoctorDayLockKey(doctorId, date) {
  return `lock_${doctorId}_${date}`;
}

function buildPatientDayLockKey(patientId, date) {
  return `patient_lock_${patientId}_${date}`;
}

function getStoredInterval(data) {
  const type = data.type ?? DEFAULT_APPOINTMENT_TYPE;
  const durationMinutes = data.durationMinutes ?? getAppointmentDuration(type);
  const startsAt = data.startsAt?.toDate() ?? null;
  const endsAt = data.endsAt?.toDate() ?? (startsAt ? computeEndsAt(startsAt, durationMinutes) : null);
  return { type, durationMinutes, startsAt, endsAt };
}

function findOverlappingAppointment(docs, startsAt, endsAt, ignoreId = null) {
  const newStartMs = startsAt.getTime();
  const newEndMs = endsAt.getTime();

  for (const doc of docs) {
    if (ignoreId && doc.id === ignoreId) continue;

    const data = doc.data();
    if (RELEASE_SLOT.includes(data.status)) continue;

    const existing = getStoredInterval(data);
    if (!existing.startsAt || !existing.endsAt) continue;

    const existStartMs = existing.startsAt.getTime();
    const existEndMs = existing.endsAt.getTime();

    if (newStartMs < existEndMs && newEndMs > existStartMs) {
      return {
        id: doc.id,
        time: data.time,
        endTime: formatTimeFromDate(existing.endsAt),
      };
    }
  }

  return null;
}

function toAppointment(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  const { type, durationMinutes, startsAt, endsAt } = getStoredInterval(data);

  return {
    id: snapshot.id,
    patientId: data.patientId,
    doctorId: data.doctorId,
    date: data.date,
    time: data.time,
    type,
    durationMinutes,
    startsAt: startsAt?.toISOString() ?? null,
    endsAt: endsAt?.toISOString() ?? null,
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
    this.dayLocks = db.collection('appointmentDayLocks');
    this.patients = db.collection('patients');
    this.doctors = db.collection('doctors');
  }

  async findById(id) {
    const snapshot = await this.appointments.doc(id).get();
    return toAppointment(snapshot);
  }

  async findAll({ from, to, status, type, doctorId, patientId, limit }) {
    const hasEqualityFilter = Boolean(status || doctorId || patientId);

    // Só período (sem filtros de igualdade): intervalo + ordenação no mesmo campo, sem índice composto
    if (!hasEqualityFilter && !type) {
      let query = this.appointments;
      if (from) query = query.where('startsAt', '>=', Timestamp.fromDate(from));
      if (to) query = query.where('startsAt', '<', Timestamp.fromDate(to));

      const snapshot = await query.orderBy('startsAt', 'asc').limit(limit).get();
      return snapshot.docs.map(toAppointment);
    }

    // Com filtros: consulta por igualdade e aplica os demais filtros em memória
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
        if (type && appointment.type !== type) return false;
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

  // Cria a consulta validando sobreposição de intervalo [startsAt, endsAt)
  // tanto para o médico quanto para o paciente na mesma transação.
  async create(data) {
    const appointmentRef = this.appointments.doc();
    const patientRef = this.patients.doc(data.patientId);
    const doctorRef = this.doctors.doc(data.doctorId);

    const doctorDayLockRef = this.dayLocks.doc(buildDoctorDayLockKey(data.doctorId, data.date));
    const patientDayLockRef = this.dayLocks.doc(buildPatientDayLockKey(data.patientId, data.date));

    const doctorDayQuery = this.appointments
      .where('doctorId', '==', data.doctorId)
      .where('date', '==', data.date);
    const patientDayQuery = this.appointments
      .where('patientId', '==', data.patientId)
      .where('date', '==', data.date);

    await db.runTransaction(async (transaction) => {
      // Todas as leituras antes de qualquer escrita
      const patientSnapshot = await transaction.get(patientRef);
      const doctorSnapshot = await transaction.get(doctorRef);
      await transaction.get(doctorDayLockRef);
      await transaction.get(patientDayLockRef);
      const doctorDaySnapshot = await transaction.get(doctorDayQuery);
      const patientDaySnapshot = await transaction.get(patientDayQuery);

      if (!patientSnapshot.exists) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
      }

      if (!doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      const doctorConflict = findOverlappingAppointment(
        doctorDaySnapshot.docs,
        data.startsAt,
        data.endsAt,
      );
      if (doctorConflict) {
        throw new AppError(
          409,
          'APPOINTMENT_SLOT_TAKEN',
          `O médico já possui um atendimento conflitante das ${doctorConflict.time} às ${doctorConflict.endTime}.`,
        );
      }

      const patientConflict = findOverlappingAppointment(
        patientDaySnapshot.docs,
        data.startsAt,
        data.endsAt,
      );
      if (patientConflict) {
        throw new AppError(
          409,
          'PATIENT_SLOT_TAKEN',
          `O paciente já possui um atendimento conflitante das ${patientConflict.time} às ${patientConflict.endTime}.`,
        );
      }

      const now = FieldValue.serverTimestamp();
      const startsAt = Timestamp.fromDate(data.startsAt);
      const endsAt = Timestamp.fromDate(data.endsAt);

      transaction.create(appointmentRef, {
        patientId: data.patientId,
        doctorId: data.doctorId,
        date: data.date,
        time: data.time,
        type: data.type,
        durationMinutes: data.durationMinutes,
        startsAt,
        endsAt,
        status: 'scheduled',
        notes: data.notes,
        scheduledByUserId: data.scheduledByUserId,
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

      transaction.set(
        doctorDayLockRef,
        { doctorId: data.doctorId, date: data.date, updatedAt: now },
        { merge: true },
      );

      transaction.set(
        patientDayLockRef,
        { patientId: data.patientId, date: data.date, updatedAt: now },
        { merge: true },
      );
    });

    return this.findById(appointmentRef.id);
  }

  // Troca o status numa transação: confere a regra e grava o histórico.
  // Cancelamentos e faltas liberam o intervalo automaticamente (status entra em RELEASE_SLOT).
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
    });

    return this.findById(id);
  }

  // Edita/remarca uma consulta numa transação: valida status editável,
  // horário comercial, paciente/médico e conflito de intervalo para médico e paciente.
  async update(id, changes, now = new Date()) {
    const appointmentRef = this.appointments.doc(id);

    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(appointmentRef);
      if (!snapshot.exists) {
        throw new AppError(404, 'APPOINTMENT_NOT_FOUND', 'Consulta não encontrada.');
      }

      const current = snapshot.data();
      if (!EDITABLE_STATUSES.includes(current.status)) {
        throw new AppError(
          409,
          'APPOINTMENT_NOT_EDITABLE',
          'Só é possível editar consultas agendadas ou confirmadas.',
        );
      }

      const currentInterval = getStoredInterval(current);
      const nextPatientId = changes.patientId ?? current.patientId;
      const nextDoctorId = changes.doctorId ?? current.doctorId;
      const nextDate = changes.date ?? current.date;
      const nextTime = changes.time ?? current.time;
      const nextType = changes.type ?? currentInterval.type;
      const nextDurationMinutes = getAppointmentDuration(nextType);

      const scheduleChanged = nextDate !== current.date || nextTime !== current.time;
      const typeChanged = nextType !== currentInterval.type;
      const doctorChanged = nextDoctorId !== current.doctorId;
      const patientChanged = nextPatientId !== current.patientId;

      const doctorIntervalChanged = scheduleChanged || typeChanged || doctorChanged;
      const patientIntervalChanged = scheduleChanged || typeChanged || patientChanged;

      const nextStartsAt = scheduleChanged
        ? clinicLocalToUtc(nextDate, nextTime)
        : currentInterval.startsAt;
      const nextEndsAt = computeEndsAt(nextStartsAt, nextDurationMinutes);

      if (scheduleChanged) {
        assertBusinessHours(nextDate, nextTime);

        if (nextStartsAt.getTime() <= now.getTime()) {
          throw new AppError(
            400,
            'APPOINTMENT_IN_THE_PAST',
            'Não é possível remarcar uma consulta para o passado.',
          );
        }
      }

      // Todas as leituras antes de qualquer escrita
      const patientSnapshot = patientChanged
        ? await transaction.get(this.patients.doc(nextPatientId))
        : null;
      const doctorSnapshot = doctorChanged
        ? await transaction.get(this.doctors.doc(nextDoctorId))
        : null;

      const doctorDayLockRef = doctorIntervalChanged
        ? this.dayLocks.doc(buildDoctorDayLockKey(nextDoctorId, nextDate))
        : null;
      const patientDayLockRef = patientIntervalChanged
        ? this.dayLocks.doc(buildPatientDayLockKey(nextPatientId, nextDate))
        : null;

      let doctorDaySnapshot = null;
      let patientDaySnapshot = null;

      if (doctorIntervalChanged) {
        await transaction.get(doctorDayLockRef);
        doctorDaySnapshot = await transaction.get(
          this.appointments
            .where('doctorId', '==', nextDoctorId)
            .where('date', '==', nextDate),
        );
      }

      if (patientIntervalChanged) {
        await transaction.get(patientDayLockRef);
        patientDaySnapshot = await transaction.get(
          this.appointments
            .where('patientId', '==', nextPatientId)
            .where('date', '==', nextDate),
        );
      }

      if (patientChanged && !patientSnapshot.exists) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
      }
      if (doctorChanged && !doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      if (doctorIntervalChanged) {
        const doctorConflict = findOverlappingAppointment(
          doctorDaySnapshot.docs,
          nextStartsAt,
          nextEndsAt,
          id,
        );
        if (doctorConflict) {
          throw new AppError(
            409,
            'APPOINTMENT_SLOT_TAKEN',
            `O médico já possui um atendimento conflitante das ${doctorConflict.time} às ${doctorConflict.endTime}.`,
          );
        }
      }

      if (patientIntervalChanged) {
        const patientConflict = findOverlappingAppointment(
          patientDaySnapshot.docs,
          nextStartsAt,
          nextEndsAt,
          id,
        );
        if (patientConflict) {
          throw new AppError(
            409,
            'PATIENT_SLOT_TAKEN',
            `O paciente já possui um atendimento conflitante das ${patientConflict.time} às ${patientConflict.endTime}.`,
          );
        }
      }

      const serverNow = FieldValue.serverTimestamp();
      const updateData = {
        ...changes,
        updatedAt: serverNow,
      };
      if (scheduleChanged || typeChanged) {
        updateData.type = nextType;
        updateData.durationMinutes = nextDurationMinutes;
        updateData.startsAt = Timestamp.fromDate(nextStartsAt);
        updateData.endsAt = Timestamp.fromDate(nextEndsAt);
      }

      transaction.update(appointmentRef, updateData);

      if (doctorDayLockRef) {
        transaction.set(
          doctorDayLockRef,
          { doctorId: nextDoctorId, date: nextDate, updatedAt: serverNow },
          { merge: true },
        );
      }

      if (patientDayLockRef) {
        transaction.set(
          patientDayLockRef,
          { patientId: nextPatientId, date: nextDate, updatedAt: serverNow },
          { merge: true },
        );
      }
    });

    return this.findById(id);
  }
}

module.exports = { AppointmentRepository };
