import type {
  BulletinProblem,
  QueueingNetwork,
  ServiceStation,
} from '../models/index.ts';

function st(
  id: string,
  nombre: string,
  razonVisita: number,
  tiempoServicio: number,
): ServiceStation {
  return {
    id,
    nombre,
    tipoServidor: 'unico',
    numeroServidores: 1,
    razonVisita,
    tiempoServicio,
  };
}

function openNet(
  nombre: string,
  tasaLlegada: number,
  estaciones: ServiceStation[],
  fuente: string,
): QueueingNetwork {
  return {
    version: '1.0',
    tipo: 'abierta',
    metadatos: {
      nombre,
      unidadTiempo: 's',
      autor: 'Boletín Tema 6 CESI (UCO)',
      fuente,
    },
    parametros: { tasaLlegada },
    estaciones,
  };
}

function closedNet(
  nombre: string,
  subtipo: 'batch' | 'interactiva',
  numeroTrabajos: number,
  tiempoReflexion: number,
  estaciones: ServiceStation[],
  fuente: string,
): QueueingNetwork {
  return {
    version: '1.0',
    tipo: 'cerrada',
    metadatos: {
      nombre,
      unidadTiempo: 's',
      autor: 'Boletín Tema 6 CESI (UCO)',
      fuente,
    },
    parametros: {
      subtipo,
      numeroTrabajos,
      tiempoReflexion,
    },
    estaciones,
  };
}

/**
 * Catálogo completo de problemas resueltos (1–10) y propuestos (11–34)
 * del boletín del Tema 6 de CESI (Universidad de Córdoba).
 */
