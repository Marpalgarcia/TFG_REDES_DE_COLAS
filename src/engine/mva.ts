import type { ClosedQueueingNetwork, ClosedNetworkResult } from '../models/index.ts';

/**
 * Resuelve de forma exacta una red de colas cerrada (batch o interactiva)
 * mediante el algoritmo de Análisis del Valor Medio (MVA), registrando todas
 * las iteraciones desde n = 1 hasta N_T.
 *
 * @param network Definición validada de la red cerrada.
 * @returns Métricas finales, traza completa de iteraciones MVA y límites asintóticos.
 */
export function solveClosedNetworkMVA(network: ClosedQueueingNetwork): ClosedNetworkResult {
  void network;
  throw new Error('No implementado en Fase 1: solveClosedNetworkMVA se implementará en la Fase 2.');
}
