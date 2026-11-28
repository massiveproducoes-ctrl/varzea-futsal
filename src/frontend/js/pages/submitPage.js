import { clearNode, el } from '../utils/dom.js';
import { createSubmitForm } from '../components/submitModal.js';

export async function renderSubmitPage({ container, searchParams }) {
  const pageWrap = el('div', { className: 'container', style: 'max-width:720px;' });
  container.appendChild(pageWrap);

  const prefill = {
    type: searchParams?.get('type') || (searchParams?.get('tournamentId') ? 'moment' : 'match_result'),
    tournamentId: searchParams?.get('tournamentId') || null,
    tournamentName: searchParams?.get('tournamentName') || null,
    matchId: searchParams?.get('matchId') || null,
    matchLabel: searchParams?.get('matchLabel') || null,
  };

  function renderFormView() {
    clearNode(pageWrap);
    pageWrap.appendChild(
      el('div', { className: 'section' }, [
        el('h1', {
          style: 'font-size:1.4rem;font-weight:700;margin-bottom:0.35rem;',
          text: 'Enviar para a Cena',
        }),
        el('p', {
          className: 'text-sm text-muted',
          text: 'Sem login ou cadastro. Envie resultados, lances 9:16, torneios, jogadores, canais ou ginásios com link ou print de prova. Todo envio passa pela curadoria antes de ir ao ar.',
        }),
      ]),
    );

    pageWrap.appendChild(
      createSubmitForm({
        prefill,
        embedded: false,
        onSuccess: renderSuccessScreen,
      }),
    );
  }

  function renderSuccessScreen(data) {
    clearNode(pageWrap);
    pageWrap.appendChild(
      el('div', { className: 'card empty-state', style: 'padding:2rem 1.25rem;' }, [
        el('span', { className: 'badge badge--success', text: 'Pendente de curadoria' }),
        el('h1', { style: 'font-size:1.35rem;', text: 'Contribuição enviada com sucesso!' }),
        el('p', {
          className: 'text-sm text-muted',
          text:
            data?.message ||
            'Envio recebido! Nossa curadoria vai conferir a prova antes de publicar.',
        }),
        data?.id
          ? el('div', { className: 'card', style: 'padding:0.65rem 1rem;' }, [
              el('span', { className: 'text-xs text-subtle', text: 'Protocolo: ' }),
              el('span', { className: 'mono text-xs', text: data.id }),
            ])
          : null,
        el(
          'div',
          { style: 'display:flex;flex-wrap:wrap;gap:0.65rem;justify-content:center;margin-top:0.5rem;' },
          [
            el('button', {
              type: 'button',
              className: 'btn btn--primary btn--sm',
              text: 'Enviar outra contribuição',
              onClick: renderFormView,
            }),
            el('a', {
              href: '/',
              className: 'btn btn--secondary btn--sm',
              dataset: { link: 'true' },
              text: 'Voltar para o Início',
            }),
          ],
        ),
      ]),
    );
  }

  renderFormView();
}
