/**
 * Unidad temporal de referencia para los parámetros de la red.
 */
export type TimeUnit = 's' | 'ms';

/**
 * Tipo principal de red de colas según la asignatura CESI.
 */
export type NetworkType = 'abierta' | 'cerrada';

/**
 * Subtipo de red cerrada: por lotes (Z = 0) o interactiva (Z > 0).
 */
export type ClosedNetworkSubtype = 'batch' | 'interactiva';

/**
 * Tipo de servidor de una estación de servicio.
 */
export type ServerType = 'unico' | 'multiservidor' | 'retardo';

/**
 * Medidas operacionales crudas capturadas durante un intervalo de observación T.
 */
export interface OperationalMeasurements {
  /** Duración del periodo de medida T. */
  periodoT: number;
  /** Número de llegadas solicitadas A_i. */
  llegadasAi: number;
  /** Número de trabajos completados C_i. */
  completadosCi: number;
  /** Tiempo que el dispositivo ha estado ocupado B_i. */
  tiempoOcupadoBi: number;
}

/**
 * Definición de una estación de servicio i (1 <= i <= K).
 */
export interface ServiceStation {
  /** Identificador único de la estación dentro de la red. */
  id: string;
  /** Nombre legible del dispositivo (p. ej. "CPU", "DISCO 1"). */
  nombre: string;
  /** Tipo de servidor (por defecto 'unico'). */
  tipoServidor: ServerType;
  /** Número de servidores idénticos en la estación (1 para 'unico'). */
  numeroServidores: number;
  /** Razón de visita V_i (visitas medias por trabajo que abandona el sistema). */
  razonVisita: number;
  /** Tiempo medio de servicio por visita S_i. */
  tiempoServicio: number;
  /** Medidas operacionales opcionales asociadas al dispositivo. */
  medidas?: OperationalMeasurements;
}

/**
 * Metadatos descriptivos del modelo de red de colas.
 */
export interface NetworkMetadata {
  /** Nombre o título del modelo. */
  nombre: string;
  /** Descripción opcional del sistema o escenario. */
  descripcion?: string;
  /** Autor opcional del modelo. */
  autor?: string;
  /** Unidad de tiempo de los parámetros numéricos. */
  unidadTiempo: TimeUnit;
  /** Referencia opcional (p. ej. problema del boletín CESI). */
  fuente?: string;
}

/**
 * Parámetros específicos de una red abierta.
 */
export interface OpenNetworkParams {
  /** Tasa externa de llegada al sistema lambda_0. */
  tasaLlegada: number;
}

/**
 * Parámetros específicos de una red cerrada.
 */
export interface ClosedNetworkParams {
  /** Subtipo: 'batch' (Z = 0) o 'interactiva' (Z >= 0). */
  subtipo: ClosedNetworkSubtype;
  /** Número total constante de trabajos/usuarios en la red N_T. */
  numeroTrabajos: number;
  /** Tiempo medio de reflexión de los usuarios Z (0 en batch). */
  tiempoReflexion: number;
}

/**
 * Modelo de red de colas abierta.
 */
export interface OpenQueueingNetwork {
  version: '1.0';
  tipo: 'abierta';
  metadatos?: NetworkMetadata;
  parametros: OpenNetworkParams;
  estaciones: ServiceStation[];
}

/**
 * Modelo de red de colas cerrada (batch o interactiva).
 */
export interface ClosedQueueingNetwork {
  version: '1.0';
  tipo: 'cerrada';
  metadatos?: NetworkMetadata;
  parametros: ClosedNetworkParams;
  estaciones: ServiceStation[];
}

/**
 * Unión discriminada para cualquier red de colas válida en el simulador.
 */
export type QueueingNetwork = OpenQueueingNetwork | ClosedQueueingNetwork;
