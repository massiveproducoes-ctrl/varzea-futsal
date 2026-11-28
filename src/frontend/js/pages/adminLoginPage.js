import { PORTAL_NAME } from '../config.js';
import {
  api,
  clearAdminToken,
  getAdminToken,
  setAdminToken,
} from '../api/apiClient.js';
import { clearNode, el } from '../utils/dom.js';
import { showToast } from '../components/toast.js';

export async function renderAdminLoginPage({ container, navigate }) {
  const pageWrap = el('div', { className: 'container', style: 'max-width:440px;' });
  container.appendChild(pageWrap);

  // If an admin session is already valid, go straight to /admin
  if (getAdminToken()) {
    try {
      await api.get('/admin/auth/me', { auth: true });
      navigate('/admin', { replace: true });
      return;
    } catch {
      clearAdminToken();
    }
  }

  const errorSlot = el('div');

  const emailInput = el('input', {
    type: 'email',
    name: 'email',
    className: 'input',
    required: true,
    autocomplete: 'email',
    placeholder: 'curador@exemplo.com',
  });

  const passwordInput = el('input', {
    type: 'password',
    name: 'password',
    className: 'input',
    required: true,
    autocomplete: 'current-password',
    placeholder: '••••••••',
  });

  const submitBtn = el('button', {
    type: 'submit',
    className: 'btn btn--primary',
    text: 'Entrar no Painel',
  });

  const formEl = el(
    'form',
    {
      className: 'card form-stack',
      style: 'padding:1.5rem;',
      onSubmit: async (event) => {
        event.preventDefault();
        clearNode(errorSlot);

        submitBtn.disabled = true;
        submitBtn.textContent = 'Autenticando...';

        try {
          const { data } = await api.post('/admin/auth/login', {
            email: emailInput.value.trim(),
            password: passwordInput.value,
          });
          setAdminToken(data?.access_token);
          showToast('Sessão administrativa iniciada.', 'success');
          navigate('/admin', { replace: true });
        } catch (error) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Entrar no Painel';
          errorSlot.appendChild(
            el('div', {
              className: 'alert-banner alert-banner--danger',
              role: 'alert',
              text: error.message || 'Não foi possível fazer login.',
            }),
          );
          showToast(error.message || 'Falha no login.', 'error');
        }
      },
    },
    [
      el('div', {}, [
        el('span', { className: 'badge', text: 'Acesso restrito · Curadoria' }),
        el('h1', { style: 'font-size:1.35rem;margin-top:0.5rem;', text: 'Painel Administrativo' }),
        el('p', {
          className: 'text-xs text-muted',
          style: 'margin-top:0.25rem;',
          text: 'Visitantes e colaboradores não precisam de conta. Este acesso é exclusivo para curadores autorizados.',
        }),
      ]),
      errorSlot,
      el('label', { className: 'field' }, [
        el('span', { className: 'field__label', text: 'E-mail administrativo' }),
        emailInput,
      ]),
      el('label', { className: 'field' }, [
        el('span', { className: 'field__label', text: 'Senha' }),
        passwordInput,
      ]),
      submitBtn,
      el('a', {
        href: '/',
        className: 'btn btn--secondary btn--sm',
        dataset: { link: 'true' },
        text: 'Voltar para o portal',
      }),
    ],
  );

  const brandHeader = el('div', { className: 'admin-login-brand' }, [
    el('img', {
      src: '/assets/vf-lockup.svg',
      alt: PORTAL_NAME,
      className: 'admin-login-brand__logo',
      width: '142',
      height: '100',
    }),
  ]);

  pageWrap.appendChild(brandHeader);
  pageWrap.appendChild(formEl);
}
