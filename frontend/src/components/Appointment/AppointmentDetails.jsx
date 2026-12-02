import { STATUS_LABELS, formatDate, formatTimestamp } from './appointmentUtils';

export default function AppointmentDetails({ appointment, loading, error, onClose }) {
  return (
    <div>
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}
      {loading && <p className="field-hint">Atualizando dados...</p>}

      <dl className="details-list">
        <dt>Status</dt>
        <dd>
          <span className={`badge badge-${appointment.status}`}>
            {STATUS_LABELS[appointment.status] ?? appointment.status}
          </span>
        </dd>

        <dt>Data</dt>
        <dd>{formatDate(appointment.date)}</dd>

        <dt>Hora</dt>
        <dd>{appointment.time}</dd>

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

        <dt>Agendada em</dt>
        <dd>{formatTimestamp(appointment.createdAt)}</dd>

        {appointment.status === 'cancelled' && (
          <>
            <dt>Cancelada em</dt>
            <dd>{formatTimestamp(appointment.cancelledAt)}</dd>
          </>
        )}
      </dl>

      <div className="form-actions" style={{ marginTop: 20 }}>
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
}