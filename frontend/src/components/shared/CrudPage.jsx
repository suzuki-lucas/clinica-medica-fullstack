import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../Appointment/Modal';
import DateInput from './DateInput';
import { describeError } from '../Appointment/appointmentUtils';
import '../Appointment/Appointment.css';

const LIST_LIMIT = 100;

function FieldInput({ field, id, value, onChange, error, disabled }) {
  const className = error ? 'invalid' : '';

  if (field.type === 'date') {
    return (
      <DateInput id={id} value={value} onChange={onChange} disabled={disabled} className={className} />
    );
  }

  if (field.type === 'select') {
    return (
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={className}
      >
        <option value="">{field.placeholder || 'Selecione'}</option>
        {(field.options || []).map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      id={id}
      type={field.type === 'email' ? 'email' : 'text'}
      value={value}
      placeholder={field.placeholder}
      maxLength={field.maxLength}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      className={className}
    />
  );
}

function CrudForm({ fields, initialValues, validate, toPayload, onSubmit, onCancel, submitLabel }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((f) => [f.name, initialValues?.[f.name] ?? ''])),
  );
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function setField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (submitting) return;

    const found = validate(values);
    setFormError('');
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(toPayload(values));
    } catch (err) {
      const info = describeError(err, 'Não foi possível salvar.');
      if (info.field && info.field in values) {
        setErrors({ [info.field]: info.message });
      } else {
        setFormError(info.message); // ex: CPF já cadastrado
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {formError && (
        <div className="alert alert-error" role="alert">
          {formError}
        </div>
      )}

      {fields.map((field) => (
        <div className="field" key={field.name}>
          <label htmlFor={`form-${field.name}`}>
            {field.label}
            {field.required ? ' *' : ''}
          </label>
          <FieldInput
            field={field}
            id={`form-${field.name}`}
            value={values[field.name]}
            onChange={(v) => setField(field.name, v)}
            error={errors[field.name]}
            disabled={submitting}
          />
          {errors[field.name] && (
            <p className="field-error" role="alert">
              {errors[field.name]}
            </p>
          )}
        </div>
      ))}

      <div className="form-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Salvando...' : submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function CrudPage({
  title,
  newLabel,
  singular,
  plural,
  filterFields,
  filterError, // (filtros) => mensagem ou ''
  fetchList, // (filtros) => Promise<{ data: [] }>
  columns, // [{ header, render(item) }]
  formFields,
  validate,
  toPayload,
  createItem,
  createdMessage, // (item) => texto
  detailFields, // [{ label, render(item) }]
  toInitialValues, // (item) => ({ campo: valor })
  updateItem, // (id, payload) => Promise<item>
  updatedMessage, // (item) => texto
  deleteItem, // (id) => Promise<void>
  deletedMessage, // (item) => texto
  deleteConfirmMessage, // (item) => texto
}) {
  const emptyFilters = useMemo(
    () => Object.fromEntries(filterFields.map((f) => [f.name, ''])),
    [filterFields],
  );

  const [draft, setDraft] = useState(emptyFilters);
  const [applied, setApplied] = useState(emptyFilters);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [deletingNow, setDeletingNow] = useState(false);

  // guarda a função mais recente sem recarregar a lista a cada render
  const fetchRef = useRef(fetchList);
  fetchRef.current = fetchList;
  const requestId = useRef(0);

  const load = useCallback(async (filters) => {
    const current = ++requestId.current;
    setLoading(true);
    setLoadError('');
    try {
      const result = await fetchRef.current(filters);
      if (current === requestId.current) setItems(result.data);
    } catch (err) {
      if (current === requestId.current) {
        setItems([]);
        setLoadError(describeError(err, `Não foi possível carregar ${plural}.`).message);
      }
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [plural]);

  useEffect(() => {
    load(applied);
  }, [applied, load]);

  const periodError = filterError ? filterError(draft) : '';

  function handleApply(e) {
    e.preventDefault();
    if (periodError) return;
    setSuccess('');
    setApplied({ ...draft });
  }

  function handleClear() {
    setSuccess('');
    setDraft(emptyFilters);
    setApplied({ ...emptyFilters });
  }

  async function handleCreate(payload) {
    const created = await createItem(payload); // se falhar, o formulário trata
    setFormOpen(false);
    setSuccess(createdMessage(created));
    load(applied);
  }

  const closeForm = useCallback(() => setFormOpen(false), []);
  const closeDetail = useCallback(() => setDetail(null), []);
  async function handleUpdate(payload) {
    const updated = await updateItem(editing.id, payload);
    setEditing(null);
    setSuccess(updatedMessage ? updatedMessage(updated) : 'Registro atualizado com sucesso.');
    load(applied);
  }

  async function handleDelete() {
    if (!deleting || deletingNow) return;
    setDeletingNow(true);
    setDeleteError('');
    try {
      await deleteItem(deleting.id);
      const removed = deleting;
      setDeleting(null);
      setSuccess(deletedMessage ? deletedMessage(removed) : 'Registro excluído com sucesso.');
      load(applied);
    } catch (err) {
      setDeleteError(describeError(err, `Não foi possível excluir ${singular}.`).message);
    } finally {
      setDeletingNow(false);
    }
  }

  const closeEdit = useCallback(() => setEditing(null), []);
  const closeDelete = useCallback(() => {
    if (deletingNow) return;
    setDeleting(null);
    setDeleteError('');
  }, [deletingNow]);

  return (
    <div className="appointments-page">
      <div className="page-header">
        <h2>{title}</h2>
        <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
          {newLabel}
        </button>
      </div>

      {success && (
        <div className="alert alert-success" role="status">
          {success}
        </div>
      )}

      <form className="filters" onSubmit={handleApply} aria-label={`Filtros de ${plural}`}>
        <div className="filters-grid">
          {filterFields.map((field) => (
            <div className="field" key={field.name}>
              <label htmlFor={`filter-${field.name}`}>{field.label}</label>
              <FieldInput
                field={{ ...field, placeholder: field.placeholder }}
                id={`filter-${field.name}`}
                value={draft[field.name]}
                onChange={(v) => setDraft((d) => ({ ...d, [field.name]: v }))}
              />
            </div>
          ))}
        </div>

        {periodError && (
          <p className="field-error" role="alert" style={{ marginTop: 8 }}>
            {periodError}
          </p>
        )}

        <div className="filters-actions">
          <button type="submit" className="btn btn-primary" disabled={loading || Boolean(periodError)}>
            Filtrar
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleClear} disabled={loading}>
            Limpar filtros
          </button>
        </div>
      </form>

      {loading && <div className="loading-state">Carregando {plural}...</div>}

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
          <p>Nenhum registro encontrado.</p>
          <button type="button" className="btn btn-primary" onClick={() => setFormOpen(true)}>
            {newLabel}
          </button>
        </div>
      )}

      {!loading && !loadError && items.length > 0 && (
        <>
          <p className="list-info">
            {items.length} {items.length === 1 ? singular : plural}
            {items.length === LIST_LIMIT && ` (mostrando os primeiros ${LIST_LIMIT}; use os filtros)`}
          </p>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.header}>{c.header}</th>
                  ))}
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    {columns.map((c) => (
                      <td key={c.header}>{c.render(item)}</td>
                    ))}
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-small"
                          onClick={() => setDetail(item)}
                        >
                          Ver detalhes
                        </button>
                        {updateItem && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-small"
                            onClick={() => {
                              setSuccess('');
                              setEditing(item);
                            }}
                          >
                            Editar
                          </button>
                        )}
                        {deleteItem && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-small"
                            style={{ color: '#b91c1c', borderColor: '#b91c1c' }}
                            onClick={() => {
                              setSuccess('');
                              setDeleteError('');
                              setDeleting(item);
                            }}
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {formOpen && (
        <Modal title={newLabel} onClose={closeForm}>
          <CrudForm
            fields={formFields}
            validate={validate}
            toPayload={toPayload}
            onSubmit={handleCreate}
            onCancel={closeForm}
            submitLabel="Cadastrar"
          />
        </Modal>
      )}

      {detail && (
        <Modal title={`Detalhes - ${singular}`} onClose={closeDetail}>
          <dl className="details-list">
            {detailFields.map((d) => (
              <div key={d.label} style={{ display: 'contents' }}>
                <dt>{d.label}</dt>
                <dd>{d.render(detail)}</dd>
              </div>
            ))}
          </dl>
          <div className="form-actions" style={{ marginTop: 20 }}>
            <button type="button" className="btn btn-secondary" onClick={closeDetail}>
              Fechar
            </button>
          </div>
        </Modal>
      )}

      {editing && (
        <Modal title={`Editar ${singular}`} onClose={closeEdit}>
          <CrudForm
            key={editing.id}
            fields={formFields}
            initialValues={
              toInitialValues
                ? toInitialValues(editing)
                : Object.fromEntries(formFields.map((f) => [f.name, editing[f.name] ?? '']))
            }
            validate={validate}
            toPayload={toPayload}
            onSubmit={handleUpdate}
            onCancel={closeEdit}
            submitLabel="Salvar alterações"
          />
        </Modal>
      )}

      {deleting && (
        <Modal title={`Excluir ${singular}`} onClose={closeDelete}>
          {deleteError && (
            <div className="alert alert-error" role="alert">
              {deleteError}
            </div>
          )}
          <p style={{ margin: '0 0 20px' }}>
            {deleteConfirmMessage
              ? deleteConfirmMessage(deleting)
              : `Tem certeza que deseja excluir este registro? Esta ação não pode ser desfeita.`}
          </p>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={closeDelete}
              disabled={deletingNow}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ backgroundColor: '#b91c1c', borderColor: '#b91c1c' }}
              onClick={handleDelete}
              disabled={deletingNow}
            >
              {deletingNow ? 'Excluindo...' : 'Excluir'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}