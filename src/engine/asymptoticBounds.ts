import type {
  AsymptoticBoundsResult,
  BalancedSystemReference,
  ClosedAsymptoticPoint,
  ClosedQueueingNetwork,
  OpenAsymptoticPoint,
  OpenQueueingNetwork,
  OpenStationMetrics,
  QueueingNetwork,
  ServiceStation,
} from '../models/index.ts';
import { validateQueueingNetwork } from '../persistence/xmlValidator.ts';

const BOTTLENECK_REL_TOL = 1e-12;
const ZERO_TOL = 1e-12;

/**
 * Evalúa las métricas estacionarias de una estación de red abierta para una tasa
 * externa lambda_0 dada, detectando saturación (U_i >= 1) sin generar NaN ni Infinity.
 */
export function evaluateOpenStationAtRate(
  station: ServiceStation,
  lambda0: number,
  esCuelloBotella: boolean,
): OpenStationMetrics {
  const Vi = station.razonVisita;
  const Si = station.tiempoServicio;
  const Di = Vi * Si;
  const Xi = lambda0 * Vi;

  if (station.tipoServidor === 'retardo') {
    const busyServers = lambda0 * Di;
    return {
      id: station.id,
      nombre: station.nombre,
      Vi,
      Si,
      Di,
      Ui: busyServers,
      Xi,
      Ri: Si,
      Wi: 0,
      Ni: busyServers,
      Qi: 0,
      esCuelloBotella,
      saturada: false,
    };
  }

  const m = station.numeroServidores;
  const rho = (lambda0 * Di) / m;

  if (rho >= 1 - ZERO_TOL) {
    return {
      id: station.id,
      nombre: station.nombre,
      Vi,
      Si,
      Di,
      Ui: rho,
      Xi,
      Ri: null,
      Wi: null,
      Ni: null,
      Qi: null,
      esCuelloBotella,
      saturada: true,
    };
  }

  if (m === 1) {
    const Ri = Si / (1 - rho);
    const Wi = Ri - Si;
    const Ni = rho / (1 - rho);
    const Qi = Ni - rho;
    return {
      id: station.id,
      nombre: station.nombre,
      Vi,
      Si,
      Di,
      Ui: rho,
      Xi,
      Ri,
      Wi,
      Ni,
      Qi,
      esCuelloBotella,
      saturada: false,
    };
  }

  // Estación multiservidor M/M/m (Erlang-C)
  const a = lambda0 * Di;
  let sumTerms = 0;
  let term = 1;
  for (let k = 0; k < m; k += 1) {
    if (k > 0) term *= a / k;
    sumTerms += term;
  }
  const lastTerm = (term * (a / m)) / (1 - rho);
  const pq = lastTerm / (sumTerms + lastTerm);
  const Wi = (pq * Si) / (m * (1 - rho));
  const Ri = Si + Wi;
  const Qi = Xi * Wi;
  const Ni = Qi + a;

  return {
    id: station.id,
    nombre: station.nombre,
    Vi,
    Si,
    Di,
    Ui: rho,
    Xi,
    Ri,
    Wi,
    Ni,
    Qi,
    esCuelloBotella,
    saturada: false,
  };
}

interface StationDemandInfo {
  station: ServiceStation;
  Di: number;
  effectiveDi: number;
  isDelay: boolean;
}

function extractStationDemands(estaciones: ServiceStation[]): StationDemandInfo[] {
  return estaciones.map((station) => {
    const Di = station.razonVisita * station.tiempoServicio;
    const isDelay = station.tipoServidor === 'retardo';
    const effectiveDi = isDelay ? 0 : Di / station.numeroServidores;
    return { station, Di, effectiveDi, isDelay };
  });
}

