import type { OpenQueueingNetwork, OpenNetworkResult } from '../models/index.ts';

/**
 * Resuelve una red de colas abierta monocase bajo hipótesis de equilibrio de flujo
 * (X_0 = lambda_0) y estaciones de un servidor con tiempos exponenciales:
 *   D_i = V_i * S_i
 *   U_i = lambda_0 * D_i
 *   R_i = S_i / (1 - U_i)
 *   N_i = U_i / (1 - U_i)
 *   R_0 = sum(V_i * R_i)
 *
 * @param network Definición validada de la red abierta.
 * @returns Métricas por estación, métricas globales y límites asintóticos.
 */
export function solveOpenNetwork(network: OpenQueueingNetwork): OpenNetworkResult {
  void network;
  throw new Error('No implementado en Fase 1: solveOpenNetwork se implementará en la Fase 2.');
}
