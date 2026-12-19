import Chart from 'chart.js/auto';
import { BULLETIN_PROBLEMS } from '../data/bulletinProblems.ts';
import {
  generateOpenAsymptoticSeries,
  solveClosedNetworkMVA,
} from '../engine/index.ts';
import type { QueueingNetwork, TimeUnit } from '../models/index.ts';
import { escapeHtml, formatNumber, formatTime } from './mathFormat.ts';
import { NetworkFormController } from './networkForm.ts';
import { type ScenarioEvaluation, cloneNetwork } from './state.ts';

export interface ComparisonRowMetric {
  label: string;
  valueA: string;
  valueB: string;
  deltaPercent: number | null;
  deltaLabel: string;
  isImprovement: boolean | null;
}

function calcPercentChange(a: number | null | undefined, b: number | null | undefined): number | null {
  if (
    a === null ||
    a === undefined ||
    b === null ||
    b === undefined ||
    !Number.isFinite(a) ||
    !Number.isFinite(b) ||
    Math.abs(a) < 1e-12
  ) {
    return null;
  }
  return ((b - a) / Math.abs(a)) * 100;
}

function formatDelta(
  delta: number | null,
  lowerIsBetter: boolean,
): { label: string; isImprovement: boolean | null } {
  if (delta === null) {
    return { label: '—', isImprovement: null };
  }
  if (Math.abs(delta) < 0.05) {
    return { label: '0,0 %', isImprovement: null };
  }
  const sign = delta > 0 ? '+' : '';
  const isImprovement = lowerIsBetter ? delta < 0 : delta > 0;
  return {
    label: `${sign}${delta.toFixed(1)} %`,
    isImprovement,
  };
}

/**
 * Calcula las filas comparativas entre el Escenario A y el Escenario B.
 */
export function buildComparisonMetrics(
  evalA: ScenarioEvaluation,
  evalB: ScenarioEvaluation,
  unit: TimeUnit,
): ComparisonRowMetric[] {
  const resA = evalA.result;
  const resB = evalB.result;
  if (!resA || !resB) return [];

  const rows: ComparisonRowMetric[] = [];

  const r0A = resA.R0;
  const r0B = resB.R0;
  const deltaR0 = calcPercentChange(r0A, r0B);
  const fmtR0 = formatDelta(deltaR0, true);
  rows.push({
    label: 'Tiempo medio de respuesta R₀',
    valueA: r0A !== null ? formatTime(r0A, unit) : 'Saturada',
    valueB: r0B !== null ? formatTime(r0B, unit) : 'Saturada',
    deltaPercent: deltaR0,
    deltaLabel: fmtR0.label,
    isImprovement: fmtR0.isImprovement,
  });

  const deltaX0 = calcPercentChange(resA.X0, resB.X0);
  const fmtX0 = formatDelta(deltaX0, false);
  rows.push({
    label: 'Productividad X₀',
    valueA: `${formatNumber(resA.X0, 4)} trab/s`,
    valueB: `${formatNumber(resB.X0, 4)} trab/s`,
    deltaPercent: deltaX0,
    deltaLabel: fmtX0.label,
    isImprovement: fmtX0.isImprovement,
  });

  const xmaxA = resA.limites.productividadMaximaXmax;
  const xmaxB = resB.limites.productividadMaximaXmax;
  const deltaXmax = calcPercentChange(xmaxA, xmaxB);
  const fmtXmax = formatDelta(deltaXmax, false);
  rows.push({
    label: 'Capacidad máxima Xₘₐₓ = 1/Dᵦ',
    valueA: xmaxA !== null ? `${formatNumber(xmaxA, 4)} trab/s` : '—',
    valueB: xmaxB !== null ? `${formatNumber(xmaxB, 4)} trab/s` : '—',
    deltaPercent: deltaXmax,
    deltaLabel: fmtXmax.label,
    isImprovement: fmtXmax.isImprovement,
  });

  const dA = resA.limites.demandaTotalD;
  const dB = resB.limites.demandaTotalD;
  const deltaD = calcPercentChange(dA, dB);
  const fmtD = formatDelta(deltaD, true);
  rows.push({
    label: 'Demanda total D (R₀ mínimo)',
    valueA: formatTime(dA, unit),
    valueB: formatTime(dB, unit),
    deltaPercent: deltaD,
    deltaLabel: fmtD.label,
    isImprovement: fmtD.isImprovement,
  });

  if (resA.tipo === 'cerrada' && resB.tipo === 'cerrada') {
    const ntA = resA.limites.puntoSaturacionNtStar ?? null;
    const ntB = resB.limites.puntoSaturacionNtStar ?? null;
    const deltaNt = calcPercentChange(ntA, ntB);
    const fmtNt = formatDelta(deltaNt, false);
    rows.push({
      label: 'Punto teórico de saturación Nₜ*',
      valueA: ntA !== null ? formatNumber(ntA, 2) : '—',
      valueB: ntB !== null ? formatNumber(ntB, 2) : '—',
      deltaPercent: deltaNt,
      deltaLabel: fmtNt.label,
      isImprovement: fmtNt.isImprovement,
    });
  }

  return rows;
}

