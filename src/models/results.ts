import type { ClosedNetworkSubtype } from './network.ts';

/**
 * Métricas calculadas para una estación de servicio i.
 */
export interface StationMetrics {
  id: string;
  nombre: string;
  /** Razón de visita V_i. */
  Vi: number;
  /** Tiempo medio de servicio S_i. */
  Si: number;
  /** Demanda de servicio D_i = V_i * S_i. */
  Di: number;
  /** Utilización U_i. */
  Ui: number;
  /** Productividad X_i = X_0 * V_i. */
  Xi: number;
  /** Tiempo medio de respuesta R_i. */
  Ri: number;
  /** Tiempo medio de espera en cola W_i = R_i - S_i. */
  Wi: number;
  /** Número medio de trabajos en la estación N_i. */
  Ni: number;
  /** Número medio de trabajos en cola Q_i = N_i - U_i. */
  Qi: number;
  /** Indica si la estación es cuello de botella (D_i máximo). */
  esCuelloBotella: boolean;
}

/**
 * Resultados del análisis de cuello de botella y límites asintóticos.
 */
export interface AsymptoticBoundsResult {
  /** Demanda total del sistema D = sum(D_i). */
  demandaTotalD: number;
  /** Demanda del dispositivo cuello de botella D_b = max(D_i). */
  demandaCuelloBotellaDb: number;
  /** Identificadores de todas las estaciones que alcanzan D_b. */
  cuellosBotellaIds: string[];
  /** Productividad máxima teórica X_0^max = 1 / D_b. */
  productividadMaximaXmax: number;
  /** Cota inferior del tiempo de respuesta R_0^min. */
  tiempoRespuestaMinimoRmin: number;
  /** Cota superior de productividad X_0^max(N_T) en redes cerradas. */
  cotaProductividadX0?: number;
  /** Punto teórico de saturación N_T^* = (D + Z) / D_b (valor real). */
  puntoSaturacionNtStar?: number;
  /** Entero superior ceil(N_T^*), incluido para contraste con solvenet.c. */
  puntoSaturacionEntero?: number;
}

/**
 * Estado de una estación en una iteración n del algoritmo MVA.
 */
export interface MVAStationStep {
  id: string;
  nombre: string;
  Ri: number;
  Ni: number;
  Xi: number;
  Ui: number;
  Qi: number;
  Wi: number;
}

/**
 * Resultado completo de la iteración n (1 <= n <= N_T) del algoritmo MVA.
 */
export interface MVAIteration {
  /** Número de trabajos en la red en esta iteración. */
  n: number;
  /** Tiempo de respuesta del sistema R_0(n). */
  R0: number;
  /** Productividad del sistema X_0(n). */
  X0: number;
  /** Número medio de trabajos dentro del sistema N_0(n) = X_0(n) * R_0(n). */
  N0: number;
  /** Número medio de usuarios en reflexión N_Z(n) = X_0(n) * Z. */
  Nz: number;
  /** Métricas por estación en la iteración n. */
  estaciones: MVAStationStep[];
  /** Comprobación invariante: sum(N_i(n)) + X_0(n) * Z == n. */
  invarianteSumaTrabajos: number;
}

/**
 * Resultado completo de la resolución de una red abierta.
 */
export interface OpenNetworkResult {
  tipo: 'abierta';
  /** Tasa de llegada externa lambda_0. */
  lambda0: number;
  /** Productividad del sistema X_0 (= lambda_0 si es estable). */
  X0: number;
  /** Tiempo medio de respuesta del sistema R_0. */
  R0: number;
  /** Número medio de trabajos en el sistema N_0. */
  N0: number;
  /** Métricas detalladas por estación. */
  estaciones: StationMetrics[];
  /** Límites asintóticos y cuello de botella. */
  limites: AsymptoticBoundsResult;
  /** Indica si todas las estaciones cumplen U_i < 1. */
  estable: boolean;
}

/**
 * Resultado completo de la resolución de una red cerrada mediante MVA.
 */
export interface ClosedNetworkResult {
  tipo: 'cerrada';
  subtipo: ClosedNetworkSubtype;
  /** Número total de trabajos N_T. */
  NT: number;
  /** Tiempo medio de reflexión Z. */
  Z: number;
  /** Productividad final del sistema X_0(N_T). */
  X0: number;
  /** Tiempo medio de respuesta final R_0(N_T). */
  R0: number;
  /** Número medio de trabajos en el sistema N_0(N_T). */
  N0: number;
  /** Número medio de trabajos en reflexión N_Z(N_T). */
  Nz: number;
  /** Métricas finales por estación para n = N_T. */
  estaciones: StationMetrics[];
  /** Traza completa de iteraciones n = 1..N_T. */
  iteraciones: MVAIteration[];
  /** Límites asintóticos y punto de saturación. */
  limites: AsymptoticBoundsResult;
}

/**
 * Datos de entrada para el analizador de variables y leyes operacionales.
 */
export interface OperationalVariablesInput {
  /** Duración del periodo de observación T. */
  T: number;
  /** Llegadas totales al sistema A_0. */
  A0?: number;
  /** Trabajos completados por el sistema C_0. */
  C0?: number;
  /** Medidas por estación. */
  estaciones: Array<{
    id: string;
    nombre: string;
    Ai?: number;
    Ci?: number;
    Bi?: number;
  }>;
}

/**
 * Variables operacionales deducidas para una estación i.
 */
export interface OperationalStationResult {
  id: string;
  nombre: string;
  lambda?: number;
  tau?: number;
  X?: number;
  U?: number;
  S?: number;
  V?: number;
  D?: number;
  errorRelativoFlujo?: number;
  equilibrioFlujo?: boolean;
}

/**
 * Resultado del análisis operacional del sistema y sus estaciones.
 */
export interface OperationalLawsResult {
  T: number;
  lambda0?: number;
  X0?: number;
  errorRelativoFlujoSistema?: number;
  equilibrioFlujoSistema?: boolean;
  estaciones: OperationalStationResult[];
}
