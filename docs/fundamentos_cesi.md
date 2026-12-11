# Fundamentos teóricos de CESI: Análisis Operacional y Redes de Colas

Este documento resume los conceptos, la notación, las variables, las leyes operacionales, los límites asintóticos y los algoritmos de resolución de redes de colas del **Tema 6** de la asignatura *Configuración y Evaluación de Sistemas Informáticos* (CESI, EPSC – Universidad de Córdoba), tomando como referencia las diapositivas del tema, la colección de problemas del boletín y el código de referencia `solvenet.c` ([ModeloAnterior.txt](../ModeloAnterior.txt)).

---

## 1. Conceptos base y Modelo de Servidor Central

- **Estación de servicio (*service station*)**: abstracción formada por un dispositivo o recurso físico (servidor) y una cola de espera para los trabajos (*jobs* / clientes) que demandan servicio.
- **Tiempos en una estación**:
  - $W_i$: tiempo medio de espera en cola.
  - $S_i$: tiempo medio de servicio por visita.
  - $R_i = W_i + S_i$: tiempo medio de respuesta de la estación.
- **Tipos de estaciones**:
  - **Un servidor**: atiende un trabajo cada vez; los demás esperan en cola.
  - **Multiservidor ($m$ servidores idénticos)**: atiende hasta $m$ trabajos en paralelo.
  - **Infinitos servidores (tipo retardo / *delay*)**: no hay espera en cola ($W_i = 0 \Rightarrow R_i = S_i$). Se usa típicamente para modelar el tiempo de reflexión $Z$ de los usuarios.
- **Sistema global (dispositivo «cero»)**: el sistema completo, con $K$ estaciones de servicio ($i = 1, \dots, K$), se denota con el subíndice $0$.
- **Modelo de Servidor Central**:
  - Modela el comportamiento clásico de un computador con una CPU (servidor central) y dispositivos de E/S (discos, interfaz de red, etc.).
  - Un trabajo entra al sistema por la CPU; al salir de ella puede **terminar** (con probabilidad $p_0$) o **acceder a un dispositivo de E/S** $k$ (con probabilidad $p_k$), tras lo cual vuelve a la CPU.
  - **Propiedad fundamental**: cada trabajo que abandona el sistema ha visitado la CPU tantas veces como la suma de sus visitas a los dispositivos de E/S más $1$.
  - Si se dan probabilidades de encaminamiento en lugar de razones de visita: $V_{\text{CPU}} = 1/p_0$ y $V_k = p_k / p_0$.

---

## 2. Variables operacionales

### 2.1. Variables básicas (medibles directamente en un intervalo $T$)

| Símbolo | Ámbito | Significado | Unidades habituales |
|---|---|---|---|
| $T$ | Global | Duración del periodo de medida / observación | $\text{s}$ |
| $A_i$ | Estación $i$ | Número de trabajos solicitados (llegadas, *arrivals*) | trabajos |
| $C_i$ | Estación $i$ | Número de trabajos completados (salidas, *completions*) | trabajos |
| $B_i$ | Estación $i$ | Tiempo que el dispositivo $i$ ha estado ocupado (*busy time*) | $\text{s}$ |
| $A_0, C_0$ | Sistema ($0$) | Llegadas totales y trabajos completados por el sistema completo | trabajos |

### 2.2. Variables deducidas

