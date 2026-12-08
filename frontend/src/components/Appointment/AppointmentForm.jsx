import { useState } from 'react';
import LookupSelect from './LookupSelect';
import {
  APPOINTMENT_TYPES,
  BUSINESS_CLOSE_TIME,
  BUSINESS_OPEN_TIME,
  DEFAULT_APPOINTMENT_TYPE,
  NOTES_MAX_LENGTH,
  describeError,
  getAppointmentDuration,
  getEndTime,
  isWeekday,
  isWithinBusinessHours,
  nowInClinic,
} from './appointmentUtils';
import DateInput from '../shared/DateInput';
import TimeInput from '../shared/TimeInput';

const EMPTY = {
  patientId: '',
  doctorId: '',
  type: DEFAULT_APPOINTMENT_TYPE,
  date: '',
  time: '',
  notes: '',
};

export default function AppointmentForm({
  mode = 'create',
  initialValues = null,
  submitLabel = 'Agendar consulta',
  submittingLabel = 'Agendando...',
  onSubmit,
  onCancel,
  fetchPatients,
  fetchDoctors,
}) {
  const isEditing = mode === 'edit';
  const [values, setValues] = useState(() =>
    initialValues
      ? {
        ...EMPTY,
        ...initialValues,
        type: initialValues.type || DEFAULT_APPOINTMENT_TYPE,
        notes: initialValues.notes ?? '',
      }
      : EMPTY,
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [lookupKey, setLookupKey] = useState(0);

  const durationMinutes = getAppointmentDuration(values.type);
  const endTimePreview = values.time ? getEndTime(values.time, durationMinutes) : '';

  function setField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    if (['patientId', 'doctorId', 'date', 'time', 'type'].includes(name)) setConflict(null);
  }

  function validate() {
    const found = {};
    const now = nowInClinic();
    const scheduleChanged =
      !isEditing || values.date !== initialValues?.date || values.time !== initialValues?.time;

    if (!values.patientId) found.patientId = 'Selecione o paciente.';
    if (!values.doctorId) found.doctorId = 'Selecione o médico.';

    if (!values.date) {
      found.date = 'Informe a data.';
    } else if (scheduleChanged && !isWeekday(values.date)) {
      found.date = 'Agendamentos são permitidos apenas de segunda a sexta-feira.';
    } else if (scheduleChanged && values.date < now.date) {
      found.date = 'A data não pode estar no passado.';
    }

    if (!values.time) {
      found.time = 'Informe a hora.';
    } else if (scheduleChanged && !isWithinBusinessHours(values.time)) {
      found.time = `O horário deve ser entre ${BUSINESS_OPEN_TIME} e ${BUSINESS_CLOSE_TIME}.`;
    } else if (scheduleChanged && values.date === now.date && values.time <= now.time) {
      found.time = 'Escolha um horário futuro.';
    }

    if (values.notes.length > NOTES_MAX_LENGTH) {
      found.notes = `As observações devem ter no máximo ${NOTES_MAX_LENGTH} caracteres.`;
    }
    return found;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const found = validate();
    setFormError(null);
    setConflict(null);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await onSubmit({
        patientId: values.patientId,
        doctorId: values.doctorId,
        type: values.type,
        date: values.date,
        time: values.time,
        notes: isEditing ? values.notes.trim() || null : values.notes.trim() || undefined,
      });
    } catch (err) {
      const info = describeError(
        err,
        isEditing
          ? 'Não foi possível salvar as alterações da consulta.'
          : 'Não foi possível agendar a consulta.',
      );

      if (info.code === 'APPOINTMENT_SLOT_TAKEN' || info.code === 'PATIENT_SLOT_TAKEN') {
        setConflict(info.message);
      } else if (info.code === 'PATIENT_NOT_FOUND') {
        setErrors({ patientId: info.message });
        setValues((current) => ({ ...current, patientId: '' }));
        setLookupKey((k) => k + 1);
      } else if (info.code === 'DOCTOR_NOT_FOUND') {
        setErrors({ doctorId: info.message });
        setValues((current) => ({ ...current, doctorId: '' }));
        setLookupKey((k) => k + 1);
      } else if (info.code === 'APPOINTMENT_IN_THE_PAST') {
        setErrors({ time: info.message });
      } else if (
        (info.code === 'OUT_OF_BUSINESS_HOURS' || info.code === 'VALIDATION_ERROR') &&
        info.field &&
        info.field in EMPTY
      ) {
        setErrors({ [info.field]: info.message });
      } else {
        setFormError(info.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {conflict && (
        <div className="alert alert-warning" role="alert">
          <strong>Horário indisponível</strong>
          {conflict}
        </div>
      )}
      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      <LookupSelect
        id="appointment-patient"
        label="Paciente"
        value={values.patientId}
        initialLabel={initialValues?.patientLabel ?? ''}
        onChange={(next) => setField('patientId', next)}
        fetchOptions={fetchPatients}
        emptyLabel="Selecione o paciente"
        required
        disabled={submitting}
        error={errors.patientId}
        refreshKey={lookupKey}
      />

      <LookupSelect
        id="appointment-doctor"
        label="Médico"
        value={values.doctorId}
        initialLabel={initialValues?.doctorLabel ?? ''}
        onChange={(next) => setField('doctorId', next)}
        fetchOptions={fetchDoctors}
        emptyLabel="Selecione o médico"
        required
        disabled={submitting}
        error={errors.doctorId}
        refreshKey={lookupKey}
      />

      <div className="field">
        <label htmlFor="appointment-type">Tipo de atendimento *</label>
        <select
          id="appointment-type"
          value={values.type}
          onChange={(e) => setField('type', e.target.value)}
          disabled={submitting}
          className={errors.type || conflict ? 'invalid' : ''}
        >
          {Object.entries(APPOINTMENT_TYPES).map(([key, info]) => (
            <option key={key} value={key}>
              {info.label} ({info.durationMinutes} minutos)
            </option>
          ))}
        </select>
        <p className="field-hint">
          Atendimento de segunda a sexta, das {BUSINESS_OPEN_TIME} às {BUSINESS_CLOSE_TIME}.
          {endTimePreview ? ` Término previsto: ${endTimePreview}.` : ''}
        </p>
        {errors.type && (
          <p className="field-error" role="alert">
            {errors.type}
          </p>
        )}
      </div>

      <div className="form-row">
        <div className="field">
          <label htmlFor="appointment-date">Data *</label>
          <DateInput
            id="appointment-date"
            value={values.date}
            onChange={(v) => setField('date', v)}
            disabled={submitting}
            className={errors.date || conflict ? 'invalid' : ''}
            aria-invalid={Boolean(errors.date || conflict)}
          />
          {errors.date && (
            <p className="field-error" role="alert">
              {errors.date}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="appointment-time">Hora *</label>
          <TimeInput
            id="appointment-time"
            value={values.time}
            onChange={(v) => setField('time', v)}
            disabled={submitting}
            className={errors.time || conflict ? 'invalid' : ''}
            aria-invalid={Boolean(errors.time || conflict)}
          />
          {errors.time && (
            <p className="field-error" role="alert">
              {errors.time}
            </p>
          )}
        </div>
      </div>

      <div className="field">
        <label htmlFor="appointment-notes">Observações</label>
        <textarea
          id="appointment-notes"
          value={values.notes}
          onChange={(e) => setField('notes', e.target.value)}
          maxLength={NOTES_MAX_LENGTH}
          disabled={submitting}
          className={errors.notes ? 'invalid' : ''}
        />
        <p className="field-hint">
          {values.notes.length}/{NOTES_MAX_LENGTH}
        </p>
        {errors.notes && (
          <p className="field-error" role="alert">
            {errors.notes}
          </p>
        )}
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
