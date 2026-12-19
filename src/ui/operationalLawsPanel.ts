import { BULLETIN_PROBLEMS } from '../data/bulletinProblems.ts';
import type {
  BulletinProblem,
  OperationalLawsResult,
  OperationalResolutionStep,
  OperationalStationInput,
  OperationalSystemInput,
} from '../models/index.ts';
import { escapeHtml, formatNumber, formatPercent, renderMath } from './mathFormat.ts';

function parseOptionalNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '') return undefined;
  return Number(trimmed);
}

function getVariableUnitAndMeaning(variable: string): {
  symbolLatex: string;
  unit: string;
  meaning: string;
} {
  const sysMap: Record<string, { symbolLatex: string; unit: string; meaning: string }> = {
    lambda0: {
      symbolLatex: '\\lambda_0',
      unit: 'trab/s',
      meaning: 'Tasa media a la que llegan peticiones al sistema.',
    },
    tau0: {
      symbolLatex: '\\tau_0',
      unit: 's',
      meaning: 'Tiempo medio entre dos llegadas consecutivas al sistema.',
    },
    X0: {
      symbolLatex: 'X_0',
      unit: 'trab/s',
      meaning: 'Productividad: ritmo al que el sistema completa trabajos.',
    },
    R0: {
      symbolLatex: 'R_0',
      unit: 's',
      meaning: 'Tiempo medio de respuesta percibido por cada trabajo en el sistema.',
    },
    N0: {
      symbolLatex: 'N_0',
      unit: 'trabajos',
      meaning: 'Número medio de trabajos activos simultáneamente dentro del sistema.',
    },
    NT: {
      symbolLatex: 'N_T',
      unit: 'usuarios',
      meaning: 'Población total de usuarios o trabajos en el sistema interactivo.',
    },
    Nz: {
      symbolLatex: 'N_Z',
      unit: 'usuarios',
      meaning: 'Número medio de usuarios en fase de reflexión (en los terminales).',
    },
    Z: {
      symbolLatex: 'Z',
      unit: 's',
      meaning: 'Tiempo medio de reflexión de cada usuario entre peticiones.',
    },
    A0: { symbolLatex: 'A_0', unit: 'trabajos', meaning: 'Total de llegadas observadas.' },
    C0: { symbolLatex: 'C_0', unit: 'trabajos', meaning: 'Total de trabajos completados.' },
    T: { symbolLatex: 'T', unit: 's', meaning: 'Duración del intervalo de observación.' },
  };

  if (sysMap[variable]) {
    return sysMap[variable];
  }

  const match = /^([A-Za-z]+)_(.+)$/.exec(variable);
  if (match) {
    const [, sym, stId] = match;
    const safeId = stId.replace(/[_\\{}#$%&^~]/g, '');
    const mappedSym = sym === 'lambda' ? '\\lambda' : sym;
    const symbolLatex = `${mappedSym}_{\\text{${safeId}}}`;

    const stMeta: Record<string, { unit: string; meaning: string }> = {
      lambda: { unit: 'visitas/s', meaning: 'Tasa media de llegada de visitas al dispositivo.' },
      tau: { unit: 's', meaning: 'Tiempo medio entre llegadas consecutivas al dispositivo.' },
      X: { unit: 'visitas/s', meaning: 'Productividad del dispositivo (operaciones o ráfagas por segundo).' },
      U: { unit: '(fracción)', meaning: 'Fracción de tiempo que el dispositivo permanece ocupado.' },
      S: { unit: 's', meaning: 'Tiempo medio de servicio por cada visita al dispositivo.' },
      W: { unit: 's', meaning: 'Tiempo medio de espera en cola antes de ser atendido.' },
      R: { unit: 's', meaning: 'Tiempo de respuesta del dispositivo por visita (espera + servicio).' },
      Q: { unit: 'peticiones', meaning: 'Número medio de peticiones esperando en la cola.' },
      N: { unit: 'peticiones', meaning: 'Número medio de peticiones en la estación (cola + servicio).' },
      V: { unit: 'visitas/trab', meaning: 'Razón de visita: visitas medias al dispositivo por cada trabajo.' },
      D: { unit: 's', meaning: 'Demanda de servicio: tiempo total de dispositivo consumido por trabajo.' },
    };

    const meta = stMeta[sym] ?? { unit: '', meaning: 'Variable operacional de la estación.' };
    return { symbolLatex, ...meta };
  }

  return {
    symbolLatex: `\\text{${variable.replace(/[_\\{}#$%&^~]/g, '')}}`,
    unit: '',
    meaning: 'Magnitud deducida mediante leyes operacionales.',
  };
}

function formatStepDetails(step: OperationalResolutionStep): {
  inputsText: string;
  substitutionLatex: string;
  resultText: string;
  meaning: string;
} {
  const meta = getVariableUnitAndMeaning(step.variable);
  const formattedVal =
    step.variable.startsWith('U_')
      ? `${formatNumber(step.valor, 4)} (${formatPercent(step.valor, 1)})`
      : `${formatNumber(step.valor, 4)}${meta.unit ? ` ${meta.unit}` : ''}`;

  const parts = step.formula.split('=').map((s) => s.trim());
  const exprPart = parts.length >= 2 ? parts[1] : step.formula;
  const numPart = parts.length >= 3 ? parts[2] : '';

  const latexExpr = (raw: string): string =>
    raw
      .replace(/\*/g, ' \\cdot ')
      .replace(/lambda_0/g, '\\lambda_0')
      .replace(/tau_0/g, '\\tau_0')
      .replace(/([A-Za-z]+)_([A-Za-z0-9]+)/g, '$1_{\\text{$2}}');

  const substitutionLatex = numPart
    ? `${meta.symbolLatex} = ${latexExpr(exprPart)} = ${latexExpr(numPart)} = ${formatNumber(step.valor, 4)}`
    : `${meta.symbolLatex} = ${latexExpr(exprPart)} = ${formatNumber(step.valor, 4)}`;

  const inputsText = exprPart
    .replace(/[()+\-*/]/g, ' ')
    .split(/\s+/)
    .filter((tok) => /^[A-Za-z]/.test(tok))
    .filter((tok, idx, arr) => arr.indexOf(tok) === idx)
    .join(', ');

  return {
    inputsText: inputsText || 'Datos directos',
    substitutionLatex,
    resultText: formattedVal,
    meaning: meta.meaning,
  };
}

/**
 * Panel interactivo para explorar y resolver variables y leyes operacionales
 * paso a paso (Little, utilización, flujo forzado, equilibrio e interactiva).
 */
export class OperationalLawsPanelController {
  private readonly container: HTMLElement;
  private readonly callbacks: {
    onInputChange: (input: OperationalSystemInput) => void;
    onLoadProblem: (problemNumber: number, subcaseIdx?: number) => void;
    onReset: () => void;
  };
  private currentInput: OperationalSystemInput | null = null;
  private selectedProblemNum: number | null = null;
  private showSolution = false;
  private isEditingInternally = false;

  constructor(
    container: HTMLElement,
    callbacks: {
      onInputChange: (input: OperationalSystemInput) => void;
      onLoadProblem: (problemNumber: number, subcaseIdx?: number) => void;
      onReset: () => void;
    },
  ) {
    this.container = container;
    this.callbacks = callbacks;
  }

  public update(
    input: OperationalSystemInput,
    result: OperationalLawsResult | null,
    error: string | null,
    isEmpty = false,
    activeProblem: BulletinProblem | null = null,
  ): void {
    this.currentInput = input;
    if (
      activeProblem &&
      (activeProblem.casoOperacional || activeProblem.subcasosOperacionales?.length)
    ) {
      this.selectedProblemNum = activeProblem.numero;
    }

    if (this.isEditingInternally) {
      this.updateResultsSlot(result, error, isEmpty);
      return;
    }

    this.render(input, result, error, isEmpty, activeProblem);
  }

  private emitChange(next: OperationalSystemInput, preserveDom = true): void {
    this.isEditingInternally = preserveDom;
    this.callbacks.onInputChange(next);
    this.isEditingInternally = false;
  }

  private render(
    input: OperationalSystemInput,
    result: OperationalLawsResult | null,
    error: string | null,
    isEmpty: boolean,
    activeProblem: BulletinProblem | null,
  ): void {
    const stations = input.estaciones ?? [];
    const st: OperationalStationInput = stations[0] ?? { id: 'dispositivo_1', nombre: 'Dispositivo' };
    const opProblems = BULLETIN_PROBLEMS.filter(
      (p) => p.casoOperacional || (p.subcasosOperacionales && p.subcasosOperacionales.length > 0),
    );
    const selectedProblem =
      opProblems.find((p) => p.numero === this.selectedProblemNum) ??
      (activeProblem && opProblems.some((p) => p.numero === activeProblem.numero)
        ? activeProblem
        : null);

    const valAttr = (v: number | undefined): string =>
      v !== undefined && Number.isFinite(v) ? String(v) : '';

    const bulletinBlockHtml = `
      <div class="card mode-block mode-block-bulletin">
        <div class="card-header" style="margin-bottom:0.65rem;">
          <div>
            <span class="block-eyebrow">Bloque 1 · Consulta y demostración</span>
            <h2 class="card-title">Ejercicios resueltos del boletín</h2>
          </div>
        </div>
        <div class="form-section" style="gap:0.7rem;">
          <select class="select" data-role="op-bulletin-select" aria-label="Seleccionar ejercicio de leyes operacionales">
            <option value="">— Selecciona un ejercicio del boletín —</option>
            ${opProblems
              .map(
                (p) =>
                  `<option value="${p.numero}" ${selectedProblem?.numero === p.numero ? 'selected' : ''}>Prob. ${p.numero} (${p.origen === 'resuelto' ? 'Resuelto' : 'Propuesto'}) · ${escapeHtml(p.titulo)}</option>`,
              )
              .join('')}
          </select>

          ${
            selectedProblem
              ? `
            <div class="bulletin-detail">
              <p class="bulletin-statement">${escapeHtml(selectedProblem.enunciado)}</p>
              ${
                selectedProblem.notaCompatibilidad
                  ? `<div class="alert alert-info" style="font-size:0.82rem;">${escapeHtml(selectedProblem.notaCompatibilidad)}</div>`
                  : ''
              }
              <div class="bulletin-actions">
                ${
                  selectedProblem.subcasosOperacionales && selectedProblem.subcasosOperacionales.length > 0
                    ? selectedProblem.subcasosOperacionales
                        .map(
                          (sub, idx) =>
                            `<button type="button" class="btn btn-sm btn-primary" data-load-op-prob="${selectedProblem.numero}" data-subcase="${idx}">${escapeHtml(sub.etiqueta)}</button>`,
                        )
                        .join('')
                    : `<button type="button" class="btn btn-sm btn-primary" data-load-op-prob="${selectedProblem.numero}">Cargar datos del ejercicio</button>`
                }
                <button type="button" class="btn btn-sm" data-action="toggle-op-solution">
                  ${this.showSolution ? 'Ocultar solución' : 'Ver solución esperada'}
                </button>
              </div>
              ${
                this.showSolution
                  ? `
                <div class="bulletin-solutions">
                  <strong>Solución de referencia:</strong>
                  <ul>
                    ${selectedProblem.apartados
                      .map(
                        (ap) => `
                      <li>
                        <strong>(${escapeHtml(ap.apartado)})</strong> ${escapeHtml(ap.enunciado)}
                        ${ap.respuestaEsperada ? `<div class="solution-expected">→ ${escapeHtml(ap.respuestaEsperada)}</div>` : ''}
                      </li>
                    `,
                      )
                      .join('')}
                  </ul>
                </div>
              `
                  : ''
              }
            </div>
          `
              : `<p class="card-subtitle">Elige un problema para ver su enunciado y cargar sus datos en la calculadora.</p>`
          }
        </div>
      </div>
    `;

    this.container.innerHTML = `
      <div class="workspace-grid">
        <div class="stack-col">
          ${bulletinBlockHtml}

          <div class="card">
            <div class="card-header">
              <div>
                <span class="block-eyebrow">Bloque 2 · Modo libre</span>
                <h2 class="card-title">Resolver mi caso</h2>
                <p class="card-subtitle">Introduce las magnitudes conocidas (en segundos) y deja vacías las incógnitas.</p>
              </div>
              <button type="button" class="btn btn-sm" data-action="clear-op">Limpiar</button>
            </div>

            <div class="form-section">
              <div class="field">
                <span class="field-label">Variables globales del sistema (dispositivo 0)</span>
                <div class="form-row">
                  <div class="field"><label class="field-label">Periodo T (s)</label><input class="input input-num" type="number" step="any" placeholder="Ej. 300" data-op-sys="T" value="${valAttr(input.T)}" /></div>
                  <div class="field"><label class="field-label">Llegadas A₀</label><input class="input input-num" type="number" step="any" placeholder="Ej. 1450" data-op-sys="A0" value="${valAttr(input.A0)}" /></div>
                  <div class="field"><label class="field-label">Completados C₀</label><input class="input input-num" type="number" step="any" placeholder="Ej. 1440" data-op-sys="C0" value="${valAttr(input.C0)}" /></div>
                  <div class="field"><label class="field-label">Productividad X₀</label><input class="input input-num" type="number" step="any" placeholder="trab/s" data-op-sys="X0" value="${valAttr(input.X0)}" /></div>
                  <div class="field"><label class="field-label">Respuesta R₀ (s)</label><input class="input input-num" type="number" step="any" placeholder="s" data-op-sys="R0" value="${valAttr(input.R0)}" /></div>
                  <div class="field"><label class="field-label">Trabajos N₀</label><input class="input input-num" type="number" step="any" placeholder="trab" data-op-sys="N0" value="${valAttr(input.N0)}" /></div>
                  <div class="field"><label class="field-label">Usuarios N<sub>T</sub></label><input class="input input-num" type="number" step="any" placeholder="usuarios" data-op-sys="NT" value="${valAttr(input.NT)}" /></div>
                  <div class="field"><label class="field-label">Reflexión Z (s)</label><input class="input input-num" type="number" step="any" placeholder="s" data-op-sys="Z" value="${valAttr(input.Z)}" /></div>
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
                  <div class="field"><label class="field-label">Llegadas A<sub>i</sub></label><input class="input input-num" type="number" step="any" placeholder="pet" data-op-st="Ai" value="${valAttr(st.Ai)}" /></div>
                  <div class="field"><label class="field-label">Completados C<sub>i</sub></label><input class="input input-num" type="number" step="any" placeholder="pet" data-op-st="Ci" value="${valAttr(st.Ci)}" /></div>
                  <div class="field"><label class="field-label">Ocupado B<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" placeholder="s" data-op-st="Bi" value="${valAttr(st.Bi)}" /></div>
                  <div class="field"><label class="field-label">Visitas V<sub>i</sub></label><input class="input input-num" type="number" step="any" placeholder="adim." data-op-st="V" value="${valAttr(st.V)}" /></div>
                  <div class="field"><label class="field-label">Servicio S<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" placeholder="s" data-op-st="S" value="${valAttr(st.S)}" /></div>
                  <div class="field"><label class="field-label">Productividad X<sub>i</sub></label><input class="input input-num" type="number" step="any" placeholder="vis/s" data-op-st="X" value="${valAttr(st.X)}" /></div>
                  <div class="field"><label class="field-label">Cola Q<sub>i</sub></label><input class="input input-num" type="number" step="any" placeholder="pet" data-op-st="Q" value="${valAttr(st.Q)}" /></div>
                  <div class="field"><label class="field-label">Respuesta R<sub>i</sub> (s)</label><input class="input input-num" type="number" step="any" placeholder="s" data-op-st="R" value="${valAttr(st.R)}" /></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="stack-col" data-slot="op-results"></div>
      </div>
    `;

    this.updateResultsSlot(result, error, isEmpty);
    this.bindEvents(activeProblem);
  }

  private updateResultsSlot(
    result: OperationalLawsResult | null,
    error: string | null,
    isEmpty: boolean,
  ): void {
    const slot = this.container.querySelector<HTMLElement>('[data-slot="op-results"]');
    if (!slot) return;

    if (isEmpty) {
      slot.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Resultados y deducción paso a paso</h3>
              <p class="card-subtitle">Introduce al menos dos magnitudes relacionadas en «Resolver mi caso» o carga un ejercicio del boletín.</p>
            </div>
          </div>
        </div>
      `;
      return;
    }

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
            .map((p, idx) => {
              const info = formatStepDetails(p);
              return `
              <div class="op-step-card">
                <div class="op-step-header">
                  <span class="op-step-title">${idx + 1}. ${escapeHtml(p.ley)}</span>
                  <span class="badge badge-ok">${escapeHtml(info.resultText)}</span>
                </div>
                <div class="op-step-meta">
                  <span><strong>Entran:</strong> ${escapeHtml(info.inputsText)}</span>
                </div>
                <div class="formula-render">${renderMath(info.substitutionLatex)}</div>
                <div class="op-step-meaning">${escapeHtml(info.meaning)}</div>
              </div>
            `;
            })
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
            <h3 class="card-title">Resolución paso a paso (${result.pasos.length} pasos)</h3>
            <p class="card-subtitle">Datos de entrada, ley aplicada, sustitución numérica, resultado con unidades y significado.</p>
          </div>
        </div>
        ${pasosHtml}
      </div>
    `;
  }

  private bindEvents(activeProblem: BulletinProblem | null): void {
    const select = this.container.querySelector<HTMLSelectElement>('[data-role="op-bulletin-select"]');
    select?.addEventListener('change', () => {
      const num = Number(select.value);
      this.selectedProblemNum = Number.isFinite(num) && num > 0 ? num : null;
      if (this.currentInput) {
        this.render(this.currentInput, null, null, true, activeProblem);
      }
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-load-op-prob]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = Number(btn.dataset.loadOpProb);
        const subIdx = btn.dataset.subcase !== undefined ? Number(btn.dataset.subcase) : undefined;
        if (Number.isFinite(num)) {
          this.callbacks.onLoadProblem(num, subIdx);
        }
      });
    });

    this.container
      .querySelector<HTMLButtonElement>('[data-action="toggle-op-solution"]')
      ?.addEventListener('click', () => {
        this.showSolution = !this.showSolution;
        if (this.currentInput) {
          this.render(this.currentInput, null, null, true, activeProblem);
        }
      });

    this.container.querySelector<HTMLButtonElement>('[data-action="clear-op"]')?.addEventListener('click', () => {
      this.selectedProblemNum = null;
      this.callbacks.onReset();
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
          id: 'dispositivo_1',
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
