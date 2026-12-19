import type { ClosedNetworkResult, OpenNetworkResult, TimeUnit } from '../models/index.ts';
import {
  escapeHtml,
  formatNumber,
  formatPercent,
  formatTime,
  utilizationColor,
} from './mathFormat.ts';
import type { ScenarioEvaluation } from './state.ts';

function renderQueueAndServerSvg(
  x: number,
  y: number,
  width: number,
  height: number,
  opts: {
    name: string;
    subtitle: string;
    utilization: number;
    isBottleneck: boolean;
    isSaturated: boolean;
    isDelay: boolean;
    servers: number;
    diText: string;
  },
): string {
  const color = utilizationColor(opts.utilization, opts.isDelay);
  const stroke = opts.isSaturated
    ? '#b91c1c'
    : opts.isBottleneck
      ? '#d97706'
      : '#b8c6d8';
  const strokeWidth = opts.isSaturated || opts.isBottleneck ? 2.4 : 1.4;
  const fillBg = opts.isSaturated ? '#fef2f2' : opts.isBottleneck ? '#fffbeb' : '#ffffff';

  const barMaxW = width - 24;
  const barFillW = opts.isDelay
    ? Math.min(barMaxW, Math.max(8, Math.min(1, opts.utilization / 4) * barMaxW))
    : Math.max(0, Math.min(1, opts.utilization)) * barMaxW;

  const badge = opts.isSaturated
    ? `<rect x="${x + width - 86}" y="${y + 6}" width="78" height="17" rx="8.5" fill="#fee2e2" stroke="#fca5a5" />
       <text x="${x + width - 47}" y="${y + 17.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#b91c1c">SATURADA</text>`
    : opts.isBottleneck
      ? `<rect x="${x + width - 102}" y="${y + 6}" width="94" height="17" rx="8.5" fill="#fef3c7" stroke="#fcd34d" />
         <text x="${x + width - 55}" y="${y + 17.5}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#92400e">Cuello botella</text>`
      : '';

  const centerY = y + 48;
  const symbolHtml = opts.isDelay
    ? `
      <text x="${x + 28}" y="${centerY + 6}" font-size="22" font-weight="700" fill="#0f568b">{</text>
      <circle cx="${x + 54}" cy="${centerY - 9}" r="6" fill="#e6f0f8" stroke="#0f568b" stroke-width="1.4" />
      <circle cx="${x + 54}" cy="${centerY + 9}" r="6" fill="#e6f0f8" stroke="#0f568b" stroke-width="1.4" />
      <text x="${x + 69}" y="${centerY + 6}" font-size="22" font-weight="700" fill="#0f568b">}</text>
    `
    : `
      <!-- Cola rectangular de 3 ranuras -->
      <rect x="${x + 14}" y="${centerY - 12}" width="12" height="24" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2" />
      <rect x="${x + 26}" y="${centerY - 12}" width="12" height="24" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2" />
      <rect x="${x + 38}" y="${centerY - 12}" width="12" height="24" fill="#f1f5f9" stroke="#64748b" stroke-width="1.2" />
      <!-- Servidor circular -->
      <circle cx="${x + 68}" cy="${centerY}" r="14" fill="${opts.isSaturated ? '#fee2e2' : '#e6f0f8'}" stroke="${color}" stroke-width="2" />
      ${
        opts.servers > 1
          ? `<text x="${x + 68}" y="${centerY + 4}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${color}">×${opts.servers}</text>`
          : ''
      }
    `;

  const utilLabel = opts.isDelay
    ? `Ocupación media: ${formatNumber(opts.utilization, 2)} trab.`
    : `U = ${formatPercent(opts.utilization, 1)}`;

  return `
    <g>
      <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="${fillBg}" stroke="${stroke}" stroke-width="${strokeWidth}" />
      <text x="${x + 12}" y="${y + 18}" font-size="12" font-weight="700" fill="#132238">${escapeHtml(opts.name.slice(0, 18))}</text>
      ${badge}
      ${symbolHtml}
      <text x="${x + 92}" y="${y + 42}" font-size="10.5" fill="#495a73">${escapeHtml(opts.subtitle)}</text>
      <text x="${x + 92}" y="${y + 58}" font-size="10.5" font-weight="600" fill="#132238">D = ${escapeHtml(opts.diText)}</text>
      <!-- Barra de utilización -->
      <rect x="${x + 12}" y="${y + height - 24}" width="${barMaxW}" height="6" rx="3" fill="#e2e8f0" />
      <rect x="${x + 12}" y="${y + height - 24}" width="${barFillW}" height="6" rx="3" fill="${color}" />
      <text x="${x + 12}" y="${y + height - 6}" font-size="10" font-weight="700" fill="${color}">${escapeHtml(utilLabel)}</text>
    </g>
  `;
}

