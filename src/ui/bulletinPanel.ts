import { BULLETIN_PROBLEMS } from '../data/bulletinProblems.ts';
import type { BulletinProblem, ProblemOrigin } from '../models/index.ts';
import { escapeHtml } from './mathFormat.ts';
import type { AppModeTab } from './state.ts';

export interface BulletinPanelCallbacks {
  onLoadProblem: (problemNumber: number, targetTab: AppModeTab) => void;
}

const CATEGORY_LABELS: Record<BulletinProblem['bloque'], string> = {
  variables_leyes: 'Variables y leyes',
  cuellos_limites: 'Cuellos y límites',
  redes_abiertas: 'Redes abiertas',
  redes_cerradas: 'Redes cerradas (MVA)',
  mejora_equilibrado: 'Mejora y equilibrado',
  interpretacion: 'Interpretación',
};

/**
 * Controlador del bloque "Problemas resueltos del boletín" para consultar
 * enunciados, datos de partida, soluciones y cargarlos en el simulador o comparador.
 */
export class BulletinPanelController {
  private readonly container: HTMLElement;
  private readonly callbacks: BulletinPanelCallbacks;
  private filterOrigin: ProblemOrigin | 'todos' = 'resuelto';
  private selectedNumber: number | null = null;
  private showSolutions = false;

  constructor(container: HTMLElement, callbacks: BulletinPanelCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
  }

  public update(activeProblem: BulletinProblem | null): void {
    if (activeProblem && this.selectedNumber !== activeProblem.numero) {
      this.selectedNumber = activeProblem.numero;
      if (this.filterOrigin !== 'todos' && activeProblem.origen !== this.filterOrigin) {
        this.filterOrigin = 'todos';
      }
    }
    this.render(activeProblem);
  }

