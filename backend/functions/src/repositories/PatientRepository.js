const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');
const { matchesNameSearch } = require('../utils/nameSearch');
// converte o documento do Firestore no objeto que a API devolve
function toPatient(doc) {
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name,
    cpf: data.cpf,
    birthDate: data.birthDate,
    email: data.email,
    phone: data.phone,
    address: data.address,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class PatientRepository {
  constructor() {
    this.collection = db.collection('patients');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.appointments = db.collection('appointments');
  }

  async findById(id) {
    return toPatient(await this.collection.doc(id).get());
  }

  async findByCpf(cpf) {
    const snapshot = await this.collection.where('cpf', '==', cpf).limit(1).get();
    return snapshot.empty ? null : toPatient(snapshot.docs[0]);
  }

  // lista ordenada por nome, com filtro por prefixo do nome
    // lista ordenada por nome; a busca acha qualquer parte do nome (nome, sobrenome...)
  async findAll({ namePrefix, limit }) {
    const query = this.collection.orderBy('normalizedName', 'asc');

    if (!namePrefix) {
      const snapshot = await query.limit(limit).get();
      return snapshot.docs.map(toPatient);
    }

    const snapshot = await query.get();
    return snapshot.docs
      .filter((doc) => matchesNameSearch(doc.data().normalizedName, namePrefix))
      .slice(0, limit)
      .map(toPatient);
  }

  // cria o paciente e reserva o CPF na mesma transação
  // (assim dois cadastros ao mesmo tempo não passam com o mesmo CPF)
  async create(data) {
    const patientRef = this.collection.doc();
    const uniqueRef = this.uniqueKeys.doc(`patient_cpf_${data.cpf}`);

    await db.runTransaction(async (transaction) => {
      const uniqueSnapshot = await transaction.get(uniqueRef);
      if (uniqueSnapshot.exists) {
        throw new AppError(409, 'CPF_ALREADY_EXISTS', 'Já existe um paciente com esse CPF.');
      }

      transaction.create(patientRef, {
        ...data,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.create(uniqueRef, {
        type: 'patientCpf',
        value: data.cpf,
        resourceId: patientRef.id,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return this.findById(patientRef.id);
  }

  // atualiza os campos enviados e troca a chave única do CPF atomicamente se o CPF mudar
  async update(id, changes) {
    const patientRef = this.collection.doc(id);

    await db.runTransaction(async (transaction) => {
      const patientSnapshot = await transaction.get(patientRef);
      if (!patientSnapshot.exists) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
      }

      const current = patientSnapshot.data();
      const cpfChanged = changes.cpf !== undefined && changes.cpf !== current.cpf;
      const newUniqueRef = cpfChanged ? this.uniqueKeys.doc(`patient_cpf_${changes.cpf}`) : null;

      if (cpfChanged) {
        const newUniqueSnapshot = await transaction.get(newUniqueRef);
        if (newUniqueSnapshot.exists) {
          throw new AppError(409, 'CPF_ALREADY_EXISTS', 'Já existe um paciente com esse CPF.');
        }
      }

      if (cpfChanged) {
        const oldUniqueRef = this.uniqueKeys.doc(`patient_cpf_${current.cpf}`);
        transaction.create(newUniqueRef, {
          type: 'patientCpf',
          value: changes.cpf,
          resourceId: id,
          createdAt: FieldValue.serverTimestamp(),
        });
        transaction.delete(oldUniqueRef);
      }

      transaction.update(patientRef, {
        ...changes,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });

    return this.findById(id);
  }

  // exclui o paciente e libera a chave do CPF somente se não houver consultas vinculadas
  async deleteIfUnused(id) {
    const patientRef = this.collection.doc(id);

    await db.runTransaction(async (transaction) => {
      const patientSnapshot = await transaction.get(patientRef);
      if (!patientSnapshot.exists) {
        throw new AppError(404, 'PATIENT_NOT_FOUND', 'Paciente não encontrado.');
      }

      const appointmentQuery = this.appointments.where('patientId', '==', id).limit(1);
      const appointmentsSnapshot = await transaction.get(appointmentQuery);
      if (!appointmentsSnapshot.empty) {
        throw new AppError(
          409,
          'PATIENT_HAS_APPOINTMENTS',
          'Não é possível excluir um paciente que possui consultas registradas.',
        );
      }

      const current = patientSnapshot.data();
      const uniqueRef = this.uniqueKeys.doc(`patient_cpf_${current.cpf}`);

      transaction.delete(uniqueRef);
      transaction.delete(patientRef);
    });
  }

}

module.exports = { PatientRepository };