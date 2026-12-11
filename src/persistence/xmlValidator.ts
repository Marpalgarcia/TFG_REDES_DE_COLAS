import type { QueueingNetwork, ServiceStation } from '../models/index.ts';

/**
 * Error lanzado cuando un modelo de red de colas incumple las reglas de consistencia.
 */
export class NetworkValidationError extends Error {
  public readonly errors: string[];

  constructor(errors: string[]) {
    super(`Error de validación de la red de colas:\n- ${errors.join('\n- ')}`);
    this.name = 'NetworkValidationError';
    this.errors = errors;
  }
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function validateStation(station: ServiceStation, index: number, seenIds: Set<string>, errors: string[]): void {
  const prefix = `Estación #${index + 1}`;
  const trimmedId = typeof station.id === 'string' ? station.id.trim() : '';

  if (!trimmedId) {
    errors.push(`${prefix}: el atributo "id" es obligatorio y no puede estar vacío.`);
  } else if (seenIds.has(trimmedId)) {
    errors.push(`${prefix}: el identificador "${trimmedId}" está duplicado.`);
  } else {
    seenIds.add(trimmedId);
  }

  if (typeof station.nombre !== 'string' || station.nombre.trim().length === 0) {
    errors.push(`${prefix}: el atributo "nombre" es obligatorio y no puede estar vacío.`);
  }

  if (
    station.tipoServidor !== 'unico' &&
    station.tipoServidor !== 'multiservidor' &&
    station.tipoServidor !== 'retardo'
  ) {
    errors.push(`${prefix} ("${trimmedId}"): tipoServidor inválido "${String(station.tipoServidor)}".`);
  }

  if (!isPositiveInteger(station.numeroServidores)) {
    errors.push(`${prefix} ("${trimmedId}"): numeroServidores debe ser un entero >= 1.`);
  } else {
    if (station.tipoServidor === 'unico' && station.numeroServidores !== 1) {
      errors.push(`${prefix} ("${trimmedId}"): una estación de tipo "unico" debe tener numeroServidores = 1.`);
    }
    if (station.tipoServidor === 'multiservidor' && station.numeroServidores < 2) {
      errors.push(
        `${prefix} ("${trimmedId}"): una estación de tipo "multiservidor" debe tener numeroServidores >= 2.`,
      );
    }
  }

  if (!isFiniteNonNegative(station.razonVisita)) {
    errors.push(`${prefix} ("${trimmedId}"): razonVisita (V_i) debe ser un número finito >= 0.`);
  }

  if (!isFiniteNonNegative(station.tiempoServicio)) {
    errors.push(`${prefix} ("${trimmedId}"): tiempoServicio (S_i) debe ser un número finito >= 0.`);
  }

  if (station.medidas) {
    const m = station.medidas;
    if (typeof m.periodoT !== 'number' || !Number.isFinite(m.periodoT) || m.periodoT <= 0) {
      errors.push(`${prefix} ("${trimmedId}"): medidas.periodoT debe ser un número finito > 0.`);
    }
    if (!isFiniteNonNegative(m.llegadasAi)) {
      errors.push(`${prefix} ("${trimmedId}"): medidas.llegadasAi debe ser un número finito >= 0.`);
    }
    if (!isFiniteNonNegative(m.completadosCi)) {
      errors.push(`${prefix} ("${trimmedId}"): medidas.completadosCi debe ser un número finito >= 0.`);
    }
    if (!isFiniteNonNegative(m.tiempoOcupadoBi)) {
      errors.push(`${prefix} ("${trimmedId}"): medidas.tiempoOcupadoBi debe ser un número finito >= 0.`);
    } else if (
      typeof m.periodoT === 'number' &&
      Number.isFinite(m.periodoT) &&
      m.periodoT > 0 &&
      station.tipoServidor !== 'retardo' &&
      isPositiveInteger(station.numeroServidores) &&
      m.tiempoOcupadoBi > m.periodoT * station.numeroServidores
    ) {
      errors.push(
        `${prefix} ("${trimmedId}"): tiempoOcupadoBi (${m.tiempoOcupadoBi}) no puede superar periodoT * numeroServidores (${m.periodoT * station.numeroServidores}).`,
      );
    }
  }
}

/**
 * Valida la consistencia estructural y numérica de una red de colas.
 * Lanza `NetworkValidationError` si detecta algún error.
 */
export function validateQueueingNetwork(network: QueueingNetwork): void {
  const errors: string[] = [];

  if (network.version !== '1.0') {
    errors.push(`Versión no soportada: "${String(network.version)}". Se esperaba "1.0".`);
  }

  if (network.tipo !== 'abierta' && network.tipo !== 'cerrada') {
    errors.push(`Tipo de red inválido: "${String((network as { tipo: unknown }).tipo)}".`);
  }

  if (network.metadatos) {
    if (typeof network.metadatos.nombre !== 'string' || network.metadatos.nombre.trim().length === 0) {
      errors.push('metadatos.nombre no puede estar vacío si se incluye la sección metadatos.');
    }
    if (network.metadatos.unidadTiempo !== 's' && network.metadatos.unidadTiempo !== 'ms') {
      errors.push(`metadatos.unidadTiempo inválido: "${String(network.metadatos.unidadTiempo)}".`);
    }
  }

  if (network.tipo === 'abierta') {
    if (!isFiniteNonNegative(network.parametros?.tasaLlegada)) {
      errors.push('En una red abierta, parametros.tasaLlegada (lambda_0) debe ser un número finito >= 0.');
    }
  } else if (network.tipo === 'cerrada') {
    const params = network.parametros;
    if (!params) {
      errors.push('Faltan los parámetros de la red cerrada.');
    } else {
      if (params.subtipo !== 'batch' && params.subtipo !== 'interactiva') {
        errors.push(`parametros.subtipo inválido: "${String(params.subtipo)}".`);
      }
      if (!isPositiveInteger(params.numeroTrabajos)) {
        errors.push('En una red cerrada, parametros.numeroTrabajos (N_T) debe ser un entero >= 1.');
      }
      if (!isFiniteNonNegative(params.tiempoReflexion)) {
        errors.push('En una red cerrada, parametros.tiempoReflexion (Z) debe ser un número finito >= 0.');
      }
      if (params.subtipo === 'batch' && params.tiempoReflexion !== 0) {
        errors.push('En una red cerrada de subtipo "batch", tiempoReflexion (Z) debe ser 0.');
      }
    }
  }

  if (!Array.isArray(network.estaciones) || network.estaciones.length === 0) {
    errors.push('La red debe contener al menos una estación de servicio.');
  } else {
    const seenIds = new Set<string>();
    network.estaciones.forEach((station, idx) => validateStation(station, idx, seenIds, errors));
  }

  if (errors.length > 0) {
    throw new NetworkValidationError(errors);
  }
}
