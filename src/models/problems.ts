import type { QueueingNetwork } from './network.ts';
import type { OperationalSystemInput } from './results.ts';

/**
 * Bloques temáticos de la colección de problemas del Tema 6 de CESI.
 */
export type ProblemCategory =
  | 'variables_leyes'
  | 'cuellos_limites'
  | 'redes_abiertas'
  | 'redes_cerradas'
  | 'mejora_equilibrado'
  | 'interpretacion';

/**
 * Nivel de dificultad indicado en el boletín de problemas.
 */
export type ProblemDifficulty = 'baja' | 'media' | 'alta';

/**
 * Origen del problema dentro del boletín (resuelto o propuesto).
 */
export type ProblemOrigin = 'resuelto' | 'propuesto';

/**
 * Herramienta principal de la aplicación en la que se carga el problema.
 */
export type ProblemTargetTool = 'simulador' | 'comparador' | 'leyes';

/**
 * Dato fijo o adicional proporcionado directamente por el enunciado del problema.
 */
export interface ProblemGivenDatum {
  /** Nombre o símbolo del dato (p. ej. "SLA máximo R₀"). */
  etiqueta: string;
  /** Valor formateado con unidades (p. ej. "≤ 1 s"). */
  valor: string;
  /** Aclaración opcional sobre el origen o uso del dato. */
  nota?: string;
}

/**
 * Subcaso cargable en la calculadora de leyes operacionales.
 */
export interface ProblemOperationalCase {
  /** Etiqueta del subcaso (p. ej. "Apartado (a) - Servidor web"). */
  etiqueta: string;
  /** Datos de entrada para `solveOperationalSystem`. */
  input: OperationalSystemInput;
}

/**
 * Subapartado individual de un problema del boletín.
 */
export interface ProblemSubquestion {
  /** Identificador del apartado (p. ej. "a", "b", "c"). */
  apartado: string;
  /** Enunciado específico del apartado. */
  enunciado: string;
  /** Solución de referencia esperada para autocorrección. */
  respuestaEsperada?: string;
}

/**
 * Representación estructurada de un problema del boletín del Tema 6 de CESI.
 */
export interface BulletinProblem {
  /** Número correlativo del problema (1..34). */
  numero: number;
  /** Título breve descriptivo. */
  titulo: string;
  /** Si pertenece a problemas resueltos (1..10) o propuestos (11..34). */
  origen: ProblemOrigin;
  /** Dificultad según el boletín. */
  dificultad: ProblemDifficulty;
  /** Bloque temático principal. */
  bloque: ProblemCategory;
  /** Herramienta principal recomendada. */
  herramientaPrincipal: ProblemTargetTool;
  /** Enunciado completo del problema. */
  enunciado: string;
  /** Lista de apartados a resolver. */
  apartados: ProblemSubquestion[];
  /** Datos fijos o adicionales del enunciado que no son editables en el modelo. */
  datosEnunciado?: ProblemGivenDatum[];
  /** Red de colas asociada cuando el problema modela una red (Escenario A). */
  redAsociada?: QueueingNetwork;
  /** Red alternativa asociada para comparar A vs. B. */
  redComparadaB?: QueueingNetwork;
  /** Indica si el enunciado da demandas D_i directamente en lugar de V_i y S_i. */
  usaModoDemanda?: boolean;
  /** Caso operacional único para la calculadora de leyes operacionales. */
  casoOperacional?: OperationalSystemInput;
  /** Subcasos operacionales cuando un ejercicio tiene apartados independientes. */
  subcasosOperacionales?: ProblemOperationalCase[];
  /** Conceptos teóricos clave aplicables al problema. */
  notasTeoricas?: string[];
  /** Nota explícita cuando algún dato o pregunta del ejercicio no encaja directamente en un único cálculo del modelo actual. */
  notaCompatibilidad?: string;
}
