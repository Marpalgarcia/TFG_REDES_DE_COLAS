import type { QueueingNetwork, ServerType, TimeUnit } from '../models/index.ts';
import {
  escapeHtml,
  inputValueToSeconds,
  secondsToInputValue,
} from './mathFormat.ts';
import {
  type ExampleKey,
  type ScenarioEvaluation,
  convertNetworkMode,
  createDefaultStation,
} from './state.ts';

export interface NetworkFormCallbacks {
  onNetworkChange: (network: QueueingNetwork) => void;
  onUnitChange?: (unit: TimeUnit) => void;
  onLoadExample?: (key: ExampleKey) => void;
}

export interface NetworkFormOptions {
  title?: string;
  compact?: boolean;
  showExamples?: boolean;
  showUnitSelector?: boolean;
}

function getCurrentMode(
  network: QueueingNetwork,
): 'abierta' | 'cerrada_batch' | 'cerrada_interactiva' {
  if (network.tipo === 'abierta') return 'abierta';
  return network.parametros.subtipo === 'batch' ? 'cerrada_batch' : 'cerrada_interactiva';
}

function sanitizeRawNumber(raw: string): number {
  if (raw.trim() === '') return Number.NaN;
  return Number(raw);
}

/**
 * Controlador de formulario editable para una red de colas (parámetros y estaciones)
 * que preserva el foco mientras el usuario escribe en inputs numéricos o de texto.
 */
export class NetworkFormController {
  private readonly container: HTMLElement;
  private readonly callbacks: NetworkFormCallbacks;
  private readonly options: NetworkFormOptions;
  private currentNetwork: QueueingNetwork | null = null;
  private currentUnit: TimeUnit = 's';
  private isEditingInternally = false;

  constructor(
    container: HTMLElement,
    callbacks: NetworkFormCallbacks,
    options: NetworkFormOptions = {},
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.options = options;
  }

  public update(evaluation: ScenarioEvaluation, unit: TimeUnit): void {
    const unitChanged = unit !== this.currentUnit;
    this.currentNetwork = evaluation.network;
    this.currentUnit = unit;

    if (this.isEditingInternally && !unitChanged) {
      this.updateValidationBox(evaluation.errors);
      return;
    }

    this.render(evaluation.network, evaluation.errors, unit);
  }

  private updateValidationBox(errors: string[]): void {
    const box = this.container.querySelector<HTMLElement>('[data-role="validation-box"]');
    if (!box) return;
    if (errors.length === 0) {
      box.innerHTML = '';
      box.style.display = 'none';
      return;
    }
    box.style.display = 'flex';
    box.innerHTML = `
      <strong>Revisa los datos introducidos:</strong>
      <ul>${errors.map((err) => `<li>${escapeHtml(err)}</li>`).join('')}</ul>
    `;
  }

  private emitNetworkUpdate(next: QueueingNetwork, preserveDom = true): void {
    this.isEditingInternally = preserveDom;
    this.callbacks.onNetworkChange(next);
    this.isEditingInternally = false;
  }

