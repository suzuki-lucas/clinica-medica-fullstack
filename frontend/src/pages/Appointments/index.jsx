import { useCallback, useEffect, useRef, useState } from 'react';
import {
  changeAppointmentStatus,
  createAppointment,
  getAppointment,
  listAppointments,
  listDoctors,
  listPatients,
  updateAppointment,
} from '../../services/appointmentService';
import {
  STATUS_LABELS,
  describeError,
  formatDate,
  nowInClinic,
  toDoctorOption,
  toPatientOption,
} from '../../components/Appointment/appointmentUtils';
import AppointmentFilters from '../../components/Appointment/AppointmentFilters';
import AppointmentTable from '../../components/Appointment/AppointmentTable';
import AppointmentForm from '../../components/Appointment/AppointmentForm';
import AppointmentDetails from '../../components/Appointment/AppointmentDetails';
import Modal from '../../components/Appointment/Modal';
import '../../components/Appointment/Appointment.css';
import { useAuth } from '../../hooks/useAuth';

const LIST_LIMIT = 100;

// funções fora do componente: ficam estáveis entre renderizações
const fetchPatientOptions = async (search) => (await listPatients(search)).map(toPatientOption);
const fetchDoctorOptions = async (search) => (await listDoctors(search)).map(toDoctorOption);

function initialFilters() {
  // por padrão mostra as consultas de hoje em diante
  return { from: nowInClinic().date, to: '', status: '', doctorId: '', patientId: '' };
}

export default function Appointments() {
  const { user } = useAuth();
  const isDoctor = user.role === 'doctor';
  const [draft, setDraft] = useState(initialFilters);
  const [applied, setApplied] = useState(draft);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState(null); // { data, loading, error }
  const [editing, setEditing] = useState(null);

  // evita que uma resposta antiga sobrescreva uma mais nova
  const requestId = useRef(0);

  const load = useCallback(async (filters) => {
    const current = ++requestId.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await listAppointments({ ...filters, limit: LIST_LIMIT });
      if (current === requestId.current) setItems(result.items);
    } catch (err) {
      if (current === requestId.current) {
        setItems([]);
        setLoadError(describeError(err, 'Não foi possível carregar as consultas.').message);
      }
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, []);

  // applied é sempre um objeto novo ao filtrar, então "Filtrar" também recarrega a lista
  useEffect(() => {
    load(applied);
  }, [applied, load]);

  function handleApply() {
    setSuccess('');
    setApplied({ ...draft });
  }

  function handleClear() {
    const fresh = initialFilters();
    setSuccess('');
    setDraft(fresh);
    setApplied(fresh);
  }

  async function handleCreate(payload) {
    const created = await createAppointment(payload); // se falhar, o form trata o erro
    setFormOpen(false);
    setSuccess(
      `Consulta agendada para ${formatDate(created.date)} às ${created.time} ` +
        `com ${created.doctor.name} (paciente: ${created.patient.name}).`,
    );
    load(applied);
  }

  async function openDetails(item) {
    setDetail({ data: item, loading: true, error: '' });
    try {
      const fresh = await getAppointment(item.id);
      setDetail((current) =>
        current && current.data.id === item.id ? { data: fresh, loading: false, error: '' } : current,
      );
    } catch (err) {
      const info = describeError(err, 'Não foi possível atualizar os detalhes.');
      setDetail((current) =>
        current && current.data.id === item.id
          ? { ...current, loading: false, error: info.message }
          : current,
      );
      if (info.code === 'APPOINTMENT_NOT_FOUND') load(applied);
    }
  }

  async function handleStatusChange(id, status) {
    const updated = await changeAppointmentStatus(id, status);
    setDetail((current) => (current && current.data.id === id ? { ...current, data: updated } : current));
    setSuccess(`Status atualizado para "${STATUS_LABELS[status]}".`);
    load(applied);
  }

  const closeForm = useCallback(() => setFormOpen(false), []);
  const closeDetail = useCallback(() => setDetail(null), []);

  function startEdit(appointment) {
    setDetail(null);
    setSuccess('');
    setEditing(appointment);
  }

  async function handleUpdate(payload) {
    const updated = await updateAppointment(editing.id, payload);
    setEditing(null);
    setSuccess(
      `Consulta atualizada para ${formatDate(updated.date)} às ${updated.time} ` +
      `com ${updated.doctor.name} (paciente: ${updated.patient.name}).`,
    );
    load(applied);
  }

  const closeEdit = useCallback(() => setEditing(null), []);

  return (
    <div className="appointments-page">
        <div className="page-header">
        <h2>{isDoctor ? 'Minhas consultas' : 'Consultas'}</h2>
        {!isDoctor && (
          <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
            Nova consulta
          </button>
        )}
      </div>

      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}

      <AppointmentFilters
        value={draft}
        onChange={setDraft}
        onApply={handleApply}
        onClear={handleClear}
        fetchPatients={fetchPatientOptions}
        fetchDoctors={fetchDoctorOptions}
        busy={loading}
        hideLookups={isDoctor}
      />

      {loading && <div className="loading-state">Carregando consultas...</div>}

      {!loading && loadError && (
        <div className="alert alert-error" role="alert">
          {loadError}{' '}
          <button type="button" className="link-button" onClick={() => load(applied)}>
            Tentar de novo
          </button>
        </div>
      )}

      {!loading && !loadError && items.length === 0 && (
        <div className="empty-state">
          <p>Nenhuma consulta encontrada para os filtros selecionados.</p>
          {!isDoctor && (
            <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
              Agendar consulta
            </button>
          )}
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <>
          <p className="list-info">
            {items.length} {items.length === 1 ? 'consulta' : 'consultas'}
            {items.length === LIST_LIMIT && ` (mostrando as primeiras ${LIST_LIMIT}; use os filtros para refinar)`}
          </p>
          <AppointmentTable appointments={items} onView={openDetails} />
        </>
      )}

      {formOpen && (
        <Modal title="Nova consulta" onClose={closeForm}>
          <AppointmentForm
            onSubmit={handleCreate}
            onCancel={closeForm}
            fetchPatients={fetchPatientOptions}
            fetchDoctors={fetchDoctorOptions}
          />
        </Modal>
      )}

      {detail && (
        <Modal title="Detalhes da consulta" onClose={closeDetail}>
          <AppointmentDetails
            appointment={detail.data}
            loading={detail.loading}
            error={detail.error}
            onClose={closeDetail}
            onChangeStatus={handleStatusChange}
            onEdit={startEdit}
          />
        </Modal>
      )}

      {editing && (
        <Modal title="Editar consulta" onClose={closeEdit}>
          <AppointmentForm
            key={editing.id}
            initialValues={{
              patientId: editing.patient.id,
              doctorId: editing.doctor.id,
              date: editing.date,
              time: editing.time,
              notes: editing.notes ?? '',
            }}
            submitLabel="Salvar alterações"
            submittingLabel="Salvando..."
            onSubmit={handleUpdate}
            onCancel={closeEdit}
            fetchPatients={fetchPatientOptions}
            fetchDoctors={fetchDoctorOptions}
          />
        </Modal>
      )}
    </div>
  );
}