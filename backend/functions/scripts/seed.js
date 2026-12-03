// Seed de desenvolvimento: cria especialidades, médicos, pacientes e consultas de demonstração.
// Todos os dados são FICTÍCIOS. Pode rodar quantas vezes quiser: o que já existe é pulado.
// Uso (dentro de backend/functions): npm run seed
require('dotenv').config();
const { db } = require('../src/config/firebase');
const { SpecialtyService } = require('../src/services/SpecialtyService');
const { DoctorService } = require('../src/services/DoctorService');
const { PatientService } = require('../src/services/PatientService');
const { AppointmentService } = require('../src/services/AppointmentService');
const { normalizeText } = require('../src/utils/specialtyName');
const { normalizeCrmText } = require('../src/utils/doctor');

const SPECIALTIES = ['Cardiologia', 'Dermatologia', 'Pediatria', 'Ortopedia', 'Clínica Geral'];

const DOCTORS = [
  { crm: 'CRM-SP 900001', name: 'Dr. Felipe Andrade', specialty: 'Cardiologia', phone: '11900000001', email: 'felipe.andrade@exemplo.com' },
  { crm: 'CRM-SP 900002', name: 'Dra. Carla Mendes', specialty: 'Dermatologia', phone: '11900000002', email: 'carla.mendes@exemplo.com' },
  { crm: 'CRM-SP 900003', name: 'Dr. Rafael Souza', specialty: 'Pediatria', phone: '11900000003', email: 'rafael.souza@exemplo.com' },
  { crm: 'CRM-SP 900004', name: 'Dra. Beatriz Lima', specialty: 'Clínica Geral', phone: '11900000004', email: 'beatriz.lima@exemplo.com' },
];

// CPFs fictícios (válidos só no cálculo dos dígitos verificadores)
const PATIENTS = [
  { name: 'Ana Paula Ribeiro', cpf: '52998224725', birthDate: '1990-04-12', phone: '11910000001', email: 'ana.ribeiro@exemplo.com', address: 'Rua Exemplo, 100 - São Paulo/SP' },
  { name: 'Bruno Costa Silva', cpf: '12345678909', birthDate: '1985-09-30', phone: '11910000002', email: 'bruno.silva@exemplo.com', address: 'Av. Fictícia, 200 - São Paulo/SP' },
  { name: 'Mariana Alves Rocha', cpf: '98765432100', birthDate: '2015-01-20', phone: '11910000003', address: 'Rua Demonstração, 300 - São Paulo/SP' },
  { name: 'João Pedro Martins', cpf: '11144477735', birthDate: '1972-11-05', phone: '11910000004', address: 'Travessa Teste, 400 - São Paulo/SP' },
];

// Datas fixas no futuro (se fossem relativas a "hoje", cada execução criaria consultas novas)
const APPOINTMENTS = [
  { doctorCrm: 'CRM-SP 900001', patientCpf: '52998224725', date: '2027-03-01', time: '09:00', notes: 'Consulta de rotina (demonstração).' },
  { doctorCrm: 'CRM-SP 900001', patientCpf: '11144477735', date: '2027-03-01', time: '10:00' },
  { doctorCrm: 'CRM-SP 900002', patientCpf: '12345678909', date: '2027-03-02', time: '14:30' },
  { doctorCrm: 'CRM-SP 900003', patientCpf: '98765432100', date: '2027-03-03', time: '08:00', notes: 'Retorno (demonstração).' },
];

const SEED_USER = { uid: 'seed-script' };

async function findOne(collection, field, value) {
  const snapshot = await db.collection(collection).where(field, '==', value).limit(1).get();
  return snapshot.empty ? null : { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
}

async function seedSpecialties() {
  const service = new SpecialtyService();
  const ids = new Map();

  for (const name of SPECIALTIES) {
    let specialty = await findOne('specialties', 'normalizedName', normalizeText(name));
    if (specialty) {
      console.log(`  = especialidade já existe: ${name}`);
    } else {
      specialty = await service.create({ name });
      console.log(`  + especialidade criada: ${name}`);
    }
    ids.set(name, specialty.id);
  }
  return ids;
}

async function seedDoctors(specialtyIds) {
  const service = new DoctorService();
  const ids = new Map();

  for (const { specialty, ...doctor } of DOCTORS) {
    let found = await findOne('doctors', 'normalizedCrm', normalizeCrmText(doctor.crm));
    if (found) {
      console.log(`  = médico já existe: ${doctor.name}`);
    } else {
      found = await service.create({ ...doctor, specialtyId: specialtyIds.get(specialty) });
      console.log(`  + médico criado: ${doctor.name}`);
    }
    ids.set(doctor.crm, found.id);
  }
  return ids;
}

async function seedPatients() {
  const service = new PatientService();
  const ids = new Map();

  for (const patient of PATIENTS) {
    let found = await findOne('patients', 'cpf', patient.cpf);
    if (found) {
      console.log(`  = paciente já existe: ${patient.name}`);
    } else {
      found = await service.create(patient);
      console.log(`  + paciente criado: ${patient.name}`);
    }
    ids.set(patient.cpf, found.id);
  }
  return ids;
}

async function seedAppointments(doctorIds, patientIds) {
  const service = new AppointmentService();

  for (const { doctorCrm, patientCpf, ...rest } of APPOINTMENTS) {
    const doctorId = doctorIds.get(doctorCrm);
    const patientId = patientIds.get(patientCpf);
    const label = `${rest.date} ${rest.time} (${doctorCrm})`;

    const existing = await db
      .collection('appointments')
      .where('doctorId', '==', doctorId)
      .where('date', '==', rest.date)
      .where('time', '==', rest.time)
      .limit(1)
      .get();

    if (!existing.empty) {
      console.log(`  = consulta já existe: ${label}`);
      continue;
    }

    try {
      await service.create({ doctorId, patientId, ...rest }, SEED_USER);
      console.log(`  + consulta criada: ${label}`);
    } catch (error) {
      if (error.code === 'APPOINTMENT_IN_THE_PAST' || error.code === 'APPOINTMENT_SLOT_TAKEN') {
        console.log(`  ! consulta pulada (${error.code}): ${label}`);
      } else {
        throw error;
      }
    }
  }
}

async function main() {
  console.log('Especialidades:');
  const specialtyIds = await seedSpecialties();
  console.log('Médicos:');
  const doctorIds = await seedDoctors(specialtyIds);
  console.log('Pacientes:');
  const patientIds = await seedPatients();
  console.log('Consultas:');
  await seedAppointments(doctorIds, patientIds);
  console.log('Seed concluído.');
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Erro no seed:', error.code || '', error.message);
    process.exit(1);
  });
