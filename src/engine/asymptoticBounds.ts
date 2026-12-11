import type { QueueingNetwork, AsymptoticBoundsResult } from '../models/index.ts';

/**
 * Calcula las demandas de servicio D_i, identifica los dispositivos cuello de botella
 * (D_b = max D_i) y obtiene los límites asintóticos optimistas para redes abiertas
 * o cerradas (incluyendo N_T^* = (D + Z) / D_b en redes cerradas).
 *
 * @param network Red de colas abierta o cerrada.
 * @returns Límites asintóticos y cuellos de botella identificados.
 */
export function computeAsymptoticBounds(network: QueueingNetwork): AsymptoticBoundsResult {
  void network;
  throw new Error('No implementado en Fase 1: computeAsymptoticBounds se implementará en la Fase 2.');
}
