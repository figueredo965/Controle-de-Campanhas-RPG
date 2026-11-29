import type { CampaignDTO, PlayerDTO, UserDTO } from '../shared/types';
import { ApiClient } from './services/ApiClient.js';
import { DomHelper } from './utils/DomHelper.js';
import { AuthView } from './views/AuthView.js';
import { CampaignView } from './views/CampaignView.js';
import { CharacterView } from './views/CharacterView.js';
import { MonsterView } from './views/MonsterView.js';
import { SessionView } from './views/SessionView.js';
import { ToolsApiView } from './views/ToolsApiView.js';

type NavViewKey = 'campaigns' | 'characters' | 'sessions' | 'monsters' | 'tools';

/**
 * Orquestrador principal da interface Desktop (Renderer Process).
 */
class AppController {
  private readonly api = new ApiClient();
  private readonly authShell = DomHelper.byId<HTMLElement>('auth-shell');
  private readonly appShell = DomHelper.byId<HTMLElement>('app-shell');
  private readonly campaignSelect = DomHelper.byId<HTMLSelectElement>('global-campaign-select');
  private readonly userNameLabel = DomHelper.byId<HTMLElement>('current-user-name');
  private readonly userRoleBadge = DomHelper.byId<HTMLElement>('current-user-role');
  private readonly logoutBtn = DomHelper.byId<HTMLButtonElement>('logout-btn');
  private readonly navContainer = DomHelper.byId<HTMLElement>('main-nav');

  private readonly authView: AuthView;
  private readonly campaignView: CampaignView;
  private readonly characterView: CharacterView;
  private readonly sessionView: SessionView;
  private readonly monsterView: MonsterView;
  private readonly toolsApiView: ToolsApiView;

  private currentUser: UserDTO | null = null;
  private campaigns: CampaignDTO[] = [];
  private players: PlayerDTO[] = [];
  private activeCampaignId: number | null = null;
  private currentView: NavViewKey = 'campaigns';

  constructor() {
    this.authView = new AuthView(this.api, (user) => {
      void this.enterAuthenticatedState(user);
    });

    this.campaignView = new CampaignView(
      this.api,
      async (campaignId) => {
        this.activeCampaignId = campaignId;
        this.syncCampaignSelector();
        await this.renderCurrentView();
      },
      async () => {
        await this.reloadCoreData();
        await this.renderCurrentView();
      }
    );

    this.characterView = new CharacterView(this.api);
    this.sessionView = new SessionView(this.api, async () => {
      await this.reloadCoreData();
      await this.renderCurrentView();
    });
    this.monsterView = new MonsterView(this.api);
    this.toolsApiView = new ToolsApiView(this.api);

    this.bindGlobalEvents();
  }

  public async initialize(): Promise<void> {
    try {
      const user = await this.api.getCurrentUser();
      if (user) {
        await this.enterAuthenticatedState(user);
      } else {
        this.showAuthShell();
      }
    } catch {
      this.showAuthShell();
    }
  }

  private bindGlobalEvents(): void {
    this.logoutBtn.addEventListener('click', () => void this.handleLogout());

    this.campaignSelect.addEventListener('change', () => {
      const value = Number(this.campaignSelect.value);
      this.activeCampaignId = Number.isInteger(value) && value > 0 ? value : null;
      void this.renderCurrentView();
    });

    const navButtons = this.navContainer.querySelectorAll<HTMLButtonElement>('button[data-view]');
    navButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.view as NavViewKey | undefined;
        if (target) {
          void this.switchView(target);
        }
      });
    });
  }

  private showAuthShell(): void {
    this.currentUser = null;
    this.campaigns = [];
    this.players = [];
    this.activeCampaignId = null;
    this.appShell.classList.add('d-none');
    this.authShell.classList.remove('d-none');
    this.authView.switchMode('login');
  }

  private async enterAuthenticatedState(user: UserDTO): Promise<void> {
    this.currentUser = user;
    this.userNameLabel.textContent = user.username;
    this.userRoleBadge.textContent = user.role;
    this.userRoleBadge.className = `badge ${user.role === 'DM' ? 'text-bg-warning' : 'text-bg-info'}`;

    this.authShell.classList.add('d-none');
    this.appShell.classList.remove('d-none');

    await this.reloadCoreData();
    await this.switchView('campaigns');
  }

  private async reloadCoreData(): Promise<void> {
    if (!this.currentUser) {
      return;
    }

    const [campaigns, players] = await Promise.all([
      this.api.listCampaigns(),
      this.api.listPlayers()
    ]);

    this.campaigns = campaigns;
    this.players = players;

    if (
      this.activeCampaignId === null ||
      !this.campaigns.some((c) => c.id === this.activeCampaignId)
    ) {
      this.activeCampaignId = this.campaigns[0]?.id ?? null;
    }

    this.syncCampaignSelector();
  }

  private syncCampaignSelector(): void {
    DomHelper.clear(this.campaignSelect);
    if (this.campaigns.length === 0) {
      this.campaignSelect.appendChild(
        DomHelper.createElement('option', {
          text: 'Sem campanhas disponíveis',
          attrs: { value: '' }
        })
      );
      this.campaignSelect.disabled = true;
      return;
    }

    this.campaignSelect.disabled = false;
    for (const camp of this.campaigns) {
      const opt = DomHelper.createElement('option', {
        text: `${camp.name} (${camp.status})`,
        attrs: { value: String(camp.id) }
      });
      if (camp.id === this.activeCampaignId) {
        opt.selected = true;
      }
      this.campaignSelect.appendChild(opt);
    }
  }

  private async switchView(view: NavViewKey): Promise<void> {
    this.currentView = view;

    const navButtons = this.navContainer.querySelectorAll<HTMLButtonElement>('button[data-view]');
    navButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });

    const viewIds: Record<NavViewKey, string> = {
      campaigns: 'view-campaigns',
      characters: 'view-characters',
      sessions: 'view-sessions',
      monsters: 'view-monsters',
      tools: 'view-tools'
    };

    for (const [key, id] of Object.entries(viewIds)) {
      DomHelper.byId<HTMLElement>(id).classList.toggle('d-none', key !== view);
    }

    await this.renderCurrentView();
  }

  private async renderCurrentView(): Promise<void> {
    if (!this.currentUser) {
      return;
    }

    const activeCampaign =
      this.campaigns.find((c) => c.id === this.activeCampaignId) ?? null;
    const activeCampaignName = activeCampaign?.name ?? '';

    switch (this.currentView) {
      case 'campaigns':
        await this.campaignView.render({
          currentUser: this.currentUser,
          campaigns: this.campaigns,
          players: this.players,
          activeCampaignId: this.activeCampaignId
        });
        break;

      case 'characters':
        await this.characterView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName,
          players: this.players
        });
        break;

      case 'sessions':
        await this.sessionView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName
        });
        break;

      case 'monsters':
        await this.monsterView.render({
          currentUser: this.currentUser,
          activeCampaignId: this.activeCampaignId,
          activeCampaignName
        });
        break;

      case 'tools':
        await this.toolsApiView.render(this.currentUser);
        break;
    }
  }

  private async handleLogout(): Promise<void> {
    try {
      await this.api.logout();
      DomHelper.showToast('Sessão encerrada.', 'info');
    } finally {
      this.showAuthShell();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const controller = new AppController();
  void controller.initialize();
});
