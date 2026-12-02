import { useEffect, useState } from 'react';
import { doctorService } from '../../services/doctorService';
import { specialtyService } from '../../services/specialtyService';
import { DoctorForm } from '../../components/Doctor/DoctorForm';
import { FeedbackBanner } from '../../components/shared/FeedbackBanner';
import { DetailPanel } from '../../components/shared/DetailPanel';
import { getApiErrorMessage } from '../../utils/apiError';
import { formatDateTimeBR, formatPhone } from '../../utils/formatters';
import '../../components/shared/crud.css';

export default function DoctorsPage() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState('');

    const [specialties, setSpecialties] = useState([]);
    const [loadingSpecialties, setLoadingSpecialties] = useState(true);

    const [searchBy, setSearchBy] = useState('name'); // 'name' ou 'crm' (evita combinar ambos)
    const [searchText, setSearchText] = useState('');
    const [filterSpecialtyId, setFilterSpecialtyId] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const [selectedDetail, setSelectedDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState('');

    async function loadSpecialties() {
        setLoadingSpecialties(true);
        try {
            const result = await specialtyService.list({ limit: 100 });
            setSpecialties(result.data || []);
        } catch (err) {
            setListError(getApiErrorMessage(err, 'Erro ao carregar especialidades.'));
        } finally {
            setLoadingSpecialties(false);
        }
    }

    async function loadDoctors(
        filters = { searchBy, searchText, specialtyId: filterSpecialtyId }
    ) {
        setLoading(true);
        setListError('');
        try {
            const params = {
                limit: 50,
                specialtyId: filters.specialtyId,
            };
            if (filters.searchText.trim()) {
                if (filters.searchBy === 'crm') {
                    params.crm = filters.searchText.trim();
                } else {
                    params.name = filters.searchText.trim();
                }
            }

            const result = await doctorService.list(params);
            setItems(result.data || []);
        } catch (err) {
            setListError(getApiErrorMessage(err, 'Erro ao carregar médicos.'));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadSpecialties();
        loadDoctors({ searchBy: 'name', searchText: '', specialtyId: '' });
    }, []);

    async function handleCreate(payload) {
        setSubmitting(true);
        setFormError('');
        setSuccessMessage('');
        try {
            await doctorService.create(payload);
            setSuccessMessage('Médico cadastrado com sucesso!');
            await loadDoctors();
            return true;
        } catch (err) {
            setFormError(getApiErrorMessage(err, 'Erro ao cadastrar médico.'));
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
            const result = await doctorService.getById(id);
            setSelectedDetail(result.data);
        } catch (err) {
            setDetailError(getApiErrorMessage(err, 'Erro ao carregar detalhes do médico.'));
        } finally {
            setDetailLoading(false);
        }
    }

    function handleSearchSubmit(event) {
        event.preventDefault();
        loadDoctors({ searchBy, searchText, specialtyId: filterSpecialtyId });
    }

    function handleClearSearch() {
        setSearchText('');
        setFilterSpecialtyId('');
        loadDoctors({ searchBy: 'name', searchText: '', specialtyId: '' });
    }

    /*
     * ============================================================================
     * PRÓXIMA ENTREGA: UPDATE, VÍNCULO DE USUÁRIO E DELETE
     * ============================================================================
     * - Estado editingDoctor + preencher DoctorForm com initialData
     * - handleUpdate(id, payload) chamando doctorService.update(id, payload)
     * - handleUpdateUserLink(id, userId) chamando doctorService.updateUserLink(id, userId)
     * - Estado deletingItem + ConfirmDialog + handleDelete(id) chamando doctorService.remove(id)
     */

    return (
        <div className="crud-page">
            <div className="crud-header">
                <h1 style={{ margin: 0 }}>Médicos</h1>
            </div>

            <FeedbackBanner
                type="success"
                message={successMessage}
                onClose={() => setSuccessMessage('')}
            />

            <DoctorForm
                specialties={specialties}
                loadingSpecialties={loadingSpecialties}
                onSubmit={handleCreate}
                submitting={submitting}
                error={formError}
                onClearError={() => setFormError('')}
            />

            <DetailPanel
                title="Detalhes do Médico"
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
                            { label: 'CRM', value: selectedDetail.crm },
                            { label: 'Nome', value: selectedDetail.name },
                            {
                                label: 'Especialidade',
                                value: selectedDetail.specialty?.name || selectedDetail.specialtyId,
                            },
                            { label: 'Telefone', value: formatPhone(selectedDetail.phone) },
                            { label: 'E-mail', value: selectedDetail.email },
                            { label: 'Usuário vinculado', value: selectedDetail.userId || 'Nenhum' },
                            { label: 'Criado em', value: formatDateTimeBR(selectedDetail.createdAt) },
                        ]
                        : []
                }
            />

            <section className="crud-card">
                <form className="crud-search-bar" onSubmit={handleSearchSubmit}>
                    <select value={searchBy} onChange={(e) => setSearchBy(e.target.value)}>
                        <option value="name">Nome</option>
                        <option value="crm">CRM</option>
                    </select>

                    <input
                        type="text"
                        value={searchText}
                        onChange={(e) => setSearchText(e.target.value)}
                        placeholder={searchBy === 'crm' ? 'Buscar por CRM...' : 'Buscar por nome...'}
                        style={{ flex: 1, minWidth: 160 }}
                    />

                    <select
                        value={filterSpecialtyId}
                        onChange={(e) => setFilterSpecialtyId(e.target.value)}
                    >
                        <option value="">Todas as especialidades</option>
                        {specialties.map((spec) => (
                            <option key={spec.id} value={spec.id}>
                                {spec.name}
                            </option>
                        ))}
                    </select>

                    <button type="submit" className="crud-btn crud-btn-primary">
                        Buscar
                    </button>

                    {(searchText || filterSpecialtyId) && (
                        <button type="button" className="crud-btn crud-btn-secondary" onClick={handleClearSearch}>
                            Limpar
                        </button>
                    )}
                </form>

                <FeedbackBanner type="error" message={listError} />

                {loading ? (
                    <p>Carregando médicos...</p>
                ) : items.length === 0 ? (
                    <div className="crud-empty">Nenhum médico encontrado.</div>
                ) : (
                    <div className="crud-table-wrapper">
                        <table className="crud-table">
                            <thead>
                                <tr>
                                    <th>CRM</th>
                                    <th>Nome</th>
                                    <th>Especialidade</th>
                                    <th>Telefone</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item) => (
                                    <tr key={item.id}>
                                        <td>{item.crm}</td>
                                        <td>{item.name}</td>
                                        <td>{item.specialty?.name || '-'}</td>
                                        <td>{formatPhone(item.phone)}</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="crud-btn crud-btn-secondary"
                                                onClick={() => handleViewDetails(item.id)}
                                            >
                                                Detalhes
                                            </button>
                                            {/* PRÓXIMA ENTREGA: botões Editar, Vínculo e Excluir */}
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