export const BULLETIN_PROBLEMS: BulletinProblem[] = [
  // =========================================================================
  // PROBLEMAS RESUELTOS (1 a 10)
  // =========================================================================
  {
    numero: 1,
    titulo: 'Ley de Little y estación de disco',
    origen: 'resuelto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      '(a) Un servidor web atiende 240 peticiones por segundo con un tiempo de respuesta medio de 20 ms. ¿Cuántas peticiones hay en curso, de media? (b) En un sistema por lotes hay, de media, 6 trabajos y se completan 90 trabajos por minuto. ¿Cuánto tarda cada trabajo? (c) Un disco realiza 40 operaciones por segundo, su tiempo medio de servicio es de 12,5 ms y en su cola esperan, de media, 0,5 peticiones. Calcule el tiempo medio de espera en la cola, la utilización, el número medio de peticiones en el disco (en cola y en servicio) y el tiempo de respuesta del disco.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Peticiones medias en curso en el servidor web.',
        respuestaEsperada: 'N = 4,8 peticiones',
      },
      {
        apartado: 'b',
        enunciado: 'Tiempo de respuesta medio en el sistema por lotes.',
        respuestaEsperada: 'R = 4 s',
      },
      {
        apartado: 'c',
        enunciado: 'Tiempo de espera W, utilización U, peticiones N y respuesta R del disco.',
        respuestaEsperada: 'W = 12,5 ms; U = 0,5 (50 %); N = 1 petición; R = 25 ms',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Apartado (a)', valor: 'X₀ = 240 pet/s, R₀ = 0,020 s' },
      { etiqueta: 'Apartado (b)', valor: 'N₀ = 6 trab, X₀ = 1,5 trab/s (90/min)' },
      { etiqueta: 'Apartado (c)', valor: 'X_disco = 40 op/s, S = 0,0125 s, Q = 0,5' },
    ],
    casoOperacional: {
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'disco', nombre: 'Disco', X: 40, S: 0.0125, Q: 0.5 }],
    },
    subcasosOperacionales: [
      {
        etiqueta: 'Apartado (a): Servidor web',
        input: { X0: 240, R0: 0.02, asumirEquilibrioFlujo: true, estaciones: [] },
      },
      {
        etiqueta: 'Apartado (b): Sistema por lotes',
        input: { N0: 6, X0: 1.5, asumirEquilibrioFlujo: true, estaciones: [] },
      },
      {
        etiqueta: 'Apartado (c): Disco',
        input: {
          asumirEquilibrioFlujo: true,
          estaciones: [{ id: 'disco', nombre: 'Disco', X: 40, S: 0.0125, Q: 0.5 }],
        },
      },
    ],
    notasTeoricas: ['Ley de Little (N = X·R, Q = X·W)', 'Ley de la utilización (U = X·S)', 'N = Q + U y R = W + S'],
    notaCompatibilidad:
      'El problema tiene tres apartados independientes; al cargar el problema en Leyes operacionales se carga por defecto el apartado (c), y puedes alternar entre (a), (b) y (c) desde los subcasos.',
  },
  {
    numero: 2,
    titulo: 'Monitorización 1 hora y equilibrio de flujo',
    origen: 'resuelto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'Durante una hora se monitoriza un servidor de cálculo con un solo procesador y se obtiene que han llegado 1 450 trabajos, se han completado 1 440 y el procesador ha estado ocupado 48 minutos. (a) Calcule la tasa de llegada, la productividad, la utilización y el tiempo medio de servicio. (b) ¿Se puede suponer equilibrio de flujo? (c) Si el tiempo de respuesta medio medido es de 10 s, ¿cuántos trabajos hay de media en el servidor?',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Tasa de llegada λ, productividad X, utilización U y tiempo de servicio S.',
        respuestaEsperada: 'λ ≈ 0,403 trab/s; X = 0,4 trab/s; U = 0,8 (80 %); S = 2 s',
      },
      {
        apartado: 'b',
        enunciado: 'Validez de la hipótesis de equilibrio de flujo.',
        respuestaEsperada: 'Sí: diferencia de 10 trabajos (0,69 % < 5 %) y U = 0,8 < 1',
      },
      {
        apartado: 'c',
        enunciado: 'Número medio de trabajos en el servidor con R = 10 s.',
        respuestaEsperada: 'N = 4 trabajos',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Periodo T', valor: '3 600 s (1 h)' },
      { etiqueta: 'Ocupado B', valor: '2 880 s (48 min)' },
      { etiqueta: 'Llegadas / Terminaciones', valor: 'A = 1 450, C = 1 440' },
      { etiqueta: 'Respuesta medida R₀', valor: '10 s' },
    ],
    casoOperacional: {
      T: 3600,
      A0: 1450,
      C0: 1440,
      R0: 10,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'cpu', nombre: 'Procesador', Ai: 1450, Ci: 1440, Bi: 2880 }],
    },
    notasTeoricas: ['Variables operacionales básicas (λ = A/T, X = C/T, U = B/T, S = B/C)', 'Equilibrio de flujo (|A - C|/C ≤ 5 %)', 'Ley de Little (N = X·R)'],
  },
  {
    numero: 3,
    titulo: 'Flujo forzado en procesador',
    origen: 'resuelto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'En un sistema se mide durante 5 minutos que el procesador ha estado ocupado 210 s y ha completado 600 ráfagas de ejecución. Se sabe que cada trabajo visita el procesador 6 veces y que en el sistema hay, de media, 20 trabajos. Calcule la productividad y la utilización del procesador, su tiempo medio de servicio por visita, la productividad del sistema, la demanda de servicio del procesador y el tiempo de respuesta del sistema.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Métricas del procesador y del sistema completo.',
        respuestaEsperada:
          'X_CPU = 2 ráfagas/s; U_CPU = 0,7; S_CPU = 0,35 s; X₀ ≈ 0,333 trab/s; D_CPU = 2,1 s; R₀ = 60 s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Periodo T', valor: '300 s (5 min)' },
      { etiqueta: 'Ocupado B_CPU / Ráfagas C_CPU', valor: '210 s / 600' },
      { etiqueta: 'Visitas V_CPU / Trabajos N₀', valor: '6 / 20' },
    ],
    casoOperacional: {
      T: 300,
      N0: 20,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'cpu', nombre: 'Procesador', Bi: 210, Ci: 600, V: 6 }],
    },
    notasTeoricas: ['Ley del flujo forzado (X_i = V_i · X₀)', 'Demanda de servicio (D_i = V_i · S_i)', 'Ley de Little (R₀ = N₀ / X₀)'],
  },
  {
    numero: 4,
    titulo: 'Sistema interactivo y límite de productividad',
    origen: 'resuelto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'Un sistema interactivo tiene 800 usuarios conectados, con un tiempo de reflexión medio de 12 s, y completa 50 peticiones por segundo. (a) Calcule el tiempo de respuesta. (b) ¿Cuántos usuarios están, de media, reflexionando y cuántos esperando una respuesta? (c) Un informe afirma que, tras una mejora, el sistema completa 70 peticiones por segundo con los mismos usuarios. ¿Es posible? (d) Si la productividad no se puede aumentar de 50 peticiones por segundo, ¿cuántos usuarios se pueden admitir como máximo para que el tiempo de respuesta no pase de 2 s?',
    apartados: [
      { apartado: 'a', enunciado: 'Tiempo de respuesta R₀.', respuestaEsperada: 'R₀ = 4 s' },
      {
        apartado: 'b',
        enunciado: 'Usuarios reflexionando y usuarios esperando.',
        respuestaEsperada: 'N_Z = 600 reflexionando; N₀ = 200 esperando',
      },
      {
        apartado: 'c',
        enunciado: 'Viabilidad de X₀ = 70 pet/s con N_T = 800 y Z = 12 s.',
        respuestaEsperada: 'Imposible: daría R₀ ≈ −0,57 s < 0; el máximo es N_T/Z ≈ 66,7 pet/s',
      },
      {
        apartado: 'd',
        enunciado: 'Máximo de usuarios con X₀ = 50 pet/s y R₀ ≤ 2 s.',
        respuestaEsperada: 'N_T = 700 usuarios',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Usuarios N_T', valor: '800' },
      { etiqueta: 'Reflexión Z', valor: '12 s' },
      { etiqueta: 'Productividad X₀', valor: '50 pet/s' },
      { etiqueta: 'Caso (c) informe', valor: 'X₀ = 70 pet/s (imposible)' },
      { etiqueta: 'Caso (d) SLA', valor: 'R₀ ≤ 2 s → N_T = 700' },
    ],
    casoOperacional: {
      NT: 800,
      Z: 12,
      X0: 50,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [],
    },
    subcasosOperacionales: [
      {
        etiqueta: 'Apartados (a)-(b): Caso base (X₀ = 50)',
        input: { NT: 800, Z: 12, X0: 50, asumirEquilibrioFlujo: true, estaciones: [] },
      },
      {
        etiqueta: 'Apartado (c): Comprobar X₀ = 70 (imposible)',
        input: { NT: 800, Z: 12, X0: 70, asumirEquilibrioFlujo: true, estaciones: [] },
      },
      {
        etiqueta: 'Apartado (d): Despejar N_T con R₀ = 2 s',
        input: { Z: 12, X0: 50, R0: 2, asumirEquilibrioFlujo: true, estaciones: [] },
      },
    ],
    notasTeoricas: ['Ley del tiempo de respuesta interactivo (R₀ = N_T/X₀ − Z)', 'Cota física X₀ ≤ N_T / Z'],
  },
  {
    numero: 5,
    titulo: 'Servidor transaccional (red abierta)',
    origen: 'resuelto',
    dificultad: 'media',
    bloque: 'redes_abiertas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Un servidor transaccional recibe 5 transacciones por segundo. Cada transacción visita el procesador 9 veces, el disco 1 cinco veces y el disco 2 tres veces, con tiempos medios de servicio por visita de 12, 25 y 30 ms, respectivamente. Modélelo como una red abierta y calcule (a) las demandas y las utilizaciones, (b) el tiempo de respuesta de cada estación y del sistema, (c) el número medio de transacciones en el servidor y (d) la tasa de llegada máxima que admite. (e) Represente el tiempo de respuesta frente a la tasa de llegada.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Demandas y utilizaciones.',
        respuestaEsperada: 'D = 0,108; 0,125; 0,090 s · U = 54 %; 62,5 %; 45 %',
      },
      {
        apartado: 'b',
        enunciado: 'Tiempo de respuesta por estación y del sistema.',
        respuestaEsperada: 'R_i ≈ 26,1; 66,7; 54,5 ms · R₀ ≈ 0,732 s',
      },
      { apartado: 'c', enunciado: 'Número medio de transacciones.', respuestaEsperada: 'N₀ ≈ 3,66 transacciones' },
      { apartado: 'd', enunciado: 'Tasa máxima y cuello de botella.', respuestaEsperada: 'λ_max = 8 trans/s (cuello: Disco 1)' },
    ],
    datosEnunciado: [
      { etiqueta: 'Tasa de llegada λ₀', valor: '5 trans/s' },
      { etiqueta: 'Demanda mínima D', valor: '0,323 s (R₀ sin colas)' },
    ],
    redAsociada: openNet(
      'Problema 5 · Servidor transaccional',
      5,
      [st('cpu', 'Procesador', 9, 0.012), st('disco1', 'Disco 1', 5, 0.025), st('disco2', 'Disco 2', 3, 0.03)],
      'Boletín Tema 6 CESI · Problema 5',
    ),
    notasTeoricas: ['Resolución de redes abiertas M/M/1', 'Cuello de botella λ_max = 1/D_b'],
  },
  {
    numero: 6,
    titulo: 'Sistema interactivo, asíntotas y equilibrado de discos',
    origen: 'resuelto',
    dificultad: 'media',
    bloque: 'cuellos_limites',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un sistema interactivo con un tiempo de reflexión de 10 s tiene un procesador y dos discos. Cada petición visita 14 veces el procesador, 4 veces el disco 1 y 8 veces el disco 2, con tiempos de servicio por visita de 10, 60 y 70 ms. (a) Calcule las demandas, identifique el cuello de botella y obtenga la productividad máxima y N*. (b) Acote la productividad y el tiempo de respuesta con 40 usuarios. (c) Se propone repartir los ficheros entre los dos discos, sin cambiar las 12 visitas a disco, para que ambos tengan la misma demanda.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Demandas, cuello de botella, X_max y N*.',
        respuestaEsperada: 'D = 0,14; 0,24; 0,56 s · Cuello: Disco 2 · X_max ≈ 1,786 pet/s · N* ≈ 19,54 usuarios',
      },
      {
        apartado: 'b',
        enunciado: 'Cotas con 40 usuarios.',
        respuestaEsperada: 'X₀ ≤ 1,786 pet/s · R₀ ≥ 12,4 s',
      },
      {
        apartado: 'c',
        enunciado: 'Reparto equilibrado en 12 visitas.',
        respuestaEsperada: 'V₁ ≈ 6,46; V₂ ≈ 5,54 · D₁ = D₂ ≈ 0,388 s · X_max ≈ 2,58 pet/s · R₀ ≥ 5,51 s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Carga del enunciado', valor: 'N_T = 40 usuarios, Z = 10 s' },
      { etiqueta: 'Restricción apartado (c)', valor: 'V₁ + V₂ = 12 visitas a disco' },
    ],
    redAsociada: closedNet(
      'Problema 6 · Configuración inicial',
      'interactiva',
      40,
      10,
      [st('cpu', 'Procesador', 14, 0.01), st('disco1', 'Disco 1', 4, 0.06), st('disco2', 'Disco 2', 8, 0.07)],
      'Boletín Tema 6 CESI · Problema 6',
    ),
    redComparadaB: closedNet(
      'Problema 6 · Discos equilibrados',
      'interactiva',
      40,
      10,
      [
        st('cpu', 'Procesador', 14, 0.01),
        st('disco1', 'Disco 1', 84 / 13, 0.06),
        st('disco2', 'Disco 2', 72 / 13, 0.07),
      ],
      'Boletín Tema 6 CESI · Problema 6 (c)',
    ),
    notasTeoricas: ['Límites asintóticos en redes cerradas', 'Punto teórico de saturación N* = (D + Z)/D_b', 'Equilibrado de carga entre discos'],
  },
  {
    numero: 7,
    titulo: 'Resolución exacta con MVA (3 usuarios)',
    origen: 'resuelto',
    dificultad: 'media',
    bloque: 'redes_cerradas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Un sistema interactivo con 3 usuarios y un tiempo de reflexión de 2 s tiene un procesador, que cada petición visita 6 veces con un tiempo de servicio de 50 ms por visita, y un disco, que visita 5 veces con 80 ms por visita. Resuélvalo con el análisis del valor medio y compare el resultado con los límites asintóticos.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Traza MVA para n = 1, 2, 3 y comparación con cotas.',
        respuestaEsperada:
          'R₀ ≈ 0,700; 0,793; 0,903 s · X₀ ≈ 0,370; 0,716; 1,033 pet/s · U_CPU ≈ 31 %, U_disco ≈ 41,3 % · Límites: X₀ ≤ 1,111 pet/s, R₀ ≥ 0,7 s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Usuarios N_T / Reflexión Z', valor: '3 usuarios / 2 s' },
      { etiqueta: 'N* teórico', valor: '6,75 usuarios (baja carga)' },
    ],
    redAsociada: closedNet(
      'Problema 7 · MVA exacto',
      'interactiva',
      3,
      2,
      [st('cpu', 'Procesador', 6, 0.05), st('disco', 'Disco', 5, 0.08)],
      'Boletín Tema 6 CESI · Problema 7',
    ),
    notasTeoricas: ['Algoritmo MVA paso a paso', 'Invariante ∑N_i(n) + X₀(n)·Z = n'],
  },
  {
    numero: 8,
    titulo: 'Mejora de CPU vs. equilibrado de discos',
    origen: 'resuelto',
    dificultad: 'alta',
    bloque: 'mejora_equilibrado',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un servidor de simulación recibe 0,25 trabajos por segundo. Cada trabajo visita 12 veces el procesador (250 ms por visita), 5 veces el disco 1 (80 ms) y 9 veces el disco 2 (30 ms). (a) Calcule el tiempo de respuesta. (b) Se estudian dos mejoras: sustituir el procesador por otro 2,5 veces más rápido o redistribuir los ficheros para equilibrar la demanda de los dos discos, manteniendo las 14 visitas a disco. Calcule el tiempo de respuesta con cada una y diga cuál recomendaría.',
    apartados: [
      { apartado: 'a', enunciado: 'Tiempo de respuesta inicial.', respuestaEsperada: 'R₀ ≈ 12,73 s' },
      {
        apartado: 'b',
        enunciado: 'Comparativa CPU ×2,5 vs. discos equilibrados.',
        respuestaEsperada: 'CPU ×2,5: R₀ ≈ 2,45 s (5,2× mejor) · Discos equilibrados: R₀ ≈ 12,66 s (0,6 %). Se recomienda CPU.',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Tasa de llegada λ₀', valor: '0,25 trab/s' },
      { etiqueta: 'Alternativa 1 (B)', valor: 'CPU 2,5× más rápida (S_CPU = 100 ms)' },
      { etiqueta: 'Alternativa 2', valor: 'Discos equilibrados: V₁ ≈ 3,82, V₂ ≈ 10,18 (R₀ ≈ 12,66 s)' },
    ],
    redAsociada: openNet(
      'Problema 8 · Configuración inicial',
      0.25,
      [st('cpu', 'Procesador', 12, 0.25), st('disco1', 'Disco 1', 5, 0.08), st('disco2', 'Disco 2', 9, 0.03)],
      'Boletín Tema 6 CESI · Problema 8',
    ),
    redComparadaB: openNet(
      'Problema 8 · CPU 2,5× más rápida',
      0.25,
      [st('cpu', 'Procesador', 12, 0.1), st('disco1', 'Disco 1', 5, 0.08), st('disco2', 'Disco 2', 9, 0.03)],
      'Boletín Tema 6 CESI · Problema 8 (b)',
    ),
    notasTeoricas: ['Regla de oro: actuar siempre sobre el cuello de botella (Ley de Amdahl en redes de colas)'],
  },
  {
    numero: 9,
    titulo: 'Servidor de ficheros y equilibrado rentable',
    origen: 'resuelto',
    dificultad: 'media',
    bloque: 'mejora_equilibrado',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un servidor de ficheros recibe 2 peticiones por segundo. Cada petición visita 15 veces el procesador (10 ms por visita), 10 veces el disco 1 (30 ms) y 4 veces el disco 2 (90 ms, porque es un disco más antiguo). (a) Calcule las utilizaciones y el tiempo de respuesta. (b) Se redistribuyen los ficheros, sin cambiar las 14 visitas a disco por petición, para que los dos discos tengan la misma demanda. Calcule el nuevo tiempo de respuesta y la nueva tasa de llegada máxima.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Utilizaciones y tiempo de respuesta inicial.',
        respuestaEsperada: 'U = 30 %; 60 %; 72 % · R₀ = 2,25 s',
      },
      {
        apartado: 'b',
        enunciado: 'Nuevo R₀ y λ_max tras equilibrar discos.',
        respuestaEsperada: 'V₁ = 10,5; V₂ = 3,5 · R₀ ≈ 1,92 s (−15 %) · λ_max pasa de 2,78 a 3,17 pet/s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Tasa de llegada λ₀', valor: '2 pet/s' },
      { etiqueta: 'Restricción de reparto', valor: 'V₁ + V₂ = 14 visitas' },
    ],
    redAsociada: openNet(
      'Problema 9 · Reparto inicial',
      2,
      [st('cpu', 'Procesador', 15, 0.01), st('disco1', 'Disco 1', 10, 0.03), st('disco2', 'Disco 2', 4, 0.09)],
      'Boletín Tema 6 CESI · Problema 9',
    ),
    redComparadaB: openNet(
      'Problema 9 · Discos equilibrados',
      2,
      [st('cpu', 'Procesador', 15, 0.01), st('disco1', 'Disco 1', 10.5, 0.03), st('disco2', 'Disco 2', 3.5, 0.09)],
      'Boletín Tema 6 CESI · Problema 9 (b)',
    ),
    notasTeoricas: ['Equilibrado de carga sin coste hardware cuando el cuello es un disco saturado'],
  },
  {
    numero: 10,
    titulo: 'Un disco rápido frente a cuatro discos lentos',
    origen: 'resuelto',
    dificultad: 'media',
    bloque: 'interpretacion',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un servidor recibe 1 trabajo por segundo; cada trabajo visita el procesador 31 veces, con 8 ms por visita, y hace 30 accesos a disco. Se comparan dos configuraciones de almacenamiento: un único disco rápido, con 20 ms por acceso, o cuatro discos lentos, con 80 ms por acceso, entre los que los accesos se reparten por igual. (a) Calcule la tasa de llegada máxima y el tiempo de respuesta de cada configuración. (b) ¿Por qué tienen la misma capacidad y tiempos de respuesta tan distintos? (c) ¿Cuál es el tiempo de respuesta de cada una con muy poca carga?',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'λ_max y R₀ de cada configuración.',
        respuestaEsperada: 'Ambos λ_max ≈ 1,67 trab/s · R₀ ≈ 1,83 s (1 rápido) vs. ≈ 6,33 s (4 lentos)',
      },
      {
        apartado: 'b',
        enunciado: 'Explicación teórica.',
        respuestaEsperada: 'La capacidad depende de D_b (0,6 s en ambos), pero R₀ depende de D (0,848 s vs. 2,648 s)',
      },
      {
        apartado: 'c',
        enunciado: 'Tiempo de respuesta con carga casi nula.',
        respuestaEsperada: '0,848 s (1 rápido) y 2,648 s (4 lentos)',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Tasa de llegada λ₀', valor: '1 trab/s' },
      { etiqueta: 'Accesos totales a disco', valor: '30 accesos/trabajo (7,5 por disco en la opción de 4 discos)' },
    ],
    redAsociada: openNet(
      'Problema 10 · 1 disco rápido (20 ms)',
      1,
      [st('cpu', 'Procesador', 31, 0.008), st('disco_rapido', 'Disco rápido', 30, 0.02)],
      'Boletín Tema 6 CESI · Problema 10 (1 disco)',
    ),
    redComparadaB: openNet(
      'Problema 10 · 4 discos lentos (80 ms)',
      1,
      [
        st('cpu', 'Procesador', 31, 0.008),
        st('d1', 'Disco lento 1', 7.5, 0.08),
        st('d2', 'Disco lento 2', 7.5, 0.08),
        st('d3', 'Disco lento 3', 7.5, 0.08),
        st('d4', 'Disco lento 4', 7.5, 0.08),
      ],
      'Boletín Tema 6 CESI · Problema 10 (4 discos)',
    ),
    notasTeoricas: ['El paralelismo multiplica capacidad (1/D_b), no reduce el tiempo de servicio individual'],
  },

  // =========================================================================
  // PROBLEMAS PROPUESTOS SELECCIONADOS DEL BOLETÍN (11–34)
  // =========================================================================
  {
    numero: 11,
    titulo: 'Ley de Little en DNS, servidor de apps y lotes',
    origen: 'propuesto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      '(a) Un servicio de resolución de nombres atiende 45 consultas por segundo con un tiempo de respuesta medio de 8 ms. ¿Cuántas consultas hay en curso, de media? (b) Un servidor de aplicaciones tiene, de media, 4,8 peticiones en curso y completa 1 200 peticiones por segundo. ¿Cuál es su tiempo de respuesta? (c) Un sistema por lotes completa 1 800 trabajos por hora y en él hay, de media, 36 trabajos. ¿Cuánto tarda cada trabajo?',
    apartados: [
      { apartado: 'a', enunciado: 'Consultas medias en DNS.', respuestaEsperada: '0,36 consultas' },
      { apartado: 'b', enunciado: 'Tiempo de respuesta del servidor de apps.', respuestaEsperada: '4 ms' },
      { apartado: 'c', enunciado: 'Tiempo por trabajo en el sistema por lotes.', respuestaEsperada: '72 s' },
    ],
    casoOperacional: { X0: 45, R0: 0.008, asumirEquilibrioFlujo: true, estaciones: [] },
    subcasosOperacionales: [
      { etiqueta: 'Apartado (a): DNS', input: { X0: 45, R0: 0.008, asumirEquilibrioFlujo: true, estaciones: [] } },
      { etiqueta: 'Apartado (b): App Server', input: { N0: 4.8, X0: 1200, asumirEquilibrioFlujo: true, estaciones: [] } },
      { etiqueta: 'Apartado (c): Sistema por lotes', input: { X0: 0.5, N0: 36, asumirEquilibrioFlujo: true, estaciones: [] } },
    ],
  },
  {
    numero: 12,
    titulo: 'Sistema interactivo con 500 usuarios',
    origen: 'propuesto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'Un sistema interactivo tiene 500 usuarios con un tiempo de reflexión de 8 s y completa 50 peticiones por segundo. Calcule el tiempo de respuesta y el número medio de usuarios que están reflexionando y que están esperando respuesta.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Tiempo de respuesta y reparto de usuarios.',
        respuestaEsperada: 'R₀ = 2 s; 400 usuarios reflexionando y 100 esperando',
      },
    ],
    casoOperacional: { NT: 500, Z: 8, X0: 50, asumirEquilibrioFlujo: true, estaciones: [] },
  },
  {
    numero: 14,
    titulo: 'Demandas, cuello de botella y R_min (4 estaciones)',
    origen: 'propuesto',
    dificultad: 'baja',
    bloque: 'cuellos_limites',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Cada petición a un servidor visita 12 veces el procesador (5 ms por visita), 6 veces el disco 1 (15 ms), 3 veces el disco 2 (20 ms) y 2 veces la interfaz de red (4 ms). Calcule las demandas de servicio, la demanda total, el cuello de botella, la productividad máxima y el tiempo de respuesta mínimo.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Demandas, cuello de botella, X_max y R_min.',
        respuestaEsperada: 'D_i = 0,06; 0,09; 0,06; 0,008 s · D = 0,218 s · Cuello: Disco 1 · X_max ≈ 11,11 pet/s · R_min = 0,218 s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Nota sobre λ₀', valor: 'No especificada en el enunciado (se carga λ₀ = 1 pet/s de referencia)' },
    ],
    redAsociada: openNet(
      'Problema 14 · Cuello de botella',
      1,
      [
        st('cpu', 'Procesador', 12, 0.005),
        st('disco1', 'Disco 1', 6, 0.015),
        st('disco2', 'Disco 2', 3, 0.02),
        st('red', 'Interfaz de red', 2, 0.004),
      ],
      'Boletín Tema 6 CESI · Problema 14',
    ),
    notaCompatibilidad:
      'El enunciado no fija una tasa de llegada λ₀ concreta porque solo pide demandas y cotas asintóticas; se carga λ₀ = 1 pet/s para poder mostrar el resumen.',
  },
  {
    numero: 15,
    titulo: 'Monitorización 2 minutos y equilibrio de flujo',
    origen: 'propuesto',
    dificultad: 'baja',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'Se monitoriza un procesador durante 2 minutos: ha estado ocupado 84 s, han llegado 1 530 ráfagas y se han completado 1 500. Cada trabajo visita el procesador 6 veces. (a) Calcule λ, X, U y S del procesador. (b) Calcule la productividad del sistema y la demanda del procesador, y compruebe la ley de la utilización. (c) ¿Se puede suponer equilibrio de flujo?',
    apartados: [
      { apartado: 'a', enunciado: 'Métricas del procesador.', respuestaEsperada: 'λ = 12,75 ráf/s; X = 12,5 ráf/s; U = 0,7; S = 56 ms' },
      { apartado: 'b', enunciado: 'X₀, D y ley de utilización.', respuestaEsperada: 'X₀ ≈ 2,083 trab/s; D = 0,336 s; X₀·D = 0,7' },
      { apartado: 'c', enunciado: 'Equilibrio de flujo.', respuestaEsperada: 'Sí (2 % de diferencia ≤ 5 % y sin saturación)' },
    ],
    casoOperacional: {
      T: 120,
      asumirEquilibrioFlujo: true,
      toleranciaEquilibrio: 0.05,
      estaciones: [{ id: 'cpu', nombre: 'Procesador', Ai: 1530, Ci: 1500, Bi: 84, V: 6 }],
    },
  },
  {
    numero: 18,
    titulo: 'Red abierta con varias tasas de llegada',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'redes_abiertas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Cada trabajo de un servidor visita el procesador 10 veces (12 ms por visita) y cada uno de dos discos 5 veces (20 ms por visita). Modélelo como red abierta y (a) calcule el tiempo de respuesta con tasas de llegada de 4 y 7 trabajos/s; (b) obtenga la tasa de llegada máxima y el tiempo de respuesta mínimo; (c) calcule el tiempo de respuesta con 7,5 y con 8 trabajos/s y dibuje la curva R₀(λ₀).',
    apartados: [
      { apartado: 'a', enunciado: 'R₀ con λ₀ = 4 y λ₀ = 7 trab/s.', respuestaEsperada: '0,564 s y 1,417 s' },
      { apartado: 'b', enunciado: 'λ_max y R_min.', respuestaEsperada: 'λ_max ≈ 8,33 trab/s (CPU); R_min = 0,32 s' },
      { apartado: 'c', enunciado: 'R₀ con λ₀ = 7,5 y 8 trab/s.', respuestaEsperada: '2,0 s y 4,0 s' },
    ],
    datosEnunciado: [{ etiqueta: 'Tasas a probar', valor: 'λ₀ = 4; 7; 7,5 y 8 trab/s' }],
    redAsociada: openNet(
      'Problema 18 · Red abierta',
      4,
      [st('cpu', 'Procesador', 10, 0.012), st('d1', 'Disco 1', 5, 0.02), st('d2', 'Disco 2', 5, 0.02)],
      'Boletín Tema 6 CESI · Problema 18',
    ),
  },
  {
    numero: 21,
    titulo: 'Monitorización 15 minutos de servidor',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'variables_leyes',
    herramientaPrincipal: 'leyes',
    enunciado:
      'En una monitorización de 15 minutos de un servidor se obtiene que el procesador ha estado ocupado 7,2 minutos, ha completado 54 000 ráfagas y el servidor ha completado 9 000 peticiones. Calcule la utilización, la productividad y el tiempo de servicio del procesador, su razón de visita, su demanda y la productividad del servidor, y compruebe la ley de la utilización con la demanda.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Variables operacionales deducidas.',
        respuestaEsperada: 'U = 0,48; X_CPU = 60 ráf/s; S = 8 ms; V = 6; D = 48 ms; X₀ = 10 pet/s; X₀·D = 0,48',
      },
    ],
    casoOperacional: {
      T: 900,
      C0: 9000,
      asumirEquilibrioFlujo: true,
      estaciones: [{ id: 'cpu', nombre: 'Procesador', Bi: 432, Ci: 54000 }],
    },
  },
  {
    numero: 22,
    titulo: 'Sistema por lotes (batch) con multiprogramación 3',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'redes_cerradas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Un sistema por lotes con un grado de multiprogramación de 3 tiene un procesador, que cada trabajo visita 5 veces con 20 ms por visita, y un disco, que visita 4 veces con 50 ms por visita. (a) Resuélvalo con el MVA. (b) Compare la productividad con sus límites asintóticos.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'MVA para n = 1, 2, 3.',
        respuestaEsperada:
          'R₀ ≈ 0,300; 0,467; 0,643 s · X₀ ≈ 3,333; 4,286; 4,667 trab/s · U_CPU ≈ 46,7 %, U_disco ≈ 93,3 %',
      },
      { apartado: 'b', enunciado: 'Comparación con límites.', respuestaEsperada: 'X₀ ≤ 5 trab/s (N* = 1,5)' },
    ],
    redAsociada: closedNet(
      'Problema 22 · Red cerrada batch',
      'batch',
      3,
      0,
      [st('cpu', 'Procesador', 5, 0.02), st('disco', 'Disco', 4, 0.05)],
      'Boletín Tema 6 CESI · Problema 22',
    ),
  },
  {
    numero: 24,
    titulo: 'Servidor web (red abierta, 3 dispositivos)',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'redes_abiertas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Un servidor recibe 3 peticiones por segundo. Cada petición visita el procesador 7 veces (10 ms por visita), el disco 1 cuatro veces (40 ms) y el disco 2 dos veces (50 ms). Calcule las utilizaciones, el tiempo de respuesta de cada estación por visita, el tiempo de respuesta del sistema, el número medio de peticiones y la tasa de llegada máxima.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Métricas completas de red abierta.',
        respuestaEsperada:
          'U = 21 %; 48 %; 30 % · R_i ≈ 12,7; 76,9; 71,4 ms · R₀ ≈ 0,539 s · N₀ ≈ 1,62 · λ_max = 6,25 pet/s',
      },
    ],
    redAsociada: openNet(
      'Problema 24 · Servidor 3 dispositivos',
      3,
      [st('cpu', 'Procesador', 7, 0.01), st('d1', 'Disco 1', 4, 0.04), st('d2', 'Disco 2', 2, 0.05)],
      'Boletín Tema 6 CESI · Problema 24',
    ),
  },
  {
    numero: 25,
    titulo: 'CPU doble de rápida frente a disco doble de rápido',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'mejora_equilibrado',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un servidor recibe 4 peticiones por segundo; cada una visita 8 veces el procesador (20 ms por visita) y 7 veces el disco (25 ms). Se puede comprar un procesador el doble de rápido o un disco el doble de rápido, por el mismo precio. Calcule el tiempo de respuesta actual y con cada opción, y diga cuál elegiría.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Comparativa de alternativas.',
        respuestaEsperada: 'Actual ≈ 1,028 s · CPU ×2 ≈ 0,701 s · Disco ×2 ≈ 0,579 s. Mejor el disco (cuello de botella).',
      },
    ],
    datosEnunciado: [{ etiqueta: 'Alternativa A vs B', valor: 'Disco ×2 (0,579 s) supera a CPU ×2 (0,701 s)' }],
    redAsociada: openNet(
      'Problema 25 · Base',
      4,
      [st('cpu', 'Procesador', 8, 0.02), st('disco', 'Disco', 7, 0.025)],
      'Boletín Tema 6 CESI · Problema 25',
    ),
    redComparadaB: openNet(
      'Problema 25 · Disco doble de rápido',
      4,
      [st('cpu', 'Procesador', 8, 0.02), st('disco', 'Disco', 7, 0.0125)],
      'Boletín Tema 6 CESI · Problema 25 (Disco ×2)',
    ),
  },
  {
    numero: 26,
    titulo: 'Sistema interactivo definido directamente por demandas D_i',
    origen: 'propuesto',
    dificultad: 'media',
    bloque: 'cuellos_limites',
    herramientaPrincipal: 'simulador',
    usaModoDemanda: true,
    enunciado:
      'Un sistema interactivo con un tiempo de reflexión de 4 s tiene tres dispositivos con demandas de 0,20; 0,12 y 0,08 s. (a) Calcule N* y la productividad máxima. (b) Acote la productividad y el tiempo de respuesta con 1, 10, 22 y 40 usuarios. (c) Dibuje las asíntotas de X₀(N) y de R₀(N).',
    apartados: [
      { apartado: 'a', enunciado: 'N* y X_max.', respuestaEsperada: 'N* = 22; X_max = 5 pet/s' },
      {
        apartado: 'b',
        enunciado: 'Cotas con 1, 10, 22 y 40 usuarios.',
        respuestaEsperada: 'X₀ ≤ 0,227; 2,27; 5; 5 · R₀ ≥ 0,4; 0,4; 0,4; 4 s',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Demandas directas', valor: 'D₁ = 0,20 s, D₂ = 0,12 s, D₃ = 0,08 s (modo Demanda Dᵢ)' },
      { etiqueta: 'Cargas a acotar', valor: 'N_T = 1, 10, 22 y 40 usuarios' },
    ],
    redAsociada: closedNet(
      'Problema 26 · Demandas directas',
      'interactiva',
      22,
      4,
      [st('d1', 'Dispositivo 1', 1, 0.2), st('d2', 'Dispositivo 2', 1, 0.12), st('d3', 'Dispositivo 3', 1, 0.08)],
      'Boletín Tema 6 CESI · Problema 26',
    ),
    notaCompatibilidad:
      'El enunciado proporciona directamente las demandas D_i (no V_i y S_i por separado). Se activa el modo "Por Demanda Dᵢ" (internamente Vᵢ = 1, Sᵢ = Dᵢ).',
  },
  {
    numero: 29,
    titulo: 'MVA para 1, 2, 3 y 4 usuarios frente a cota optimista',
    origen: 'propuesto',
    dificultad: 'alta',
    bloque: 'redes_cerradas',
    herramientaPrincipal: 'simulador',
    enunciado:
      'Un sistema interactivo con un tiempo de reflexión de 5 s tiene un procesador (10 visitas de 30 ms por petición) y un disco (9 visitas de 40 ms). (a) Resuélvalo con el MVA para 1, 2, 3 y 4 usuarios. (b) Compare la productividad con la cota N/(D + Z) y explique por qué la diferencia crece con N.',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'MVA para N = 1..4.',
        respuestaEsperada: 'R₀ ≈ 0,660; 0,699; 0,742; 0,789 s · X₀ ≈ 0,177; 0,351; 0,523; 0,691 pet/s',
      },
      {
        apartado: 'b',
        enunciado: 'Comparación con la cota.',
        respuestaEsperada: 'Cotas: 0,177; 0,353; 0,530; 0,707 (la diferencia por colas crece con N)',
      },
    ],
    redAsociada: closedNet(
      'Problema 29 · MVA hasta 4 usuarios',
      'interactiva',
      4,
      5,
      [st('cpu', 'Procesador', 10, 0.03), st('disco', 'Disco', 9, 0.04)],
      'Boletín Tema 6 CESI · Problema 29',
    ),
  },
  {
    numero: 30,
    titulo: 'Selección de mejoras hardware con presupuesto',
    origen: 'propuesto',
    dificultad: 'alta',
    bloque: 'mejora_equilibrado',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Un servidor recibe 2,5 peticiones por segundo; cada una visita 10 veces el procesador (30 ms por visita), 6 veces el disco 1 (40 ms) y 3 veces el disco 2 (50 ms). Se dispone de tres mejoras: un procesador el doble de rápido (1 500 €), un SSD para el disco 1 con 10 ms por acceso (600 €) o un SSD para el disco 2 con 12,5 ms (600 €).',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'R₀ actual y con cada mejora.',
        respuestaEsperada: 'Actual: 2,04 s · CPU ×2: 1,08 s · SSD D1: ≈ 1,51 s · SSD D2: ≈ 1,84 s',
      },
      { apartado: 'b', enunciado: 'Mayor reducción por euro.', respuestaEsperada: 'SSD del disco 1 (0,88 ms/€)' },
      {
        apartado: 'c',
        enunciado: 'Requisito R₀ < 1,2 s y presupuesto 2 100 €.',
        respuestaEsperada: 'Solo CPU cumple R₀ < 1,2 s; con 2 100 €: CPU + SSD disco 1 (≈ 0,55 s)',
      },
    ],
    datosEnunciado: [
      { etiqueta: 'Coste mejoras', valor: 'CPU ×2: 1 500 € | SSD D1: 600 € | SSD D2: 600 €' },
      { etiqueta: 'Requisito SLA / Presupuesto', valor: 'R₀ < 1,2 s · Presupuesto máx: 2 100 €' },
    ],
    redAsociada: openNet(
      'Problema 30 · Sistema actual',
      2.5,
      [st('cpu', 'Procesador', 10, 0.03), st('d1', 'Disco 1', 6, 0.04), st('d2', 'Disco 2', 3, 0.05)],
      'Boletín Tema 6 CESI · Problema 30',
    ),
    redComparadaB: openNet(
      'Problema 30 · CPU ×2 + SSD Disco 1',
      2.5,
      [st('cpu', 'Procesador', 10, 0.015), st('d1', 'Disco 1', 6, 0.01), st('d2', 'Disco 2', 3, 0.05)],
      'Boletín Tema 6 CESI · Problema 30 (c)',
    ),
  },
  {
    numero: 32,
    titulo: 'Construcción de modelo desde monitorización (30 min)',
    origen: 'propuesto',
    dificultad: 'alta',
    bloque: 'redes_abiertas',
    herramientaPrincipal: 'comparador',
    enunciado:
      'Durante 30 minutos se monitoriza un servidor que completa 5 400 peticiones. El procesador ha estado ocupado 972 s y ha completado 81 000 ráfagas; el disco 1, 702 s y 43 200 accesos, y el disco 2, 486 s y 32 400 accesos. (a) Construya el modelo. (b) Prediga R₀ con la carga actual. (c) Prediga R₀ si la carga aumenta un 50 %. (d) ¿Serviría equilibrar los discos?',
    apartados: [
      {
        apartado: 'a',
        enunciado: 'Parámetros deducidos.',
        respuestaEsperada: 'V = 15; 8; 6 · S = 12; 16,25; 15 ms · D = 0,18; 0,13; 0,09 s · U = 54 %; 39 %; 27 %',
      },
      { apartado: 'b', enunciado: 'R₀ carga actual (λ₀ = 3 pet/s).', respuestaEsperada: 'R₀ ≈ 0,728 s' },
      { apartado: 'c', enunciado: 'R₀ con +50 % de carga (λ₀ = 4,5 pet/s).', respuestaEsperada: 'R₀ ≈ 1,41 s' },
      { apartado: 'd', enunciado: 'Efecto de equilibrar discos.', respuestaEsperada: 'Apenas (≈ 1,38 s); el cuello es el procesador' },
    ],
    datosEnunciado: [
      { etiqueta: 'Monitorización (T = 1 800 s)', valor: 'C₀ = 5 400 pet → λ₀ = 3 pet/s' },
    ],
    redAsociada: openNet(
      'Problema 32 · Carga actual (λ₀ = 3)',
      3,
      [st('cpu', 'Procesador', 15, 0.012), st('d1', 'Disco 1', 8, 0.01625), st('d2', 'Disco 2', 6, 0.015)],
      'Boletín Tema 6 CESI · Problema 32',
    ),
    redComparadaB: openNet(
      'Problema 32 · Carga +50 % (λ₀ = 4,5)',
      4.5,
      [st('cpu', 'Procesador', 15, 0.012), st('d1', 'Disco 1', 8, 0.01625), st('d2', 'Disco 2', 6, 0.015)],
      'Boletín Tema 6 CESI · Problema 32 (c)',
    ),
  },
];
