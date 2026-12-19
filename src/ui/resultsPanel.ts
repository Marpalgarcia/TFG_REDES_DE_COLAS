import type { BulletinProblem, ClosedNetworkResult, OpenNetworkResult, TimeUnit } from '../models/index.ts';
import {
  escapeHtml,
  formatNumber,
  formatPercent,
  formatTime,
  renderMath,
  utilizationColor,
} from './mathFormat.ts';
import type { ResultsSubTab, ScenarioEvaluation } from './state.ts';

function buildStepByStepFormulasHtml(
  result: OpenNetworkResult | ClosedNetworkResult,
  unit: TimeUnit,
): string {
  const { limites } = result;
  const firstSt = result.estaciones[0];
  const scale = unit === 'ms' ? 1000 : 1;
  const uSuffix = `\\,\\text{${unit}}`;

  if (result.tipo === 'abierta') {
    const demandEq = firstSt
      ? `D_1 = V_1 \\cdot S_1 = ${formatNumber(firstSt.Vi, 2)} \\cdot ${formatNumber(firstSt.Si * scale, 3)}${uSuffix} = ${formatNumber(firstSt.Di * scale, 3)}${uSuffix}`
      : '';
    const openR0Eq = result.estable
      ? `R_0 = \\sum_{i=1}^{K} \\frac{D_i}{1 - \\lambda_0 D_i} = ${formatNumber((result.R0 ?? 0) * scale, 3)}${uSuffix}`
      : `U_b = \\lambda_0 \\cdot D_b = ${formatNumber(result.lambda0 * limites.demandaCuelloBotellaDb, 4)} \\ge 1 \\; (\\text{red saturada})`;
    const maxEq =
      result.lambdaMax !== null
        ? `\\lambda_{\\max} = X_0^{\\max} = \\frac{1}{D_b} = \\frac{1}{${formatNumber(limites.demandaCuelloBotellaDb, 4)}\\,\\text{s}} = ${formatNumber(result.lambdaMax, 4)}\\,\\text{trab/s}`
        : `D_b = 0 \\implies \\text{sin cuello de botella finito}`;

    return `
      <div class="formula-list">
        <div class="formula-item">
          <div class="formula-item-title">1. Demanda de servicio y flujo forzado</div>
          <div class="formula-render">${renderMath(demandEq, true)}</div>
          <div class="formula-note">Demanda total sin colas: ${renderMath(`D = \\sum D_i = ${formatNumber(limites.demandaTotalD * scale, 3)}${uSuffix}`)}</div>
        </div>
        <div class="formula-item">
          <div class="formula-item-title">2. Ley de utilización y saturación</div>
          <div class="formula-render">${renderMath(`U_i = \\lambda_0 \\cdot D_i, \\qquad ${maxEq}`, true)}</div>
          <div class="formula-note">El equilibrio de flujo (${renderMath('X_0 = \\lambda_0')}) exige ${renderMath('U_i < 1')} en todas las estaciones con cola.</div>
        </div>
        <div class="formula-item">
          <div class="formula-item-title">3. Tiempo de respuesta (M/M/1 y Ley General)</div>
          <div class="formula-render">${renderMath(`R_i = \\frac{S_i}{1 - U_i}, \\qquad ${openR0Eq}`, true)}</div>
          <div class="formula-note">Trabajos medios en el sistema (Little): ${renderMath(result.N0 !== null ? `N_0 = \\lambda_0 \\cdot R_0 = ${formatNumber(result.N0, 4)}` : 'N_0 \\to \\infty')}.</div>
        </div>
      </div>
    `;
  }

  const ntStar = limites.puntoSaturacionNtStar;
  const boundsX =
    limites.productividadMaximaXmax !== null
      ? `X_0 \\le \\min\\left\\{\\frac{${result.NT}}{${formatNumber(limites.demandaTotalD + result.Z, 4)}},\\; ${formatNumber(limites.productividadMaximaXmax, 4)}\\right\\} = ${formatNumber(limites.cotaProductividadX0 ?? 0, 4)}\\,\\text{trab/s}`
      : `X_0 \\le \\frac{${result.NT}}{${formatNumber(limites.demandaTotalD + result.Z, 4)}}`;

  const ntStarFormula =
    ntStar !== undefined
      ? `N_T^* = \\frac{D + Z}{D_b} = \\frac{${formatNumber(limites.demandaTotalD + result.Z, 4)}}{${formatNumber(limites.demandaCuelloBotellaDb, 4)}} = ${formatNumber(ntStar, 3)}`
      : `\\text{Sin cuello de botella con } D_b > 0`;

  return `
    <div class="formula-list">
      <div class="formula-item">
        <div class="formula-item-title">1. Recurrencia MVA (n = 1 … ${result.NT})</div>
        <div class="formula-render">${renderMath(`R_i(n) = S_i\\bigl(1 + N_i(n - 1)\\bigr), \\qquad R_0(n) = \\sum_{i=1}^{K} V_i R_i(n)`, true)}</div>
        <div class="formula-note">En estaciones de retardo puro no hay cola: ${renderMath('R_i(n) = S_i')}.</div>
      </div>
      <div class="formula-item">
        <div class="formula-item-title">2. Ley interactiva y actualización de colas</div>
        <div class="formula-render">${renderMath(`X_0(n) = \\frac{n}{Z + R_0(n)} = ${formatNumber(result.X0, 4)}\\,\\text{trab/s}, \\qquad N_i(n) = X_0(n) V_i R_i(n)`, true)}</div>
        <div class="formula-note">Invariante en n = ${result.NT}: ${renderMath(`N_0 + N_Z = ${formatNumber(result.N0, 3)} + ${formatNumber(result.Nz, 3)} = ${result.NT}`)}.</div>
      </div>
      <div class="formula-item">
        <div class="formula-item-title">3. Límites asintóticos y punto de saturación</div>
        <div class="formula-render">${renderMath(`${boundsX}`, true)}</div>
        <div class="formula-render">${renderMath(`${ntStarFormula}`, true)}</div>
      </div>
    </div>
  `;
}