| Símbolo | Definición / Relación | Significado | Unidades |
|---|---|---|---|
| $\lambda_i$ | $\lambda_i = \dfrac{A_i}{T}$ | Tasa de llegada (*arrival rate*) a la estación $i$ (y $\lambda_0 = A_0/T$ al sistema) | $\text{trab/s}$ |
| $\tau_i$ | $\tau_i = \dfrac{1}{\lambda_i} = \dfrac{T}{A_i}$ | Tiempo medio entre llegadas (*interarrival time*) | $\text{s}$ |
| $X_i$ | $X_i = \dfrac{C_i}{T}$ | Productividad (*throughput*) de la estación $i$ | $\text{trab/s}$ |
| $U_i$ | $U_i = \dfrac{B_i}{T}$ | Utilización del dispositivo $i$ (adimensional, $0 \le U_i \le 1$ en un servidor) | adimensional |
| $S_i$ | $S_i = \dfrac{B_i}{C_i}$ | Tiempo medio de servicio por visita | $\text{s/trab}$ |
| $Q_i$ | $Q_i = N_i - U_i = X_i \cdot W_i$ | Número medio de trabajos en la cola de espera | trabajos |
| $N_i$ | $N_i = Q_i + U_i = X_i \cdot R_i$ | Número medio de trabajos en la estación (cola + servidor) | trabajos |
| $V_i$ | $V_i = \dfrac{C_i}{C_0}$ | Razón de visita (*visit ratio*): visitas medias al dispositivo $i$ por trabajo | adimensional |
| $D_i$ | $D_i = V_i \cdot S_i = \dfrac{B_i}{C_0}$ | Demanda de servicio (*service demand*): tiempo total de servicio pedido a $i$ por trabajo | $\text{s/trab}$ |
| $R_0$ | $R_0 = \sum_{i=1}^K V_i \cdot R_i$ | Tiempo medio de respuesta del sistema | $\text{s}$ |
| $X_0$ | $X_0 = \dfrac{C_0}{T}$ | Productividad del sistema | $\text{trab/s}$ |
| $N_0$ | $N_0 = \sum_{i=1}^K N_i = X_0 \cdot R_0$ | Número medio de trabajos dentro del sistema | trabajos |
| $N_T$ | $N_T = N_0 + N_Z$ | Número total constante de trabajos/usuarios en una red cerrada | trabajos |
| $Z$ | Parámetro de entrada | Tiempo medio de reflexión (*think time*) en redes cerradas interactivas ($Z = 0$ en *batch*) | $\text{s}$ |
| $N_Z$ | $N_Z = X_0 \cdot Z = N_T - N_0$ | Número medio de trabajos/usuarios en reflexión | trabajos |

> **Nota sobre unidades**: antes de operar, todas las magnitudes temporales deben unificarse (habitualmente a segundos, y las tasas a trabajos/segundo).

---

## 3. Hipótesis de equilibrio de flujo y error relativo

El análisis operacional es más potente cuando se cumple la **hipótesis de equilibrio de flujo** (*flow balance*): en un sistema **no saturado** y durante un intervalo de observación $T$ suficientemente largo frente a los tiempos de servicio, el número de llegadas coincide aproximadamente con el de terminaciones:

$$A_0 \approx C_0 \implies \lambda_0 \approx X_0 \qquad\text{y}\qquad A_i \approx C_i \implies \lambda_i \approx X_i \quad (\forall i = 1, \dots, K)$$

Para cuantificar si la hipótesis es razonable se calcula el **error relativo** entre llegadas y terminaciones:

$$\varepsilon_{\text{rel}} = \frac{|A - C|}{C} \approx 0$$

Si $\varepsilon_{\text{rel}}$ es pequeño (por ejemplo, $< 5\,\%$) y el dispositivo no está saturado ($U_i < 1$), se puede asumir equilibrio de flujo. En caso contrario (sistema saturado, $\lambda_0 > X_0^{\max}$), el equilibrio de flujo se rompe ($\lambda_0 \neq X_0$).

---

## 4. Leyes operacionales

Se cumplen siempre para cualquier intervalo de observación $T$, sin necesidad de hipótesis probabilísticas sobre distribuciones de llegada o servicio:

1. **Ley de Little (1961)**:
   - Sistema completo: $N_0 = \lambda_0 \cdot R_0 = X_0 \cdot R_0$
   - Estación completa: $N_i = \lambda_i \cdot R_i = X_i \cdot R_i$
   - Solo cola de espera: $Q_i = \lambda_i \cdot W_i = X_i \cdot W_i$
2. **Ley de la utilización**:
   $$U_i = \frac{B_i}{T} = \frac{C_i}{T} \cdot \frac{B_i}{C_i} = X_i \cdot S_i \quad (= \lambda_i \cdot S_i \text{ en equilibrio})$$
3. **Ley del flujo forzado**:
   $$X_i = V_i \cdot X_0 \qquad\Longrightarrow\qquad U_i = X_i \cdot S_i = X_0 \cdot V_i \cdot S_i = X_0 \cdot D_i$$
4. **Ley general del tiempo de respuesta**:
   $$R_0 = \sum_{i=1}^{K} V_i \cdot R_i \qquad \left(\text{en general, } R_0 \neq \sum_{i=1}^{K} R_i\right)$$