function evaluateBalancedClosedMVA(
  numQueueStations: number,
  balancedDemand: number,
  delayDemand: number,
  Z: number,
  maxN: number,
): Array<{ n: number; X0: number; R0: number }> {
  const results: Array<{ n: number; X0: number; R0: number }> = [];
  if (numQueueStations <= 0 || balancedDemand <= ZERO_TOL) {
    for (let n = 1; n <= maxN; n += 1) {
      const R0 = delayDemand;
      const denom = Z + R0;
      const X0 = denom > ZERO_TOL ? n / denom : 0;
      results.push({ n, X0, R0 });
    }
    return results;
  }

  let queueNi = 0;
  for (let n = 1; n <= maxN; n += 1) {
    const RqueueSum = numQueueStations * balancedDemand * (1 + queueNi);
    const R0 = delayDemand + RqueueSum;
    const denom = Z + R0;
    const X0 = denom > ZERO_TOL ? n / denom : 0;
    queueNi = X0 * balancedDemand * (1 + queueNi);
    results.push({ n, X0, R0 });
  }
  return results;
}

/**
 * Calcula las demandas de servicio D_i, identifica todos los dispositivos cuello de botella
 * (D_b = max D_i) y obtiene los límites asintóticos optimistas, pesimistas y la referencia
 * de sistema equilibrado para redes abiertas o cerradas.
 */