/**
 * Renderiza el diagrama SVG interactivo del Modelo de Servidor Central.
 */
export function renderCentralServerSvg(
  container: HTMLElement,
  evaluation: ScenarioEvaluation,
  unit: TimeUnit,
): void {
  const { network, result, errors, isEmpty } = evaluation;

  if (isEmpty) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Diagrama del Modelo de Servidor Central</h2>
            <p class="card-subtitle">Introduce los parámetros de tu red o carga un problema del boletín para generar el diagrama.</p>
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
            <h2 class="card-title">Diagrama del Modelo de Servidor Central</h2>
            <p class="card-subtitle">Corrige los parámetros de entrada para visualizar la topología.</p>
          </div>
        </div>
        <div class="alert alert-warn">No hay resultados válidos que dibujar mientras existan errores de validación.</div>
      </div>
    `;
    return;
  }

  const isBalanced = result.limites.referenciaEquilibrada?.estaEquilibrado ?? false;
  const openRes = result.tipo === 'abierta' ? (result as OpenNetworkResult) : null;
  const closedRes = result.tipo === 'cerrada' ? (result as ClosedNetworkResult) : null;

  const isSaturated = openRes !== null && !openRes.estable;
  const stations = result.estaciones;

  const cpu = stations[0];
  const ioStations = stations.slice(1);

  const cardW = 228;
  const cardH = 98;
  const ioRows = Math.max(1, ioStations.length);
  const rowGap = 18;
  const topPad = 36;
  const bottomPad = 42;
  const svgHeight = Math.max(270, topPad + ioRows * cardH + (ioRows - 1) * rowGap + bottomPad);
  const svgWidth = 860;

  const leftX = 24;
  const cpuX = 260;
  const ioX = 590;
  const centerY = svgHeight / 2;
  const cpuY = centerY - cardH / 2;

  const stationById = new Map(network.estaciones.map((s) => [s.id, s]));

  // Bloque izquierdo: Fuente/Sumidero (abierta) o Terminales Z / Bucle Batch (cerrada)
  let leftNodeHtml = '';
  if (openRes) {
    leftNodeHtml = `
      <g>
        <rect x="${leftX}" y="${centerY - 70}" width="150" height="52" rx="10" fill="#e6f0f8" stroke="#0f568b" stroke-width="1.6" />
        <text x="${leftX + 75}" y="${centerY - 47}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f568b">Fuente externa</text>
        <text x="${leftX + 75}" y="${centerY - 30}" text-anchor="middle" font-size="11" fill="#132238">λ₀ = ${formatNumber(openRes.lambda0, 3)} trab/s</text>

        <rect x="${leftX}" y="${centerY + 18}" width="150" height="52" rx="10" fill="${isSaturated ? '#fee2e2' : '#e8f7ef'}" stroke="${isSaturated ? '#b91c1c' : '#12784a'}" stroke-width="1.6" />
        <text x="${leftX + 75}" y="${centerY + 41}" text-anchor="middle" font-size="12" font-weight="700" fill="${isSaturated ? '#b91c1c' : '#12784a'}">Sumidero</text>
        <text x="${leftX + 75}" y="${centerY + 58}" text-anchor="middle" font-size="11" fill="#132238">X₀ = ${formatNumber(openRes.X0, 3)} trab/s</text>

        <!-- Flecha entrada fuente -> CPU -->
        <line x1="${leftX + 150}" y1="${centerY - 44}" x2="${cpuX - 8}" y2="${cpuY + 34}" stroke="#0f568b" stroke-width="2" marker-end="url(#arrow-accent)" />
        <!-- Flecha salida CPU -> sumidero -->
        <path d="M ${cpuX + cardW / 2} ${cpuY + cardH} L ${cpuX + cardW / 2} ${centerY + 44} L ${leftX + 158} ${centerY + 44}" fill="none" stroke="${isSaturated ? '#b91c1c' : '#12784a'}" stroke-width="2" marker-end="url(#arrow-exit)" />
      </g>
    `;
  } else if (closedRes) {
    const isInteractive = closedRes.Z > 0;
    leftNodeHtml = `
      <g>
        <rect x="${leftX}" y="${centerY - 56}" width="156" height="112" rx="12" fill="#f0f7ff" stroke="#0f568b" stroke-width="1.8" />
        <text x="${leftX + 78}" y="${centerY - 32}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f568b">
          ${isInteractive ? 'Terminales (Retardo Z)' : 'Carga cerrada (Batch)'}
        </text>
        <text x="${leftX + 78}" y="${centerY - 12}" text-anchor="middle" font-size="11" fill="#132238">
          N_T = ${closedRes.NT} ${isInteractive ? `| Z = ${formatTime(closedRes.Z, unit)}` : '| Z = 0'}
        </text>
        <text x="${leftX + 78}" y="${centerY + 10}" text-anchor="middle" font-size="11" fill="#495a73">
          X₀ = ${formatNumber(closedRes.X0, 3)} trab/s
        </text>
        <text x="${leftX + 78}" y="${centerY + 28}" text-anchor="middle" font-size="11" fill="#495a73">
          ${isInteractive ? `N_Z = ${formatNumber(closedRes.Nz, 2)} | N₀ = ${formatNumber(closedRes.N0, 2)}` : `N₀ = ${formatNumber(closedRes.N0, 2)} trabajos`}
        </text>
        <text x="${leftX + 78}" y="${centerY + 46}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#12784a">
          R₀ = ${formatTime(closedRes.R0, unit)}
        </text>

        <!-- Entrada al servidor central -->
        <line x1="${leftX + 156}" y1="${centerY - 18}" x2="${cpuX - 8}" y2="${centerY - 18}" stroke="#0f568b" stroke-width="2" marker-end="url(#arrow-accent)" />
        <!-- Retorno tras completar -->
        <path d="M ${cpuX + cardW / 2} ${cpuY + cardH} L ${cpuX + cardW / 2} ${svgHeight - 20} L ${leftX + 78} ${svgHeight - 20} L ${leftX + 78} ${centerY + 62}" fill="none" stroke="#12784a" stroke-width="2" marker-end="url(#arrow-exit)" />
      </g>
    `;
  }

  // Estación central (CPU / dispositivo 1)
  const cpuRaw = stationById.get(cpu.id);
  const cpuSaturated = openRes ? openRes.estaciones[0].saturada : false;
  const cpuCard = renderQueueAndServerSvg(cpuX, cpuY, cardW, cardH, {
    name: cpu.nombre,
    subtitle: `V = ${formatNumber(cpu.Vi, 2)} | S = ${formatTime(cpu.Si, unit)}`,
    utilization: cpu.Ui,
    isBottleneck: cpu.esCuelloBotella && !isBalanced,
    isSaturated: cpuSaturated,
    isDelay: cpuRaw?.tipoServidor === 'retardo',
    servers: cpuRaw?.numeroServidores ?? 1,
    diText: formatTime(cpu.Di, unit),
  });

  // Estaciones de E/S y conexiones de retorno al servidor central
  let ioHtml = '';
  if (ioStations.length > 0) {
    const totalIoHeight = ioStations.length * cardH + (ioStations.length - 1) * rowGap;
    const startIoY = (svgHeight - totalIoHeight) / 2;
    const splitX = cpuX + cardW + 38;
    const returnBusX = ioX + cardW + 26;

    const ioLinks: string[] = [];
    const ioCards: string[] = [];

    ioStations.forEach((st, idx) => {
      const y = startIoY + idx * (cardH + rowGap);
      const midY = y + cardH / 2;
      const stRaw = stationById.get(st.id);
      const stSaturated = openRes ? openRes.estaciones[idx + 1].saturada : false;

      ioLinks.push(`
        <path d="M ${cpuX + cardW} ${centerY} L ${splitX} ${centerY} L ${splitX} ${midY} L ${ioX - 8} ${midY}"
              fill="none" stroke="#64748b" stroke-width="1.6" marker-end="url(#arrow-muted)" />
        <path d="M ${ioX + cardW} ${midY} L ${returnBusX} ${midY}"
              fill="none" stroke="#64748b" stroke-width="1.5" />
      `);

      ioCards.push(
        renderQueueAndServerSvg(ioX, y, cardW, cardH, {
          name: st.nombre,
          subtitle: `V = ${formatNumber(st.Vi, 2)} | S = ${formatTime(st.Si, unit)}`,
          utilization: st.Ui,
          isBottleneck: st.esCuelloBotella && !isBalanced,
          isSaturated: stSaturated,
          isDelay: stRaw?.tipoServidor === 'retardo',
          servers: stRaw?.numeroServidores ?? 1,
          diText: formatTime(st.Di, unit),
        }),
      );
    });

    const topIoMid = startIoY + cardH / 2;
    const botIoMid = startIoY + (ioStations.length - 1) * (cardH + rowGap) + cardH / 2;
    const returnY = 18;

    ioHtml = `
      ${ioLinks.join('')}
      <path d="M ${returnBusX} ${topIoMid} L ${returnBusX} ${botIoMid}" fill="none" stroke="#64748b" stroke-width="1.5" />
      <path d="M ${returnBusX} ${topIoMid} L ${returnBusX} ${returnY} L ${cpuX + cardW / 2} ${returnY} L ${cpuX + cardW / 2} ${cpuY - 8}"
            fill="none" stroke="#475569" stroke-width="1.7" marker-end="url(#arrow-muted)" />
      ${ioCards.join('')}
    `;
  }

  const saturationBanner = isSaturated
    ? `
      <div class="alert alert-danger" style="margin-bottom: 0.75rem;">
        <strong>Alerta de saturación (U<sub>i</sub> ≥ 1):</strong>
        <span>${escapeHtml(openRes!.diagnostico)}</span>
      </div>
    `
    : '';

  const bottleneckNames = result.limites.cuellosBotellaIds.map(
    (id) => stationById.get(id)?.nombre ?? id,
  );

  const statusBadge = isSaturated
    ? `<span class="badge badge-danger">Red saturada · λₘₐₓ = ${formatNumber(openRes?.lambdaMax, 3)} trab/s</span>`
    : isBalanced
      ? `<span class="badge badge-ok">Sistema equilibrado (D<sub>i</sub> iguales)</span>`
      : bottleneckNames.length > 0
        ? `<span class="badge badge-warn">Cuello de botella: ${escapeHtml(bottleneckNames.join(', '))}</span>`
        : `<span class="badge badge-accent">Sin cuello de botella activo</span>`;

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div>
          <h2 class="card-title">Diagrama del Modelo de Servidor Central</h2>
          <p class="card-subtitle">Topología lógica, utilizaciones y detección visual de cuellos de botella.</p>
        </div>
        ${statusBadge}
      </div>

      ${saturationBanner}

      <div class="svg-stage">
        <svg viewBox="0 0 ${svgWidth} ${svgHeight}" role="img" aria-label="Diagrama de red de colas">
          <defs>
            <marker id="arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#0f568b" />
            </marker>
            <marker id="arrow-exit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="${isSaturated ? '#b91c1c' : '#12784a'}" />
            </marker>
            <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
            </marker>
          </defs>
          ${leftNodeHtml}
          ${cpuCard}
          ${ioHtml}
        </svg>
      </div>

      <div class="svg-legend">
        <span class="legend-item"><span class="legend-swatch" style="background:#12784a;"></span> U &lt; 65 %</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#ca8a04;"></span> 65 % – 85 %</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#d97706;"></span> ≥ 85 % / Cuello de botella</span>
        <span class="legend-item"><span class="legend-swatch" style="background:#b91c1c;"></span> Saturada (U ≥ 100 %)</span>
      </div>
    </div>
  `;
}
