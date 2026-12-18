import katex from 'katex';
import type { TimeUnit } from '../models/index.ts';

/**
 * Escapa caracteres especiales HTML antes de interpolar cadenas de usuario.
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Renderiza una expresión LaTeX con KaTeX en local (sin CDN externos).
 */
export function renderMath(latex: string, displayMode = false): string {
  try {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode,
      strict: false,
    });
  } catch {
    return `<code>${escapeHtml(latex)}</code>`;
  }
}

/**
 * Formatea un número con precisión legible para tablas y tarjetas.
 */
export function formatNumber(value: number | null | undefined, decimals = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  if (Math.abs(value) < 1e-12) {
    return '0';
  }
  return Number(value.toFixed(decimals)).toString();
}

/**
 * Formatea una magnitud temporal en la unidad elegida ('s' o 'ms') manteniendo
 * los cálculos internos siempre en segundos.
 */
export function formatTime(seconds: number | null | undefined, unit: TimeUnit, decimals = 3): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '—';
  }
  const scaled = unit === 'ms' ? seconds * 1000 : seconds;
  const shown = formatNumber(scaled, unit === 'ms' ? Math.min(decimals, 2) : decimals);
  return `${shown} ${unit}`;
}

/**
 * Convierte un valor en segundos al número que debe mostrarse en un input según unidad.
 */
export function secondsToInputValue(seconds: number, unit: TimeUnit): number {
  const scaled = unit === 'ms' ? seconds * 1000 : seconds;
  return Number(scaled.toFixed(6));
}

/**
 * Convierte un valor introducido por el usuario en 's' o 'ms' a segundos.
 */
export function inputValueToSeconds(value: number, unit: TimeUnit): number {
  return unit === 'ms' ? value / 1000 : value;
}

/**
 * Formatea una utilización U_i (0..1+) en porcentaje.
 */
export function formatPercent(ratio: number | null | undefined, decimals = 1): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) {
    return '—';
  }
  return `${(ratio * 100).toFixed(decimals)} %`;
}

/**
 * Devuelve un color gradual según el nivel de utilización U_i.
 */
export function utilizationColor(u: number, isDelay = false): string {
  if (isDelay) {
    return '#0f568b';
  }
  if (u >= 1 - 1e-12) {
    return '#b91c1c';
  }
  if (u >= 0.85) {
    return '#d97706';
  }
  if (u >= 0.65) {
    return '#ca8a04';
  }
  return '#12784a';
}
