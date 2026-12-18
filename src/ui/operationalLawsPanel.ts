import type {
  OperationalLawsResult,
  OperationalStationInput,
  OperationalSystemInput,
} from '../models/index.ts';
import { escapeHtml, formatNumber, formatPercent, renderMath } from './mathFormat.ts';

function parseOptionalNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  return Number(trimmed);
}

function formatVariableLatex(variable: string): string {
  const knownSystem: Record<string, string> = {
    lambda0: '\\lambda_0',
    X0: 'X_0',
    R0: 'R_0',
    N0: 'N_0',
    NT: 'N_T',
    Nz: 'N_Z',
    A0: 'A_0',
    C0: 'C_0',
    T: 'T',
    Z: 'Z',
  };
  if (knownSystem[variable]) {
    return knownSystem[variable];
  }
  const match = /^([A-Za-z]+)_(.+)$/.exec(variable);
  if (match) {
    const [, sym, stId] = match;
    const mappedSym = sym === 'lambda' ? '\\lambda' : sym;
    const safeId = stId.replace(/[_\\{}#$%&^~]/g, '');
    return `${mappedSym}_{\\text{${safeId}}}`;
  }
  return `\\text{${variable.replace(/[_\\{}#$%&^~]/g, '')}}`;
}

const PRESETS: Record<string, { label: string; input: OperationalSystemInput }> = {
  prob2: {
    label: 'Problema 2 (Monitorización 1h)',
    input: {
      T: 3600,
      A0: 1450,
      C0: 1440,
      R0: 10,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'cpu', nombre: 'Procesador', Ai: 1450, Ci: 1440, Bi: 2880 }],
    },
  },
  prob3: {
    label: 'Problema 3 (Flujo forzado)',
    input: {
      T: 300,
      N0: 20,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'cpu', nombre: 'CPU', Bi: 210, Ci: 600, V: 6 }],
    },
  },
  prob4: {
    label: 'Problema 4 (Sistema interactivo)',
    input: {
      NT: 800,
      Z: 12,
      X0: 50,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [],
    },
  },
};

/**
 * Panel interactivo para explorar y resolver variables y leyes operacionales
 * paso a paso (Little, utilización, flujo forzado, equilibrio e interactiva).
 */
export class OperationalLawsPanelController {
  private readonly container: HTMLElement;
  private readonly onInputChange: (input: OperationalSystemInput) => void;
  private currentInput: OperationalSystemInput | null = null;
  private isEditingInternally = false;

  constructor(
    container: HTMLElement,
    onInputChange: (input: OperationalSystemInput) => void,
  ) {
    this.container = container;
    this.onInputChange = onInputChange;
  }

  public update(
    input: OperationalSystemInput,
    result: OperationalLawsResult | null,
    error: string | null,
  ): void {
    this.currentInput = input;

    if (this.isEditingInternally) {
      this.updateResultsSlot(result, error);
      return;
    }

    this.render(input, result, error);
  }

  private emitChange(next: OperationalSystemInput, preserveDom = true): void {
    this.isEditingInternally = preserveDom;
    this.onInputChange(next);
    this.isEditingInternally = false;
  }