  private render(activeProblem: BulletinProblem | null): void {
    const filtered = BULLETIN_PROBLEMS.filter((p) =>
      this.filterOrigin === 'todos' ? true : p.origen === this.filterOrigin,
    );

    const selected =
      filtered.find((p) => p.numero === this.selectedNumber) ??
      (activeProblem && filtered.some((p) => p.numero === activeProblem.numero)
        ? activeProblem
        : null);

    const optionsHtml = [
      `<option value="">— Selecciona un problema del boletín —</option>`,
      ...filtered.map(
        (p) =>
          `<option value="${p.numero}" ${selected?.numero === p.numero ? 'selected' : ''}>Prob. ${p.numero} (${p.origen === 'resuelto' ? 'Resuelto' : 'Propuesto'}) · ${escapeHtml(p.titulo)}</option>`,
      ),
    ].join('');

    const detailHtml = selected
      ? `
        <div class="bulletin-detail">
          <div class="bulletin-badges">
            <span class="badge ${selected.origen === 'resuelto' ? 'badge-ok' : 'badge-accent'}">
              ${selected.origen === 'resuelto' ? 'Resuelto' : 'Propuesto'}
            </span>
            <span class="badge badge-accent">${escapeHtml(CATEGORY_LABELS[selected.bloque])}</span>
            <span class="badge badge-neutral">Dificultad ${escapeHtml(selected.dificultad)}</span>
          </div>

          <p class="bulletin-statement">${escapeHtml(selected.enunciado)}</p>

          ${
            selected.notaCompatibilidad
              ? `<div class="alert alert-info" style="font-size:0.82rem;">${escapeHtml(selected.notaCompatibilidad)}</div>`
              : ''
          }

          <div class="bulletin-actions">
            ${
              selected.redAsociada
                ? `<button type="button" class="btn btn-sm btn-primary" data-action="load-sim" data-num="${selected.numero}">
                    Cargar en simulador
                  </button>`
                : ''
            }
            ${
              selected.redAsociada
                ? `<button type="button" class="btn btn-sm" data-action="load-cmp" data-num="${selected.numero}">
                    ${selected.redComparadaB ? 'Cargar comparativa A vs. B' : 'Abrir en comparador'}
                  </button>`
                : ''
            }
            ${
              selected.casoOperacional || selected.subcasosOperacionales?.length
                ? `<button type="button" class="btn btn-sm btn-primary" data-action="load-laws" data-num="${selected.numero}">
                    Cargar en Leyes operacionales
                  </button>`
                : ''
            }
            <button type="button" class="btn btn-sm" data-action="toggle-solutions">
              ${this.showSolutions ? 'Ocultar soluciones' : 'Ver solución esperada'}
            </button>
          </div>

          ${
            this.showSolutions
              ? `
            <div class="bulletin-solutions">
              <strong>Apartados y solución de referencia:</strong>
              <ul>
                ${selected.apartados
                  .map(
                    (ap) => `
                  <li>
                    <strong>(${escapeHtml(ap.apartado)})</strong> ${escapeHtml(ap.enunciado)}
                    ${ap.respuestaEsperada ? `<div class="solution-expected">→ ${escapeHtml(ap.respuestaEsperada)}</div>` : ''}
                  </li>
                `,
                  )
                  .join('')}
              </ul>
            </div>
          `
              : ''
          }
        </div>
      `
      : `<p class="card-subtitle">Elige un problema para consultar su enunciado, solución esperada o cargarlo directamente en la aplicación.</p>`;

    this.container.innerHTML = `
      <div class="card mode-block mode-block-bulletin">
        <div class="card-header" style="margin-bottom: 0.65rem;">
          <div>
            <span class="block-eyebrow">Bloque 1 · Consulta y demostración</span>
            <h2 class="card-title">Problemas resueltos del boletín</h2>
          </div>
          <div class="segmented-control segmented-compact" role="group" aria-label="Filtrar problemas">
            <button type="button" class="segmented-btn ${this.filterOrigin === 'resuelto' ? 'is-active' : ''}" data-filter="resuelto">
              Resueltos (1–10)
            </button>
            <button type="button" class="segmented-btn ${this.filterOrigin === 'propuesto' ? 'is-active' : ''}" data-filter="propuesto">
              Propuestos
            </button>
            <button type="button" class="segmented-btn ${this.filterOrigin === 'todos' ? 'is-active' : ''}" data-filter="todos">
              Todos
            </button>
          </div>
        </div>

        <div class="form-section" style="gap:0.7rem;">
          <select class="select" data-role="bulletin-select" aria-label="Seleccionar problema del boletín">
            ${optionsHtml}
          </select>
          ${detailHtml}
        </div>
      </div>
    `;

    this.bindEvents(activeProblem);
  }

  private bindEvents(activeProblem: BulletinProblem | null): void {
    this.container.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterOrigin = btn.dataset.filter as ProblemOrigin | 'todos';
        this.render(activeProblem);
      });
    });

    const select = this.container.querySelector<HTMLSelectElement>('[data-role="bulletin-select"]');
    if (select) {
      select.addEventListener('change', () => {
        const num = Number(select.value);
        this.selectedNumber = Number.isFinite(num) && num > 0 ? num : null;
        this.render(activeProblem);
      });
    }

    this.container.querySelector<HTMLButtonElement>('[data-action="load-sim"]')?.addEventListener('click', (e) => {
      const num = Number((e.currentTarget as HTMLElement).dataset.num);
      if (Number.isFinite(num)) this.callbacks.onLoadProblem(num, 'simulador');
    });

    this.container.querySelector<HTMLButtonElement>('[data-action="load-cmp"]')?.addEventListener('click', (e) => {
      const num = Number((e.currentTarget as HTMLElement).dataset.num);
      if (Number.isFinite(num)) this.callbacks.onLoadProblem(num, 'comparar');
    });

    this.container.querySelector<HTMLButtonElement>('[data-action="load-laws"]')?.addEventListener('click', (e) => {
      const num = Number((e.currentTarget as HTMLElement).dataset.num);
      if (Number.isFinite(num)) this.callbacks.onLoadProblem(num, 'leyes');
    });

    this.container.querySelector<HTMLButtonElement>('[data-action="toggle-solutions"]')?.addEventListener('click', () => {
      this.showSolutions = !this.showSolutions;
      this.render(activeProblem);
    });
  }
}