/**
 * Controlador de la vista de comparación Escenario A vs. Escenario B.
 */
export class ComparePanelController {
  private readonly container: HTMLElement;
  private readonly onDuplicate: () => void;
  private readonly onScenarioAChange: (network: QueueingNetwork) => void;
  private readonly onScenarioBChange: (network: QueueingNetwork) => void;
  private readonly onLoadComparativeProblem: (problemNumber: number) => void;
  private formAController: NetworkFormController | null = null;
  private formBController: NetworkFormController | null = null;
  private charts: Chart[] = [];
  private isMounted = false;
  private latestEvalB: ScenarioEvaluation | null = null;

  constructor(
    container: HTMLElement,
    callbacks: {
      onDuplicate: () => void;
      onScenarioAChange: (network: QueueingNetwork) => void;
      onScenarioBChange: (network: QueueingNetwork) => void;
      onLoadComparativeProblem: (problemNumber: number) => void;
    },
  ) {
    this.container = container;
    this.onDuplicate = callbacks.onDuplicate;
    this.onScenarioAChange = callbacks.onScenarioAChange;
    this.onScenarioBChange = callbacks.onScenarioBChange;
    this.onLoadComparativeProblem = callbacks.onLoadComparativeProblem;
  }

  public destroy(): void {
    for (const ch of this.charts) {
      ch.destroy();
    }
    this.charts = [];
    this.formAController = null;
    this.formBController = null;
    this.isMounted = false;
  }

