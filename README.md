<div align="center">

# 🐉 Controle de Campanhas de RPG (D&D)

**Aplicação Desktop para Mestres e Jogadores de Dungeons & Dragons**  
Organize campanhas, grupos, fichas de personagens, inventário, sessões, XP, monstros/NPCs e automações em uma única plataforma.

![Electron](https://img.shields.io/badge/Electron-31.x-47848F?style=for-the-badge&logo=electron&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Bootstrap](https://img.shields.io/badge/Bootstrap-5.3-7952B3?style=for-the-badge&logo=bootstrap&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-Remoto-4479A1?style=for-the-badge&logo=mysql&logoColor=white)
![Status](https://img.shields.io/badge/Status-Em%20Desenvolvimento-f59e0b?style=for-the-badge)

</div>

---

## 📖 O que é o projeto?

O **Controle de Campanhas de RPG (D&D)** é um sistema desktop construído com **Electron**, **TypeScript**, **Programação Orientada a Objetos (POO)**, **Bootstrap 5** e **MySQL** para centralizar toda a gestão de uma mesa de **Dungeons & Dragons**.

## 🎯 Para que ele serve?

Durante uma campanha de RPG, o Mestre (DM) precisa lidar com dezenas de dados espalhados em cadernos, planilhas e sites diferentes: fichas de personagens, pontos de vida, inventário, histórico de sessões, distribuição de XP, fichas de monstros e avisos para o grupo marcar a próxima partida.

Este projeto resolve esse problema oferecendo em um único aplicativo:
- **Gestão completa de campanhas e grupos de jogadores**;
- **Controle detalhado de personagens** (atributos de D&D, modificadores, PV, CA, XP e inventário);
- **Registro de sessões e evolução do grupo** com histórico por campanha;
- **Bestiário de monstros e NPCs** com fichas de combate;
- **Integração com 4 APIs externas** para acelerar a preparação e a condução da mesa (regras oficiais de D&D 5e, tradução EN → PT-BR em tempo real, lembretes via WhatsApp e clima/ambientação + utilidades de RPG).

---

## ✨ Funcionalidades Planejadas e Requisitos

### Módulos Principais
| Código | Módulo | Descrição |
|---|---|---|
| **RF01 – RF02** | **Campanhas & Grupos** | Cadastro, consulta, atualização e exclusão (CRUD) de campanhas vinculadas aos respectivos grupos de jogadores. |
| **RF03 – RF04** | **Jogadores & Personagens** | CRUD completo de jogadores e personagens com raça, classe, nível, atributos principais (FOR, DES, CON, INT, SAB, CAR), PV, CA, XP e inventário de itens. |
| **RF05 – RF06** | **Sessões & Progresso** | Registro de sessões (data, resumo dos acontecimentos, XP distribuída ao grupo) e consulta ao histórico de cada campanha. |
| **RF07** | **Monstros, NPCs & Combate** | CRUD de monstros e NPCs com ficha de combate detalhada (CA, PV, dados de vida, deslocamento, ND/CR, atributos e ações). |

### As 4 APIs Integradas
| Código | Integração | Provedor / Estratégia | Finalidade na Mesa |
|---|---|---|---|
| **RF08** | **Regras de D&D 5e** | `dnd5eapi.co` | Busca automática de monstros, magias e equipamentos pelo nome. |
| **RF09** | **Tradução em Tempo Real** | `MyMemory Translation API` | Tradução rápida de descrições do inglês para o português (`en` → `pt-BR`). |
| **RF10** | **Notificações WhatsApp** | `WhatsApp Cloud API`, `Evolution API`, `CallMeBot` ou links `wa.me` | Disparo de lembretes aos jogadores sobre a data da próxima sessão marcada. |
| **RF11** | **Utilidade & Ambientação** | `Open-Meteo` + Conversor de Moedas D&D | Consulta de clima transformada em gancho narrativo de RPG e conversão de moedas (`PP`, `GP`, `EP`, `SP`, `CP`). |

---

## 🛡️ Arquitetura, Banco de Dados e Segurança

- **RNF01 – TypeScript Estrito:** Toda a lógica escrita em `.ts` (`tsconfig.json` para Main/Backend e `tsconfig.renderer.json` para Renderer).
- **RNF02 – Orientação a Objetos (POO):** Separação clara em modelos de domínio, repositórios e serviços.
- **RNF03 – Banco de Dados Relacional MySQL (9 tabelas `InnoDB` com chaves estrangeiras):**
  - `users`, `campaigns`, `players`, `campaign_players`, `characters`, `character_items`, `sessions`, `monsters_npcs`, `notification_logs`.
- **RNF04 – Segurança:**
  - Tela de login e cadastro com senhas protegidas por hash **`bcryptjs`** (nunca armazenadas em texto puro).
  - Validação e sanitização centralizada de entradas (`ValidationService`).
  - Queries SQL 100% parametrizadas com `mysql2/promise`.
  - Credenciais isoladas em `.env` (ignorado pelo `.gitignore`, nunca versionado).

---

## 📁 Estrutura Atual do Projeto

```text
├── .env.example                 # Modelo de variáveis de ambiente (MySQL e WhatsApp)
├── .gitignore                   # Protege .env, node_modules/ e dist/
├── Agentes.txt                  # Definição dos agentes especializados do projeto
├── requisitos_do_projeto_d&d.txt# Levantamento completo de requisitos (RF01-RF11, RNF01-RNF05)
├── package.json                 # Scripts e dependências (Electron, TypeScript, MySQL2, Bootstrap, bcryptjs)
├── tsconfig.json                # Configuração TypeScript (processo principal / backend)
├── tsconfig.renderer.json       # Configuração TypeScript (interface renderer)
└── src/
    ├── shared/                  # Contratos TypeScript, canais IPC e regras matemáticas de D&D 5e
    ├── models/                  # Classes de domínio POO (User, Campaign, Player, Character, Session, MonsterNpc)
    ├── database/                # Conexão MySQL (.env) e SchemaManager (9 tabelas relacionais)
    ├── repositories/            # Camada de acesso a dados parametrizada (CRUDs)
    └── services/                # Autenticação, validação e integração com as 4 APIs externas
```

### Status de Desenvolvimento
- [x] Levantamento de requisitos e definição da equipe de agentes
- [x] Configuração TypeScript, dependências (`package.json`) e proteção de ambiente (`.gitignore`, `.env.example`)
- [x] Contratos compartilhados (`src/shared/`) e modelos de domínio POO (`src/models/`)
- [x] Camada de banco MySQL e repositórios (`src/database/`, `src/repositories/`)
- [x] Serviços de autenticação, validação e as 4 APIs externas (`src/services/`)
- [ ] Camada Electron (`main`, `preload` com `contextBridge` e controladores IPC)
- [ ] Interface visual em Bootstrap 5 + TypeScript (`src/renderer/`)
- [ ] Testes integrados com MySQL remoto, auditoria de segurança e validação final das regras de D&D

---

## ⚙️ Como Configurar e Executar

1. **Instalar as dependências:**
   ```bash
   npm install
   ```

2. **Configurar as variáveis de ambiente:**
   Copie o arquivo `.env.example` para `.env` e preencha os dados de acesso ao seu banco **MySQL** (e, opcionalmente, os parâmetros do provedor de WhatsApp):
   ```bash
   cp .env.example .env
   ```
   > ⚠️ **Importante:** Nunca faça commit do arquivo `.env`.

3. **Compilar o TypeScript (estrutura atual):**
   ```bash
   npm run build:main
   ```

4. **Executar a aplicação desktop** *(disponível após a conclusão da camada Electron e da interface Bootstrap)*:
   ```bash
   npm start
   ```
