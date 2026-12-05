import LookupSelect from './LookupSelect';
import { STATUS_LABELS } from './appointmentUtils';
import DateInput from '../shared/DateInput';

export default function AppointmentFilters({
  value,
  onChange,
  onApply,
  onClear,
  fetchPatients,
  fetchDoctors,
  busy,
  hideLookups,
}) {
  const periodInvalid = Boolean(value.from && value.to && value.from > value.to);

  function setField(name, fieldValue) {
    onChange({ ...value, [name]: fieldValue });
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!periodInvalid) onApply();
  }

  return (
    <form className="filters" onSubmit={handleSubmit} aria-label="Filtros de consultas">
      <div className="filters-grid">
        <div className="field">
          <label htmlFor="filter-from">De</label>
              <DateInput
            id="filter-from"
            value={value.from}
            onChange={(v) => setField('from', v)}
            className={periodInvalid ? 'invalid' : ''}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-to">Até</label>
              <DateInput
            id="filter-to"
            value={value.to}
            onChange={(v) => setField('to', v)}
            className={periodInvalid ? 'invalid' : ''}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select
            id="filter-status"
            value={value.status}
            onChange={(e) => setField('status', e.target.value)}
          >
            <option value="">Todos</option>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        {!hideLookups && (
          <>
            <LookupSelect
              id="filter-doctor"
              label="Médico"
              value={value.doctorId}
              onChange={(next) => setField('doctorId', next)}
              fetchOptions={fetchDoctors}
              emptyLabel="Todos os médicos"
            />

            <LookupSelect
              id="filter-patient"
              label="Paciente"
              value={value.patientId}
              onChange={(next) => setField('patientId', next)}
              fetchOptions={fetchPatients}
              emptyLabel="Todos os pacientes"
            />
          </>
        )}
      </div>

      {periodInvalid && (
        <p className="field-error" role="alert" style={{ marginTop: 8 }}>
          A data inicial não pode ser posterior à data final.
        </p>
      )}

      <div className="filters-actions">
        <button type="submit" className="btn btn-primary" disabled={busy || periodInvalid}>
          Filtrar
        </button>
        <button type="button" className="btn btn-secondary" onClick={onClear} disabled={busy}>
          Limpar filtros
        </button>
      </div>
    </form>
  );
}