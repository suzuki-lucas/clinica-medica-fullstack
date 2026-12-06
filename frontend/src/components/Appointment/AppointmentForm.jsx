import { useState } from 'react';
import LookupSelect from './LookupSelect';
import { NOTES_MAX_LENGTH, describeError, nowInClinic } from './appointmentUtils';
import DateInput from '../shared/DateInput';
import TimeInput from '../shared/TimeInput';

const EMPTY = { patientId: '', doctorId: '', date: '', time: '', notes: '' };

// onSubmit(payload) deve lançar o erro do Axios se a API recusar.
// Em caso de erro o formulário continua aberto e com os dados preenchidos.
export default function AppointmentForm({
  initialValues = null,
  submitLabel = 'Agendar consulta',
  submittingLabel = 'Agendando...',
  onSubmit,
  onCancel,
  fetchPatients,
  fetchDoctors,
}) {
  const isEditing = Boolean(initialValues);
  const [values, setValues] = useState(() =>
    initialValues ? { ...EMPTY, ...initialValues, notes: initialValues.notes ?? '' } : EMPTY,
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null); // { message }
  const [conflict, setConflict] = useState(null); // mensagem do 409
  const [submitting, setSubmitting] = useState(false);
  const [lookupKey, setLookupKey] = useState(0);

  

  function setField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    // mudou médico, data ou hora: o aviso de conflito deixa de valer
    if (['doctorId', 'date', 'time'].includes(name)) setConflict(null);
  }

  function validate() {
    const found = {};
    const now = nowInClinic();
    const scheduleChanged =
      !isEditing || values.date !== initialValues.date || values.time !== initialValues.time;

    if (!values.patientId) found.patientId = 'Selecione o paciente.';
    if (!values.doctorId) found.doctorId = 'Selecione o médico.';
    if (!values.date) found.date = 'Informe a data.';
    else if (scheduleChanged && values.date < now.date) {
      found.date = 'A data não pode estar no passado.';
    }
    if (!values.time) found.time = 'Informe a hora.';
    else if (scheduleChanged && values.date === now.date && values.time <= now.time) {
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

      if (info.code === 'APPOINTMENT_SLOT_TAKEN') {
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
      } else if (info.code === 'VALIDATION_ERROR' && info.field && info.field in EMPTY) {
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
        onChange={(next) => setField('doctorId', next)}
        fetchOptions={fetchDoctors}
        emptyLabel="Selecione o médico"
        required
        disabled={submitting}
        error={errors.doctorId}
        refreshKey={lookupKey}
      />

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