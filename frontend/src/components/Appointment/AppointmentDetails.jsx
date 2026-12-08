import { useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import {
  DOCTOR_ALLOWED,
  STATUS_ACTIONS,
  STATUS_LABELS,
  TYPE_LABELS,
  describeError,
  formatDate,
  formatTimestamp,
  getAppointmentDuration,
  getAppointmentType,
  getEndTime,
} from './appointmentUtils';

const label = (status) => STATUS_LABELS[status] ?? status;
const EDITABLE_STATUSES = ['scheduled', 'confirmed'];

export default function AppointmentDetails({
  appointment,
  loading,
  error,
  onClose,
  onChangeStatus,
  onEdit,
}) {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const actions = (STATUS_ACTIONS[appointment.status] ?? []).filter((action) => {
    if (user.role !== 'doctor') return true;
    return DOCTOR_ALLOWED.includes(action.to) && appointment.doctor.id === user.doctorId;
  });

  const canEdit =
    Boolean(onEdit) &&
    user.role !== 'doctor' &&
    EDITABLE_STATUSES.includes(appointment.status);

  async function handleAction(action) {
    if (action.danger && !window.confirm(`${action.label}? Essa ação não pode ser desfeita.`)) {
      return;
    }
    setBusy(true);
    setActionError('');
    try {
      await onChangeStatus(appointment.id, action.to);
    } catch (err) {
      setActionError(describeError(err, 'Não foi possível alterar o status.').message);
    } finally {
      setBusy(false);
    }
  }

  const history = appointment.statusHistory ?? [];
  const type = getAppointmentType(appointment);
  const duration = getAppointmentDuration(appointment);
  const endTime = getEndTime(appointment.time, duration);

  return (
    <div>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}
      {loading && <p className="field-hint">Atualizando dados...</p>}

      <dl className="details-list">
        <dt>Status</dt>
        <dd>
          <span className={`badge badge-${appointment.status}`}>{label(appointment.status)}</span>
        </dd>

        <dt>Tipo</dt>
        <dd>
          <span className={`badge badge-type-${type}`}>
            {TYPE_LABELS[type]} ({duration} min)
          </span>
        </dd>

        <dt>Data</dt>
        <dd>{formatDate(appointment.date)}</dd>

        <dt>Horário</dt>
        <dd>
          {appointment.time} – {endTime}
        </dd>

        <dt>Paciente</dt>
        <dd>{appointment.patient.name}</dd>

        <dt>Médico</dt>
        <dd>
          {appointment.doctor.name} (CRM {appointment.doctor.crm})
        </dd>

        <dt>Especialidade</dt>
        <dd>{appointment.doctor.specialty.name}</dd>

        <dt>Observações</dt>
        <dd className="details-notes">{appointment.notes || 'Sem observações.'}</dd>

        <dt>Agendada por</dt>
        <dd>
          {appointment.scheduledByUserName || 'Não registrado'} em{' '}
          {formatTimestamp(appointment.createdAt)}
        </dd>

        {appointment.status === 'cancelled' && (
          <>
            <dt>Cancelada em</dt>
            <dd>{formatTimestamp(appointment.cancelledAt)}</dd>
          </>
        )}
      </dl>

      {(actions.length > 0 || canEdit) && (
        <div className="status-actions">
          {actions.map((action) => (
            <button
              key={action.to}
              type="button"
              className={`btn btn-small ${action.danger ? 'btn-danger' : 'btn-primary'}`}
              disabled={busy || loading}
              onClick={() => handleAction(action)}
            >
              {action.label}
            </button>
          ))}
          {canEdit && (
            <button
              type="button"
              className="btn btn-small btn-secondary"
              disabled={busy || loading}
              onClick={() => onEdit(appointment)}
            >
              Editar consulta
            </button>
          )}
        </div>
      )}

      <h4 className="details-title">Histórico</h4>
      {history.length === 0 ? (
        <p className="field-hint">Sem histórico registrado.</p>
      ) : (
        <ul className="history">
          {history.map((entry, index) => (
            <li key={index}>
              {entry.from
                ? `${label(entry.from)} → ${label(entry.to)}`
                : `Criada como ${label(entry.to)}`}
              <small>
                {entry.byUserName || 'Usuário não identificado'} em {formatTimestamp(entry.at)}
              </small>
            </li>
          ))}
        </ul>
      )}

      <div className="form-actions" style={{ marginTop: 20 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}