function buildMvaTraceTableHtml(result: ClosedNetworkResult, unit: TimeUnit): string {
  const stationHeaders = result.estaciones
    .map(
      (st) =>
        `<th class="num-cell">${escapeHtml(st.nombre)}<br/><small>R<sub>i</sub> / N<sub>i</sub> / U<sub>i</sub></small></th>`,
    )
    .join('');

  const rows = result.iteraciones
    .map((iter) => {
      const stationCells = iter.estaciones
        .map(
          (st) => `
          <td class="num-cell">
            <div>${formatTime(st.Ri, unit)}</div>
            <small style="color:var(--text-muted)">N=${formatNumber(st.Ni, 3)} · U=${formatPercent(st.Ui, 1)}</small>
          </td>
        `,
        )
        .join('');

      return `
        <tr>
          <td class="num-cell"><strong>${iter.n}</strong></td>
          <td class="num-cell">${formatTime(iter.R0, unit)}</td>
          <td class="num-cell">${formatNumber(iter.X0, 4)}</td>
          <td class="num-cell">${formatNumber(iter.N0, 4)}</td>
          <td class="num-cell">${formatNumber(iter.Nz, 4)}</td>
          ${stationCells}
          <td class="num-cell">${formatNumber(iter.invarianteSumaTrabajos, 4)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <div class="alert alert-info" style="margin-bottom: 0.75rem;">
      <span>Traza exacta del algoritmo MVA iterando desde <strong>n = 1</strong> hasta <strong>N<sub>T</sub> = ${result.NT}</strong>, verificando el invariante ${renderMath('\\sum N_i(n) + N_Z(n) = n')}.</span>
    </div>
    <div class="table-wrap" style="max-height: 420px; overflow-y: auto;">
      <table class="data-table">
        <thead>
          <tr>
            <th class="num-cell">n</th>
            <th class="num-cell">R<sub>0</sub>(n)</th>
            <th class="num-cell">X<sub>0</sub>(n) (trab/s)</th>
            <th class="num-cell">N<sub>0</sub>(n)</th>
            <th class="num-cell">N<sub>Z</sub>(n)</th>
            ${stationHeaders}
            <th class="num-cell">∑N<sub>i</sub> + N<sub>Z</sub></th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Renderiza el panel de resultados globales, tabla por estación, fórmulas paso a paso
 * y tabla de iteraciones MVA.
 */
export function renderResultsPanel(
  container: HTMLElement,
  evaluation: ScenarioEvaluation,
  unit: TimeUnit,
  activeSubTab: ResultsSubTab,
  onSubTabChange: (tab: ResultsSubTab) => void,
  activeProblem: BulletinProblem | null = null,
): void {
  const { network, result, errors, isEmpty } = evaluation;

  if (isEmpty) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Resultados del análisis</h2>
            <p class="card-subtitle">Introduce tu red en el modo libre o selecciona un problema resuelto del boletín.</p>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (!result || errors.length > 0) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Resultados de rendimiento</h2>
            <p class="card-subtitle">A la espera de una configuración válida.</p>
          </div>
        </div>
        <div class="alert alert-warn">Corrige los errores del formulario para calcular las métricas del sistema.</div>
      </div>
    `;
    return;
  }

  const stationById = new Map(network.estaciones.map((s) => [s.id, s]));
  const bottleneckNames = result.limites.cuellosBotellaIds.map(
    (id) => stationById.get(id)?.nombre ?? id,
  );
  const bottleneckLabel =
    result.limites.referenciaEquilibrada?.estaEquilibrado
      ? 'Sistema equilibrado'
      : bottleneckNames.length > 0
        ? bottleneckNames.join(', ')
        : 'Ninguno';

  const openRes = result.tipo === 'abierta' ? (result as OpenNetworkResult) : null;
  const closedRes = result.tipo === 'cerrada' ? (result as ClosedNetworkResult) : null;
  const isSaturated = openRes !== null && !openRes.estable;

  const effectiveSubTab: ResultsSubTab =
    activeSubTab === 'mva' && result.tipo !== 'cerrada' ? 'resumen' : activeSubTab;

  const kpisHtml = openRes
    ? `
      <div class="kpi-grid">
        <div class="kpi-card ${isSaturated ? 'is-danger' : 'is-highlight'}">
          <span class="kpi-label">Tiempo respuesta R₀</span>
          <span class="kpi-value">${openRes.R0 !== null ? formatTime(openRes.R0, unit) : 'Saturada'}</span>
          <span class="kpi-hint">Mínimo sin carga D = ${formatTime(openRes.demandaTotalD, unit)}</span>
        </div>
        <div class="kpi-card ${isSaturated ? 'is-danger' : ''}">
          <span class="kpi-label">Productividad X₀</span>
          <span class="kpi-value">${formatNumber(openRes.X0, 4)} trab/s</span>
          <span class="kpi-hint">${isSaturated ? 'Limitada por cuello (X₀ ≠ λ₀)' : 'Equilibrio: X₀ = λ₀'}</span>
        </div>
        <div class="kpi-card ${isSaturated ? 'is-danger' : ''}">
          <span class="kpi-label">Trabajos en sistema N₀</span>
          <span class="kpi-value">${openRes.N0 !== null ? formatNumber(openRes.N0, 4) : '∞'}</span>
          <span class="kpi-hint">Ley de Little: N₀ = λ₀ · R₀</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Tasa máxima λₘₐₓ</span>
          <span class="kpi-value">${openRes.lambdaMax !== null ? `${formatNumber(openRes.lambdaMax, 4)} trab/s` : '—'}</span>
          <span class="kpi-hint">1 / D<sub>b</sub> (D<sub>b</sub> = ${formatTime(openRes.limites.demandaCuelloBotellaDb, unit)})</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Cuello de botella</span>
          <span class="kpi-value" style="font-size: 1rem;">${escapeHtml(bottleneckLabel)}</span>
          <span class="kpi-hint">Factor desequilibrio: ${formatNumber(openRes.limites.referenciaEquilibrada?.factorDesequilibrio, 2)}×</span>
        </div>
      </div>
    `
    : `
      <div class="kpi-grid">
        <div class="kpi-card is-highlight">
          <span class="kpi-label">Tiempo respuesta R₀</span>
          <span class="kpi-value">${formatTime(closedRes!.R0, unit)}</span>
          <span class="kpi-hint">Cota opt.: ≥ ${formatTime(closedRes!.limites.tiempoRespuestaMinimoRmin, unit)}</span>
        </div>
        <div class="kpi-card is-highlight">
          <span class="kpi-label">Productividad X₀</span>
          <span class="kpi-value">${formatNumber(closedRes!.X0, 4)} trab/s</span>
          <span class="kpi-hint">Cota opt.: ≤ ${formatNumber(closedRes!.limites.cotaProductividadX0, 4)} trab/s</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Trabajos dentro N<sub>0</sub></span>
          <span class="kpi-value">${formatNumber(closedRes!.N0, 4)}</span>
          <span class="kpi-hint">${closedRes!.Z > 0 ? `En reflexión N<sub>Z</sub> = ${formatNumber(closedRes!.Nz, 3)}` : 'Red batch (Z = 0)'}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Demanda total D / Xₘₐₓ</span>
          <span class="kpi-value">${formatTime(closedRes!.limites.demandaTotalD, unit)}</span>
          <span class="kpi-hint">Xₘₐₓ = ${closedRes!.limites.productividadMaximaXmax !== null ? `${formatNumber(closedRes!.limites.productividadMaximaXmax, 4)} trab/s` : '—'}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Saturación teórica N<sub>T</sub>*</span>
          <span class="kpi-value">${closedRes!.limites.puntoSaturacionNtStar !== undefined ? formatNumber(closedRes!.limites.puntoSaturacionNtStar, 2) : '—'}</span>
          <span class="kpi-hint">${closedRes!.limites.puntoSaturacionEntero !== undefined ? `Techo entero: ${closedRes!.limites.puntoSaturacionEntero} · Cuello: ${escapeHtml(bottleneckLabel)}` : escapeHtml(bottleneckLabel)}</span>
        </div>
      </div>
    `;

  const stationRowsHtml = result.estaciones
    .map((st) => {
      const raw = stationById.get(st.id);
      const isDelay = raw?.tipoServidor === 'retardo';
      const stSaturated = 'saturada' in st && st.saturada;
      const rowClass = stSaturated
        ? 'is-saturated'
        : st.esCuelloBotella
          ? 'is-bottleneck'
          : '';
      const barPct = isDelay ? Math.min(100, st.Ui * 25) : Math.max(0, Math.min(100, st.Ui * 100));
      const color = utilizationColor(st.Ui, isDelay);

      return `
        <tr class="${rowClass}">
          <td>
            <strong>${escapeHtml(st.nombre)}</strong>
            ${
              stSaturated
                ? ' <span class="badge badge-danger">Saturada</span>'
                : st.esCuelloBotella
                  ? ' <span class="badge badge-warn">Cuello</span>'
                  : ''
            }
            ${isDelay ? ' <span class="badge badge-accent">Retardo</span>' : ''}
          </td>
          <td class="num-cell">${formatNumber(st.Vi, 2)}</td>
          <td class="num-cell">${formatTime(st.Si, unit)}</td>
          <td class="num-cell">${formatTime(st.Di, unit)}</td>
          <td class="num-cell">
            <div class="util-meter">
              <div class="util-bar"><div class="util-bar-fill" style="width:${barPct.toFixed(1)}%;background:${color};"></div></div>
              <span style="color:${color};font-weight:700;">${isDelay ? formatNumber(st.Ui, 2) : formatPercent(st.Ui, 1)}</span>
            </div>
          </td>
          <td class="num-cell">${formatNumber(st.Xi, 3)}</td>
          <td class="num-cell">${formatTime(st.Ri, unit)}</td>
          <td class="num-cell">${formatTime(st.Wi, unit)}</td>
          <td class="num-cell">${formatNumber(st.Ni, 4)}</td>
          <td class="num-cell">${formatNumber(st.Qi, 4)}</td>
        </tr>
      `;
    })
    .join('');

  let bodyHtml = '';
  const fixedDataHtml =
    activeProblem?.datosEnunciado && activeProblem.datosEnunciado.length > 0
      ? `
      <div class="given-data-box" aria-label="Datos fijos del enunciado">
        <div class="given-data-header">
          <strong>Datos fijos del enunciado (Problema ${activeProblem.numero})</strong>
          <span class="badge badge-neutral">Dato del enunciado</span>
        </div>
        <div class="given-data-grid">
          ${activeProblem.datosEnunciado
            .map(
              (d) => `
            <div class="given-data-item">
              <span class="given-data-label">${escapeHtml(d.etiqueta)}</span>
              <span class="given-data-value">${escapeHtml(d.valor)}</span>
              ${d.nota ? `<span class="given-data-note">${escapeHtml(d.nota)}</span>` : ''}
            </div>
          `,
            )
            .join('')}
        </div>
      </div>
    `
      : '';

  if (effectiveSubTab === 'resumen') {
    bodyHtml = `
      ${fixedDataHtml}
      ${kpisHtml}
      <div class="table-wrap" style="margin-top: 1rem;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Estación</th>
              <th class="num-cell">V<sub>i</sub></th>
              <th class="num-cell">S<sub>i</sub></th>
              <th class="num-cell">D<sub>i</sub></th>
              <th class="num-cell">U<sub>i</sub></th>
              <th class="num-cell">X<sub>i</sub> (vis/s)</th>
              <th class="num-cell">R<sub>i</sub></th>
              <th class="num-cell">W<sub>i</sub></th>
              <th class="num-cell">N<sub>i</sub></th>
              <th class="num-cell">Q<sub>i</sub></th>
            </tr>
          </thead>
          <tbody>
            ${stationRowsHtml}
          </tbody>
        </table>
      </div>
    `;
  } else if (effectiveSubTab === 'leyes') {
    bodyHtml = buildStepByStepFormulasHtml(result, unit);
  } else if (closedRes) {
    bodyHtml = buildMvaTraceTableHtml(closedRes, unit);
  }

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Resultados del análisis</h2>
          <p class="card-subtitle">
            ${
              result.tipo === 'abierta'
                ? 'Red abierta monoclase (equilibrio de flujo y colas M/M/1 o M/M/m).'
                : `Red cerrada ${result.subtipo === 'batch' ? 'por lotes (batch)' : 'interactiva'} resuelta mediante MVA exacto.`
            }
          </p>
        </div>
      </div>

      <div class="subtabs" role="tablist">
        <button type="button" class="mode-tab ${effectiveSubTab === 'resumen' ? 'is-active' : ''}" data-subtab="resumen">
          Resumen y estaciones
        </button>
        <button type="button" class="mode-tab ${effectiveSubTab === 'leyes' ? 'is-active' : ''}" data-subtab="leyes">
          Fórmulas paso a paso
        </button>
        ${
          result.tipo === 'cerrada'
            ? `<button type="button" class="mode-tab ${effectiveSubTab === 'mva' ? 'is-active' : ''}" data-subtab="mva">
                Tabla MVA (n = 1…${result.NT})
              </button>`
            : ''
        }
      </div>

      ${bodyHtml}
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSubTabChange(btn.dataset.subtab as ResultsSubTab);
    });
  });
}
