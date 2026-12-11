import type { QueueingNetwork } from './network.ts';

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
  /** Enunciado completo del problema. */
  enunciado: string;
  /** Lista de apartados a resolver. */
  apartados: ProblemSubquestion[];
  /** Red de colas asociada cuando el problema modela una red. */
  redAsociada?: QueueingNetwork;
  /** Conceptos teóricos clave aplicables al problema. */
  notasTeoricas?: string[];
}