  private render(network: QueueingNetwork, errors: string[], unit: TimeUnit): void {
    const mode = getCurrentMode(network);
    const title = this.options.title ?? 'Configuración de la red';
    const showExamples = this.options.showExamples ?? true;
    const showUnitSelector = this.options.showUnitSelector ?? true;
    const compact = this.options.compact ?? false;

    const modelName = network.metadatos?.nombre ?? '';

    const paramsHtml =
      network.tipo === 'abierta'
        ? `
          <div class="field">
            <label class="field-label" for="${compact ? 'cmp-' : ''}input-lambda0">
              Tasa de llegada externa λ₀ (trab/s)
            </label>
            <input
              id="${compact ? 'cmp-' : ''}input-lambda0"
              class="input input-num"
              type="number"
              step="any"
              min="0"
              data-field="lambda0"
              value="${Number.isFinite(network.parametros.tasaLlegada) ? network.parametros.tasaLlegada : ''}"
            />
          </div>
        `
        : `
          <div class="field">
            <label class="field-label" for="${compact ? 'cmp-' : ''}input-nt">
              Trabajos en la red N<sub>T</sub>
            </label>
            <input
              id="${compact ? 'cmp-' : ''}input-nt"
              class="input input-num"
              type="number"
              step="1"
              min="1"
              data-field="nt"
              value="${Number.isFinite(network.parametros.numeroTrabajos) ? network.parametros.numeroTrabajos : ''}"
            />
          </div>
          <div class="field">
            <label class="field-label" for="${compact ? 'cmp-' : ''}input-z">
              Tiempo de reflexión Z (${unit})
            </label>
            <input
              id="${compact ? 'cmp-' : ''}input-z"
              class="input input-num"
              type="number"
              step="any"
              min="0"
              data-field="z"
              ${mode === 'cerrada_batch' ? 'disabled' : ''}
              value="${mode === 'cerrada_batch' ? 0 : Number.isFinite(network.parametros.tiempoReflexion) ? secondsToInputValue(network.parametros.tiempoReflexion, unit) : ''}"
            />
          </div>
        `;

    const stationsRows = network.estaciones
      .map((st, idx) => {
        const isDelay = st.tipoServidor === 'retardo';
        const isUnique = st.tipoServidor === 'unico';
        const siDisplay = Number.isFinite(st.tiempoServicio)
          ? secondsToInputValue(st.tiempoServicio, unit)
          : '';
        return `
          <tr data-station-idx="${idx}">
            <td>
              <input
                class="input"
                type="text"
                data-st-field="nombre"
                aria-label="Nombre de estación ${idx + 1}"
                value="${escapeHtml(st.nombre)}"
              />
            </td>
            ${
              compact
                ? ''
                : `
              <td>
                <select class="select" data-st-field="tipoServidor" aria-label="Tipo de servidor ${idx + 1}">
                  <option value="unico" ${st.tipoServidor === 'unico' ? 'selected' : ''}>1 servidor</option>
                  <option value="multiservidor" ${st.tipoServidor === 'multiservidor' ? 'selected' : ''}>Multiservidor</option>
                  <option value="retardo" ${st.tipoServidor === 'retardo' ? 'selected' : ''}>Retardo (∞)</option>
                </select>
              </td>
              <td>
                <input
                  class="input input-num"
                  type="number"
                  step="1"
                  min="${st.tipoServidor === 'multiservidor' ? 2 : 1}"
                  data-st-field="numeroServidores"
                  aria-label="Número de servidores ${idx + 1}"
                  ${isUnique || isDelay ? 'disabled' : ''}
                  value="${isDelay ? 1 : st.numeroServidores}"
                  title="${isDelay ? 'Infinitos servidores' : ''}"
                />
              </td>
            `
            }
            <td>
              <input
                class="input input-num"
                type="number"
                step="any"
                min="0"
                data-st-field="razonVisita"
                aria-label="Razón de visita ${idx + 1}"
                value="${Number.isFinite(st.razonVisita) ? st.razonVisita : ''}"
              />
            </td>
            <td>
              <input
                class="input input-num"
                type="number"
                step="any"
                min="0"
                data-st-field="tiempoServicio"
                aria-label="Tiempo de servicio ${idx + 1}"
                value="${siDisplay}"
              />
            </td>
            <td>
              <button
                type="button"
                class="btn btn-sm btn-danger-ghost"
                data-action="remove-station"
                data-idx="${idx}"
                ${network.estaciones.length <= 1 ? 'disabled' : ''}
                title="Eliminar estación"
              >
                ✕
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    this.container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${escapeHtml(title)}</h2>
            <p class="card-subtitle">Edita parámetros y dispositivos con cálculo instantáneo.</p>
          </div>
          ${
            showUnitSelector
              ? `
            <div class="field" style="min-width: 115px;">
              <label class="field-label" for="unit-selector">Unidad S<sub>i</sub> / Z</label>
              <select id="unit-selector" class="select" data-action="unit-select">
                <option value="s" ${unit === 's' ? 'selected' : ''}>Segundos (s)</option>
                <option value="ms" ${unit === 'ms' ? 'selected' : ''}>Milisegundos (ms)</option>
              </select>
            </div>
          `
              : ''
          }
        </div>

        <div class="form-section">
          ${
            showExamples
              ? `
            <div class="example-pills">
              <span class="pill-label">Ejemplos CESI:</span>
              <button type="button" class="btn btn-sm" data-action="load-example" data-example="abierta">
                Red abierta (Prob. 5)
              </button>
              <button type="button" class="btn btn-sm" data-action="load-example" data-example="cerrada">
                Red cerrada interactiva (solvenet)
              </button>
            </div>
          `
              : ''
          }

          ${
            compact
              ? ''
              : `
            <div class="field">
              <label class="field-label" for="input-model-name">Nombre del modelo</label>
              <input
                id="input-model-name"
                class="input"
                type="text"
                data-field="nombre"
                placeholder="Nombre descriptivo del sistema"
                value="${escapeHtml(modelName)}"
              />
            </div>
          `
          }

          <div class="field">
            <span class="field-label">Tipo de red de colas</span>
            <div class="segmented-control" role="group" aria-label="Tipo de red">
              <button type="button" class="segmented-btn ${mode === 'abierta' ? 'is-active' : ''}" data-action="set-mode" data-mode="abierta">
                Abierta (λ₀)
              </button>
              <button type="button" class="segmented-btn ${mode === 'cerrada_batch' ? 'is-active' : ''}" data-action="set-mode" data-mode="cerrada_batch">
                Cerrada Batch
              </button>
              <button type="button" class="segmented-btn ${mode === 'cerrada_interactiva' ? 'is-active' : ''}" data-action="set-mode" data-mode="cerrada_interactiva">
                Interactiva (Z)
              </button>
            </div>
          </div>

          <div class="form-row">
            ${paramsHtml}
          </div>

          <div class="field">
            <div class="card-header" style="margin-bottom: 0.35rem;">
              <span class="field-label">Estaciones de servicio (${network.estaciones.length})</span>
              <button type="button" class="btn btn-sm btn-primary" data-action="add-station">
                + Añadir estación
              </button>
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th>Dispositivo</th>
                    ${compact ? '' : '<th>Tipo</th><th class="num-cell">Serv.</th>'}
                    <th class="num-cell">Visitas V<sub>i</sub></th>
                    <th class="num-cell">Servicio S<sub>i</sub> (${unit})</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${stationsRows}
                </tbody>
              </table>
            </div>
          </div>

          <div class="alert alert-danger" data-role="validation-box" style="display: none;"></div>
        </div>
      </div>
    `;

    this.updateValidationBox(errors);
    this.bindEvents();
  }

  private bindEvents(): void {
    this.container.querySelectorAll<HTMLButtonElement>('[data-action="load-example"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.example as ExampleKey | undefined;
        if (key && this.callbacks.onLoadExample) {
          this.callbacks.onLoadExample(key);
        }
      });
    });

