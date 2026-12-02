import { useEffect, useState } from 'react';
import { specialtyService } from '../../services/specialtyService';
import { SpecialtyForm } from '../../components/Specialty/SpecialtyForm';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { DetailPanel } from '../../components/shared/DetailPanel';
import { getApiErrorMessage } from '../../utils/apiError';
import { formatDateTimeBR } from '../../utils/formatters';
import '../../components/shared/crud.css';

export default function SpecialtiesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [searchName, setSearchName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [selectedDetail, setSelectedDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  async function loadSpecialties(nameFilter = '') {
    setLoading(true);
    setListError('');
    try {
      const result = await specialtyService.list({ name: nameFilter, limit: 50 });
      setItems(result.data || []);
    } catch (err) {
      setListError(getApiErrorMessage(err, 'Erro ao carregar especialidades.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSpecialties();
  }, []);

  async function handleCreate(payload) {
    setSubmitting(true);
    setFormError('');
    setSuccessMessage('');
    try {
      await specialtyService.create(payload);
      setSuccessMessage('Especialidade cadastrada com sucesso!');
      await loadSpecialties(searchName);
      return true;
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Erro ao cadastrar especialidade.'));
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
      const result = await specialtyService.getById(id);
      setSelectedDetail(result.data);
    } catch (err) {
      setDetailError(getApiErrorMessage(err, 'Erro ao carregar detalhes da especialidade.'));
    } finally {
      setDetailLoading(false);
    }
  }

  function handleSearchSubmit(event) {
    event.preventDefault();
    loadSpecialties(searchName);
  }

  function handleClearSearch() {
    setSearchName('');
    loadSpecialties('');
  }

  /*
   * ============================================================================
   * PRÓXIMA ENTREGA: UPDATE E DELETE
   * ============================================================================
   * - Estado editingSpecialty + passar initialData para SpecialtyForm
   * - handleUpdate(id, payload) chamando specialtyService.update(id, payload)
   * - Estado deletingItem + ConfirmDialog + handleDelete(id) chamando specialtyService.remove(id)
   */

  return (
    <div className="crud-page">
      <div className="crud-header">
        <h1 style={{ margin: 0 }}>Especialidades</h1>
      </div>

      <FeedbackBanner
        type="success"
        message={successMessage}
        onClose={() => setSuccessMessage('')}
      />

      <SpecialtyForm
        onSubmit={handleCreate}
        submitting={submitting}
        error={formError}
        onClearError={() => setFormError('')}
      />

      <DetailPanel
        title="Detalhes da Especialidade"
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
                { label: 'Criado em', value: formatDateTimeBR(selectedDetail.createdAt) },
                { label: 'Atualizado em', value: formatDateTimeBR(selectedDetail.updatedAt) },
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
            placeholder="Buscar por início do nome..."
            style={{ flex: 1, minWidth: 200 }}
          />
          <button type="submit" className="crud-btn crud-btn-primary">
            Buscar
          </button>
          {searchName && (
            <button type="button" className="crud-btn crud-btn-secondary" onClick={handleClearSearch}>
              Limpar
            </button>
          )}
        </form>

        <FeedbackBanner type="error" message={listError} />

        {loading ? (
          <p>Carregando especialidades...</p>
        ) : items.length === 0 ? (
          <div className="crud-empty">Nenhuma especialidade encontrada.</div>
        ) : (
          <div className="crud-table-wrapper">
            <table className="crud-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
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
