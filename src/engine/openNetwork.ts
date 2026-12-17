import type { OpenQueueingNetwork, OpenNetworkResult } from '../models/index.ts';
import { NetworkValidationError, validateQueueingNetwork } from '../persistence/xmlValidator.ts';
import { computeAsymptoticBounds, evaluateOpenStationAtRate } from './asymptoticBounds.ts';

/**
 * Resuelve una red de colas abierta monocase bajo hipótesis de equilibrio de flujo
 * (X_0 = lambda_0) y estaciones con cola o retardo:
 *   D_i = V_i * S_i
 *   U_i = lambda_0 * D_i
 *   X_i = lambda_0 * V_i
 *   R_i = S_i / (1 - U_i)   (en estación de 1 servidor con U_i < 1)
 *   N_i = U_i / (1 - U_i)
 *   Q_i = N_i - U_i,   W_i = R_i - S_i
 *   R_0 = sum(V_i * R_i),   N_0 = sum(N_i) = lambda_0 * R_0
 *
 * Detecta explícitamente la saturación (U_i >= 1) y calcula lambda_max = 1 / D_b
 * emitiendo un diagnóstico claro sin producir NaN, Infinity ni valores negativos.
 *
 * @param network Definición validada de la red abierta.
 * @returns Métricas por estación, métricas globales, límites asintóticos y diagnóstico.
 */
export function solveOpenNetwork(network: OpenQueueingNetwork): OpenNetworkResult {
  if ((network as { tipo: unknown }).tipo !== 'abierta') {
    throw new NetworkValidationError([
      `solveOpenNetwork requiere una red de tipo "abierta" (recibido: "${String((network as { tipo: unknown }).tipo)}").`,
    ]);
  }

  validateQueueingNetwork(network);

  const lambda0 = network.parametros.tasaLlegada;
  const limites = computeAsymptoticBounds(network);
  const bottlenecks = new Set(limites.cuellosBotellaIds);

  const estaciones = network.estaciones.map((station) =>
    evaluateOpenStationAtRate(station, lambda0, bottlenecks.has(station.id)),
  );

  const saturatedStations = estaciones.filter((st) => st.saturada);
  const estacionesSaturadas = saturatedStations.map((st) => st.id);
  const estable = estacionesSaturadas.length === 0;
  const lambdaMax = limites.productividadMaximaXmax;

  if (!estable) {
    const detalleSaturadas = saturatedStations
      .map((st) => `${st.nombre} (U=${st.Ui.toFixed(4)})`)
      .join(', ');
    const maxText =
      lambdaMax !== null ? `${lambdaMax.toFixed(4)} trab/unidad de tiempo` : 'no acotada';

    const diagnostico =
      `Red saturada: la tasa de llegada lambda_0 = ${lambda0} iguala o supera la capacidad máxima ` +
      `(lambda_max = ${maxText}). Estaciones saturadas (U_i >= 1): ${detalleSaturadas}. ` +
      `No se mantiene el equilibrio de flujo (X_0 != lambda_0) ni existen R_0/N_0 estacionarios finitos.`;

    return {
      tipo: 'abierta',
      lambda0,
      X0: lambdaMax ?? 0,
      R0: null,
      N0: null,
      demandaTotalD: limites.demandaTotalD,
      lambdaMax,
      estaciones,
      limites,
      estable: false,
      estacionesSaturadas,
      diagnostico,
    };
  }

  const R0 = estaciones.reduce((sum, st) => sum + st.Vi * (st.Ri ?? 0), 0);
  const N0 = estaciones.reduce((sum, st) => sum + (st.Ni ?? 0), 0);

  const cuelloText =
    limites.cuellosBotellaIds.length > 0
      ? `Cuello de botella: ${limites.cuellosBotellaIds.join(', ')} (D_b = ${limites.demandaCuelloBotellaDb.toFixed(4)}).`
      : 'Sin cuello de botella activo (demandas de servicio nulas o solo estaciones de retardo).';

  const maxText =
    lambdaMax !== null ? ` Tasa máxima admisible: lambda_max = ${lambdaMax.toFixed(4)}.` : '';

  const diagnostico = `Red estable (todas las estaciones cumplen U_i < 1; X_0 = lambda_0 = ${lambda0}). ${cuelloText}${maxText}`;

  return {
    tipo: 'abierta',
    lambda0,
    X0: lambda0,
    R0,
    N0,
    demandaTotalD: limites.demandaTotalD,
    lambdaMax,
    estaciones,
    limites,
    estable: true,
    estacionesSaturadas: [],
    diagnostico,
  };
}