5. **Ley del tiempo de respuesta interactivo** (aplicando Little al conjunto sistema + terminales, $N_T = N_Z + N_0 = X_0 Z + X_0 R_0$):
   $$R_0 = \frac{N_T}{X_0} - Z \qquad\Longleftrightarrow\qquad X_0 = \frac{N_T}{R_0 + Z}$$
   Un valor $R_0 < 0$ indica que la productividad supuesta es imposible: con $N_T$ usuarios nunca se puede superar $X_0 = N_T / Z$.

---

## 5. Redes de colas abiertas y cerradas

- **Red abierta**: los trabajos llegan desde una fuente externa con tasa conocida $\lambda_0$ y salen por un sumidero tras ser procesados. El número de trabajos en el sistema $N_0$ varía con el tiempo.
  - Bajo el modelo habitual de estaciones de un servidor con llegadas de Poisson y tiempos exponenciales (y equilibrio de flujo, $X_0 = \lambda_0$, con $U_i < 1$ $\forall i$):
    $$D_i = V_i \cdot S_i, \qquad U_i = \lambda_0 \cdot D_i, \qquad X_i = \lambda_0 \cdot V_i$$
    $$R_i = \frac{S_i}{1 - U_i}, \qquad W_i = R_i - S_i, \qquad N_i = \frac{U_i}{1 - U_i}, \qquad Q_i = N_i - U_i$$
    $$R_0 = \sum_{i=1}^{K} V_i \cdot R_i = \sum_{i=1}^{K} \frac{D_i}{1 - \lambda_0 \cdot D_i}, \qquad N_0 = \lambda_0 \cdot R_0 = \sum_{i=1}^{K} N_i$$
- **Red cerrada**: hay un número constante $N_T$ de trabajos recirculando en la red.
  - **Por lotes (*batch*)**: $Z = 0$.
  - **Interactiva**: $Z > 0$ (tiempo de reflexión en terminales).

---

## 6. Cuello de botella, sistemas equilibrados y límites asintóticos

- **Cuello de botella (*bottleneck*)**: dispositivo $b$ con mayor demanda de servicio (y por tanto mayor utilización, pues $U_i = X_0 D_i$):
  $$D_b = \max_{i=1\dots K} \{D_i\}, \qquad U_b = \max_{i=1\dots K} \{U_i\} = X_0 \cdot D_b$$
  Puede haber más de un cuello de botella simultáneo. Es el primer recurso en alcanzar $U_b = 1$, limitando la productividad máxima del sistema a:
  $$X_0^{\max} = \frac{1}{D_b}$$
- **Demanda total del sistema** (tiempo mínimo de respuesta sin colas):
  $$D = R_0^{\min,\text{sin carga}} = \sum_{i=1}^{K} D_i$$
- **Sistema equilibrado (*balanced system*)**: todos los dispositivos tienen aproximadamente la misma demanda de servicio ($D_i \approx D_j$) y utilización ($U_i \approx U_j$), por lo que todos saturan a la vez. Equilibrar maximiza la capacidad ($X_0^{\max}$), aunque no necesariamente minimiza $R_0$ cuando hay dispositivos con distinto tiempo de servicio.
- **Límites asintóticos (optimistas)**:
  - **Redes abiertas** (válido para $\lambda_0 < 1/D_b$):
    $$X_0^{\max} = \lambda_0^{\max} = \frac{1}{D_b}, \qquad R_0 \ge R_0^{\min} = D$$
  - **Redes cerradas** (con $N_T$ trabajos y tiempo de reflexión $Z$; en *batch*, $Z = 0$):
    $$X_0 \le \min\left\{\frac{N_T}{D + Z},\; \frac{1}{D_b}\right\}, \qquad R_0 \ge \max\left\{D,\; N_T \cdot D_b - Z\right\}$$
- **Punto teórico de saturación ($N_T^*$)**: valor de $N_T$ donde se cortan las dos asíntotas (zona de poca carga limitada por $D$ vs. zona saturada limitada por $D_b$):
  $$D = N_T^* \cdot D_b - Z \qquad\Longrightarrow\qquad N_T^* = \frac{D + Z}{D_b}$$
  Para $N_T > N_T^*$, el cuello de botella domina el rendimiento y cada trabajo adicional incrementa el tiempo de respuesta en aproximadamente $D_b$.

