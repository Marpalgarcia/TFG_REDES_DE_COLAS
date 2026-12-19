import 'katex/dist/katex.min.css';
import './styles/main.css';

import { BULLETIN_PROBLEMS } from './data/bulletinProblems.ts';
import { BulletinPanelController } from './ui/bulletinPanel.ts';
import { renderCentralServerSvg } from './ui/centralServerSvg.ts';
import { ChartsPanelController } from './ui/chartsPanel.ts';
import { ComparePanelController } from './ui/comparePanel.ts';
import { escapeHtml } from './ui/mathFormat.ts';
import { NetworkFormController } from './ui/networkForm.ts';
import { OperationalLawsPanelController } from './ui/operationalLawsPanel.ts';
import { renderResultsPanel } from './ui/resultsPanel.ts';
import { type AppModeTab, type AppState, createAppStore } from './ui/state.ts';
import { downloadNetworkXml, openXmlFile } from './ui/xmlActions.ts';

export * from './models/index.ts';
export * from './persistence/index.ts';
export * from './engine/index.ts';

/**
 * Monta la aplicación web interactiva sobre el contenedor raíz `#app`.
 */
function mountApp(root: HTMLElement): void {
  const store = createAppStore('empty');

  root.innerHTML = `
    <div class="app-shell">
      <header class="app-header">
        <div class="app-header-inner">
          <div class="brand-block">
            <span class="brand-eyebrow">Universidad de Córdoba · EPSC · CESI</span>
            <h1 class="brand-title">Simulador de Redes de Colas y Análisis Operacional</h1>
          </div>
          <div class="header-actions">
            <input
              type="file"
              accept=".xml,application/xml,text/xml"
              class="sr-only"
              data-role="xml-file-input"
              aria-label="Seleccionar archivo XML de red de colas"
            />
            <button type="button" class="btn btn-header" data-action="open-xml">
              Abrir XML…
            </button>
            <button type="button" class="btn btn-header" data-action="save-xml">
              Guardar XML…
            </button>
          </div>
        </div>
      </header>

      <nav class="mode-nav-bar" aria-label="Modos de trabajo">
        <div class="mode-nav-inner">
          <div class="mode-tabs" role="tablist">
            <button
              type="button"
              class="mode-tab is-active"
              role="tab"
              aria-selected="true"
              data-mode-tab="simulador"
            >
              Simulador de red
            </button>
            <button
              type="button"
              class="mode-tab"
              role="tab"
              aria-selected="false"
              data-mode-tab="comparar"
            >
              Comparar (A vs. B)
            </button>
            <button
              type="button"
              class="mode-tab"
              role="tab"
              aria-selected="false"
              data-mode-tab="leyes"
            >
              Leyes operacionales
            </button>
          </div>
          <span class="badge badge-accent" data-role="active-model-badge"></span>
        </div>
      </nav>

      <main class="app-main">
        <div class="alert status-banner" data-role="status-banner" role="status" hidden>
          <span data-role="status-text"></span>
          <button
            type="button"
            class="status-banner-close"
            data-action="dismiss-status"
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>

        <section data-view="simulador" class="stack-col" aria-label="Simulador principal de red de colas">
          <div class="workspace-grid">
            <div class="stack-col">
              <div data-slot="bulletin-panel"></div>
              <div data-slot="network-form"></div>
            </div>
            <div class="stack-col">
              <div data-slot="central-server-svg"></div>
              <div data-slot="results-panel"></div>
            </div>
          </div>
          <div data-slot="charts-panel"></div>
        </section>

        <section data-view="comparar" hidden aria-label="Comparativa entre Escenario A y Escenario B">
          <div data-slot="compare-panel"></div>
        </section>

        <section data-view="leyes" hidden aria-label="Calculadora de leyes operacionales">
          <div data-slot="operational-laws-panel"></div>
        </section>
      </main>
    </div>
  `;

  const fileInput = root.querySelector<HTMLInputElement>('[data-role="xml-file-input"]');
  const openXmlBtn = root.querySelector<HTMLButtonElement>('[data-action="open-xml"]');
  const saveXmlBtn = root.querySelector<HTMLButtonElement>('[data-action="save-xml"]');
  const statusBanner = root.querySelector<HTMLElement>('[data-role="status-banner"]');
  const statusText = root.querySelector<HTMLElement>('[data-role="status-text"]');
  const dismissStatusBtn = root.querySelector<HTMLButtonElement>('[data-action="dismiss-status"]');
  const modelBadge = root.querySelector<HTMLElement>('[data-role="active-model-badge"]');

  const simulatorView = root.querySelector<HTMLElement>('[data-view="simulador"]');
  const compareView = root.querySelector<HTMLElement>('[data-view="comparar"]');
  const lawsView = root.querySelector<HTMLElement>('[data-view="leyes"]');

  const bulletinHost = root.querySelector<HTMLElement>('[data-slot="bulletin-panel"]');
  const formHost = root.querySelector<HTMLElement>('[data-slot="network-form"]');
  const svgHost = root.querySelector<HTMLElement>('[data-slot="central-server-svg"]');
  const resultsHost = root.querySelector<HTMLElement>('[data-slot="results-panel"]');
  const chartsHost = root.querySelector<HTMLElement>('[data-slot="charts-panel"]');
  const compareHost = root.querySelector<HTMLElement>('[data-slot="compare-panel"]');
  const lawsHost = root.querySelector<HTMLElement>('[data-slot="operational-laws-panel"]');

  if (
    !bulletinHost ||
    !formHost ||
    !svgHost ||
    !resultsHost ||
    !chartsHost ||
    !compareHost ||
    !lawsHost ||
    !simulatorView ||
    !compareView ||
    !lawsView
  ) {
    return;
  }

  const formController = new NetworkFormController(
    formHost,
    {
      onNetworkChange: (network) => store.setScenarioANetwork(network),
      onUnitChange: (unit) => store.setDisplayUnit(unit),
    },
    {
      title: 'Bloque 2 · Modo libre / probar tu red',
      subtitle: 'Introduce los parámetros de tu propia red con cálculo instantáneo.',
      showClearButton: true,
      onClear: () => {
        formController.setStationInputMode('vs');
        store.resetSimulatorToEmpty();
      },
    },
  );

  const bulletinController = new BulletinPanelController(bulletinHost, {
    onLoadProblem: (num, targetTab) => {
      const prob = BULLETIN_PROBLEMS.find((p) => p.numero === num);
      formController.setStationInputMode(prob?.usaModoDemanda ? 'demand' : 'vs');
      store.loadBulletinProblem(num, targetTab);
    },
  });

  const chartsController = new ChartsPanelController(chartsHost);

  const compareController = new ComparePanelController(compareHost, {
    onDuplicate: () => store.duplicateAToB(),
    onScenarioAChange: (network) => store.setScenarioANetwork(network),
    onScenarioBChange: (network) => store.setScenarioBNetwork(network),
    onLoadComparativeProblem: (num) => store.loadBulletinProblem(num, 'comparar'),
  });

  const lawsController = new OperationalLawsPanelController(lawsHost, {
    onInputChange: (input) => store.setOperationalInput(input),
    onLoadProblem: (num, subIdx) => store.loadBulletinProblem(num, 'leyes', subIdx),
    onReset: () => store.resetOperationalToEmpty(),
  });

  let previousTab: AppModeTab | null = null;

  const renderStatus = (status: AppState['statusMessage']): void => {
    if (!statusBanner || !statusText) return;
    if (!status) {
      statusBanner.hidden = true;
      return;
    }
    statusBanner.className = `alert status-banner alert-${status.type}`;
    statusText.innerHTML = escapeHtml(status.text);
    statusBanner.hidden = false;
  };

  const renderModelBadge = (state: AppState): void => {
    if (!modelBadge) return;
    const net = state.scenarioA.network;
    const modeLabel =
      net.tipo === 'abierta'
        ? 'Red abierta'
        : net.parametros.subtipo === 'batch'
          ? 'Cerrada batch'
          : 'Cerrada interactiva';
    const name = net.metadatos?.nombre?.trim();
    modelBadge.textContent = name ? `${modeLabel} · ${name}` : modeLabel;
  };

  const render = (state: AppState): void => {
    // Pestañas superiores
    root.querySelectorAll<HTMLButtonElement>('[data-mode-tab]').forEach((btn) => {
      const isActive = btn.dataset.modeTab === state.activeTab;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', String(isActive));
    });

    simulatorView.hidden = state.activeTab !== 'simulador';
    compareView.hidden = state.activeTab !== 'comparar';
    lawsView.hidden = state.activeTab !== 'leyes';

    renderStatus(state.statusMessage);
    renderModelBadge(state);

    // Liberar gráficas de vistas inactivas para evitar redimensionados erróneos de Canvas
    if (previousTab === 'simulador' && state.activeTab !== 'simulador') {
      chartsController.destroy();
    }
    if (previousTab === 'comparar' && state.activeTab !== 'comparar') {
      compareController.destroy();
    }

    if (state.activeTab === 'simulador') {
      bulletinController.update(state.activeProblem);
      formController.update(state.scenarioA, state.displayUnit, state.scenarioA.isEmpty ?? false);
      renderCentralServerSvg(svgHost, state.scenarioA, state.displayUnit);
      renderResultsPanel(
        resultsHost,
        state.scenarioA,
        state.displayUnit,
        state.resultsSubTab,
        (subTab) => store.setResultsSubTab(subTab),
        state.activeProblem,
      );
      chartsController.update(state.scenarioA, state.displayUnit);
    } else if (state.activeTab === 'comparar') {
      compareController.update(state.scenarioA, state.scenarioB, state.displayUnit);
    } else {
      lawsController.update(
        state.operationalInput,
        state.operationalResult,
        state.operationalError,
        state.operationalEmpty,
        state.activeProblem,
      );
    }

    previousTab = state.activeTab;
  };

  // Navegación por modos
  root.querySelectorAll<HTMLButtonElement>('[data-mode-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.modeTab as AppModeTab | undefined;
      if (tab) {
        store.setActiveTab(tab);
      }
    });
  });

  // Cierre de avisos
  dismissStatusBtn?.addEventListener('click', () => {
    store.setStatusMessage(null);
  });

  // Abrir XML
  openXmlBtn?.addEventListener('click', () => {
    fileInput?.click();
  });

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    openXmlFile(
      file,
      (network, fileName) => {
        if (network.metadatos?.unidadTiempo === 'ms') {
          store.setDisplayUnit('ms');
        } else if (network.metadatos?.unidadTiempo === 's') {
          store.setDisplayUnit('s');
        }
        store.setScenarioANetwork(network);
        store.setActiveTab('simulador');
        store.setStatusMessage({
          type: 'ok',
          text: `Archivo XML cargado correctamente: ${fileName}.`,
        });
      },
      (errorMessage) => {
        store.setStatusMessage({
          type: 'danger',
          text: `No se pudo abrir el archivo XML: ${errorMessage}`,
        });
      },
    );
  });

  // Guardar XML
  saveXmlBtn?.addEventListener('click', () => {
    const current = store.getState().scenarioA;
    if (current.errors.length > 0) {
      store.setStatusMessage({
        type: 'danger',
        text: 'Corrige los errores de validación de la red antes de guardar el archivo XML.',
      });
      return;
    }

    try {
      downloadNetworkXml(current.network);
      const name = current.network.metadatos?.nombre?.trim() || `red_${current.network.tipo}`;
      store.setStatusMessage({
        type: 'ok',
        text: `Archivo XML exportado correctamente (${name}).`,
      });
    } catch (err) {
      store.setStatusMessage({
        type: 'danger',
        text: `Error al exportar el XML: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  store.subscribe(render);
  render(store.getState());
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('app');
  if (root) {
    mountApp(root);
  }
}
