// Seed de demonstração: especialidades, 8 médicos, 50 pacientes e ~220 consultas.
// Todos os dados são FICTÍCIOS. Pode rodar várias vezes: o que já existe é pulado.
// Uso (dentro de backend/functions):
//   node scripts/seed.js --reset   (apaga o que o seed antigo criou e recria)
//   npm run seed                   (só completa o que falta)
require('dotenv').config();
const { Timestamp } = require('firebase-admin/firestore');
const { db } = require('../src/config/firebase');
const { SpecialtyService } = require('../src/services/SpecialtyService');
const { DoctorService } = require('../src/services/DoctorService');
const { PatientService } = require('../src/services/PatientService');
const { normalizeText } = require('../src/utils/specialtyName');
const { normalizeCrmText } = require('../src/utils/doctor');
const { clinicLocalToUtc, addDays } = require('../src/utils/appointment');

const SEED_ID = 'seed-script';
const SEED_NAME = 'Seed (demonstração)';

const SPECIALTIES = [
  'Cardiologia', 'Dermatologia', 'Pediatria', 'Ortopedia', 'Clínica Geral',
  'Ginecologia', 'Neurologia', 'Psiquiatria',
];

const DDDS = ['11', '15', '19', '12', '13', '16', '14', '21', '31', '41'];

// telefone celular fictício, variado e sempre válido (DDD + 9 + 8 dígitos)
function makePhone(n) {
  const ddd = DDDS[n % DDDS.length];
  const rest = 60000000 + ((n * 7348291 + 1234567) % 39999999);
  return `${ddd}9${rest}`;
}

const DOCTORS = [
  { crm: 'CRM-SP 184562', name: 'Dr. Felipe Andrade', specialty: 'Cardiologia', email: 'felipe.andrade@exemplo.com' },
  { crm: 'CRM-SP 207341', name: 'Dra. Carla Mendes', specialty: 'Dermatologia', email: 'carla.mendes@exemplo.com' },
  { crm: 'CRM-SP 159873', name: 'Dr. Rafael Souza', specialty: 'Pediatria', email: 'rafael.souza@exemplo.com' },
  { crm: 'CRM-SP 231094', name: 'Dra. Beatriz Lima', specialty: 'Clínica Geral', email: 'beatriz.lima@exemplo.com' },
  { crm: 'CRM-SP 176428', name: 'Dr. Lucas Pereira', specialty: 'Ortopedia', email: 'lucas.pereira@exemplo.com' },
  { crm: 'CRM-SP 198756', name: 'Dra. Helena Duarte', specialty: 'Ginecologia', email: 'helena.duarte@exemplo.com' },
  { crm: 'CRM-SP 142387', name: 'Dr. Marcelo Teixeira', specialty: 'Neurologia', email: 'marcelo.teixeira@exemplo.com' },
  { crm: 'CRM-SP 219640', name: 'Dra. Patrícia Gomes', specialty: 'Psiquiatria', email: 'patricia.gomes@exemplo.com' },
].map((d, i) => ({ ...d, phone: makePhone(i + 100) }));

const BASE_PATIENTS = [
  { name: 'Ana Paula Ribeiro', cpf: '52998224725', birthDate: '1990-04-12', email: 'ana.ribeiro@exemplo.com', address: 'Rua Exemplo, 100 - São Paulo/SP' },
  { name: 'Bruno Costa Silva', cpf: '12345678909', birthDate: '1985-09-30', email: 'bruno.silva@exemplo.com', address: 'Av. Fictícia, 200 - São Paulo/SP' },
  { name: 'Mariana Alves Rocha', cpf: '98765432100', birthDate: '2015-01-20', address: 'Rua Demonstração, 300 - São Paulo/SP' },
  { name: 'João Pedro Martins', cpf: '11144477735', birthDate: '1972-11-05', address: 'Travessa Teste, 400 - São Paulo/SP' },
];

const FIRST = ['Lucas', 'Julia', 'Pedro', 'Sofia', 'Gabriel', 'Laura', 'Mateus', 'Isabela', 'Rodrigo', 'Fernanda',
  'Carlos', 'Aline', 'Diego', 'Vanessa', 'Henrique', 'Luciana', 'Vitor', 'Tatiana', 'Felipe', 'Monica'];
const LAST = ['Oliveira', 'Santos', 'Ferreira', 'Almeida', 'Nascimento', 'Araújo', 'Cardoso', 'Ramos', 'Machado',
  'Monteiro', 'Cunha', 'Batista', 'Farias', 'Rezende', 'Siqueira', 'Barbosa', 'Medeiros', 'Azevedo', 'Peixoto', 'Lopes'];

