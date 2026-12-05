import { STATUS_LABELS, INACTIVE_STATUSES, formatDate } from './appointmentUtils';

// Consultas canceladas continuam na lista (só ficam com aparência esmaecida)
export default function AppointmentTable({ appointments, onView }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>Data</th>
            <th>Hora</th>
            <th>Paciente</th>
            <th>Médico</th>
            <th>Especialidade</th>
            <th>Status</th>
            <th>Ações</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((appointment) => (
            <tr
              key={appointment.id}
              className={INACTIVE_STATUSES.includes(appointment.status) ? 'row-cancelled' : ''}
            >
              <td>{formatDate(appointment.date)}</td>
              <td>{appointment.time}</td>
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
          ))}
        </tbody>
      </table>
    </div>
  );
}