  private render(
    input: OperationalSystemInput,
    result: OperationalLawsResult | null,
    error: string | null,
  ): void {
    const stations = input.estaciones ?? [];
    const st: OperationalStationInput = stations[0] ?? { id: 'cpu', nombre: 'Dispositivo' };

    const valAttr = (v: number | undefined): string =>
      v !== undefined && Number.isFinite(v) ? String(v) : '';

    this.container.innerHTML = `
      <div class="workspace-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Calculadora de leyes operacionales</h2>
              <p class="card-subtitle">Introduce las magnitudes conocidas (en segundos) y deja vacías las incógnitas.</p>
            </div>
          </div>

          <div class="form-section">
            <div class="example-pills">
              <span class="pill-label">Casos CESI:</span>
              ${Object.entries(PRESETS)
                .map(
                  ([key, p]) =>
                    `<button type="button" class="btn btn-sm" data-preset="${key}">${escapeHtml(p.label)}</button>`,
                )
                .join('')}
            </div>

            <div class="field">
              <span class="field-label">Variables globales del sistema (dispositivo 0)</span>
              <div class="form-row">
                <div class="field"><label class="field-label">Periodo T (s)</label><input class="input input-num" type="number" step="any" data-op-sys="T" value="${valAttr(input.T)}" /></div>
                <div class="field"><label class="field-label">Llegadas A₀</label><input class="input input-num" type="number" step="any" data-op-sys="A0" value="${valAttr(input.A0)}" /></div>
                <div class="field"><label class="field-label">Completados C₀</label><input class="input input-num" type="number" step="any" data-op-sys="C0" value="${valAttr(input.C0)}" /></div>
                <div class="field"><label class="field-label">Productividad X₀</label><input class="input input-num" type="number" step="any" data-op-sys="X0" value="${valAttr(input.X0)}" /></div>
                <div class="field"><label class="field-label">Respuesta R₀ (s)</label><input class="input input-num" type="number" step="any" data-op-sys="R0" value="${valAttr(input.R0)}" /></div>
                <div class="field"><label class="field-label">Trabajos N₀</label><input class="input input-num" type="number" step="any" data-op-sys="N0" value="${valAttr(input.N0)}" /></div>
                <div class="field"><label class="field-label">Usuarios N<sub>T</sub></label><input class="input input-num" type="number" step="any" data-op-sys="NT" value="${valAttr(input.NT)}" /></div>
                <div class="field"><label class="field-label">Reflexión Z (s)</label><input class="input input-num" type="number" step="any" data-op-sys="Z" value="${valAttr(input.Z)}" /></div>
              </div>
            </div>

            <div class="field">
              <div class="card-header" style="margin-bottom: 0.25rem;">
                <span class="field-label">Dispositivo / Estación principal</span>
                <label style="font-size: 0.82rem; display:inline-flex; gap:0.35rem; align-items:center;">
                  <input type="checkbox" data-op-flag="equilibrio" ${input.asumirEquilibrioFlujo !== false ? 'checked' : ''} />
                  Asumir equilibrio de flujo (λ = X)
                </label>
              </div>
              <div class="form-row">
                <div class="field"><label class="field-label">Llegadas A<sub>i</sub></label><input class="input input-num" type="number" step="any" data-op-st="Ai" value="${valAttr(st.Ai)}" /></div>
                <div class="field"><label class="field-label">Completados C<sub>i</sub></label><input class="input input-num" type="number" step="any" data-op-st="Ci" value="${valAttr(st.Ci)}" /></div>
                <div class="field"><label class="field-label">Ocupado B<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" data-op-st="Bi" value="${valAttr(st.Bi)}" /></div>
                <div class="field"><label class="field-label">Visitas V<sub>i</sub></label><input class="input input-num" type="number" step="any" data-op-st="V" value="${valAttr(st.V)}" /></div>
                <div class="field"><label class="field-label">Servicio S<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" data-op-st="S" value="${valAttr(st.S)}" /></div>
                <div class="field"><label class="field-label">Productividad X<sub>i</sub></label><input class="input input-num" type="number" step="any" data-op-st="X" value="${valAttr(st.X)}" /></div>
                <div class="field"><label class="field-label">Cola Q<sub>i</sub></label><input class="input input-num" type="number" step="any" data-op-st="Q" value="${valAttr(st.Q)}" /></div>
                <div class="field"><label class="field-label">Respuesta R<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" data-op-st="R" value="${valAttr(st.R)}" /></div>
              </div>
            </div>
          </div>
        </div>

        <div class="stack-col" data-slot="op-results"></div>
      </div>
    `;

    this.updateResultsSlot(result, error);
    this.bindEvents();
  }

