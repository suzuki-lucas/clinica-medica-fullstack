import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import Logo from '../../components/Logo';

const BLUE = '#005a8d';

/**
 * ======================================================================================
 * Página de Login (Login Page)
 * ======================================================================================
 *
 * Propósito:
 * ----------
 * Esta página permite que usuários façam login na aplicação.
 * Coleta email e senha, valida os dados e autentica via Firebase.
 *
 * Funcionalidades:
 * ---------------
 * 1. Formulário com campos de email e senha
 * 2. Validação básica dos campos
 * 3. Exibição de mensagens de erro
 * 4. Redirecionamento após login bem-sucedido
 * 5. Link para página de registro
 *
 * Estados do Componente:
 * ---------------------
 * - formData: Armazena os valores dos campos do formulário
 * - error: Armazena mensagens de erro para exibição
 */

// TODO: Crie e exporte como padrão a função Login.
export default function Login() {
  const navigate = useNavigate();
  const { signIn } = useAuth();

  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');

    if (!formData.email.trim() || !formData.password) {
      setError('Preencha e-mail e senha.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(formData);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleChange(e) {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  }

  const labelStyle = { display: 'block', fontSize: 14, color: BLUE, fontWeight: 500 };
  const inputStyle = {
    width: '100%',
    padding: '14px 12px',
    marginTop: 4,
    marginBottom: 16,
    boxSizing: 'border-box',
    border: '1px solid #7fb0cf',
    borderRadius: 6,
    fontSize: 14,
    fontFamily: 'inherit',
    color: BLUE,
    background: '#fff',
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#f0f9ff',
        fontFamily: "'Montserrat', sans-serif",
        padding: 16,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 440,
          background: '#fff',
          borderRadius: 14,
          border: '1px solid #bcd6e6',
          overflow: 'hidden',
        }}
      >
        {/* faixa azul do topo com a logo */}
        <div
          style={{
            background: BLUE,
            color: '#fff',
            padding: '20px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            fontSize: 18,
          }}
        >
          <Logo size={28} />
          <span>Clínica Médica</span>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '28px 32px 36px' }}>
          <label style={labelStyle}>
            Email
            <input
              type="email"
              name="email"
              placeholder="example@clinica.com"
              value={formData.email}
              onChange={handleChange}
              style={inputStyle}
            />
          </label>

          <label style={labelStyle}>
            Senha
            <input
              type="password"
              name="password"
              placeholder="••••••••"
              value={formData.password}
              onChange={handleChange}
              style={inputStyle}
            />
          </label>

          {error && (
            <p style={{ color: '#b00020', fontSize: 12, margin: '0 0 12px' }}>{error}</p>
          )}

          <div style={{ textAlign: 'center' }}>
            <button
              type="submit"
              className="login-button"
              disabled={submitting}
              style={{
                padding: '12px 64px',
                background: BLUE,
                color: '#fff',
                border: 'none',
                borderRadius: 999,
                fontSize: 14,
                fontWeight: 600,
                fontFamily: 'inherit',
                cursor: submitting ? 'default' : 'pointer',
                opacity: submitting ? 0.7 : 1,
                
              }}
            >
              {submitting ? 'Entrando...' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}