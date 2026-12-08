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
  addDaysToDate,
  describeError,
  formatDate,
  getAppointmentType,
  getWorkWeekMonday,
  nowInClinic,
  toDoctorOption,
  toPatientOption,
} from '../../components/Appointment/appointmentUtils';
import AppointmentFilters from '../../components/Appointment/AppointmentFilters';
import AppointmentTable from '../../components/Appointment/AppointmentTable';
import AppointmentWeeklyBoard from '../../components/Appointment/AppointmentWeeklyBoard';
import AppointmentForm from '../../components/Appointment/AppointmentForm';
import AppointmentDetails from '../../components/Appointment/AppointmentDetails';
import Modal from '../../components/Appointment/Modal';
import '../../components/Appointment/Appointment.css';
import { useAuth } from '../../hooks/useAuth';

const LIST_LIMIT = 100;

const fetchPatientOptions = async (search) => (await listPatients(search)).map(toPatientOption);
const fetchDoctorOptions = async (search) => (await listDoctors(search)).map(toDoctorOption);

function initialFilters() {
  return {
    from: nowInClinic().date,
    to: '',
    status: '',
    type: '',
    doctorId: '',
    patientId: '',
  };
}

export default function Appointments() {
  const { user } = useAuth();
  const isDoctor = user.role === 'doctor';

  const [viewMode, setViewMode] = useState('list'); // 'list' | 'week'
  const [weekStart, setWeekStart] = useState(() => getWorkWeekMonday(nowInClinic().date));

  const [draft, setDraft] = useState(initialFilters);
  const [applied, setApplied] = useState(draft);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [createPrefill, setCreatePrefill] = useState(null);
  const [detail, setDetail] = useState(null);
  const [editing, setEditing] = useState(null);

  const requestId = useRef(0);

  const load = useCallback(async (filters, mode, currentWeekStart) => {
    const current = ++requestId.current;
    setLoading(true);
    setLoadError('');

    const query =
      mode === 'week'
        ? {
          from: currentWeekStart,
          to: addDaysToDate(currentWeekStart, 4), // segunda a sexta
          status: filters.status,
          type: filters.type,
          doctorId: filters.doctorId,
          patientId: filters.patientId,
          limit: LIST_LIMIT,
        }
        : { ...filters, limit: LIST_LIMIT };

    try {
      const result = await listAppointments(query);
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

  useEffect(() => {
    load(applied, viewMode, weekStart);
  }, [applied, viewMode, weekStart, load]);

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

  function openNewForm(prefill = null) {
    setCreatePrefill(prefill);
    setFormOpen(true);
  }

  function handleQuickCreate(date, time) {
    openNewForm({
      date,
      time,
      doctorId: applied.doctorId || draft.doctorId || '',
    });
  }

  async function handleCreate(payload) {
    const created = await createAppointment(payload);
    setFormOpen(false);
    setCreatePrefill(null);
    setSuccess(
      `Agendamento criado para ${formatDate(created.date)} às ${created.time} ` +
      `com ${created.doctor.name} (paciente: ${created.patient.name}).`,
    );
    load(applied, viewMode, weekStart);
  }

  async function openDetails(item) {
    setDetail({ data: item, loading: true, error: '' });
    try {
      const fresh = await getAppointment(item.id);
      setDetail((current) =>
        current && current.data.id === item.id
          ? { data: fresh, loading: false, error: '' }
          : current,
      );
    } catch (err) {
      const info = describeError(err, 'Não foi possível atualizar os detalhes.');
      setDetail((current) =>
        current && current.data.id === item.id
          ? { ...current, loading: false, error: info.message }
          : current,
      );
      if (info.code === 'APPOINTMENT_NOT_FOUND') load(applied, viewMode, weekStart);
    }
  }

  async function handleStatusChange(id, status) {
    const updated = await changeAppointmentStatus(id, status);
    setDetail((current) => (current && current.data.id === id ? { ...current, data: updated } : current));
    setSuccess(`Status atualizado para "${STATUS_LABELS[status]}".`);
    load(applied, viewMode, weekStart);
  }

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setCreatePrefill(null);
  }, []);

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
    load(applied, viewMode, weekStart);
  }

  const closeEdit = useCallback(() => setEditing(null), []);

  return (
    <div className="appointments-page">
      <div className="page-header">
        <h2>{isDoctor ? 'Minhas consultas' : 'Consultas'}</h2>

        <div className="page-header-actions">
          <div className="view-toggle" role="tablist" aria-label="Modo de visualização">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`view-toggle-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              Lista
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'week'}
              className={`view-toggle-btn ${viewMode === 'week' ? 'active' : ''}`}
              onClick={() => setViewMode('week')}
            >
              Agenda semanal
            </button>
          </div>

          {!isDoctor && (
            <button type="button" className="btn btn-primary" onClick={() => openNewForm()}>
              Nova consulta
            </button>
          )}
        </div>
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
        hideDateRange={viewMode === 'week'}
      />

      {loadError && (
        <div className="alert alert-error" role="alert">
          {loadError}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => load(applied, viewMode, weekStart)}
          >
            Tentar novamente
          </button>
        </div>
      )}

      {viewMode === 'week' ? (
        <AppointmentWeeklyBoard
          weekStart={weekStart}
          appointments={items}
          loading={loading}
          canCreate={!isDoctor}
          onPrevWeek={() => setWeekStart((w) => addDaysToDate(w, -7))}
          onThisWeek={() => setWeekStart(getWorkWeekMonday(nowInClinic().date))}
          onNextWeek={() => setWeekStart((w) => addDaysToDate(w, 7))}
          onSelectAppointment={openDetails}
          onQuickCreate={handleQuickCreate}
        />
      ) : loading ? (
        <div className="loading-state">Carregando consultas...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <p>Nenhuma consulta encontrada para os filtros selecionados.</p>
          {!isDoctor && (
            <button type="button" className="btn btn-primary" onClick={() => openNewForm()}>
              Agendar nova consulta
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="list-info">
            {items.length === 1 ? '1 consulta encontrada' : `${items.length} consultas encontradas`}
            {items.length >= LIST_LIMIT ? ' (mostrando até 100 resultados)' : ''}
          </p>
          <AppointmentTable appointments={items} onView={openDetails} />
        </>
      )}

      {formOpen && (
        <Modal title="Nova consulta" onClose={closeForm}>
          <AppointmentForm
            key={createPrefill ? `${createPrefill.date}_${createPrefill.time}` : 'new'}
            mode="create"
            initialValues={createPrefill}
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
            mode="edit"
            initialValues={{
              patientId: editing.patient.id,
              patientLabel: toPatientOption(editing.patient).label,
              doctorId: editing.doctor.id,
              doctorLabel: toDoctorOption(editing.doctor).label,
              type: getAppointmentType(editing),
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
