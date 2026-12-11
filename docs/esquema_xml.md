# Especificación del formato XML para redes de colas (`esquema_xml.md`)

Este documento define el formato XML estándar utilizado en el proyecto para **guardar, validar y cargar** modelos de redes de colas de forma bidireccional (`toXML` y `fromXML`), garantizando la ausencia de pérdida de datos y la compatibilidad 100 % en cliente.

---

## 1. Estructura general del documento

Todo archivo debe comenzar con la declaración XML en UTF-8 y tener como elemento raíz `<redColas>`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<redColas version="1.0" tipo="abierta">
  <metadatos>
    <nombre>Nombre del modelo</nombre>
    <descripcion>Descripción opcional del sistema modelado</descripcion>
    <autor>Autor opcional</autor>
    <unidadTiempo>s</unidadTiempo>
    <fuente>Opcional: p. ej. Problema 5 - Boletín CESI</fuente>
  </metadatos>

  <parametros>
    <!-- En red abierta -->
    <tasaLlegada>5</tasaLlegada>

    <!-- En red cerrada (batch o interactiva) -->
    <!--
    <subtipo>interactiva</subtipo>
    <numeroTrabajos>3</numeroTrabajos>
    <tiempoReflexion>2</tiempoReflexion>
    -->
  </parametros>

  <estaciones>
    <estacion id="cpu" nombre="CPU">
      <tipoServidor>unico</tipoServidor>
      <numeroServidores>1</numeroServidores>
      <razonVisita>9</razonVisita>
      <tiempoServicio>0.01</tiempoServicio>
    </estacion>
  </estaciones>