export function computeAsymptoticBounds(network: QueueingNetwork): AsymptoticBoundsResult {
  validateQueueingNetwork(network);

  const demandInfos = extractStationDemands(network.estaciones);
  const demandaTotalD = demandInfos.reduce((sum, info) => sum + info.Di, 0);

  const queueInfos = demandInfos.filter((info) => !info.isDelay);
  const delayDemand = demandInfos
    .filter((info) => info.isDelay)
    .reduce((sum, info) => sum + info.Di, 0);
  const queueDemand = queueInfos.reduce((sum, info) => sum + info.Di, 0);

  let demandaCuelloBotellaDb = 0;
  for (const info of queueInfos) {
    if (info.effectiveDi > demandaCuelloBotellaDb) {
      demandaCuelloBotellaDb = info.effectiveDi;
    }
  }

  const tol = BOTTLENECK_REL_TOL * Math.max(1, demandaCuelloBotellaDb);
  const cuellosBotellaIds =
    demandaCuelloBotellaDb > ZERO_TOL
      ? queueInfos
          .filter((info) => Math.abs(info.effectiveDi - demandaCuelloBotellaDb) <= tol)
          .map((info) => info.station.id)
      : [];

  const productividadMaximaXmax =
    demandaCuelloBotellaDb > ZERO_TOL ? 1 / demandaCuelloBotellaDb : null;

  // Referencia de sistema equilibrado
  const kQueue = queueInfos.length;
  const totalEffectiveQueueDemand = queueInfos.reduce((sum, info) => sum + info.effectiveDi, 0);
  const demandaMediaEquilibradaD = kQueue > 0 ? totalEffectiveQueueDemand / kQueue : 0;
  const minEffectiveQueueDemand =
    kQueue > 0 ? Math.min(...queueInfos.map((info) => info.effectiveDi)) : 0;
  const estaEquilibrado =
    kQueue <= 1 ||
    Math.abs(demandaCuelloBotellaDb - minEffectiveQueueDemand) <=
      1e-9 * Math.max(1, demandaCuelloBotellaDb);
  const factorDesequilibrio =
    demandaMediaEquilibradaD > ZERO_TOL ? demandaCuelloBotellaDb / demandaMediaEquilibradaD : 1;
  const productividadMaximaEquilibradaXmax =
    demandaMediaEquilibradaD > ZERO_TOL ? 1 / demandaMediaEquilibradaD : null;

  const baseBalancedRef: BalancedSystemReference = {
    numeroEstacionesCola: kQueue,
    demandaMediaEquilibradaD,
    productividadMaximaEquilibradaXmax,
    estaEquilibrado,
    factorDesequilibrio,
  };

  if (network.tipo === 'abierta') {
    return {
      demandaTotalD,
      demandaCuelloBotellaDb,
      cuellosBotellaIds,
      productividadMaximaXmax,
      tiempoRespuestaMinimoRmin: demandaTotalD,
      referenciaEquilibrada: baseBalancedRef,
    };
  }

  const NT = network.parametros.numeroTrabajos;
  const Z = network.parametros.tiempoReflexion;

  const tiempoRespuestaMinimoRmin = Math.max(demandaTotalD, NT * demandaCuelloBotellaDb - Z);
  const cotaLowLoadX0 = demandaTotalD + Z > ZERO_TOL ? NT / (demandaTotalD + Z) : 0;
  const cotaProductividadX0 =
    productividadMaximaXmax !== null
      ? Math.min(cotaLowLoadX0, productividadMaximaXmax)
      : cotaLowLoadX0;

  const cotaPesimistaTiempoRespuestaR0 = delayDemand + NT * queueDemand;
  const denomPesimista = Z + cotaPesimistaTiempoRespuestaR0;
  const cotaPesimistaProductividadX0 = denomPesimista > ZERO_TOL ? NT / denomPesimista : 0;

  const puntoSaturacionNtStar =
    demandaCuelloBotellaDb > ZERO_TOL ? (demandaTotalD + Z) / demandaCuelloBotellaDb : undefined;
  const puntoSaturacionEntero =
    puntoSaturacionNtStar !== undefined ? Math.ceil(puntoSaturacionNtStar) : undefined;

  const puntoSaturacionEquilibradoNtStar =
    demandaMediaEquilibradaD > ZERO_TOL ? (demandaTotalD + Z) / demandaMediaEquilibradaD : undefined;

  const balancedSeries = evaluateBalancedClosedMVA(
    kQueue,
    demandaMediaEquilibradaD,
    delayDemand,
    Z,
    NT,
  );
  const lastBalanced = balancedSeries[balancedSeries.length - 1];

  return {
    demandaTotalD,
    demandaCuelloBotellaDb,
    cuellosBotellaIds,
    productividadMaximaXmax,
    tiempoRespuestaMinimoRmin,
    cotaProductividadX0,
    cotaPesimistaProductividadX0,
    cotaPesimistaTiempoRespuestaR0,
    ...(puntoSaturacionNtStar !== undefined ? { puntoSaturacionNtStar } : {}),
    ...(puntoSaturacionEntero !== undefined ? { puntoSaturacionEntero } : {}),
    referenciaEquilibrada: {
      ...baseBalancedRef,
      ...(puntoSaturacionEquilibradoNtStar !== undefined
        ? { puntoSaturacionEquilibradoNtStar }
        : {}),
      ...(lastBalanced
        ? {
            productividadEquilibradaX0: lastBalanced.X0,
            tiempoRespuestaEquilibradoR0: lastBalanced.R0,
          }
        : {}),
    },
  };
}

/**
 * Genera una serie de puntos R_0(lambda_0) y X_0(lambda_0) junto con sus cotas
 * asintóticas optimistas para graficar una red abierta en la Fase 3.
 */
