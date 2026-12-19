import Chart from 'chart.js/auto';
import {
  generateClosedAsymptoticSeries,
  generateOpenAsymptoticSeries,
  solveClosedNetworkMVA,
} from '../engine/index.ts';
import type {
  ClosedNetworkResult,
  OpenNetworkResult,
  TimeUnit,
} from '../models/index.ts';
import { formatNumber, formatTime } from './mathFormat.ts';
import type { ScenarioEvaluation } from './state.ts';

/**
 * Controlador de gráficas asintóticas interactivas con Chart.js.
 */
export class ChartsPanelController {
  private readonly container: HTMLElement;
  private charts: Chart[] = [];

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public destroy(): void {
    for (const chart of this.charts) {
      chart.destroy();
    }
    this.charts = [];
  }

  public update(evaluation: ScenarioEvaluation, unit: TimeUnit): void {
    this.destroy();

    const { network, result, errors, isEmpty } = evaluation;
    if (isEmpty) {
      this.container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Gráficas de comportamiento y saturación</h2>
              <p class="card-subtitle">Las curvas asintóticas y de saturación aparecerán al completar una red válida.</p>
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (!result || errors.length > 0) {
      this.container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Gráficas asintóticas</h2>
              <p class="card-subtitle">Corrige los errores de validación para generar las curvas.</p>
            </div>
          </div>
          <div class="alert alert-warn">No se pueden generar gráficas mientras existan errores en el modelo.</div>
        </div>
      `;
      return;
    }

    if (network.tipo === 'abierta' && result.tipo === 'abierta') {
      this.renderOpenCharts(network, result, unit);
    } else if (network.tipo === 'cerrada' && result.tipo === 'cerrada') {
      this.renderClosedCharts(network, result, unit);
    }
  }

  private renderOpenCharts(
    network: Extract<ScenarioEvaluation['network'], { tipo: 'abierta' }>,
    result: OpenNetworkResult,
    unit: TimeUnit,
  ): void {
    const scale = unit === 'ms' ? 1000 : 1;
    const series = generateOpenAsymptoticSeries(network, {
      numPoints: 60,
      maxLambdaFactor: 0.96,
    });

    const lambdaMax = result.lambdaMax;
    const xAxisMax =
      lambdaMax !== null
        ? Math.max(lambdaMax * 1.12, result.lambda0 * 1.08)
        : Math.max(result.lambda0 * 1.5, 10);

    const maxR0InSeries = Math.max(
      ...series.map((p) => (p.R0 !== null ? p.R0 * scale : 0)),
      result.R0 !== null ? result.R0 * scale : 0,
      result.demandaTotalD * scale * 2,
      1,
    );

    this.container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Gráficas de comportamiento y saturación</h2>
            <p class="card-subtitle">
              Evolución de R₀(λ₀) y X₀(λ₀) frente a la cota mínima D = ${formatTime(result.demandaTotalD, unit)} y la asíntota de saturación λₘₐₓ = ${lambdaMax !== null ? `${formatNumber(lambdaMax, 3)} trab/s` : '∞'}.
            </p>
          </div>
        </div>
        <div class="charts-grid">
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-chart="open-r0"></canvas></div>
          </div>
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-chart="open-x0"></canvas></div>
          </div>
        </div>
      </div>
    `;

    const r0Canvas = this.container.querySelector<HTMLCanvasElement>('[data-chart="open-r0"]');
    const x0Canvas = this.container.querySelector<HTMLCanvasElement>('[data-chart="open-x0"]');

    if (r0Canvas) {
      const r0Datasets: Chart['data']['datasets'] = [
        {
          label: `R₀(λ₀) (${unit})`,
          data: series.map((p) => ({
            x: p.lambda0,
            y: p.R0 !== null ? p.R0 * scale : Number.NaN,
          })),
          borderColor: '#0f568b',
          backgroundColor: 'rgba(15, 86, 139, 0.12)',
          borderWidth: 2.5,
          pointRadius: 0,
          tension: 0.25,
        },
        {
          label: `Asíntota R₀ᵐⁱⁿ = D (${formatTime(result.demandaTotalD, unit)})`,
          data: [
            { x: 0, y: result.demandaTotalD * scale },
            { x: xAxisMax, y: result.demandaTotalD * scale },
          ],
          borderColor: '#12784a',
          borderDash: [6, 5],
          borderWidth: 1.8,
          pointRadius: 0,
        },
      ];

      if (lambdaMax !== null) {
        r0Datasets.push({
          label: `Saturación λₘₐₓ = 1/D_b (${formatNumber(lambdaMax, 3)})`,
          data: [
            { x: lambdaMax, y: 0 },
            { x: lambdaMax, y: maxR0InSeries * 1.05 },
          ],
          borderColor: '#b91c1c',
          borderDash: [4, 4],
          borderWidth: 2,
          pointRadius: 0,
        });
      }

      if (result.estable && result.R0 !== null) {
        r0Datasets.push({
          label: `Punto actual (${formatNumber(result.lambda0, 2)}, ${formatTime(result.R0, unit)})`,
          data: [{ x: result.lambda0, y: result.R0 * scale }],
          borderColor: '#d97706',
          backgroundColor: '#d97706',
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false,
        });
      }

      this.charts.push(
        new Chart(r0Canvas, {
          type: 'line',
          data: { datasets: r0Datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            parsing: false,
            plugins: {
              title: { display: true, text: `Tiempo de respuesta R₀(λ₀) [${unit}]` },
              legend: { position: 'bottom', labels: { boxWidth: 14, font: { size: 11 } } },
            },
            scales: {
              x: {
                type: 'linear',
                min: 0,
                max: xAxisMax,
                title: { display: true, text: 'Tasa de llegada λ₀ (trab/s)' },
              },
              y: {
                type: 'linear',
                min: 0,
                suggestedMax: maxR0InSeries * 1.05,
                title: { display: true, text: `R₀ (${unit})` },
              },
            },
          },
        }),
      );
    }

    if (x0Canvas) {
      const x0Datasets: Chart['data']['datasets'] = [
        {
          label: 'Productividad efectiva X₀(λ₀)',
          data:
            lambdaMax !== null
              ? [
                  { x: 0, y: 0 },
                  { x: lambdaMax, y: lambdaMax },
                  { x: xAxisMax, y: lambdaMax },
                ]
              : [
                  { x: 0, y: 0 },
                  { x: xAxisMax, y: xAxisMax },
                ],
          borderColor: '#0f568b',
          borderWidth: 2.5,
          pointRadius: 0,
        },
      ];

      if (lambdaMax !== null) {
        x0Datasets.push({
          label: `Capacidad máxima X₀ᵐᵃˣ = ${formatNumber(lambdaMax, 3)} trab/s`,
          data: [
            { x: 0, y: lambdaMax },
            { x: xAxisMax, y: lambdaMax },
          ],
          borderColor: '#b91c1c',
          borderDash: [6, 5],
          borderWidth: 1.8,
          pointRadius: 0,
        });
      }

      x0Datasets.push({
        label: `Carga actual (λ₀=${formatNumber(result.lambda0, 2)}, X₀=${formatNumber(result.X0, 2)})`,
        data: [{ x: result.lambda0, y: result.X0 }],
        borderColor: result.estable ? '#12784a' : '#b91c1c',
        backgroundColor: result.estable ? '#12784a' : '#b91c1c',
        pointRadius: 6,
        pointHoverRadius: 8,
        showLine: false,
      });

      this.charts.push(
        new Chart(x0Canvas, {
          type: 'line',
          data: { datasets: x0Datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            parsing: false,
            plugins: {
              title: { display: true, text: 'Productividad X₀(λ₀) [trab/s]' },
              legend: { position: 'bottom', labels: { boxWidth: 14, font: { size: 11 } } },
            },
            scales: {
              x: {
                type: 'linear',
                min: 0,
                max: xAxisMax,
                title: { display: true, text: 'Tasa de llegada λ₀ (trab/s)' },
              },
              y: {
                type: 'linear',
                min: 0,
                title: { display: true, text: 'X₀ (trab/s)' },
              },
            },
          },
        }),
      );
    }
  }

  private renderClosedCharts(
    network: Extract<ScenarioEvaluation['network'], { tipo: 'cerrada' }>,
    result: ClosedNetworkResult,
    unit: TimeUnit,
  ): void {
    const scale = unit === 'ms' ? 1000 : 1;
    const ntStar = result.limites.puntoSaturacionNtStar;
    const maxJobs = Math.max(
      result.NT,
      ntStar !== undefined ? Math.min(120, Math.ceil(ntStar * 2)) : 12,
      10,
    );

    const boundsSeries = generateClosedAsymptoticSeries(network, { maxJobs });
    const fullMva =
      maxJobs === result.NT
        ? result
        : solveClosedNetworkMVA({
            ...network,
            parametros: { ...network.parametros, numeroTrabajos: maxJobs },
          });

    const maxR0Y = Math.max(
      ...fullMva.iteraciones.map((it) => it.R0 * scale),
      ...boundsSeries.map((pt) => pt.R0Optimista * scale),
      1,
    );
    const maxX0Y = Math.max(
      ...fullMva.iteraciones.map((it) => it.X0),
      result.limites.productividadMaximaXmax ?? 0,
      1,
    );

    this.container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Curvas MVA y límites asintóticos</h2>
            <p class="card-subtitle">
              Comparación del resultado exacto (MVA) frente a las asíntotas optimistas para n = 1…${maxJobs} trabajos${ntStar !== undefined ? ` · Punto teórico de saturación N<sub>T</sub>* = ${formatNumber(ntStar, 2)}` : ''}.
            </p>
          </div>
        </div>
        <div class="charts-grid">
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-chart="closed-r0"></canvas></div>
          </div>
          <div class="chart-box">
            <div class="chart-canvas-wrap"><canvas data-chart="closed-x0"></canvas></div>
          </div>
        </div>
      </div>
    `;

    const r0Canvas = this.container.querySelector<HTMLCanvasElement>('[data-chart="closed-r0"]');
    const x0Canvas = this.container.querySelector<HTMLCanvasElement>('[data-chart="closed-x0"]');

    if (r0Canvas) {
      const datasets: Chart['data']['datasets'] = [
        {
          label: `R₀(n) exacto (MVA) [${unit}]`,
          data: fullMva.iteraciones.map((it) => ({ x: it.n, y: it.R0 * scale })),
          borderColor: '#0f568b',
          borderWidth: 2.5,
          pointRadius: maxJobs <= 25 ? 3 : 0,
          tension: 0.2,
        },
        {
          label: 'Cota optimista máx{D, n·D_b − Z}',
          data: boundsSeries.map((pt) => ({ x: pt.n, y: pt.R0Optimista * scale })),
          borderColor: '#12784a',
          borderDash: [6, 5],
          borderWidth: 2,
          pointRadius: 0,
        },
        {
          label: `Carga actual (N_T=${result.NT}, R₀=${formatTime(result.R0, unit)})`,
          data: [{ x: result.NT, y: result.R0 * scale }],
          borderColor: '#d97706',
          backgroundColor: '#d97706',
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false,
        },
      ];

      if (ntStar !== undefined && ntStar <= maxJobs) {
        datasets.push({
          label: `Punto saturación N_T* = ${formatNumber(ntStar, 2)}`,
          data: [
            { x: ntStar, y: 0 },
            { x: ntStar, y: maxR0Y * 1.05 },
          ],
          borderColor: '#b91c1c',
          borderDash: [4, 4],
          borderWidth: 1.7,
          pointRadius: 0,
        });
      }

      this.charts.push(
        new Chart(r0Canvas, {
          type: 'line',
          data: { datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            parsing: false,
            plugins: {
              title: { display: true, text: `Tiempo de respuesta R₀(N_T) [${unit}]` },
              legend: { position: 'bottom', labels: { boxWidth: 14, font: { size: 11 } } },
            },
            scales: {
              x: {
                type: 'linear',
                min: 1,
                max: maxJobs,
                title: { display: true, text: 'Número de trabajos (N_T)' },
              },
              y: {
                type: 'linear',
                min: 0,
                title: { display: true, text: `R₀ (${unit})` },
              },
            },
          },
        }),
      );
    }

    if (x0Canvas) {
      const datasets: Chart['data']['datasets'] = [
        {
          label: 'X₀(n) exacto (MVA)',
          data: fullMva.iteraciones.map((it) => ({ x: it.n, y: it.X0 })),
          borderColor: '#0f568b',
          borderWidth: 2.5,
          pointRadius: maxJobs <= 25 ? 3 : 0,
          tension: 0.2,
        },
        {
          label: 'Cota optimista mín{n/(D+Z), 1/D_b}',
          data: boundsSeries.map((pt) => ({ x: pt.n, y: pt.X0Optimista })),
          borderColor: '#12784a',
          borderDash: [6, 5],
          borderWidth: 2,
          pointRadius: 0,
        },
        {
          label: `Carga actual (N_T=${result.NT}, X₀=${formatNumber(result.X0, 3)})`,
          data: [{ x: result.NT, y: result.X0 }],
          borderColor: '#d97706',
          backgroundColor: '#d97706',
          pointRadius: 6,
          pointHoverRadius: 8,
          showLine: false,
        },
      ];

      if (ntStar !== undefined && ntStar <= maxJobs) {
        datasets.push({
          label: `Punto saturación N_T* = ${formatNumber(ntStar, 2)}`,
          data: [
            { x: ntStar, y: 0 },
            { x: ntStar, y: maxX0Y * 1.1 },
          ],
          borderColor: '#b91c1c',
          borderDash: [4, 4],
          borderWidth: 1.7,
          pointRadius: 0,
        });
      }

      this.charts.push(
        new Chart(x0Canvas, {
          type: 'line',
          data: { datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            parsing: false,
            plugins: {
              title: { display: true, text: 'Productividad X₀(N_T) [trab/s]' },
              legend: { position: 'bottom', labels: { boxWidth: 14, font: { size: 11 } } },
            },
            scales: {
              x: {
                type: 'linear',
                min: 1,
                max: maxJobs,
                title: { display: true, text: 'Número de trabajos (N_T)' },
              },
              y: {
                type: 'linear',
                min: 0,
                title: { display: true, text: 'X₀ (trab/s)' },
              },
            },
          },
        }),
      );
    }
  }
}