  public update(
    evalA: ScenarioEvaluation,
    evalB: ScenarioEvaluation | null,
    unit: TimeUnit,
  ): void {
    this.latestEvalB = evalB;
    if (!evalB) {
      this.destroy();
      this.container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Modo Comparar (Escenario A vs. Escenario B)</h2>
              <p class="card-subtitle">Duplica tu escenario actual o carga una comparativa del boletín para analizar mejoras.</p>
            </div>
            <button type="button" class="btn btn-primary" data-action="dup-a-b">Duplicar Escenario A como B</button>
          </div>
        </div>
      `;
      this.container.querySelector('[data-action="dup-a-b"]')?.addEventListener('click', this.onDuplicate);
      return;
    }

    const comparativeProblems = BULLETIN_PROBLEMS.filter((p) => p.redComparadaB !== undefined);

    if (!this.isMounted) {
      this.container.innerHTML = `
        <div class="stack-col">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Comparativa Escenario A vs. Escenario B</h2>
                <p class="card-subtitle">Edita libremente cualquier parámetro en A o B (carga, reflexión Z, visitas, tiempos de servicio o estaciones) o aplica ajustes rápidos.</p>
              </div>
              <div style="display:flex; gap:0.5rem; flex-wrap:wrap; align-items:center;">
                <select class="select" style="min-width: 240px;" data-action="load-cmp-problem" aria-label="Cargar comparativa del boletín">
                  <option value="">— Cargar comparativa del boletín —</option>
                  ${comparativeProblems
                    .map(
                      (p) =>
                        `<option value="${p.numero}">Prob. ${p.numero} · ${escapeHtml(p.titulo)}</option>`,
                    )
                    .join('')}
                </select>
                <button type="button" class="btn btn-primary" data-action="dup-a-b">Copiar A → B</button>
              </div>
            </div>
            <div class="example-pills" style="margin-top:0.25rem;">
              <span class="pill-label">Ajustes rápidos sobre B:</span>
              <button type="button" class="btn btn-sm" data-quick-b="double-bottleneck">Acelerar cuello ×2</button>
              <button type="button" class="btn btn-sm" data-quick-b="balance-disks">Equilibrar discos (V<sub>i</sub>)</button>
              <button type="button" class="btn btn-sm" data-quick-b="scale-load-150">Subir carga +50 %</button>
            </div>
          </div>

          <div class="compare-grid">
            <div data-slot="form-a"></div>
            <div data-slot="form-b"></div>
          </div>

          <div class="card" data-slot="comparison-table"></div>
          <div class="card" data-slot="comparison-charts"></div>
        </div>
      `;
      this.container.querySelector('[data-action="dup-a-b"]')?.addEventListener('click', this.onDuplicate);

      const cmpSelect = this.container.querySelector<HTMLSelectElement>('[data-action="load-cmp-problem"]');
      cmpSelect?.addEventListener('change', () => {
        const num = Number(cmpSelect.value);
        if (Number.isFinite(num) && num > 0) {
          this.onLoadComparativeProblem(num);
        }
      });

      this.container.querySelectorAll<HTMLButtonElement>('[data-quick-b]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const action = btn.dataset.quickB;
          if (action) this.applyQuickTransformToB(action);
        });
      });

      const formAHost = this.container.querySelector<HTMLElement>('[data-slot="form-a"]');
      const formBHost = this.container.querySelector<HTMLElement>('[data-slot="form-b"]');
      if (formAHost) {
        this.formAController = new NetworkFormController(
          formAHost,
          { onNetworkChange: this.onScenarioAChange },
          {
            title: 'Escenario A (Base)',
            subtitle: 'Configuración de referencia (editable).',
            idPrefix: 'cmp-a-',
            compact: true,
            showUnitSelector: false,
          },
        );
      }
      if (formBHost) {
        this.formBController = new NetworkFormController(
          formBHost,
          { onNetworkChange: this.onScenarioBChange },
          {
            title: 'Escenario B (Alternativo)',
            subtitle: 'Modifica carga, Z, visitas, servicio o estaciones.',
            idPrefix: 'cmp-b-',
            compact: true,
            showUnitSelector: false,
          },
        );
      }
      this.isMounted = true;
    }

    const tableHost = this.container.querySelector<HTMLElement>('[data-slot="comparison-table"]');
    const chartsHost = this.container.querySelector<HTMLElement>('[data-slot="comparison-charts"]');

    this.formAController?.update(evalA, unit, evalA.isEmpty ?? false);
    this.formBController?.update(evalB, unit, evalB.isEmpty ?? false);
    if (tableHost) {
      this.renderComparisonTable(tableHost, evalA, evalB, unit);
    }
    if (chartsHost) {
      this.renderComparisonCharts(chartsHost, evalA, evalB, unit);
    }
  }

  private applyQuickTransformToB(action: string): void {
    const evalB = this.latestEvalB;
    if (!evalB || evalB.isEmpty) return;
    const next = cloneNetwork(evalB.network);

    if (action === 'double-bottleneck' && evalB.result) {
      const necks = new Set(evalB.result.limites.cuellosBotellaIds);
      next.estaciones = next.estaciones.map((st) =>
        necks.has(st.id) ? { ...st, tiempoServicio: st.tiempoServicio / 2 } : st,
      );
      this.onScenarioBChange(next);
      return;
    }

    if (action === 'balance-disks') {
      const disks = next.estaciones.filter((st) => /disco/i.test(st.nombre));
      const targets = disks.length >= 2 ? disks : next.estaciones.slice(1);
      if (targets.length >= 2 && targets.every((d) => d.tiempoServicio > 0)) {
        const totalVisits = targets.reduce((acc, d) => acc + d.razonVisita, 0);
        const invSum = targets.reduce((acc, d) => acc + 1 / d.tiempoServicio, 0);
        const targetIds = new Map(
          targets.map((d) => [d.id, (totalVisits * (1 / d.tiempoServicio)) / invSum]),
        );
        next.estaciones = next.estaciones.map((st) => {
          const newV = targetIds.get(st.id);
          return newV !== undefined ? { ...st, razonVisita: Number(newV.toFixed(4)) } : st;
        });
        this.onScenarioBChange(next);
      }
      return;
    }

    if (action === 'scale-load-150') {
      if (next.tipo === 'abierta' && Number.isFinite(next.parametros.tasaLlegada)) {
        next.parametros.tasaLlegada = Number((next.parametros.tasaLlegada * 1.5).toFixed(4));
      } else if (next.tipo === 'cerrada' && Number.isFinite(next.parametros.numeroTrabajos)) {
        next.parametros.numeroTrabajos = Math.max(1, Math.round(next.parametros.numeroTrabajos * 1.5));
      }
      this.onScenarioBChange(next);
    }
  }

  private renderComparisonTable(
    host: HTMLElement,
    evalA: ScenarioEvaluation,
    evalB: ScenarioEvaluation,
    unit: TimeUnit,
  ): void {
    if (!evalA.result || !evalB.result) {
      host.innerHTML = `
        <h3 class="card-title" style="margin-bottom: 0.5rem;">Diferencia cuantitativa (A vs. B)</h3>
        <div class="alert alert-warn">Ambos escenarios deben ser válidos para calcular la comparativa.</div>
      `;
      return;
    }

    const metrics = buildComparisonMetrics(evalA, evalB, unit);
    const rowsHtml = metrics
      .map((m) => {
        const cls =
          m.isImprovement === true
            ? 'delta-pos'
            : m.isImprovement === false
              ? 'delta-neg'
              : 'delta-neutral';
        return `
          <tr>
            <td><strong>${escapeHtml(m.label)}</strong></td>
            <td class="num-cell">${escapeHtml(m.valueA)}</td>
            <td class="num-cell">${escapeHtml(m.valueB)}</td>
            <td class="num-cell ${cls}">${escapeHtml(m.deltaLabel)}</td>
          </tr>
        `;
      })
      .join('');

    const namesA = new Map(evalA.network.estaciones.map((s) => [s.id, s.nombre]));
    const namesB = new Map(evalB.network.estaciones.map((s) => [s.id, s.nombre]));
    const necksA = evalA.result.limites.cuellosBotellaIds.map((id) => namesA.get(id) ?? id).join(', ') || '—';
    const necksB = evalB.result.limites.cuellosBotellaIds.map((id) => namesB.get(id) ?? id).join(', ') || '—';

    host.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">Diferencia cuantitativa (Escenario A vs. Escenario B)</h3>
          <p class="card-subtitle">Verde indica mejora (menor R₀/D o mayor X₀/Xₘₐₓ/N<sub>T</sub>*).</p>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Métrica</th>
              <th class="num-cell">Escenario A</th>
              <th class="num-cell">Escenario B</th>
              <th class="num-cell">Variación (B vs A)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr>
              <td><strong>Cuello de botella</strong></td>
              <td class="num-cell">${escapeHtml(necksA)}</td>
              <td class="num-cell">${escapeHtml(necksB)}</td>
              <td class="num-cell delta-neutral">${necksA === necksB ? 'Sin cambio' : 'Desplazado'}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  private renderComparisonCharts(
    host: HTMLElement,
    evalA: ScenarioEvaluation,
    evalB: ScenarioEvaluation,
    unit: TimeUnit,
  ): void {
    for (const ch of this.charts) {
      ch.destroy();
    }
    this.charts = [];

    if (!evalA.result || !evalB.result) {
      host.innerHTML = '';
      return;
    }

    if (evalA.network.tipo !== evalB.network.tipo) {
      host.innerHTML = `
        <div class="alert alert-info">
          Las gráficas superpuestas se muestran cuando ambos escenarios tienen el mismo tipo de red (ambos abiertos o ambos cerrados).
        </div>
      `;
      return;
    }

    const scale = unit === 'ms' ? 1000 : 1;

    if (evalA.network.tipo === 'abierta' && evalB.network.tipo === 'abierta') {
      const seriesA = generateOpenAsymptoticSeries(evalA.network, { numPoints: 50, maxLambdaFactor: 0.96 });
      const seriesB = generateOpenAsymptoticSeries(evalB.network, { numPoints: 50, maxLambdaFactor: 0.96 });

      host.innerHTML = `
        <div class="card-header">
          <div>
            <h3 class="card-title">Gráficas superpuestas (A vs. B)</h3>
            <p class="card-subtitle">Comparación de curvas R₀(λ₀) y capacidad máxima.</p>
          </div>
        </div>
        <div class="chart-box">
          <div class="chart-canvas-wrap"><canvas data-cmp-chart="open"></canvas></div>
        </div>
      `;

      const canvas = host.querySelector<HTMLCanvasElement>('[data-cmp-chart="open"]');
      if (canvas) {
        this.charts.push(
          new Chart(canvas, {
            type: 'line',
            data: {
              datasets: [
                {
                  label: `Escenario A: R₀(λ₀) [${unit}]`,
                  data: seriesA.map((p) => ({ x: p.lambda0, y: p.R0 !== null ? p.R0 * scale : Number.NaN })),
                  borderColor: '#0f568b',
                  borderWidth: 2.5,
                  pointRadius: 0,
                  tension: 0.2,
                },
                {
                  label: `Escenario B: R₀(λ₀) [${unit}]`,
                  data: seriesB.map((p) => ({ x: p.lambda0, y: p.R0 !== null ? p.R0 * scale : Number.NaN })),
                  borderColor: '#12784a',
                  borderWidth: 2.5,
                  pointRadius: 0,
                  tension: 0.2,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              parsing: false,
              plugins: {
                title: { display: true, text: `Comparativa R₀(λ₀) [${unit}]` },
                legend: { position: 'bottom' },
              },
              scales: {
                x: { type: 'linear', min: 0, title: { display: true, text: 'λ₀ (trab/s)' } },
                y: { type: 'linear', min: 0, title: { display: true, text: `R₀ (${unit})` } },
              },
            },
          }),
        );
      }
      return;
    }

    if (evalA.network.tipo === 'cerrada' && evalB.network.tipo === 'cerrada') {
      const resA = evalA.result;
      const resB = evalB.result;
      if (resA.tipo !== 'cerrada' || resB.tipo !== 'cerrada') return;

      const maxJobs = Math.max(
        resA.NT,
        resB.NT,
        resA.limites.puntoSaturacionNtStar !== undefined
          ? Math.min(120, Math.ceil(resA.limites.puntoSaturacionNtStar * 1.8))
          : 10,
        resB.limites.puntoSaturacionNtStar !== undefined
          ? Math.min(120, Math.ceil(resB.limites.puntoSaturacionNtStar * 1.8))
          : 10,
        10,
      );

      const mvaA = solveClosedNetworkMVA({
        ...evalA.network,
        parametros: { ...evalA.network.parametros, numeroTrabajos: maxJobs },
      });
      const mvaB = solveClosedNetworkMVA({
        ...evalB.network,
        parametros: { ...evalB.network.parametros, numeroTrabajos: maxJobs },
      });

      host.innerHTML = `
        <div class="card-header">
          <div>
            <h3 class="card-title">Gráficas superpuestas (A vs. B)</h3>
            <p class="card-subtitle">Evolución exacta MVA para n = 1…${maxJobs} trabajos.</p>
          </div>
        </div>
        <div class="charts-grid">
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-cmp-chart="closed-r0"></canvas></div>
          </div>
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-cmp-chart="closed-x0"></canvas></div>
          </div>
        </div>
      `;

      const r0Canvas = host.querySelector<HTMLCanvasElement>('[data-cmp-chart="closed-r0"]');
      const x0Canvas = host.querySelector<HTMLCanvasElement>('[data-cmp-chart="closed-x0"]');

      if (r0Canvas) {
        this.charts.push(
          new Chart(r0Canvas, {
            type: 'line',
            data: {
              datasets: [
                {
                  label: `Escenario A: R₀(n) [${unit}]`,
                  data: mvaA.iteraciones.map((it) => ({ x: it.n, y: it.R0 * scale })),
                  borderColor: '#0f568b',
                  borderWidth: 2.5,
                  pointRadius: 0,
                },
                {
                  label: `Escenario B: R₀(n) [${unit}]`,
                  data: mvaB.iteraciones.map((it) => ({ x: it.n, y: it.R0 * scale })),
                  borderColor: '#12784a',
                  borderWidth: 2.5,
                  pointRadius: 0,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              parsing: false,
              plugins: {
                title: { display: true, text: `Tiempo de respuesta R₀(N_T) [${unit}]` },
                legend: { position: 'bottom' },
              },
              scales: {
                x: { type: 'linear', min: 1, max: maxJobs, title: { display: true, text: 'N_T' } },
                y: { type: 'linear', min: 0, title: { display: true, text: `R₀ (${unit})` } },
              },
            },
          }),
        );
      }

      if (x0Canvas) {
        this.charts.push(
          new Chart(x0Canvas, {
            type: 'line',
            data: {
              datasets: [
                {
                  label: 'Escenario A: X₀(n) [trab/s]',
                  data: mvaA.iteraciones.map((it) => ({ x: it.n, y: it.X0 })),
                  borderColor: '#0f568b',
                  borderWidth: 2.5,
                  pointRadius: 0,
                },
                {
                  label: 'Escenario B: X₀(n) [trab/s]',
                  data: mvaB.iteraciones.map((it) => ({ x: it.n, y: it.X0 })),
                  borderColor: '#12784a',
                  borderWidth: 2.5,
                  pointRadius: 0,
                },
              ],
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              parsing: false,
              plugins: {
                title: { display: true, text: 'Productividad X₀(N_T) [trab/s]' },
                legend: { position: 'bottom' },
              },
              scales: {
                x: { type: 'linear', min: 1, max: maxJobs, title: { display: true, text: 'N_T' } },
                y: { type: 'linear', min: 0, title: { display: true, text: 'X₀ (trab/s)' } },
              },
            },
          }),
        );
      }
    }
  }
}
