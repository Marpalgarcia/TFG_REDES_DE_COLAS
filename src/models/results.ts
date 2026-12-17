import type { ClosedNetworkSubtype, ServerType } from './network.ts';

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
 * Métricas calculadas para una estación de servicio i en una red abierta.
 * Si la estación está saturada (U_i >= 1), R_i, W_i, N_i y Q_i toman valor null
 * para evitar silenciosamente Infinity, NaN o valores negativos sin sentido físico.
 */
export interface OpenStationMetrics {
  id: string;
  nombre: string;
  Vi: number;
  Si: number;
  Di: number;
  Ui: number;
  Xi: number;
  Ri: number | null;
  Wi: number | null;
  Ni: number | null;
  Qi: number | null;
  esCuelloBotella: boolean;
  saturada: boolean;
}

/**
 * Referencia de sistema equilibrado (todos los dispositivos con cola comparten
 * de forma uniforme la demanda total de servicio).
 */
export interface BalancedSystemReference {
  /** Número de estaciones con cola consideradas al equilibrar. */
  numeroEstacionesCola: number;
  /** Demanda media por dispositivo si se equilibrara la carga: D_cola / K_cola. */
  demandaMediaEquilibradaD: number;
  /** Productividad máxima si el sistema estuviera equilibrado: 1 / D_eq. */
  productividadMaximaEquilibradaXmax: number | null;
  /** Punto teórico de saturación equilibrado (redes cerradas): (D + Z) / D_eq. */
  puntoSaturacionEquilibradoNtStar?: number;
  /** Indica si todas las estaciones con cola tienen prácticamente la misma demanda. */
  estaEquilibrado: boolean;
  /** Cociente D_b / D_eq (>= 1; vale 1 cuando el sistema está equilibrado). */
  factorDesequilibrio: number;
  /** Productividad del sistema equilibrado equivalente en N_T (redes cerradas). */
  productividadEquilibradaX0?: number;
  /** Tiempo de respuesta del sistema equilibrado equivalente en N_T (redes cerradas). */
  tiempoRespuestaEquilibradoR0?: number;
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
  /** Productividad máxima teórica X_0^max = 1 / D_b (null si D_b = 0). */
  productividadMaximaXmax: number | null;
  /** Cota inferior (optimista) del tiempo de respuesta R_0^min. */
  tiempoRespuestaMinimoRmin: number;
  /** Cota superior (optimista) de productividad X_0^max(N_T) en redes cerradas. */
  cotaProductividadX0?: number;
  /** Cota inferior (pesimista) de productividad en redes cerradas: N_T / (N_T * D_cola + D_ret + Z). */
  cotaPesimistaProductividadX0?: number;
  /** Cota superior (pesimista) del tiempo de respuesta en redes cerradas. */
  cotaPesimistaTiempoRespuestaR0?: number;
  /** Punto teórico de saturación N_T^* = (D + Z) / D_b (valor real). */
  puntoSaturacionNtStar?: number;
  /** Entero superior ceil(N_T^*), incluido para contraste con solvenet.c. */
  puntoSaturacionEntero?: number;
  /** Referencia comparativa frente a un sistema equilibrado. */
  referenciaEquilibrada?: BalancedSystemReference;
}

/**
 * Punto de serie para graficar redes abiertas frente a sus cotas asintóticas.
 */
export interface OpenAsymptoticPoint {
  lambda0: number;
  R0: number | null;
  R0Min: number;
  X0: number;
  X0Max: number | null;
}

/**
 * Punto de serie para graficar cotas optimistas y pesimistas en redes cerradas.
 */