---

## 7. Algoritmo MVA (Análisis del Valor Medio) para redes cerradas

El algoritmo **MVA** (*Mean Value Analysis*) resuelve de forma exacta redes cerradas monocase con estaciones de un servidor (con cola FCFS/PS/LCFS y tiempos exponenciales en redes separables), iterando de $n = 1$ hasta $N_T$:

1. **Inicialización** (red vacía):
   $$N_i(0) = 0 \qquad \forall i = 1, \dots, K$$
2. **Para $n = 1, 2, \dots, N_T$**:
   - Tiempo de respuesta de cada estación (teorema de llegada en redes cerradas):
     $$R_i(n) = S_i \cdot \bigl(1 + N_i(n - 1)\bigr)$$
   - Tiempo de respuesta y productividad del sistema:
     $$R_0(n) = \sum_{i=1}^{K} V_i \cdot R_i(n), \qquad X_0(n) = \frac{n}{Z + R_0(n)}$$
   - Número medio de trabajos en cada estación:
     $$N_i(n) = X_0(n) \cdot V_i \cdot R_i(n)$$
   - Variables adicionales en cada paso (o al finalizar en $n = N_T$):
     $$X_i(n) = X_0(n) \cdot V_i, \qquad U_i(n) = X_0(n) \cdot D_i, \qquad Q_i(n) = N_i(n) - U_i(n), \qquad W_i(n) = R_i(n) - S_i$$
   - En el sistema interactivo: $N_0(n) = X_0(n) \cdot R_0(n)$ y $N_Z(n) = X_0(n) \cdot Z = n - N_0(n)$ (invariante de comprobación: $\sum_{i=1}^{K} N_i(n) + X_0(n) Z = n$).

---

## 8. Diferencias y limitaciones frente a `solvenet.c`

El programa legado `solvenet.c` (Xavier Molero, rev. 2012 en [ModeloAnterior.txt](../ModeloAnterior.txt)) sirve como referencia histórica de las fórmulas básicas, pero presenta importantes limitaciones que este proyecto supera:

| Aspecto | `solvenet.c` | Nuevo simulador CESI (TypeScript) |
|---|---|---|
| **Validación de entrada** | Ninguna (*"does not, unfortunately, any error checking"*). Permite $\lambda_0 \ge 1/D_b$ produciendo $R_i < 0$ o divisiones por cero, valores negativos o $K > 20$. | Validación estricta de parámetros, unidades, saturación en redes abiertas ($U_i < 1$) y consistencia de datos. |
| **Límite de estaciones** | Fijo en tiempo de compilación (`Kmax = 20`). | Sin límite fijo arbitrario. |
| **Punto de saturación $N_T^*$** | Calcula `Na = (long) ceil((Rm + Z) / D[imax])`, redondeando al entero superior. | Conserva el valor teórico real $N_T^* = (D + Z) / D_b$ (con posibilidad de mostrar también su parte entera/techo). |
| **Detección de cuello de botella** | Usa `if (U[i] >= Umax)` quedándose con el último índice aunque el comentario dice el primero; compara igualdad exacta en coma flotante (`U[i] == Umax`) y ni siquiera imprime `B[i]`. | Detecta todos los dispositivos cuello de botella con tolerancia numérica adecuada y los reporta explícitamente. |
| **Traza del MVA** | Solo imprime los valores finales para $n = N_T$ (o una línea resumida con `basic_output`). | Diseñado para registrar todas las iteraciones $n = 1 \dots N_T$ (`MVAIteration[]`) para inspección y gráficas. |
| **Leyes operacionales** | No resuelve problemas a partir de medidas crudas ($T, A_i, C_i, B_i$) ni verifica el equilibrio de flujo. | Incluye módulo dedicado para variables operacionales, equilibrio de flujo, error relativo y leyes de Little/utilización/flujo forzado/interactiva. |
| **Persistencia e interfaz** | Solo línea de comandos sin persistencia ni nombres reales de dispositivo (`DEV 1`, `DEV 2`, ...). | Persistencia bidireccional en formato XML validado con metadatos, nombres de estación y ejemplos reproducibles. |
