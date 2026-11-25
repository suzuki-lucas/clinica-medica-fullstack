const { FieldValue } = require('firebase-admin/firestore');
const { db } = require('../config/firebase');

class UserRepository {
  constructor() {
    this.collection = db.collection('users');
  }

  // Monta a resposta com campos explícitos
  toUser(doc) {
    const data = doc.data();
    return {
      id: doc.id,
      name: data.name,
      email: data.email,
      role: data.role,
      doctorId: data.doctorId || null,
      createdAt: data.createdAt?.toDate?.().toISOString() ?? null,
      updatedAt: data.updatedAt?.toDate?.().toISOString() ?? null,
    };
  }

  // O id é o UID do Firebase Auth. .create() falha se o documento já existir.
  async create({ id, name, email, role }) {
    await this.collection.doc(id).create({
      name,
      email,
      role,
      doctorId: null,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return this.findById(id);
  }

  async findAll(limit = 100) {
    const snapshot = await this.collection.orderBy('name').limit(limit).get();
    return snapshot.docs.map((doc) => this.toUser(doc));
  }

  async findById(id) {
    const doc = await this.collection.doc(id).get();
    return doc.exists ? this.toUser(doc) : null;
  }

  async update(id, data) {
    await this.collection.doc(id).update({
      ...data,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return this.findById(id);
  }

  // Remove só o perfil no Firestore. A conta do Auth não é tocada.
  async delete(id) {
    await this.collection.doc(id).delete();
  }
}

module.exports = { UserRepository };