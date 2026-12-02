import { useEffect, useState } from 'react';
import { patientService } from '../../services/patientService';
import { PatientForm } from '../../components/Patient/PatientForm';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { DetailPanel } from '../../components/shared/DetailPanel';
import { getApiErrorMessage } from '../../utils/apiError';
import {
  formatCpf,
  formatDateBR,
  formatDateTimeBR,
  formatPhone,
  onlyDigits,
} from '../../utils/formatters';
import '../../components/shared/crud.css';

export default function PatientsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [searchName, setSearchName] = useState('');
  const [searchCpf, setSearchCpf] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  async function loadPatients(filters = { name: searchName, cpf: searchCpf }) {
    setLoading(true);
    setListError('');
    try {
      const result = await patientService.list({
        name: filters.name,
        cpf: onlyDigits(filters.cpf),
        limit: 50,
      });
      setItems(result.data || []);
    } catch (err) {
      setListError(getApiErrorMessage(err, 'Erro ao carregar pacientes.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPatients({ name: '', cpf: '' });
  }, []);

  async function handleCreate(payload) {
    setSubmitting(true);
    setFormError('');
    setSuccessMessage('');
    try {
      await patientService.create(payload);
      setSuccessMessage('Paciente cadastrado com sucesso!');
      await loadPatients();
      return true;
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Erro ao cadastrar paciente.'));
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleViewDetails(id) {
    setDetailLoading(true);
    setDetailError('');
    setSelectedDetail(null);
    try {
      const result = await patientService.getById(id);
      setSelectedDetail(result.data);
    } catch (err) {
      setDetailError(getApiErrorMessage(err, 'Erro ao carregar detalhes do paciente.'));
    } finally {
      setDetailLoading(false);
    }
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    loadPatients({ name: searchName, cpf: searchCpf });
  }

  function handleClearSearch() {
    setSearchName('');
    setSearchCpf('');
    loadPatients({ name: '', cpf: '' });
  }

  /*
   * ============================================================================
   * PRÓXIMA ENTREGA: UPDATE E DELETE
   * ============================================================================
   * - Estado editingPatient + preencher PatientForm com initialData
   * - handleUpdate(id, payload) chamando patientService.update(id, payload)
   * - Estado deletingItem + ConfirmDialog + handleDelete(id) chamando patientService.remove(id)
   */

  return (
    <div className="crud-page">
      <div className="crud-header">
        <h1 style={{ margin: 0 }}>Pacientes</h1>
      </div>

      <FeedbackBanner
        type="success"
        message={successMessage}
        onClose={() => setSuccessMessage('')}
      />

      <PatientForm
        onSubmit={handleCreate}
        submitting={submitting}
        error={formError}
        onClearError={() => setFormError('')}
      />

      <DetailPanel
        title="Detalhes do Paciente"
        loading={detailLoading}
        error={detailError}
        onClose={() => {
          setSelectedDetail(null);
          setDetailError('');
        }}
        fields={
          selectedDetail
            ? [
                { label: 'ID', value: selectedDetail.id },
                { label: 'Nome', value: selectedDetail.name },
                { label: 'CPF', value: formatCpf(selectedDetail.cpf) },
                { label: 'Data de Nascimento', value: formatDateBR(selectedDetail.birthDate) },
                { label: 'Telefone', value: formatPhone(selectedDetail.phone) },
                { label: 'E-mail', value: selectedDetail.email || '-' },
                { label: 'Endereço', value: selectedDetail.address },
                { label: 'Criado em', value: formatDateTimeBR(selectedDetail.createdAt) },
              ]
            : []
        }
      />

      <section className="crud-card">
        <form className="crud-search-bar" onSubmit={handleSearchSubmit}>
          <input
            type="text"
            value={searchName}
            onChange={(e) => setSearchName(e.target.value)}
            placeholder="Buscar por nome..."
            style={{ flex: 1, minWidth: 180 }}
          />
          <input
            type="text"
            value={searchCpf}
            onChange={(e) => setSearchCpf(e.target.value)}
            placeholder="Buscar por CPF..."
            style={{ width: 180 }}
          />
          <button type="submit" className="crud-btn crud-btn-primary">
            Buscar
          </button>
          {(searchName || searchCpf) && (
            <button type="button" className="crud-btn crud-btn-secondary" onClick={handleClearSearch}>
              Limpar
            </button>
          )}
        </form>

        <FeedbackBanner type="error" message={listError} />

        {loading ? (
          <p>Carregando pacientes...</p>
        ) : items.length === 0 ? (
          <div className="crud-empty">Nenhum paciente encontrado.</div>
        ) : (
          <div className="crud-table-wrapper">
            <table className="crud-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>CPF</th>
                  <th>Nascimento</th>
                  <th>Telefone</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{formatCpf(item.cpf)}</td>
                    <td>{formatDateBR(item.birthDate)}</td>
                    <td>{formatPhone(item.phone)}</td>
                    <td>
                      <button
                        type="button"
                        className="crud-btn crud-btn-secondary"
                        onClick={() => handleViewDetails(item.id)}
                      >
                        Detalhes
                      </button>
                      {/* PRÓXIMA ENTREGA: botões Editar e Excluir */}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
