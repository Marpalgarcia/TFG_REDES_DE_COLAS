# Simulador de Redes de Colas y Análisis Operacional (CESI – UCO)

Proyecto de Trabajo Fin de Grado (Grado en Ingeniería Informática, EPSC – Universidad de Córdoba) centrado en la simulación y evaluación del rendimiento de sistemas informáticos mediante **redes de colas** y **análisis operacional**, alineado con el Tema 6 de la asignatura *Configuración y Evaluación de Sistemas Informáticos* (CESI).

La aplicación está diseñada como una **aplicación web 100 % en cliente** (TypeScript + Vite) sin necesidad de servidor externo, de modo que pueda compilarse en archivos estáticos y desplegarse directamente en plataformas como **Moodle**.

---

## Estructura del proyecto

```text
TFG_REDES_DE_COLAS/
├── docs/
│   ├── fundamentos_cesi.md             # Resumen teórico fiel a CESI y comparativa con solvenet.c
│   └── esquema_xml.md                  # Especificación del formato XML para guardar/cargar redes
├── examples/
│   ├── red_abierta.xml                 # Ejemplo válido de red abierta
│   └── red_cerrada_interactiva.xml     # Ejemplo válido de red cerrada interactiva
├── src/
│   ├── main.ts                         # Punto de entrada mínimo (sin UI todavía en Fase 1)
│   ├── models/                         # Tipos e interfaces TypeScript (redes, métricas, MVA, boletín)
│   ├── persistence/                    # Serializador/parser XML bidireccional (toXML / fromXML) y validador
│   └── engine/                         # Firmas del motor de cálculo (abiertas, MVA, límites, leyes)
├── tests/
│   └── persistence.test.ts             # Tests unitarios con Vitest para la capa de persistencia XML
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

> El repositorio incluye además el material de referencia original de la asignatura (`ModeloAnterior.txt` con `solvenet.c`, diapositivas y boletines del Tema 6).

---

## Requisitos previos

- [Node.js](https://nodejs.org/) (v18 o superior recomendado) y `npm`.

---

## Instalación y comandos disponibles

Instala las dependencias de desarrollo:

```bash
npm install
```

Ejecuta los tests unitarios con **Vitest**:

```bash
npm test
```

Ejecuta los tests en modo observador (*watch*):

```bash
npm run test:watch
```

Comprueba tipos de TypeScript y genera la compilación estática para producción (`dist/`):

```bash
npm run build
```

---

## Estado actual (Fase 1)

- [x] Inicialización del proyecto web en TypeScript con Vite y Vitest.
- [x] Documentación de fundamentos teóricos de CESI y especificación del esquema XML.
- [x] Modelos de datos en `src/models/` y firmas de funciones en `src/engine/`.
- [x] Persistencia XML bidireccional (`toXML` / `fromXML`) con validación estricta y ejemplos en `examples/`.
- [x] Batería de tests unitarios para la persistencia y validación XML.
