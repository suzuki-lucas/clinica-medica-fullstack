const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');
const { AppError } = require('../errors/AppError');

function toUniqueKey(normalizedName) {
  return `specialty_name_${Buffer.from(normalizedName).toString('base64url')}`;
}

function toSpecialty(doc) {
  if (!doc.exists) return null;
  const data = doc.data();
  return {
    id: doc.id,
    name: data.name,
    createdAt: data.createdAt?.toDate().toISOString() ?? null,
    updatedAt: data.updatedAt?.toDate().toISOString() ?? null,
  };
}

class SpecialtyRepository {
  constructor() {
    this.collection = db.collection('specialties');
    this.uniqueKeys = db.collection('uniqueKeys');
    this.doctors = db.collection('doctors');
  }

  //Adicionar leitura em lote (findByIds)
  async findById(id) {
    return toSpecialty(await this.collection.doc(id).get());
  }

    async findByIds(ids) {
    const uniqueIds = [...new Set(ids)].filter(Boolean);
    if (uniqueIds.length === 0) {
      return new Map();
    }

    const refs = uniqueIds.map((id) => this.collection.doc(id));
    const snapshots = await db.getAll(...refs);
    const map = new Map();

    for (const doc of snapshots) {
      if (doc.exists) {
        const data = doc.data();
        map.set(doc.id, {
          id: doc.id,
          name: data.name,
        });
      }
    }

    return map;
  }

    // Passo 6 — Listagem ordenada com filtro por prefixo e limite
  async findAll({ namePrefix, limit }) {
    let query = this.collection.orderBy('normalizedName', 'asc');

    if (namePrefix) {
      query = query.startAt(namePrefix).endAt(`${namePrefix}\uf8ff`);
    }

    const snapshot = await query.limit(limit).get();
    return snapshot.docs.map(toSpecialty);
  }

  // Passo 5 — Criação transacional com reserva em uniqueKeys
  async create(data) {
    const specialtyRef = this.collection.doc();
    const uniqueRef = this.uniqueKeys.doc(toUniqueKey(data.normalizedName));

    await db.runTransaction(async (transaction) => {
      const uniqueSnapshot = await transaction.get(uniqueRef);
      if (uniqueSnapshot.exists) {
        throw new AppError(
          409,
          'SPECIALTY_NAME_ALREADY_EXISTS',
          'Já existe uma especialidade com esse nome.',
        );
      }

      const timestamps = {
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      };

      transaction.create(specialtyRef, { ...data, ...timestamps });
      transaction.create(uniqueRef, {
        type: 'specialtyName',
        value: data.normalizedName,
        resourceId: specialtyRef.id,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return this.findById(specialtyRef.id);
  }

  // Passo 5 — Renomeação transacional (lê tudo antes de escrever)
  async updateName(id, { name, normalizedName }) {
    const specialtyRef = this.collection.doc(id);

    await db.runTransaction(async (transaction) => {
      const specialtySnapshot = await transaction.get(specialtyRef);
      if (!specialtySnapshot.exists) {
        throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
      }

      const current = specialtySnapshot.data();
      if (current.name === name && current.normalizedName === normalizedName) {
        return;
      }

      const oldKey = toUniqueKey(current.normalizedName);
      const newKey = toUniqueKey(normalizedName);
      const oldUniqueRef = this.uniqueKeys.doc(oldKey);
      const newUniqueRef = this.uniqueKeys.doc(newKey);

      if (oldKey !== newKey) {
        const newUniqueSnapshot = await transaction.get(newUniqueRef);
        if (newUniqueSnapshot.exists && newUniqueSnapshot.data().resourceId !== id) {
          throw new AppError(
            409,
            'SPECIALTY_NAME_ALREADY_EXISTS',
            'Já existe uma especialidade com esse nome.',
          );
        }
      }

      transaction.update(specialtyRef, {
        name,
        normalizedName,
        updatedAt: FieldValue.serverTimestamp(),
      });

      if (oldKey !== newKey) {
        transaction.create(newUniqueRef, {
          type: 'specialtyName',
          value: normalizedName,
          resourceId: id,
          createdAt: FieldValue.serverTimestamp(),
        });
        transaction.delete(oldUniqueRef);
      }
    });

    return this.findById(id);
  }

  // Passo 6 — Exclusão transacional bloqueada quando houver médico vinculado
  async deleteIfUnused(id) {
    const specialtyRef = this.collection.doc(id);

    await db.runTransaction(async (transaction) => {
      const specialtySnapshot = await transaction.get(specialtyRef);
      if (!specialtySnapshot.exists) {
        throw new AppError(404, 'SPECIALTY_NOT_FOUND', 'Especialidade não encontrada.');
      }

      const doctorQuery = this.doctors.where('specialtyId', '==', id).limit(1);
      const doctorsSnapshot = await transaction.get(doctorQuery);
      if (!doctorsSnapshot.empty) {
        throw new AppError(
          409,
          'SPECIALTY_IN_USE',
          'A especialidade possui médicos vinculados.',
        );
      }

      const data = specialtySnapshot.data();
      const uniqueRef = this.uniqueKeys.doc(toUniqueKey(data.normalizedName));
      transaction.delete(uniqueRef);
      transaction.delete(specialtyRef);
    });
  }

}

module.exports = { SpecialtyRepository };