// gera CPF com os dois dígitos verificadores corretos (mesmo cálculo de antes)
function makeCpf(n) {
  const base = String(100000000 + ((n * 7919123) % 800000000)).padStart(9, '0');
  const digits = base.split('').map(Number);
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += digits[i] * (size + 1 - i);
    digits.push(((sum * 10) % 11) % 10);
  }
  return digits.join('');
}

function buildPatients() {
  const list = BASE_PATIENTS.map((p, i) => ({ ...p, phone: makePhone(i + 1) }));
  for (let i = 0; i < 46; i++) {
    const first = FIRST[i % FIRST.length];
    const last1 = LAST[(i * 3 + 1) % LAST.length];
    const last2 = LAST[(i * 7 + 5) % LAST.length];
    const year = 1950 + ((i * 7) % 60);
    const month = String(1 + (i % 12)).padStart(2, '0');
    const day = String(1 + ((i * 5) % 28)).padStart(2, '0');
    const item = {
      name: `${first} ${last1} ${last2}`,
      cpf: makeCpf(i + 1),
      birthDate: `${year}-${month}-${day}`,
      phone: makePhone(i + 5),
      address: `Rua Fictícia ${i + 10}, ${100 + i * 3} - São Paulo/SP`,
    };
    if (i % 3 !== 0) item.email = `paciente${i + 1}@exemplo.com`;
    list.push(item);
  }
  return list;
}

