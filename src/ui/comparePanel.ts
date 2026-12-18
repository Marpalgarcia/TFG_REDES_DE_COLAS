import Chart from 'chart.js/auto';
import {
  generateOpenAsymptoticSeries,
  solveClosedNetworkMVA,
} from '../engine/index.ts';
import type { TimeUnit } from '../models/index.ts';
import { escapeHtml, formatNumber, formatTime } from './mathFormat.ts';
import { NetworkFormController } from './networkForm.ts';
import type { ScenarioEvaluation } from './state.ts';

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
  private readonly onScenarioBChange: (network: ScenarioEvaluation['network']) => void;
  private formBController: NetworkFormController | null = null;
  private charts: Chart[] = [];
  private isMounted = false;

  constructor(
    container: HTMLElement,
    callbacks: {
      onDuplicate: () => void;
      onScenarioBChange: (network: ScenarioEvaluation['network']) => void;
    },
  ) {
    this.container = container;
    this.onDuplicate = callbacks.onDuplicate;
    this.onScenarioBChange = callbacks.onScenarioBChange;
  }

  public destroy(): void {
    for (const ch of this.charts) {
      ch.destroy();
    }
    this.charts = [];
    this.formBController = null;
    this.isMounted = false;
  }

  public update(
    evalA: ScenarioEvaluation,
    evalB: ScenarioEvaluation | null,
    unit: TimeUnit,
  ): void {
    if (!evalB) {
      this.destroy();
      this.container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Modo Comparar (Escenario A vs. Escenario B)</h2>
              <p class="card-subtitle">Duplica tu escenario actual para evaluar mejoras (CPU más rápida, equilibrado de discos, etc.).</p>
            </div>
            <button type="button" class="btn btn-primary" data-action="dup-a-b">Duplicar Escenario A como B</button>
          </div>
        </div>
      `;
      this.container.querySelector('[data-action="dup-a-b"]')?.addEventListener('click', this.onDuplicate);
      return;
    }

    if (!this.isMounted) {
      this.container.innerHTML = `
        <div class="stack-col">
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="card-title">Comparativa Escenario A vs. Escenario B</h2>
                <p class="card-subtitle">Modifica el Escenario B para analizar el impacto de mejoras hardware o reparto de carga.</p>
              </div>
              <button type="button" class="btn btn-primary" data-action="dup-a-b">Restaurar B desde A</button>
            </div>
          </div>

          <div class="compare-grid">
            <div class="card" data-slot="summary-a"></div>
            <div data-slot="form-b"></div>
          </div>

          <div class="card" data-slot="comparison-table"></div>
          <div class="card" data-slot="comparison-charts"></div>
        </div>
      `;
      this.container.querySelector('[data-action="dup-a-b"]')?.addEventListener('click', this.onDuplicate);
      const formBHost = this.container.querySelector<HTMLElement>('[data-slot="form-b"]');
      if (formBHost) {
        this.formBController = new NetworkFormController(
          formBHost,
          { onNetworkChange: this.onScenarioBChange },
          {
            title: 'Escenario B (Alternativo)',
            compact: true,
            showExamples: false,
            showUnitSelector: false,
          },
        );
      }
      this.isMounted = true;
    }

    const summaryAHost = this.container.querySelector<HTMLElement>('[data-slot="summary-a"]');
    const tableHost = this.container.querySelector<HTMLElement>('[data-slot="comparison-table"]');
    const chartsHost = this.container.querySelector<HTMLElement>('[data-slot="comparison-charts"]');

    if (summaryAHost) {
      this.renderScenarioASummary(summaryAHost, evalA, unit);
    }
    this.formBController?.update(evalB, unit);
    if (tableHost) {
      this.renderComparisonTable(tableHost, evalA, evalB, unit);
    }
    if (chartsHost) {
      this.renderComparisonCharts(chartsHost, evalA, evalB, unit);
    }
  }

  private renderScenarioASummary(
    host: HTMLElement,
    evalA: ScenarioEvaluation,
    unit: TimeUnit,
  ): void {
    const net = evalA.network;
    const rows = net.estaciones
      .map(
        (st) => `
        <tr>
          <td>${escapeHtml(st.nombre)}</td>
          <td class="num-cell">${formatNumber(st.razonVisita, 2)}</td>
          <td class="num-cell">${formatTime(st.tiempoServicio, unit)}</td>
          <td class="num-cell">${formatTime(st.razonVisita * st.tiempoServicio, unit)}</td>
        </tr>
      `,
      )
      .join('');

    const paramSummary =
      net.tipo === 'abierta'
        ? `Red abierta · λ₀ = ${formatNumber(net.parametros.tasaLlegada, 3)} trab/s`
        : `Red cerrada (${net.parametros.subtipo}) · N_T = ${net.parametros.numeroTrabajos} · Z = ${formatTime(net.parametros.tiempoReflexion, unit)}`;

    host.innerHTML = `
      <div class="card-header">
        <div>
          <h3 class="card-title">Escenario A (Base)</h3>
          <p class="card-subtitle">${escapeHtml(paramSummary)}</p>
        </div>
        <span class="badge badge-accent">Referencia</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Estación</th>
              <th class="num-cell">V<sub>i</sub></th>
              <th class="num-cell">S<sub>i</sub></th>
              <th class="num-cell">D<sub>i</sub></th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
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
            <h3 class="card-title">Gráficas superpuestas (Red abierta: A vs. B)</h3>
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
            <h3 class="card-title">Gráficas superpuestas (Red cerrada: A vs. B)</h3>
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
