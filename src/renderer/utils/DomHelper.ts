const XP_THRESHOLDS: readonly number[] = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000
];

export type ToastVariant = 'success' | 'danger' | 'warning' | 'info';

export interface CreateElementOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
  children?: Array<HTMLElement | string | null | undefined>;
}

/**
 * Utilitários DOM seguros contra XSS (usa exclusivamente textContent e criação programática)
 * e helpers de formatação para a interface Bootstrap.
 */
export class DomHelper {
  public static byId<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Elemento DOM #${id} não encontrado.`);
    }
    return el as T;
  }

  public static createElement<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    options: CreateElementOptions = {}
  ): HTMLElementTagNameMap[K] {
    const el = document.createElement(tag);
    if (options.className) {
      el.className = options.className;
    }
    if (options.text !== undefined) {
      el.textContent = options.text;
    }
    if (options.attrs) {
      for (const [key, value] of Object.entries(options.attrs)) {
        el.setAttribute(key, value);
      }
    }
    if (options.children) {
      for (const child of options.children) {
        if (child === null || child === undefined) {
          continue;
        }
        if (typeof child === 'string') {
          el.appendChild(document.createTextNode(child));
        } else {
          el.appendChild(child);
        }
      }
    }
    return el;
  }

  public static icon(iconClass: string, extraClass = ''): HTMLElement {
    return DomHelper.createElement('i', {
      className: `bi ${iconClass}${extraClass ? ` ${extraClass}` : ''}`
    });
  }

  public static clear(element: HTMLElement): void {
    element.replaceChildren();
  }

  public static showToast(message: string, variant: ToastVariant = 'info'): void {
    const container = document.getElementById('toast-container');
    if (!container) {
      return;
    }

    const bgMap: Record<ToastVariant, string> = {
      success: 'text-bg-success',
      danger: 'text-bg-danger',
      warning: 'text-bg-warning',
      info: 'text-bg-primary'
    };

    const toastEl = DomHelper.createElement('div', {
      className: `toast align-items-center ${bgMap[variant]} border-0 show`,
      attrs: { role: 'alert', 'aria-live': 'assertive', 'aria-atomic': 'true' }
    });

    const flex = DomHelper.createElement('div', { className: 'd-flex' });
    const body = DomHelper.createElement('div', { className: 'toast-body', text: message });
    const closeBtn = DomHelper.createElement('button', {
      className: 'btn-close btn-close-white me-2 m-auto',
      attrs: { type: 'button', 'aria-label': 'Fechar' }
    });

    closeBtn.addEventListener('click', () => toastEl.remove());
    flex.append(body, closeBtn);
    toastEl.appendChild(flex);
    container.appendChild(toastEl);

    window.setTimeout(() => {
      toastEl.remove();
    }, 4500);
  }

  public static formatDateTime(iso: string | null | undefined): string {
    if (!iso) {
      return '—';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return iso;
    }
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(parsed);
  }

  public static toDateTimeLocalValue(iso: string | null | undefined): string {
    if (!iso) {
      return '';
    }
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) {
      return '';
    }
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(
      parsed.getHours()
    )}:${pad(parsed.getMinutes())}`;
  }

  public static formatModifier(score: number): string {
    const mod = Math.floor((score - 10) / 2);
    return mod >= 0 ? `+${mod}` : `${mod}`;
  }

  public static getProficiencyBonus(level: number): number {
    const safeLevel = Math.max(1, Math.min(20, Math.floor(level)));
    return Math.ceil(safeLevel / 4) + 1;
  }

  public static getLevelFromXp(xp: number): number {
    const safeXp = Math.max(0, Math.floor(xp));
    let level = 1;
    for (let i = 0; i < XP_THRESHOLDS.length; i++) {
      if (safeXp >= XP_THRESHOLDS[i]) {
        level = i + 1;
      }
    }
    return level;
  }
}
