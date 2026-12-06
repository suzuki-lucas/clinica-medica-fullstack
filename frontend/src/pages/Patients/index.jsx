import CrudPage from '../../components/shared/CrudPage';
import { patientService } from '../../services/patientService';
import {
  formatCpf,
  formatPhone,
  formatDateBr,
  formatTimestampBr,
  onlyDigits,
  todayInClinic,
} from '../../components/shared/formatters';

const FILTERS = [
  { name: 'name', label: 'Nome', placeholder: 'Buscar por nome' },
  { name: 'cpf', label: 'CPF', placeholder: '000.000.000-00' },
];

const FORM = [
  { name: 'name', label: 'Nome', required: true, maxLength: 120 },
  { name: 'cpf', label: 'CPF', required: true, placeholder: '000.000.000-00' },
  { name: 'birthDate', label: 'Data de nascimento', required: true, type: 'date' },
  { name: 'phone', label: 'Telefone', required: true, placeholder: '(15) 99999-9999' },
  { name: 'email', label: 'E-mail', type: 'email' },
  { name: 'address', label: 'Endereço', required: true, maxLength: 255 },
];

const COLUMNS = [
  { header: 'Nome', render: (p) => p.name },
  { header: 'CPF', render: (p) => formatCpf(p.cpf) },
  { header: 'Nascimento', render: (p) => formatDateBr(p.birthDate) },
  { header: 'Telefone', render: (p) => formatPhone(p.phone) },
];

const DETAILS = [
  { label: 'Nome', render: (p) => p.name },
  { label: 'CPF', render: (p) => formatCpf(p.cpf) },
  { label: 'Nascimento', render: (p) => formatDateBr(p.birthDate) },
  { label: 'Telefone', render: (p) => formatPhone(p.phone) },
  { label: 'E-mail', render: (p) => p.email || 'Não informado' },
  { label: 'Endereço', render: (p) => p.address },
  { label: 'Cadastrado em', render: (p) => formatTimestampBr(p.createdAt) },
];

function validate(v) {
  const e = {};
  if (!v.name.trim()) e.name = 'Informe o nome.';
  if (onlyDigits(v.cpf).length !== 11) e.cpf = 'O CPF deve ter 11 dígitos.';
  if (!v.birthDate) e.birthDate = 'Informe a data de nascimento.';
  else if (v.birthDate > todayInClinic()) e.birthDate = 'A data não pode ser futura.';
  const phone = onlyDigits(v.phone).length;
  if (phone < 10 || phone > 11) e.phone = 'Telefone com DDD (10 ou 11 dígitos).';
  if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
    e.email = 'E-mail inválido.';
  }
  if (!v.address.trim()) e.address = 'Informe o endereço.';
  return e;
}

function toPayload(v) {
  const payload = {
    name: v.name.trim(),
    cpf: v.cpf,
    birthDate: v.birthDate,
    phone: v.phone,
    address: v.address.trim(),
  };
  if (v.email.trim()) payload.email = v.email.trim();
  return payload;
}

export default function Patients() {
  return (
    <CrudPage
      title="Pacientes"
      newLabel="Novo paciente"
      singular="paciente"
      plural="pacientes"
      filterFields={FILTERS}
      fetchList={(f) => patientService.list({ name: f.name, cpf: f.cpf, limit: 100 })}
      columns={COLUMNS}
      formFields={FORM}
      validate={validate}
      toPayload={toPayload}
      createItem={async (payload) => (await patientService.create(payload)).data}
      createdMessage={(p) => `Paciente ${p.name} cadastrado com sucesso.`}
      detailFields={DETAILS}
      toInitialValues={(p) => ({
        name: p.name ?? '',
        cpf: p.cpf ? formatCpf(p.cpf) : '',
        birthDate: p.birthDate ?? '',
        phone: p.phone ? formatPhone(p.phone) : '',
        email: p.email ?? '',
        address: p.address ?? '',
      })}
      updateItem={async (id, payload) =>
        (await patientService.update(id, { ...payload, email: payload.email ?? null })).data
      }
      updatedMessage={(p) => `Paciente ${p.name} atualizado com sucesso.`}
      deleteItem={(id) => patientService.remove(id)}
      deletedMessage={(p) => `Paciente ${p.name} excluído com sucesso.`}
      deleteConfirmMessage={(p) => `Tem certeza que deseja excluir o paciente "${p.name}"?`}
    />
  );
}