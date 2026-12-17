import type {
  ClosedNetworkResult,
  ClosedQueueingNetwork,
  MVAIteration,
  MVAStationStep,
  StationMetrics,
} from '../models/index.ts';
import { NetworkValidationError, validateQueueingNetwork } from '../persistence/xmlValidator.ts';
import { computeAsymptoticBounds } from './asymptoticBounds.ts';

const ZERO_TOL = 1e-12;

function clampTinyNegative(value: number): number {
  return value < 0 && value > -ZERO_TOL ? 0 : value;
}

/**
 * Resuelve de forma exacta una red de colas cerrada (batch con Z = 0 o interactiva
 * con Z > 0) mediante el algoritmo de Análisis del Valor Medio (MVA), registrando
 * todas las iteraciones desde n = 1 hasta N_T.
 *
 * Soporta:
 * - Estaciones estándar de un servidor ('unico'): R_i(n) = S_i * (1 + N_i(n - 1))
 * - Estaciones de retardo puro / infinitos servidores ('retardo'): R_i(n) = S_i, W_i = 0, Q_i = 0
 * - Estaciones multiservidor ('multiservidor', m >= 2): recurrencia exacta de Reiser-Lavenberg
 *
 * @param network Definición validada de la red cerrada.
 * @returns Métricas finales, traza completa de iteraciones MVA y límites asintóticos.
 */
export function solveClosedNetworkMVA(network: ClosedQueueingNetwork): ClosedNetworkResult {
  if ((network as { tipo: unknown }).tipo !== 'cerrada') {
    throw new NetworkValidationError([
      `solveClosedNetworkMVA requiere una red de tipo "cerrada" (recibido: "${String((network as { tipo: unknown }).tipo)}").`,
    ]);
  }

  validateQueueingNetwork(network);

  const NT = network.parametros.numeroTrabajos;
  const Z = network.parametros.tiempoReflexion;
  const subtipo = network.parametros.subtipo;
  const limites = computeAsymptoticBounds(network);

  if (limites.demandaTotalD + Z <= ZERO_TOL) {
    throw new NetworkValidationError([
      'En una red cerrada debe cumplirse D + Z > 0 (al menos una estación con demanda D_i > 0 o tiempo de reflexión Z > 0).',
    ]);
  }

  const stations = network.estaciones;
  const bottlenecks = new Set(limites.cuellosBotellaIds);

  // Estado inicial (red vacía, n = 0): N_i(0) = 0 para toda estación
  const prevN: number[] = stations.map(() => 0);
  // Probabilidades marginales p_i(j | n - 1) para estaciones multiservidor (j = 0..m-1)
  const prevProbs: number[][] = stations.map((st) => {
    const probs = new Array<number>(st.numeroServidores).fill(0);
    probs[0] = 1;
    return probs;
  });

  const iteraciones: MVAIteration[] = [];

  for (let n = 1; n <= NT; n += 1) {
    const RiList: number[] = new Array<number>(stations.length);
    const WiList: number[] = new Array<number>(stations.length);

    // 1. Tiempo de respuesta de cada estación con n trabajos en la red
    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const Si = st.tiempoServicio;

      if (st.tipoServidor === 'retardo') {
        RiList[i] = Si;
        WiList[i] = 0;
      } else if (st.tipoServidor === 'unico') {
        const Ri = Si * (1 + prevN[i]);
        RiList[i] = Ri;
        WiList[i] = clampTinyNegative(Ri - Si);
      } else {
        const m = st.numeroServidores;
        let correction = 0;
        for (let j = 0; j <= m - 2; j += 1) {
          correction += (m - 1 - j) * prevProbs[i][j];
        }
        const Ri = (Si / m) * (1 + prevN[i] + correction);
        RiList[i] = Ri;
        WiList[i] = clampTinyNegative(Ri - Si);
      }
    }

    // 2. Tiempo de respuesta y productividad del sistema
    let R0 = 0;
    for (let i = 0; i < stations.length; i += 1) {
      R0 += stations[i].razonVisita * RiList[i];
    }
    const X0 = n / (Z + R0);
    const N0 = X0 * R0;
    const Nz = X0 * Z;

    // 3. Actualización de trabajos, utilizaciones, flujos y colas
    const stepStations: MVAStationStep[] = [];
    let sumNi = 0;

    for (let i = 0; i < stations.length; i += 1) {
      const st = stations[i];
      const Vi = st.razonVisita;
      const Si = st.tiempoServicio;
      const Di = Vi * Si;
      const Ri = RiList[i];
      const Wi = WiList[i];

      const Xi = X0 * Vi;
      const Ni = Xi * Ri;
      const load = X0 * Di;

      let Ui: number;
      let Qi: number;

      if (st.tipoServidor === 'retardo') {
        Ui = load;
        Qi = 0;
      } else if (st.tipoServidor === 'unico') {
        Ui = load;
        Qi = clampTinyNegative(Ni - Ui);
      } else {
        const m = st.numeroServidores;
        Ui = load / m;
        Qi = clampTinyNegative(Ni - load);

        // Actualizar probabilidades marginales p_i(j | n) para n + 1
        const nextProbs = new Array<number>(m).fill(0);
        let weightedBusy = load;
        for (let j = 1; j < m; j += 1) {
          const pj = (load / j) * prevProbs[i][j - 1];
          nextProbs[j] = pj;
          weightedBusy += (m - j) * pj;
        }
        nextProbs[0] = clampTinyNegative(1 - weightedBusy / m);
        prevProbs[i] = nextProbs;
      }

      prevN[i] = Ni;
      sumNi += Ni;

      stepStations.push({
        id: st.id,
        nombre: st.nombre,
        Ri,
        Ni,
        Xi,
        Ui,
        Qi,
        Wi,
      });
    }

    iteraciones.push({
      n,
      R0,
      X0,
      N0,
      Nz,
      estaciones: stepStations,
      invarianteSumaTrabajos: sumNi + Nz,
    });
  }

  const finalIter = iteraciones[iteraciones.length - 1];
  const estacionesFinales: StationMetrics[] = finalIter.estaciones.map((step, idx) => {
    const st = stations[idx];
    const Vi = st.razonVisita;
    const Si = st.tiempoServicio;
    return {
      id: step.id,
      nombre: step.nombre,
      Vi,
      Si,
      Di: Vi * Si,
      Ui: step.Ui,
      Xi: step.Xi,
      Ri: step.Ri,
      Wi: step.Wi,
      Ni: step.Ni,
      Qi: step.Qi,
      esCuelloBotella: bottlenecks.has(st.id),
    };
  });

  return {
    tipo: 'cerrada',
    subtipo,
    NT,
    Z,
    X0: finalIter.X0,
    R0: finalIter.R0,
    N0: finalIter.N0,
    Nz: finalIter.Nz,
    estaciones: estacionesFinales,
    iteraciones,
    limites,
  };
}