export interface ClosedAsymptoticPoint {
  n: number;
  X0Optimista: number;
  X0Pesimista: number;
  R0Optimista: number;
  R0Pesimista: number;
  X0Equilibrado?: number;
  R0Equilibrado?: number;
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
  /** Productividad del sistema X_0 (= lambda_0 si es estable, o X_0^max si está saturada). */
  X0: number;
  /** Tiempo medio de respuesta del sistema R_0 (null si la red está saturada). */
  R0: number | null;
  /** Número medio de trabajos en el sistema N_0 (null si la red está saturada). */
  N0: number | null;
  /** Demanda total de servicio D = sum(D_i). */
  demandaTotalD: number;
  /** Tasa máxima de llegada admisible lambda_max = 1 / max(D_i) (null si todas D_i = 0). */
  lambdaMax: number | null;
  /** Métricas detalladas por estación. */
  estaciones: OpenStationMetrics[];
  /** Límites asintóticos y cuello de botella. */
  limites: AsymptoticBoundsResult;
  /** Indica si todas las estaciones con cola cumplen U_i < 1. */
  estable: boolean;
  /** Identificadores de las estaciones saturadas (vacío si la red es estable). */
  estacionesSaturadas: string[];
  /** Diagnóstico claro sobre estabilidad, cuello de botella o saturación. */
  diagnostico: string;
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
 * Paso individual registrado al deducir una variable mediante leyes operacionales.
 */
export interface OperationalResolutionStep {
  /** Nombre de la ley operacional o definición aplicada. */
  ley: string;
  /** Nombre simbólico de la variable deducida (p. ej. "X0", "W_disco"). */
  variable: string;
  /** Expresión textual con los valores aplicados. */
  formula: string;
  /** Valor numérico calculado. */
  valor: number;
}

/**
 * Medidas de entrada para una estación en el analizador operacional completo.
 */
export interface OperationalStationInput {
  id: string;
  nombre: string;
  tipoServidor?: ServerType;
  Ai?: number;
  Ci?: number;
  Bi?: number;
  lambda?: number;
  tau?: number;
  X?: number;
  U?: number;
  S?: number;
  W?: number;
  R?: number;
  Q?: number;
  N?: number;
  V?: number;
  D?: number;
}

/**
 * Datos de entrada para el analizador de variables operacionales básicas.
 */
export interface OperationalVariablesInput {
  /** Duración del periodo de observación T. */
  T: number;
  /** Llegadas totales al sistema A_0. */
  A0?: number;
  /** Trabajos completados por el sistema C_0. */
  C0?: number;
  /** Tolerancia relativa para equilibrio de flujo (defecto 0.05 = 5 %). */
  toleranciaEquilibrio?: number;
  /** Medidas por estación. */
  estaciones: OperationalStationInput[];
}

/**
 * Datos de entrada para la resolución bidireccional y encadenada de leyes operacionales.
 */
export interface OperationalSystemInput {
  T?: number;
  A0?: number;
  C0?: number;
  lambda0?: number;
  tau0?: number;
  X0?: number;
  R0?: number;
  N0?: number;
  NT?: number;
  Z?: number;
  Nz?: number;
  toleranciaEquilibrio?: number;
  /** Si es true (defecto cuando no hay conflicto), aplica lambda = X por equilibrio de flujo. */
  asumirEquilibrioFlujo?: boolean;
  estaciones?: OperationalStationInput[];
}

/**
 * Variables operacionales deducidas para una estación i.
 */
export interface OperationalStationResult {
  id: string;
  nombre: string;
  Ai?: number;
  Ci?: number;
  Bi?: number;
  lambda?: number;
  tau?: number;
  X?: number;
  U?: number;
  S?: number;
  W?: number;
  R?: number;
  Q?: number;
  N?: number;
  V?: number;
  D?: number;
  errorRelativoFlujo?: number;
  equilibrioFlujo?: boolean;
}

/**
 * Resultado del análisis operacional del sistema y sus estaciones.
 */
export interface OperationalLawsResult {
  T?: number;
  A0?: number;
  C0?: number;
  lambda0?: number;
  tau0?: number;
  X0?: number;
  R0?: number;
  N0?: number;
  NT?: number;
  Z?: number;
  Nz?: number;
  errorRelativoFlujoSistema?: number;
  equilibrioFlujoSistema?: boolean;
  estaciones: OperationalStationResult[];
  /** Secuencia ordenada de deducciones realizadas. */
  pasos: OperationalResolutionStep[];
}