async function findOne(collection, field, value) {
  const snapshot = await db.collection(collection).where(field, '==', value).limit(1).get();
  return snapshot.empty ? null : { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
}

// ---------------------------------------------------------------------------
// Limpeza: apaga só o que o seed criou
// ---------------------------------------------------------------------------
async function resetSeedData() {
  console.log('Limpando dados antigos do seed...');

  const appts = await db.collection('appointments').where('scheduledByUserId', '==', SEED_ID).get();
  for (const doc of appts.docs) {
    const data = doc.data();
    const batch = db.batch();
    batch.delete(doc.ref);
    if (data.startsAt) {
      batch.delete(db.collection('appointmentSlots').doc(`slot_${data.doctorId}_${data.startsAt.toDate().getTime()}`));
    }
    await batch.commit();
  }
  console.log(`  ${appts.size} consultas removidas.`);

  const doctors = await db.collection('doctors').get();
  let removed = 0;
  for (const doc of doctors.docs) {
    const d = doc.data();
    if (!String(d.email || '').endsWith('@exemplo.com') || d.userId) continue;
    const batch = db.batch();
    batch.delete(doc.ref);
    if (d.normalizedCrm) {
      const key = `doctor_crm_${Buffer.from(d.normalizedCrm).toString('base64url')}`;
      batch.delete(db.collection('uniqueKeys').doc(key));
    }
    await batch.commit();
    removed++;
  }
  console.log(`  ${removed} médicos do seed removidos.`);
}

// ---------------------------------------------------------------------------
// Criação
// ---------------------------------------------------------------------------
async function seedSpecialties() {
  const service = new SpecialtyService();
  const ids = new Map();
  for (const name of SPECIALTIES) {
    let specialty = await findOne('specialties', 'normalizedName', normalizeText(name));
    if (!specialty) {
      specialty = await service.create({ name });
      console.log(`  + especialidade criada: ${name}`);
    }
    ids.set(name, specialty.id);
  }
  console.log(`  ${ids.size} especialidades prontas.`);
  return ids;
}

async function seedDoctors(specialtyIds) {
  const service = new DoctorService();
  const ids = [];
  for (const { specialty, ...doctor } of DOCTORS) {
    let found = await findOne('doctors', 'normalizedCrm', normalizeCrmText(doctor.crm));
    if (!found) {
      found = await service.create({ ...doctor, specialtyId: specialtyIds.get(specialty) });
      console.log(`  + médico criado: ${doctor.name}`);
    }
    ids.push(found.id);
  }
  console.log(`  ${ids.length} médicos prontos.`);
  return ids;
}

async function seedPatients() {
  const service = new PatientService();
  const ids = [];
  for (const patient of buildPatients()) {
    let found = await findOne('patients', 'cpf', patient.cpf);
    if (!found) {
      found = await service.create(patient);
      console.log(`  + paciente criado: ${patient.name}`);
    } else if (found.phone !== patient.phone) {
      // paciente antigo do seed: só atualiza o telefone
      await db.collection('patients').doc(found.id).update({ phone: patient.phone });
    }
    ids.push(found.id);
  }
  console.log(`  ${ids.length} pacientes prontos.`);
  return ids;
}

async function findLinkedDoctorIds() {
  const snapshot = await db.collection('users').where('role', '==', 'doctor').get();
  return snapshot.docs.map((d) => d.data().doctorId).filter(Boolean);
}

const TIMES = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'];

function pickStatus(offset, i) {
  if (offset < 0) {
    const r = i % 10;
    if (r < 6) return 'completed';
    if (r < 8) return 'no_show';
    return 'cancelled';
  }
  if (offset === 0) return i % 2 === 0 ? 'checked_in' : 'confirmed';
  const r = i % 10;
  if (r < 5) return 'scheduled';
  if (r < 9) return 'confirmed';
  return 'cancelled';
}

const CHAIN = {
  scheduled: ['scheduled'],
  confirmed: ['scheduled', 'confirmed'],
  checked_in: ['scheduled', 'confirmed', 'checked_in'],
  completed: ['scheduled', 'confirmed', 'checked_in', 'in_progress', 'completed'],
  no_show: ['scheduled', 'confirmed', 'no_show'],
  cancelled: ['scheduled', 'cancelled'],
};

// escreve direto no Firestore porque o service não aceita consultas no passado
async function createAppointment(key, doctorId, patientId, date, time, status, i) {
  const ref = db.collection('appointments').doc(`seed_appt_${key}`);
  if ((await ref.get()).exists) return 'existe';

  const startsAtDate = clinicLocalToUtc(date, time);
  const startsAt = Timestamp.fromDate(startsAtDate);
  const slotRef = db.collection('appointmentSlots').doc(`slot_${doctorId}_${startsAtDate.getTime()}`);
  const holdsSlot = !['cancelled', 'no_show'].includes(status);

  if (holdsSlot && (await slotRef.get()).exists) return 'ocupado';

  const chain = CHAIN[status];
  const history = chain.map((to, idx) => ({
    from: idx === 0 ? null : chain[idx - 1],
    to,
    byUserId: SEED_ID,
    byUserName: SEED_NAME,
    at: Timestamp.fromMillis(startsAtDate.getTime() - (chain.length - idx) * 3600 * 1000),
  }));

  const data = {
    patientId,
    doctorId,
    date,
    time,
    startsAt,
    status,
    notes: i % 4 === 0 ? 'Consulta de demonstração.' : null,
    scheduledByUserId: SEED_ID,
    scheduledByUserName: SEED_NAME,
    statusHistory: history,
    createdAt: Timestamp.fromMillis(startsAtDate.getTime() - 5 * 24 * 3600 * 1000),
    updatedAt: Timestamp.now(),
  };
  if (status === 'cancelled') {
    data.cancelledAt = Timestamp.now();
    data.cancelledByUserId = SEED_ID;
  }

  const batch = db.batch();
  batch.set(ref, data);
  if (holdsSlot) {
    batch.set(slotRef, { doctorId, startsAt, appointmentId: ref.id, createdAt: Timestamp.now() });
  }
  await batch.commit();
  return 'criada';
}

async function seedAppointments(doctorIds, patientIds, linkedIds) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const counts = { criada: 0, existe: 0, ocupado: 0 };

  // ~25 consultas por médico, de 30 dias atrás até 30 dias à frente
  for (let d = 0; d < doctorIds.length; d++) {
    for (let j = 0; j < 25; j++) {
      const offset = Math.round(j * 2.5) - 30;
      const result = await createAppointment(
        `d${d}_${j}`,
        doctorIds[d],
        patientIds[(d * 11 + j * 7) % patientIds.length],
        addDays(today, offset),
        TIMES[(d * 5 + j * 3) % TIMES.length],
        pickStatus(offset, d + j),
        j + d,
      );
      counts[result]++;
    }
  }

  // médico(s) com login: agenda cheia para a visão dele (30 consultas)
  for (const doctorId of linkedIds) {
    for (let j = 0; j < 30; j++) {
      const offset = j * 2 - 28;
      const result = await createAppointment(
        `linked_${doctorId}_${j}`,
        doctorId,
        patientIds[(j * 5 + 3) % patientIds.length],
        addDays(today, offset),
        TIMES[(j * 3 + 1) % TIMES.length],
        pickStatus(offset, j + 2),
        j,
      );
      counts[result]++;
    }
  }

  console.log(`  criadas: ${counts.criada} | já existiam: ${counts.existe} | horário ocupado: ${counts.ocupado}`);
}

async function main() {
  if (process.argv.includes('--reset')) await resetSeedData();

  console.log('Especialidades:');
  const specialtyIds = await seedSpecialties();
  console.log('Médicos:');
  const doctorIds = await seedDoctors(specialtyIds);
  console.log('Pacientes:');
  const patientIds = await seedPatients();
  console.log('Consultas:');
  const linkedIds = await findLinkedDoctorIds();
  console.log(`  médicos com login encontrados: ${linkedIds.length}`);
  await seedAppointments(doctorIds, patientIds, linkedIds);
  console.log('Seed concluído.');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Erro no seed:', error.code || '', error.message);
    process.exit(1);
  });