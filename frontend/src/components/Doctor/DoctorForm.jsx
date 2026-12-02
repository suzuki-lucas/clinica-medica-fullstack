import { useState } from 'react';
import { FeedbackBanner } from '../shared/FeedbackBanner';
import { onlyDigits } from '../../utils/formatters';

const INITIAL_FORM = {
    crm: '',
    name: '',
    specialtyId: '',
    phone: '',
    email: '',
};

export function DoctorForm({
    specialties = [],
    loadingSpecialties,
    onSubmit,
    submitting,
    error,
    onClearError,
}) {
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

        const phoneDigits = onlyDigits(form.phone);

        if (form.crm.trim().length < 4) {
            setLocalError('Informe um CRM válido (mínimo 4 caracteres alfanuméricos).');
            return;
        }
        if (form.name.trim().length < 2) {
            setLocalError('Informe o nome do médico.');
            return;
        }
        if (!form.specialtyId) {
            setLocalError('Selecione uma especialidade.');
            return;
        }
        if (phoneDigits.length < 8) {
            setLocalError('Informe um telefone válido.');
            return;
        }
        if (!form.email.trim()) {
            setLocalError('Informe o e-mail do médico.');
            return;
        }

        const payload = {
            crm: form.crm.trim(),
            name: form.name.trim(),
            specialtyId: form.specialtyId,
            phone: phoneDigits,
            email: form.email.trim(),
        };

        const ok = await onSubmit(payload);
        if (ok) {
            setForm(INITIAL_FORM); // Só limpa se o cadastro deu certo
        }
    }

    return (
        <form className="crud-card" onSubmit={handleSubmit}>
            <h2 style={{ marginTop: 0, fontSize: 18 }}>Novo Médico</h2>

            <FeedbackBanner type="error" message={localError || error} />

            <div className="crud-form-grid">
                <div className="crud-field">
                    <label htmlFor="doctor-crm">CRM *</label>
                    <input
                        id="doctor-crm"
                        name="crm"
                        type="text"
                        value={form.crm}
                        onChange={handleChange}
                        placeholder="Ex.: CRM-SP 123456"
                        disabled={submitting}
                        required
                    />
                </div>

                <div className="crud-field">
                    <label htmlFor="doctor-name">Nome *</label>
                    <input
                        id="doctor-name"
                        name="name"
                        type="text"
                        value={form.name}
                        onChange={handleChange}
                        placeholder="Ex.: Dra. Ana Silva"
                        disabled={submitting}
                        required
                    />
                </div>

                <div className="crud-field">
                    <label htmlFor="doctor-specialtyId">Especialidade *</label>
                    <select
                        id="doctor-specialtyId"
                        name="specialtyId"
                        value={form.specialtyId}
                        onChange={handleChange}
                        disabled={submitting || loadingSpecialties}
                        required
                    >
                        <option value="">
                            {loadingSpecialties ? 'Carregando especialidades...' : 'Selecione uma especialidade'}
                        </option>
                        {specialties.map((spec) => (
                            <option key={spec.id} value={spec.id}>
                                {spec.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="crud-field">
                    <label htmlFor="doctor-phone">Telefone *</label>
                    <input
                        id="doctor-phone"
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
                    <label htmlFor="doctor-email">E-mail *</label>
                    <input
                        id="doctor-email"
                        name="email"
                        type="email"
                        value={form.email}
                        onChange={handleChange}
                        placeholder="medico@clinica.com"
                        disabled={submitting}
                        required
                    />
                </div>
            </div>

            <button
                type="submit"
                className="crud-btn crud-btn-primary"
                disabled={submitting || loadingSpecialties || specialties.length === 0}
            >
                {submitting ? 'Salvando...' : 'Cadastrar Médico'}
            </button>

            {!loadingSpecialties && specialties.length === 0 && (
                <p style={{ color: '#991b1b', fontSize: 13, marginTop: 8 }}>
                    Cadastre ao menos uma especialidade antes de cadastrar médicos.
                </p>
            )}
        </form>
    );
}
