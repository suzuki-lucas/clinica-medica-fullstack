import { useState } from 'react';
import { FeedbackBanner } from '../shared/FeedbackBanner';
import { onlyDigits } from '../../utils/formatters';
import DateInput from '../shared/DateInput';
const INITIAL_FORM = {
  name: '',
  cpf: '',
  birthDate: '',
  phone: '',
  email: '',
  address: '',
};

export function PatientForm({ onSubmit, submitting, error, onClearError }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [localError, setLocalError] = useState('');

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setLocalError('');
    if (onClearError) onClearError();

    const cpfDigits = onlyDigits(form.cpf);
    const phoneDigits = onlyDigits(form.phone);

    if (form.name.trim().length < 2) {
      setLocalError('Informe o nome completo do paciente.');
      return;
    }
    if (cpfDigits.length !== 11) {
      setLocalError('O CPF deve conter exatamente 11 dígitos.');
      return;
    }
    if (!form.birthDate) {
      setLocalError('Informe a data de nascimento.');
      return;
    }
    if (phoneDigits.length < 8) {
      setLocalError('Informe um telefone válido.');
      return;
    }
    if (!form.address.trim()) {
      setLocalError('Informe o endereço do paciente.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      cpf: cpfDigits, // Enviado normalizado somente com dígitos
      birthDate: form.birthDate, // YYYY-MM-DD
      phone: phoneDigits,
      address: form.address.trim(),
    };

    if (form.email.trim()) {
      payload.email = form.email.trim();
    }

    const ok = await onSubmit(payload);
    if (ok) {
      setForm(INITIAL_FORM); // Só limpa se o cadastro deu certo
    }
  }

  return (
    <form className="crud-card" onSubmit={handleSubmit}>
      <h2 style={{ marginTop: 0, fontSize: 18 }}>Novo Paciente</h2>

      <FeedbackBanner type="error" message={localError || error} />

      <div className="crud-form-grid">
        <div className="crud-field">
          <label htmlFor="patient-name">Nome *</label>
          <input
            id="patient-name"
            name="name"
            type="text"
            value={form.name}
            onChange={handleChange}
            placeholder="Ex.: Maria Oliveira"
            disabled={submitting}
            required
          />
        </div>

        <div className="crud-field">
          <label htmlFor="patient-cpf">CPF *</label>
          <input
            id="patient-cpf"
            name="cpf"
            type="text"
            value={form.cpf}
            onChange={handleChange}
            placeholder="000.000.000-00"
            disabled={submitting}
            required
          />
        </div>

        <div className="crud-field">
          <label htmlFor="patient-birthDate">Data de Nascimento *</label>
              <DateInput
            id="patient-birthDate"
            value={form.birthDate}
            onChange={(v) => setForm((prev) => ({ ...prev, birthDate: v }))}
            disabled={submitting}
            required
          />
        </div>

        <div className="crud-field">
          <label htmlFor="patient-phone">Telefone *</label>
          <input
            id="patient-phone"
            name="phone"
            type="text"
            value={form.phone}
            onChange={handleChange}
            placeholder="(11) 99999-9999"
            disabled={submitting}
            required
          />
        </div>

        <div className="crud-field">
          <label htmlFor="patient-email">E-mail (opcional)</label>
          <input
            id="patient-email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            placeholder="paciente@email.com"
            disabled={submitting}
          />
        </div>

        <div className="crud-field">
          <label htmlFor="patient-address">Endereço *</label>
          <input
            id="patient-address"
            name="address"
            type="text"
            value={form.address}
            onChange={handleChange}
            placeholder="Rua, número, bairro, cidade"
            disabled={submitting}
            required
          />
        </div>
      </div>

      <button type="submit" className="crud-btn crud-btn-primary" disabled={submitting}>
        {submitting ? 'Salvando...' : 'Cadastrar Paciente'}
      </button>
    </form>
  );
}
