import {
  STATUS_LABELS,
  TYPE_LABELS,
  INACTIVE_STATUSES,
  formatDate,
  getAppointmentType,
  getAppointmentDuration,
  getEndTime,
} from './appointmentUtils';

// Consultas canceladas continuam na lista (só ficam com aparência esmaecida)
export default function AppointmentTable({ appointments, onView }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Data</th>
            <th>Horário</th>
            <th>Tipo</th>
            <th>Paciente</th>
            <th>Médico</th>
            <th>Especialidade</th>
            <th>Status</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((appointment) => {
            const type = getAppointmentType(appointment);
            const duration = getAppointmentDuration(appointment);
            const endTime = getEndTime(appointment.time, duration);

            return (
              <tr
                key={appointment.id}
                className={INACTIVE_STATUSES.includes(appointment.status) ? 'row-cancelled' : ''}
              >
                <td>{formatDate(appointment.date)}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {appointment.time} – {endTime}
                </td>
                <td>
                  <span className={`badge badge-type-${type}`}>
                    {TYPE_LABELS[type]}
                  </span>
                </td>
                <td>{appointment.patient.name}</td>
                <td>{appointment.doctor.name}</td>
                <td>{appointment.doctor.specialty.name}</td>
                <td>
                  <span className={`badge badge-${appointment.status}`}>
                    {STATUS_LABELS[appointment.status] ?? appointment.status}
                  </span>
                </td>
                <td>
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    onClick={() => onView(appointment)}
                  >
                    Ver detalhes
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
