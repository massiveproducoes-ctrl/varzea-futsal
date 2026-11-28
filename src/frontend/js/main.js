import { PORTAL_NAME } from './config.js';
import { createRouter } from './router.js';
import { renderAppShell } from './components/appShell.js';
import { createEmptyState } from './components/emptyState.js';
import { closeMomentModal } from './components/momentModal.js';
import { el } from './utils/dom.js';
import { renderHomePage } from './pages/homePage.js';
import { renderTournamentsPage } from './pages/tournamentsPage.js';
import { renderTournamentDetailPage } from './pages/tournamentDetailPage.js';
import { renderMatchDetailPage } from './pages/matchDetailPage.js';
import { renderPlayerPassportPage } from './pages/playerPassportPage.js';
import { renderCreatorDetailPage } from './pages/creatorDetailPage.js';
import { renderVenueDetailPage } from './pages/venueDetailPage.js';
import { renderRadarPage } from './pages/radarPage.js';
import { renderSubmitPage } from './pages/submitPage.js';

function createPendingPage(title) {
  return async ({ container }) => {
    container.appendChild(
      el('div', { className: 'container' }, [
        createEmptyState({
          title,
          description: 'Esta tela está conectada ao roteador e será habilitada na próxima etapa.',
          showCta: false,
        }),
      ]),
    );
  };
}

// All routes strictly in English per constitution C12
export const APP_ROUTES = [
  { path: '/', title: `${PORTAL_NAME} — Placares e Vídeos 9:16`, render: renderHomePage },
  { path: '/tournaments', title: `Torneios · ${PORTAL_NAME}`, render: renderTournamentsPage },
  { path: '/tournaments/:slug', title: `Torneio · ${PORTAL_NAME}`, render: renderTournamentDetailPage },
  { path: '/matches/:id', title: `Partida · ${PORTAL_NAME}`, render: renderMatchDetailPage },
  { path: '/players/:slug', title: `Passaporte da Várzea · ${PORTAL_NAME}`, render: renderPlayerPassportPage },
  { path: '/creators/:slug', title: `Canal · ${PORTAL_NAME}`, render: renderCreatorDetailPage },
  { path: '/venues/:slug', title: `Ginásio · ${PORTAL_NAME}`, render: renderVenueDetailPage },
  { path: '/radar', title: `Radar da Cena · ${PORTAL_NAME}`, render: renderRadarPage },
  { path: '/submit', title: `Enviar Conteúdo · ${PORTAL_NAME}`, render: renderSubmitPage },
  { path: '/admin/login', title: `Login Curadoria · ${PORTAL_NAME}`, render: createPendingPage('Acesso Curadoria') },
  { path: '/admin', title: `Painel Admin · ${PORTAL_NAME}`, render: createPendingPage('Painel de Curadoria') },
];

export function bootstrapApp(routes = APP_ROUTES) {
  const appRoot = document.getElementById('app');
  if (!appRoot) return null;

  const router = createRouter(routes, {
    async onRouteChange({ pathname, searchParams, matched }) {
      closeMomentModal();
      const pageContainer = renderAppShell(appRoot, { currentPath: pathname });

      if (!matched) {
        document.title = `Página não encontrada · ${PORTAL_NAME}`;
        pageContainer.appendChild(
          el('div', { className: 'container' }, [
            createEmptyState({
              title: 'Página não encontrada',
              description: 'O endereço acessado não existe ou foi movido.',
              ctaLabel: 'Voltar para o Início',
              ctaHref: '/',
            }),
          ]),
        );
        return;
      }

      document.title = matched.route.title || PORTAL_NAME;
      await matched.route.render({
        container: pageContainer,
        params: matched.params,
        searchParams,
        navigate: router.navigate,
      });
    },
  });

  router.start();
  return router;
}

if (typeof document !== 'undefined') {
  bootstrapApp();
}