export function generateOpenAsymptoticSeries(
  network: OpenQueueingNetwork,
  options?: { numPoints?: number; maxLambdaFactor?: number },
): OpenAsymptoticPoint[] {
  validateQueueingNetwork(network);

  const numPoints = options?.numPoints ?? 50;
  const maxLambdaFactor = options?.maxLambdaFactor ?? 0.98;

  if (!Number.isInteger(numPoints) || numPoints < 2) {
    throw new Error(`numPoints debe ser un entero >= 2 (recibido: ${String(numPoints)}).`);
  }
  if (typeof maxLambdaFactor !== 'number' || !Number.isFinite(maxLambdaFactor) || maxLambdaFactor <= 0 || maxLambdaFactor >= 1) {
    throw new Error(`maxLambdaFactor debe pertenecer a (0, 1) (recibido: ${String(maxLambdaFactor)}).`);
  }

  const bounds = computeAsymptoticBounds(network);
  const X0Max = bounds.productividadMaximaXmax;
  const R0Min = bounds.demandaTotalD;
  const maxLambda =
    X0Max !== null
      ? X0Max * maxLambdaFactor
      : Math.max(network.parametros.tasaLlegada * 2, 10);

  const points: OpenAsymptoticPoint[] = [];
  const bottlenecks = new Set(bounds.cuellosBotellaIds);

  for (let idx = 0; idx < numPoints; idx += 1) {
    const lambda0 = (maxLambda * idx) / (numPoints - 1);
    let saturated = false;
    let R0 = 0;

    for (const st of network.estaciones) {
      const metrics = evaluateOpenStationAtRate(st, lambda0, bottlenecks.has(st.id));
      if (metrics.saturada || metrics.Ri === null) {
        saturated = true;
        break;
      }
      R0 += metrics.Vi * metrics.Ri;
    }

    points.push({
      lambda0,
      R0: saturated ? null : R0,
      R0Min,
      X0: saturated && X0Max !== null ? X0Max : lambda0,
      X0Max,
    });
  }

  return points;
}

/**
 * Genera la serie de cotas asintóticas optimistas, pesimistas y referencia equilibrada
 * desde n = 1 hasta maxJobs para graficar una red cerrada en la Fase 3.
 */
export function generateClosedAsymptoticSeries(
  network: ClosedQueueingNetwork,
  options?: { maxJobs?: number },
): ClosedAsymptoticPoint[] {
  validateQueueingNetwork(network);

  const bounds = computeAsymptoticBounds(network);
  const D = bounds.demandaTotalD;
  const Db = bounds.demandaCuelloBotellaDb;
  const Z = network.parametros.tiempoReflexion;

  const defaultMaxJobs = Math.max(
    network.parametros.numeroTrabajos,
    bounds.puntoSaturacionNtStar !== undefined ? Math.ceil(bounds.puntoSaturacionNtStar * 2) : 10,
    10,
  );
  const maxJobs = options?.maxJobs ?? defaultMaxJobs;

  if (!Number.isInteger(maxJobs) || maxJobs < 1) {
    throw new Error(`maxJobs debe ser un entero >= 1 (recibido: ${String(maxJobs)}).`);
  }

  const demandInfos = extractStationDemands(network.estaciones);
  const queueInfos = demandInfos.filter((info) => !info.isDelay);
  const delayDemand = demandInfos
    .filter((info) => info.isDelay)
    .reduce((sum, info) => sum + info.Di, 0);
  const queueDemand = queueInfos.reduce((sum, info) => sum + info.Di, 0);

  const balancedDemand = bounds.referenciaEquilibrada?.demandaMediaEquilibradaD ?? 0;
  const balancedSeries = evaluateBalancedClosedMVA(
    queueInfos.length,
    balancedDemand,
    delayDemand,
    Z,
    maxJobs,
  );

  const points: ClosedAsymptoticPoint[] = [];
  for (let n = 1; n <= maxJobs; n += 1) {
    const X0Low = D + Z > ZERO_TOL ? n / (D + Z) : 0;
    const X0Optimista =
      bounds.productividadMaximaXmax !== null
        ? Math.min(X0Low, bounds.productividadMaximaXmax)
        : X0Low;
    const R0Optimista = Math.max(D, n * Db - Z);
    const R0Pesimista = delayDemand + n * queueDemand;
    const denomPes = Z + R0Pesimista;
    const X0Pesimista = denomPes > ZERO_TOL ? n / denomPes : 0;
    const balanced = balancedSeries[n - 1];

    points.push({
      n,
      X0Optimista,
      X0Pesimista,
      R0Optimista,
      R0Pesimista,
      ...(balanced
        ? {
            X0Equilibrado: balanced.X0,
            R0Equilibrado: balanced.R0,
          }
        : {}),
    });
  }

  return points;
}
