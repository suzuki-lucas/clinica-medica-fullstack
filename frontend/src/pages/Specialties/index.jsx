import CrudPage from '../../components/shared/CrudPage';
import { specialtyService } from '../../services/specialtyService';
import { formatTimestampBr } from '../../components/shared/formatters';

const FILTERS = [{ name: 'name', label: 'Nome', placeholder: 'Buscar por nome' }];

const FORM = [{ name: 'name', label: 'Nome da especialidade', required: true, maxLength: 80 }];

const COLUMNS = [
  { header: 'Nome', render: (s) => s.name },
  { header: 'Cadastrada em', render: (s) => formatTimestampBr(s.createdAt) },
];

const DETAILS = [
  { label: 'Nome', render: (s) => s.name },
  { label: 'Cadastrada em', render: (s) => formatTimestampBr(s.createdAt) },
  { label: 'Atualizada em', render: (s) => formatTimestampBr(s.updatedAt) },
];

function validate(v) {
  return v.name.trim() ? {} : { name: 'Informe o nome da especialidade.' };
}

export default function Specialties() {
  return (
    <CrudPage
      title="Especialidades"
      newLabel="Nova especialidade"
      singular="especialidade"
      plural="especialidades"
      filterFields={FILTERS}
      fetchList={(f) => specialtyService.list({ name: f.name, limit: 100 })}
      columns={COLUMNS}
      formFields={FORM}
      validate={validate}
      toPayload={(v) => ({ name: v.name.trim() })}
      createItem={async (payload) => (await specialtyService.create(payload)).data}
      createdMessage={(s) => `Especialidade ${s.name} cadastrada com sucesso.`}
      detailFields={DETAILS}
      updateItem={async (id, payload) => (await specialtyService.update(id, payload)).data}
      updatedMessage={(s) => `Especialidade ${s.name} atualizada com sucesso.`}
      deleteItem={(id) => specialtyService.remove(id)}
      deletedMessage={(s) => `Especialidade ${s.name} excluída com sucesso.`}
      deleteConfirmMessage={(s) => `Tem certeza que deseja excluir a especialidade "${s.name}"?`}
    />
  );
}