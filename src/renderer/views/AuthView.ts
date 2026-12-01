import type { UserDTO, UserRole } from '../../shared/types';
import { ApiClient } from '../services/ApiClient.js';
import { DomHelper } from '../utils/DomHelper.js';

/**
 * View de Login e Cadastro de Mestres (DM) e Jogadores (PLAYER).
 */
export class AuthView {
  private readonly api: ApiClient;
  private readonly onAuthenticated: (user: UserDTO) => void;

  private readonly tabLoginBtn = DomHelper.byId<HTMLButtonElement>('tab-login-btn');
  private readonly tabRegisterBtn = DomHelper.byId<HTMLButtonElement>('tab-register-btn');
  private readonly loginForm = DomHelper.byId<HTMLFormElement>('login-form');
  private readonly registerForm = DomHelper.byId<HTMLFormElement>('register-form');
  private readonly errorAlert = DomHelper.byId<HTMLDivElement>('auth-error-alert');

  constructor(api: ApiClient, onAuthenticated: (user: UserDTO) => void) {
    this.api = api;
    this.onAuthenticated = onAuthenticated;
    this.bindEvents();
  }

  private bindEvents(): void {
    this.tabLoginBtn.addEventListener('click', () => this.switchMode('login'));
    this.tabRegisterBtn.addEventListener('click', () => this.switchMode('register'));

    this.loginForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleLogin();
    });

    this.registerForm.addEventListener('submit', (event) => {
      event.preventDefault();
      void this.handleRegister();
    });
  }

  public switchMode(mode: 'login' | 'register'): void {
    this.clearError();
    const isLogin = mode === 'login';

    this.tabLoginBtn.classList.toggle('active', isLogin);
    this.tabLoginBtn.setAttribute('aria-selected', String(isLogin));
    this.tabRegisterBtn.classList.toggle('active', !isLogin);
    this.tabRegisterBtn.setAttribute('aria-selected', String(!isLogin));

    this.loginForm.classList.toggle('d-none', !isLogin);
    this.registerForm.classList.toggle('d-none', isLogin);
  }

  private async handleLogin(): Promise<void> {
    this.clearError();
    const identifier = DomHelper.byId<HTMLInputElement>('login-identifier').value.trim();
    const password = DomHelper.byId<HTMLInputElement>('login-password').value;
    const submitBtn = DomHelper.byId<HTMLButtonElement>('login-submit-btn');

    const originalChildren = Array.from(submitBtn.childNodes).map((n) => n.cloneNode(true));
    submitBtn.disabled = true;
    submitBtn.textContent = 'Entrando na mesa...';

    try {
      const session = await this.api.login({ identifier, password });
      this.loginForm.reset();
      DomHelper.showToast(`Bem-vindo à mesa, ${session.user.username}!`, 'success');
      this.onAuthenticated(session.user);
    } catch (error) {
      this.showError(error instanceof Error ? error.message : 'Erro ao entrar.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.replaceChildren(...originalChildren);
    }
  }

  private async handleRegister(): Promise<void> {
    this.clearError();
    const username = DomHelper.byId<HTMLInputElement>('register-username').value.trim();
    const email = DomHelper.byId<HTMLInputElement>('register-email').value.trim();
    const role = DomHelper.byId<HTMLSelectElement>('register-role').value as UserRole;
    const password = DomHelper.byId<HTMLInputElement>('register-password').value;
    const submitBtn = DomHelper.byId<HTMLButtonElement>('register-submit-btn');

    const originalChildren = Array.from(submitBtn.childNodes).map((n) => n.cloneNode(true));
    submitBtn.disabled = true;
    submitBtn.textContent = 'Criando conta...';

    try {
      const session = await this.api.register({ username, email, password, role });
      this.registerForm.reset();
      DomHelper.showToast(`Conta criada! Bem-vindo, ${session.user.username}.`, 'success');
      this.onAuthenticated(session.user);
    } catch (error) {
      this.showError(error instanceof Error ? error.message : 'Erro ao cadastrar.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.replaceChildren(...originalChildren);
    }
  }

  private showError(message: string): void {
    this.errorAlert.textContent = message;
    this.errorAlert.classList.remove('d-none');
  }

  private clearError(): void {
    this.errorAlert.textContent = '';
    this.errorAlert.classList.add('d-none');
  }
}