  private updateResultsSlot(result: OperationalLawsResult | null, error: string | null): void {
    const slot = this.container.querySelector<HTMLElement>('[data-slot="op-results"]');
    if (!slot) return;

    if (error) {
      slot.innerHTML = `
        <div class="card">
          <h3 class="card-title" style="margin-bottom:0.5rem;">Error o inconsistencia operacional</h3>
          <div class="alert alert-danger">${escapeHtml(error)}</div>
        </div>
      `;
      return;
    }

    if (!result) return;

    const st = result.estaciones[0];
    const flowAlert =
      result.errorRelativoFlujoSistema !== undefined
        ? `<div class="alert ${result.equilibrioFlujoSistema ? 'alert-ok' : 'alert-warn'}">
            Equilibrio de flujo del sistema: error relativo ${formatPercent(result.errorRelativoFlujoSistema, 2)} (${result.equilibrioFlujoSistema ? 'válido ≤ 5 %' : 'desequilibrado > 5 %'}).
          </div>`
        : st?.errorRelativoFlujo !== undefined
          ? `<div class="alert ${st.equilibrioFlujo ? 'alert-ok' : 'alert-warn'}">
              Equilibrio de flujo en ${escapeHtml(st.nombre)}: error relativo ${formatPercent(st.errorRelativoFlujo, 2)} (${st.equilibrioFlujo ? 'válido ≤ 5 %' : 'desequilibrado > 5 %'}).
            </div>`
          : '';

    const pasosHtml =
      result.pasos.length > 0
        ? `
        <div class="formula-list">
          ${result.pasos
            .map(
              (p, idx) => `
              <div class="formula-item">
                <div class="formula-item-title">${idx + 1}. ${escapeHtml(p.ley)}</div>
                <div class="formula-render">${renderMath(`${formatVariableLatex(p.variable)} = ${formatNumber(p.valor, 4)}`)}</div>
                <div class="formula-note"><code>${escapeHtml(p.formula)}</code></div>
              </div>
            `,
            )
            .join('')}
        </div>
      `
        : '<p class="card-subtitle">Introduce al menos dos magnitudes relacionadas para deducir incógnitas.</p>';

    slot.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Variables deducidas</h3>
            <p class="card-subtitle">Resultados calculados en unidades coherentes (segundos y trabajos/s).</p>
          </div>
        </div>
        ${flowAlert}
        <div class="kpi-grid" style="margin-top: 0.75rem;">
          <div class="kpi-card"><span class="kpi-label">λ₀ / X₀</span><span class="kpi-value">${formatNumber(result.lambda0, 4)} / ${formatNumber(result.X0, 4)}</span></div>
          <div class="kpi-card"><span class="kpi-label">R₀ / N₀</span><span class="kpi-value">${formatNumber(result.R0, 4)} s / ${formatNumber(result.N0, 4)}</span></div>
          <div class="kpi-card"><span class="kpi-label">N<sub>T</sub> / N<sub>Z</sub></span><span class="kpi-value">${formatNumber(result.NT, 2)} / ${formatNumber(result.Nz, 3)}</span></div>
          ${
            st
              ? `
            <div class="kpi-card"><span class="kpi-label">Estación U / S</span><span class="kpi-value">${formatPercent(st.U, 1)} / ${formatNumber(st.S, 4)} s</span></div>
            <div class="kpi-card"><span class="kpi-label">Estación V / D</span><span class="kpi-value">${formatNumber(st.V, 3)} / ${formatNumber(st.D, 4)} s</span></div>
            <div class="kpi-card"><span class="kpi-label">Estación R / W / Q / N</span><span class="kpi-value" style="font-size:0.95rem;">${formatNumber(st.R, 4)} / ${formatNumber(st.W, 4)} / ${formatNumber(st.Q, 3)} / ${formatNumber(st.N, 3)}</span></div>
          `
              : ''
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Leyes operacionales aplicadas (${result.pasos.length} pasos)</h3>
            <p class="card-subtitle">Cadena de deducción bidireccional paso a paso.</p>
          </div>
        </div>
        ${pasosHtml}
      </div>
    `;
  }

  private bindEvents(): void {
    this.container.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PRESETS[btn.dataset.preset ?? ''];
        if (preset) {
          this.emitChange(JSON.parse(JSON.stringify(preset.input)) as OperationalSystemInput, false);
        }
      });
    });

    const eqCheck = this.container.querySelector<HTMLInputElement>('[data-op-flag="equilibrio"]');
    if (eqCheck) {
      eqCheck.addEventListener('change', () => {
        if (!this.currentInput) return;
        this.emitChange(
          { ...this.currentInput, asumirEquilibrioFlujo: eqCheck.checked },
          true,
        );
      });
    }

    this.container.querySelectorAll<HTMLInputElement>('[data-op-sys]').forEach((input) => {
      input.addEventListener('input', () => {
        if (!this.currentInput) return;
        const key = input.dataset.opSys as keyof OperationalSystemInput;
        const next: OperationalSystemInput = {
          ...this.currentInput,
          [key]: parseOptionalNum(input.value),
        };
        this.emitChange(next, true);
      });
    });

    this.container.querySelectorAll<HTMLInputElement>('[data-op-st]').forEach((input) => {
      input.addEventListener('input', () => {
        if (!this.currentInput) return;
        const key = input.dataset.opSt as keyof OperationalStationInput;
        const currentStations = this.currentInput.estaciones ?? [];
        const baseSt: OperationalStationInput = currentStations[0] ?? {
          id: 'cpu',
          nombre: 'Dispositivo',
        };
        const updatedSt: OperationalStationInput = {
          ...baseSt,
          [key]: parseOptionalNum(input.value),
        };
        this.emitChange(
          {
            ...this.currentInput,
            estaciones: [updatedSt, ...currentStations.slice(1)],
          },
          true,
        );
      });
    });
  }
}
