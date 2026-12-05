require('dotenv').config();
const { FieldValue } = require('firebase-admin/firestore');
const { auth, db } = require('../src/config/firebase');

async function main() {
  const [email, doctorId] = process.argv.slice(2);
  if (!email || !doctorId) {
    console.error('Uso: node scripts/linkDoctor.js <email> <doctorId>');
    process.exit(1);
  }

  const authUser = await auth.getUserByEmail(email);
  const userRef = db.collection('users').doc(authUser.uid);
  const doctorRef = db.collection('doctors').doc(doctorId);

  await db.runTransaction(async (t) => {
    const userSnap = await t.get(userRef);
    const doctorSnap = await t.get(doctorRef);

    if (!userSnap.exists) throw new Error('Perfil não existe. Rode o createUser.js antes.');
    if (userSnap.data().role !== 'doctor') throw new Error('O perfil precisa ter role doctor.');
    if (userSnap.data().doctorId) throw new Error('Esse usuário já está vinculado a um médico.');
    if (!doctorSnap.exists) throw new Error('Médico não encontrado (confira o id).');
    if (doctorSnap.data().userId) throw new Error('Esse médico já tem um usuário vinculado.');

    const now = FieldValue.serverTimestamp();
    t.update(userRef, { doctorId, updatedAt: now });
    t.update(doctorRef, { userId: authUser.uid, updatedAt: now });
  });

  console.log('Vínculo criado:', email, '<->', doctorId);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Erro:', error.message);
    process.exit(1);
  });