    const unitSelect = this.container.querySelector<HTMLSelectElement>('[data-action="unit-select"]');
    if (unitSelect && this.callbacks.onUnitChange) {
      unitSelect.addEventListener('change', () => {
        this.callbacks.onUnitChange?.(unitSelect.value as TimeUnit);
      });
    }

    this.container.querySelectorAll<HTMLButtonElement>('[data-action="set-mode"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.currentNetwork) return;
        const mode = btn.dataset.mode as 'abierta' | 'cerrada_batch' | 'cerrada_interactiva';
        const converted = convertNetworkMode(this.currentNetwork, mode);
        this.emitNetworkUpdate(converted, false);
      });
    });

    const addBtn = this.container.querySelector<HTMLButtonElement>('[data-action="add-station"]');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (!this.currentNetwork) return;
        const next: QueueingNetwork = {
          ...this.currentNetwork,
          estaciones: [
            ...this.currentNetwork.estaciones,
            createDefaultStation(this.currentNetwork.estaciones),
          ],
        };
        this.emitNetworkUpdate(next, false);
      });
    }

    this.container.querySelectorAll<HTMLButtonElement>('[data-action="remove-station"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this.currentNetwork || this.currentNetwork.estaciones.length <= 1) return;
        const idx = Number(btn.dataset.idx);
        const next: QueueingNetwork = {
          ...this.currentNetwork,
          estaciones: this.currentNetwork.estaciones.filter((_, i) => i !== idx),
        };
        this.emitNetworkUpdate(next, false);
      });
    });

    // Inputs globales
    this.container.querySelectorAll<HTMLInputElement>('[data-field]').forEach((input) => {
      input.addEventListener('input', () => {
        if (!this.currentNetwork) return;
        const field = input.dataset.field;
        const next = JSON.parse(JSON.stringify(this.currentNetwork)) as QueueingNetwork;

        if (field === 'nombre') {
          next.metadatos = {
            nombre: input.value,
            unidadTiempo: next.metadatos?.unidadTiempo ?? 's',
            ...(next.metadatos?.descripcion ? { descripcion: next.metadatos.descripcion } : {}),
            ...(next.metadatos?.autor ? { autor: next.metadatos.autor } : {}),
            ...(next.metadatos?.fuente ? { fuente: next.metadatos.fuente } : {}),
          };
        } else if (field === 'lambda0' && next.tipo === 'abierta') {
          next.parametros.tasaLlegada = sanitizeRawNumber(input.value);
        } else if (field === 'nt' && next.tipo === 'cerrada') {
          next.parametros.numeroTrabajos = sanitizeRawNumber(input.value);
        } else if (field === 'z' && next.tipo === 'cerrada') {
          const val = sanitizeRawNumber(input.value);
          next.parametros.tiempoReflexion = Number.isFinite(val)
            ? inputValueToSeconds(val, this.currentUnit)
            : val;
        }

        this.emitNetworkUpdate(next, true);
      });
    });

    // Inputs y selects de estaciones
    this.container.querySelectorAll<HTMLElement>('tr[data-station-idx]').forEach((row) => {
      const idx = Number(row.dataset.stationIdx);

      row.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-st-field]').forEach((el) => {
        const eventName = el.tagName === 'SELECT' ? 'change' : 'input';
        el.addEventListener(eventName, () => {
          if (!this.currentNetwork) return;
          const field = el.dataset.stField;
          const next = JSON.parse(JSON.stringify(this.currentNetwork)) as QueueingNetwork;
          const station = next.estaciones[idx];
          if (!station) return;

          if (field === 'nombre') {
            station.nombre = (el as HTMLInputElement).value;
            this.emitNetworkUpdate(next, true);
            return;
          }

          if (field === 'tipoServidor') {
            const newType = (el as HTMLSelectElement).value as ServerType;
            station.tipoServidor = newType;
            if (newType === 'unico' || newType === 'retardo') {
              station.numeroServidores = 1;
            } else if (station.numeroServidores < 2) {
              station.numeroServidores = 2;
            }
            this.emitNetworkUpdate(next, false);
            return;
          }

          const val = sanitizeRawNumber((el as HTMLInputElement).value);
          if (field === 'numeroServidores') {
            station.numeroServidores = val;
          } else if (field === 'razonVisita') {
            station.razonVisita = val;
          } else if (field === 'tiempoServicio') {
            station.tiempoServicio = Number.isFinite(val)
              ? inputValueToSeconds(val, this.currentUnit)
              : val;
          }
          this.emitNetworkUpdate(next, true);
        });
      });
    });
  }
}