</redColas>
```

---

## 2. Descripción de elementos y atributos

### 2.1. Elemento raíz `<redColas>`

| Atributo | Obligatorio | Valores permitidos | Descripción |
|---|---|---|---|
| `version` | Sí | `"1.0"` | Versión del esquema XML. |
| `tipo` | Sí | `"abierta"` \| `"cerrada"` | Tipo de red de colas. |

### 2.2. Sección `<metadatos>` (opcional)

| Etiqueta | Obligatorio | Tipo | Valor por defecto | Descripción |
|---|---|---|---|---|
| `<nombre>` | Sí (si existe `<metadatos>`) | `string` | `"Red sin título"` | Nombre descriptivo del modelo. |
| `<descripcion>` | No | `string` | — | Explicación del sistema o escenario. |
| `<autor>` | No | `string` | — | Autor del modelo. |
| `<unidadTiempo>` | No | `"s"` \| `"ms"` | `"s"` | Unidad temporal de referencia de los parámetros numéricos. |
| `<fuente>` | No | `string` | — | Referencia bibliográfica o número de problema del boletín. |

### 2.3. Sección `<parametros>` (obligatoria)

#### Si `tipo="abierta"`
| Etiqueta | Obligatorio | Tipo | Restricciones | Descripción |
|---|---|---|---|---|
| `<tasaLlegada>` | Sí | `number` | Finito, $\ge 0$ | Tasa externa de llegadas al sistema ($\lambda_0$). |

No debe incluir `<numeroTrabajos>` ni `<tiempoReflexion>`.

#### Si `tipo="cerrada"`
| Etiqueta | Obligatorio | Tipo | Restricciones | Descripción |
|---|---|---|---|---|
| `<subtipo>` | No | `"batch"` \| `"interactiva"` | Coherente con $Z$ | Si es `"batch"`, $Z = 0$; si se omite, se deduce como `"interactiva"` si $Z > 0$ o `"batch"` si $Z = 0$. |
| `<numeroTrabajos>` | Sí | `integer` | Entero finito, $\ge 1$ | Número constante de trabajos/usuarios en la red ($N_T$). |
| `<tiempoReflexion>` | No (sí en interactiva) | `number` | Finito, $\ge 0$ | Tiempo medio de reflexión ($Z$). Por defecto `0` en redes *batch*. |

No debe incluir `<tasaLlegada>`.

### 2.4. Sección `<estaciones>` (obligatoria)

Debe contener al menos un elemento `<estacion>`.

#### Elemento `<estacion>`

| Atributo | Obligatorio | Tipo | Restricciones | Descripción |
|---|---|---|---|---|
| `id` | Sí | `string` | No vacío, único en toda la red | Identificador técnico de la estación. |
| `nombre` | Sí | `string` | No vacío | Nombre legible (p. ej. `CPU`, `DISCO 1`). |

| Etiqueta hija | Obligatorio | Tipo | Restricciones / Defecto | Descripción |
|---|---|---|---|---|
| `<tipoServidor>` | No | `"unico"` \| `"multiservidor"` \| `"retardo"` | Por defecto `"unico"` | Tipo de disciplina/capacidad del servidor. |
| `<numeroServidores>` | No | `integer` | Entero $\ge 1$ (defecto `1`) | Número de servidores paralelos. En `"unico"` debe ser `1`; en `"multiservidor"`, $\ge 2$. |
| `<razonVisita>` | Sí | `number` | Finito, $\ge 0$ | Razón de visita media ($V_i$). |
| `<tiempoServicio>` | Sí | `number` | Finito, $\ge 0$ | Tiempo medio de servicio por visita ($S_i$). |
| `<medidas>` | No | Objeto | — | Medidas operacionales opcionales ($T$, $A_i$, $C_i$, $B_i$) si el modelo proviene de monitorización. |

#### Elemento opcional `<medidas>` dentro de `<estacion>`

| Etiqueta | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `<periodoT>` | `number` | $> 0$ | Duración del periodo de medida $T$. |
| `<llegadasAi>` | `number` | $\ge 0$ | Trabajos solicitados $A_i$. |
| `<completadosCi>` | `number` | $\ge 0$ | Trabajos completados $C_i$. |
| `<tiempoOcupadoBi>` | `number` | $\ge 0$, y $\le T \cdot m$ (en 1 servidor, $B_i \le T$) | Tiempo ocupado $B_i$. |

---

## 3. Reglas de validación (`fromXML` y `toXML`)

El parser y el validador deben rechazar con errores descriptivos cualquiera de las siguientes situaciones:

1. **XML mal formado**: etiquetas sin cerrar, desajuste de nombres de apertura/cierre, ausencia de raíz `<redColas>`, atributos sin comillas o caracteres sin escapar.
2. **Versión o tipo inválido**: `version` distinta de `"1.0"` o `tipo` distinto de `"abierta"` / `"cerrada"`.
3. **Parámetros faltantes o inconsistentes**:
   - Red abierta sin `<tasaLlegada>` o con `<numeroTrabajos>`/`<tiempoReflexion>`.
   - Red cerrada sin `<numeroTrabajos>`, con `<tasaLlegada>`, o marcada como `batch` con `tiempoReflexion > 0`.
   - `numeroTrabajos` no entero o $< 1$.
4. **Valores numéricos inválidos o negativos**: `NaN`, `Infinity`, texto no numérico o valores $< 0$ en $\lambda_0$, $N_T$, $Z$, $V_i$, $S_i$, $A_i$, $C_i$, $B_i$ o $T \le 0$.
5. **Estaciones inválidas o duplicadas**:
   - Red sin ninguna estación (`K = 0`).
   - Dos o más estaciones con el mismo atributo `id`.
   - `id` o `nombre` vacío.
   - `<tipoServidor>unico</tipoServidor>` con `numeroServidores !== 1`, o `multiservidor` con `numeroServidores < 2`.
6. **Inconsistencia operacional en `<medidas>`** (si se incluye):
   - $B_i > T$ en estaciones de un servidor (implicaría $U_i > 1$ medido en un solo servidor).

---

## 4. Escapado XML y fidelidad *round-trip*

- Al serializar (`toXML`), todos los textos y atributos escapan `&`, `<`, `>`, `"` y `'` mediante entidades XML estándar (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`).
- Al deserializar (`fromXML`), las entidades XML se decodifican correctamente.
- Todo objeto `QueueingNetwork` válido serializado con `toXML` y vuelto a parsear con `fromXML` produce una estructura profundamente equivalente sin pérdida de datos.
