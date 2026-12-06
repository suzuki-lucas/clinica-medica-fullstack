import { useEffect, useMemo, useState } from 'react';
import CrudPage from '../../components/shared/CrudPage';
import { doctorService } from '../../services/doctorService';
import { specialtyService } from '../../services/specialtyService';
import { formatPhone, formatTimestampBr, onlyDigits } from '../../components/shared/formatters';

function validate(v) {
  const e = {};
  if (!v.crm.trim()) e.crm = 'Informe o CRM.';
  if (!v.name.trim()) e.name = 'Informe o nome.';
  if (!v.specialtyId) e.specialtyId = 'Selecione a especialidade.';
  const phone = onlyDigits(v.phone).length;
  if (phone < 10 || phone > 11) e.phone = 'Telefone com DDD (10 ou 11 dígitos).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'E-mail inválido.';
  return e;
}

function toPayload(v) {
  return {
    crm: v.crm.trim(),
    name: v.name.trim(),
    specialtyId: v.specialtyId,
    phone: v.phone,
    email: v.email.trim(),
  };
}

// o backend recusa nome e CRM ao mesmo tempo
function filterError(f) {
  return f.name.trim() && f.crm.trim() ? 'Filtre por nome ou por CRM, não pelos dois.' : '';
}

export default function Doctors() {
  const [specialties, setSpecialties] = useState([]);

  useEffect(() => {
    specialtyService
      .list({ limit: 100 })
      .then((res) => setSpecialties(res.data))
      .catch(() => setSpecialties([]));
  }, []);

  const options = useMemo(
    () => specialties.map((s) => ({ value: s.id, label: s.name })),
    [specialties],
  );

  const specialtyName = (d) =>
    d.specialty?.name ?? options.find((o) => o.value === d.specialtyId)?.label ?? '-';

  const filters = useMemo(
    () => [
      { name: 'name', label: 'Nome', placeholder: 'Buscar por nome' },
      { name: 'crm', label: 'CRM', placeholder: 'Buscar por CRM' },
      { name: 'specialtyId', label: 'Especialidade', type: 'select', placeholder: 'Todas', options },
    ],
    [options],
  );

  const form = useMemo(
    () => [
      { name: 'crm', label: 'CRM', required: true },
      { name: 'name', label: 'Nome', required: true, maxLength: 120 },
      {
        name: 'specialtyId',
        label: 'Especialidade',
        required: true,
        type: 'select',
        placeholder: 'Selecione a especialidade',
        options,
      },
      { name: 'phone', label: 'Telefone', required: true, placeholder: '(15) 99999-9999' },
      { name: 'email', label: 'E-mail', required: true, type: 'email' },
    ],
    [options],
  );

  const columns = [
    { header: 'Nome', render: (d) => d.name },
    { header: 'CRM', render: (d) => d.crm },
    { header: 'Especialidade', render: specialtyName },
    { header: 'Telefone', render: (d) => formatPhone(d.phone) },
  ];

  const details = [
    { label: 'Nome', render: (d) => d.name },
    { label: 'CRM', render: (d) => d.crm },
    { label: 'Especialidade', render: specialtyName },
    { label: 'Telefone', render: (d) => formatPhone(d.phone) },
    { label: 'E-mail', render: (d) => d.email },
    { label: 'Cadastrado em', render: (d) => formatTimestampBr(d.createdAt) },
  ];

  return (
    <CrudPage
      title="Médicos"
      newLabel="Novo médico"
      singular="médico"
      plural="médicos"
      filterFields={filters}
      filterError={filterError}
      fetchList={(f) =>
        doctorService.list({ name: f.name, crm: f.crm, specialtyId: f.specialtyId, limit: 100 })
      }
      columns={columns}
      formFields={form}
      validate={validate}
      toPayload={toPayload}
      createItem={async (payload) => (await doctorService.create(payload)).data}
      createdMessage={(d) => `Médico ${d.name} cadastrado com sucesso.`}
      detailFields={details}
      toInitialValues={(d) => ({
        crm: d.crm ?? '',
        name: d.name ?? '',
        specialtyId: d.specialtyId ?? '',
        phone: d.phone ? formatPhone(d.phone) : '',
        email: d.email ?? '',
      })}
      updateItem={async (id, payload) => (await doctorService.update(id, payload)).data}
      updatedMessage={(d) => `Médico ${d.name} atualizado com sucesso.`}
      deleteItem={(id) => doctorService.remove(id)}
      deletedMessage={(d) => `Médico ${d.name} excluído com sucesso.`}
      deleteConfirmMessage={(d) => `Tem certeza que deseja excluir o médico "${d.name}"?`}
    />
  );
}