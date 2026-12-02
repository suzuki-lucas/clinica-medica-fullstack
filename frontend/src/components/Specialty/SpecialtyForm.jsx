import { useState } from 'react';
import { FeedbackBanner } from '../shared/FeedbackBanner';

export function SpecialtyForm({ onSubmit, submitting, error, onClearError }) {
  const [name, setName] = useState('');
  const [localError, setLocalError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    setLocalError('');
    if (onClearError) onClearError();

    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setLocalError('O nome da especialidade deve ter entre 2 e 100 caracteres.');
      return;
    }

    const ok = await onSubmit({ name: trimmed });
    if (ok) {
      setName('');
    }
  }

  return (
    <form className="crud-card" onSubmit={handleSubmit}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>Nova Especialidade</h2>

      <FeedbackBanner type="error" message={localError || error} />

      <div className="crud-form-grid">
        <div className="crud-field">
          <label htmlFor="specialty-name">Nome *</label>
          <input
            id="specialty-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Cardiologia"
            disabled={submitting}
            required
          />
        </div>
      </div>

      <button type="submit" className="crud-btn crud-btn-primary" disabled={submitting}>
        {submitting ? 'Salvando...' : 'Cadastrar Especialidade'}
      </button>
    </form>
  );
}
