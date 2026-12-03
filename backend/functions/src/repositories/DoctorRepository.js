const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');
const { matchesNameSearch } = require('../utils/nameSearch');
function buildDoctorCrmUniqueKey(normalizedCrm) {
  return `doctor_crm_${Buffer.from(normalizedCrm).toString('base64url')}`;
}

function toDoctor(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  return {
    id: snapshot.id,
    crm: data.crm,
    name: data.name,
    specialtyId: data.specialtyId,
    phone: data.phone,
    email: data.email,
    userId: data.userId ?? null,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class DoctorRepository {
  constructor() {
    this.doctors = db.collection('doctors');
    this.specialties = db.collection('specialties');
    this.users = db.collection('users');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.appointments = db.collection('appointments');
  }

  async findById(id) {
    const snapshot = await this.doctors.doc(id).get();
    return toDoctor(snapshot);
  }

    async findAll({ normalizedName, normalizedCrm, specialtyId, limit }) {
    let query = this.doctors;

    if (specialtyId) {
      query = query.where('specialtyId', '==', specialtyId);
    }

    if (normalizedCrm) {
      query = query
        .orderBy('normalizedCrm', 'asc')
        .startAt(normalizedCrm)
        .endAt(`${normalizedCrm}\uf8ff`);
      const snapshot = await query.limit(limit).get();
      return snapshot.docs.map(toDoctor);
    }

    query = query.orderBy('normalizedName', 'asc');

    if (!normalizedName) {
      const snapshot = await query.limit(limit).get();
      return snapshot.docs.map(toDoctor);
    }

    // busca por qualquer parte do nome ("felipe" acha "Dr. Felipe Souza")
    const snapshot = await query.get();
    return snapshot.docs
      .filter((doc) => matchesNameSearch(doc.data().normalizedName, normalizedName))
      .slice(0, limit)
      .map(toDoctor);
  }

  async create(data) {
    const doctorRef = this.doctors.doc();
    const specialtyRef = this.specialties.doc(data.specialtyId);
    const crmRef = this.uniqueKeys.doc(buildDoctorCrmUniqueKey(data.normalizedCrm));
    const userRef = data.userId ? this.users.doc(data.userId) : null;

    await db.runTransaction(async (transaction) => {
      // Todas as leituras devem ocorrer antes de qualquer escrita
      const specialtySnapshot = await transaction.get(specialtyRef);
      const crmSnapshot = await transaction.get(crmRef);
      const userSnapshot = userRef ? await transaction.get(userRef) : null;

      if (!specialtySnapshot.exists) {
        throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
      }

      if (crmSnapshot.exists) {
        throw new AppError(409, 'DOCTOR_CRM_ALREADY_EXISTS', 'Já existe um médico com esse CRM.');
      }

      if (userRef) {
        if (!userSnapshot.exists) {
          throw new AppError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
        }

        const userData = userSnapshot.data();
        if (userData.role !== 'doctor') {
          throw new AppError(
            409,
            'USER_ROLE_NOT_DOCTOR',
            'O usuário vinculado precisa ter o perfil doctor.',
          );
        }

        if (userData.doctorId) {
          throw new AppError(
            409,
            'USER_ALREADY_LINKED',
            'Este usuário já está vinculado a outro médico.',
          );
        }
      }

      const now = FieldValue.serverTimestamp();

      transaction.create(doctorRef, {
        ...data,
        createdAt: now,
        updatedAt: now,
      });

      transaction.create(crmRef, {
        type: 'doctorCrm',
        value: data.normalizedCrm,
        resourceId: doctorRef.id,
        createdAt: now,
      });

      if (userRef) {
        transaction.update(userRef, {
          doctorId: doctorRef.id,
          updatedAt: now,
        });
      }
    });

    return this.findById(doctorRef.id);
  }

  /*
   * ============================================================================
   * PRÓXIMA ENTREGA: UPDATE, VÍNCULO DE USUÁRIO E DELETE
   * ============================================================================
   *
  async update(id, changes) {
    const doctorRef = this.doctors.doc(id);

    await db.runTransaction(async (transaction) => {
      const doctorSnapshot = await transaction.get(doctorRef);
      if (!doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      const current = doctorSnapshot.data();

      // 1. Se specialtyId mudou, ler e validar a nova especialidade
      if (changes.specialtyId && changes.specialtyId !== current.specialtyId) {
        const newSpecialtyRef = this.specialties.doc(changes.specialtyId);
        const newSpecialtySnapshot = await transaction.get(newSpecialtyRef);
        if (!newSpecialtySnapshot.exists) {
          throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
        }
      }

      // 2. Se normalizedCrm mudou, ler a nova chave única antes de escrever
      const crmChanged = changes.normalizedCrm && changes.normalizedCrm !== current.normalizedCrm;
      const oldCrmRef = this.uniqueKeys.doc(buildDoctorCrmUniqueKey(current.normalizedCrm));
      const newCrmRef = crmChanged
        ? this.uniqueKeys.doc(buildDoctorCrmUniqueKey(changes.normalizedCrm))
        : null;

      if (crmChanged) {
        const newCrmSnapshot = await transaction.get(newCrmRef);
        if (newCrmSnapshot.exists && newCrmSnapshot.data().resourceId !== id) {
          throw new AppError(409, 'DOCTOR_CRM_ALREADY_EXISTS', 'Já existe um médico com esse CRM.');
        }
      }

      const now = FieldValue.serverTimestamp();
      transaction.update(doctorRef, {
        ...changes,
        updatedAt: now,
      });

      if (crmChanged) {
        transaction.create(newCrmRef, {
          type: 'doctorCrm',
          value: changes.normalizedCrm,
          resourceId: id,
          createdAt: now,
        });
        transaction.delete(oldCrmRef);
      }
    });

    return this.findById(id);
  }

  async updateUserLink(doctorId, targetUserId) {
    const doctorRef = this.doctors.doc(doctorId);

    await db.runTransaction(async (transaction) => {
      const doctorSnapshot = await transaction.get(doctorRef);
      if (!doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      const doctorData = doctorSnapshot.data();
      const currentUserId = doctorData.userId ?? null;

      // Desvincular (targetUserId === null)
      if (targetUserId === null) {
        if (!currentUserId) return; // Idempotente

        const currentUserRef = this.users.doc(currentUserId);
        const currentUserSnapshot = await transaction.get(currentUserRef);

        if (!currentUserSnapshot.exists || currentUserSnapshot.data().doctorId !== doctorId) {
          throw new AppError(
            409,
            'USER_DOCTOR_LINK_INCONSISTENT',
            'Vínculo entre médico e usuário está inconsistente.',
          );
        }

        const now = FieldValue.serverTimestamp();
        transaction.update(doctorRef, { userId: FieldValue.delete(), updatedAt: now });
        transaction.update(currentUserRef, { doctorId: FieldValue.delete(), updatedAt: now });
        return;
      }

      // Vincular ou trocar
      const targetUserRef = this.users.doc(targetUserId);
      const targetUserSnapshot = await transaction.get(targetUserRef);

      if (!targetUserSnapshot.exists) {
        throw new AppError(404, 'USER_NOT_FOUND', 'Usuário não encontrado.');
      }

      const targetUserData = targetUserSnapshot.data();
      if (targetUserData.role !== 'doctor') {
        throw new AppError(409, 'USER_ROLE_NOT_DOCTOR', 'O usuário precisa ter role doctor.');
      }

      if (targetUserData.doctorId && targetUserData.doctorId !== doctorId) {
        throw new AppError(409, 'USER_ALREADY_LINKED', 'Usuário já vinculado a outro médico.');
      }

      if (currentUserId === targetUserId && targetUserData.doctorId === doctorId) {
        return; // Idempotente
      }

      let currentUserRef = null;
      if (currentUserId && currentUserId !== targetUserId) {
        currentUserRef = this.users.doc(currentUserId);
        const currentUserSnapshot = await transaction.get(currentUserRef);
        if (!currentUserSnapshot.exists || currentUserSnapshot.data().doctorId !== doctorId) {
          throw new AppError(
            409,
            'USER_DOCTOR_LINK_INCONSISTENT',
            'Vínculo anterior entre médico e usuário está inconsistente.',
          );
        }
      }

      const now = FieldValue.serverTimestamp();
      transaction.update(doctorRef, { userId: targetUserId, updatedAt: now });
      transaction.update(targetUserRef, { doctorId, updatedAt: now });

      if (currentUserRef) {
        transaction.update(currentUserRef, { doctorId: FieldValue.delete(), updatedAt: now });
      }
    });

    return this.findById(doctorId);
  }

  async deleteIfUnused(id) {
    const doctorRef = this.doctors.doc(id);

    await db.runTransaction(async (transaction) => {
      const doctorSnapshot = await transaction.get(doctorRef);
      if (!doctorSnapshot.exists) {
        throw new AppError(404, 'DOCTOR_NOT_FOUND', 'Médico não encontrado.');
      }

      const doctorData = doctorSnapshot.data();
      if (doctorData.userId) {
        throw new AppError(
          409,
          'DOCTOR_HAS_USER',
          'Não é possível excluir médico com usuário vinculado.',
        );
      }

      const appointmentQuery = this.appointments.where('doctorId', '==', id).limit(1);
      const appointmentsSnapshot = await transaction.get(appointmentQuery);
      if (!appointmentsSnapshot.empty) {
        throw new AppError(
          409,
          'DOCTOR_HAS_APPOINTMENTS',
          'Não é possível excluir médico com histórico de consultas.',
        );
      }

      const crmRef = this.uniqueKeys.doc(buildDoctorCrmUniqueKey(doctorData.normalizedCrm));
      transaction.delete(crmRef);
      transaction.delete(doctorRef);
    });
  }
  */
}

module.exports = { DoctorRepository };
