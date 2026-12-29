# Especificação Técnica: Sistema Desktop de Gestão de Campanhas e VTT

Este documento serve como *blueprint* completo e consolidado para a IA **AntiGravity**. O objetivo é estruturar módulos de controle de campanhas, fichas de personagem, mesa virtual (VTT), **criação nativa de documentos/handouts**, **criador de mapas**, bestiário, geradores e utilitários de mestre para um sistema desktop inspirados em plataformas modernas de RPG de mesa (como o **Grimório RPG** - `grimoriorpg.net.br`) e referências visuais enviadas durante o projeto.

> **Nota de Escopo:** Este documento consolida todos os requisitos, módulos, campos de dados, APIs, ordem de implementação e diretrizes solicitados ao longo da conversa, preservando integralmente tudo o que foi especificado anteriormente.

---

## 0. Protocolo Obrigatório de Auditoria Prévia (Antes de Codificar)

Antes de criar, alterar ou refatorar qualquer arquivo no projeto, a IA **AntiGravity** deve executar obrigatoriamente esta etapa:

1. **Inspeção Completa do Repositório:**
   * Varrer a estrutura de pastas, dependências, rotas, telas, componentes, serviços, banco de dados e arquivos de configuração existentes.
2. **Checklist de Status (Concluído vs. Parcial vs. Pendente):**
   * Cruzar cada módulo e requisito das Seções 1, 2, 3 e 4 deste documento com o código atual do projeto e classificar cada item como:
     * `[CONCLUÍDO]` — já existe e funciona conforme o esperado (não reescrever).
     * `[PARCIAL]` — existe, mas faltam campos, validações ou integrações (completar sem quebrar o que já funciona).
     * `[PENDENTE]` — não existe no projeto ainda (implementar do zero).
3. **Plano de Execução Incremental:**
   * Apresentar um resumo objetivo do que foi encontrado no projeto e listar exatamente o que será criado ou completado.
   * **Somente após essa verificação**, iniciar a implementação **apenas dos itens `[PARCIAL]` e `[PENDENTE]`**, preservando o código e os padrões arquiteturais já concluídos.

---

## 1. Visão Geral e Arquitetura Recomendada

* **Modelo:** Aplicação Desktop *Offline-First* com persistência local segura (ex.: SQLite) e suporte opcional a sincronização em rede (LAN ou WebSocket) para jogadores e segunda tela/celular.
* **Formatos de Intercâmbio:** Exportação/Importação de campanhas, fichas, mapas e pacotes de regras em `JSON`, `Markdown`, `PNG` e `PDF`.
* **Princípio de Extensibilidade e Criação Nativa:** Tudo deve poder ser criado, editado e salvo **dentro do próprio sistema** (sistemas próprios, fichas, NPCs, mapas, tokens, criaturas e handouts/documentos), usando *schemas* declarativos (JSON) e armazenamento local de assets, sem depender de ferramentas externas.

---

## 2. Módulos e Requisitos Funcionais

### 2.1. Motor de Sistemas, Ficha Visual Clássica e Ficha Técnica (`character-engine`)
* **Sistemas Suportados (Templates):**
  * D&D 5e e 5.5 (2024)
  * Tormenta20
  * Ordem Paranormal
  * Vampiro: A Máscara
  * Daggerheart
  * **Construtor de Sistema Próprio:** Editor visual/JSON para criar atributos, perícias, salvaguardas, recursos e fórmulas dentro do próprio app, além de suporte a outros sistemas populares no Brasil (como Tagmar e afins).

* **Diretriz Visual da Ficha (Estilo Folha Clássica / Referência Roll20):**
  * A ficha **não deve parecer uma planilha genérica**, mas sim uma **folha visual de RPG** estruturada em **3 colunas principais**, com molduras, badges numéricos e botões de rolagem integrados aos próprios títulos e atributos.
  * **Cabeçalho e Barra de Controle:**
    * Logo do sistema, **Nome do Personagem**, **Classe / Subclasse** (com suporte a multiclasse e avanço de nível), **Nível**, **Raça / Espécie / Sub-raça**, **Tipo de Criatura**, **Ascendente / Antecedente**, **Alinhamento** e **XP**.
    * **Barra de Rolagem Rápida:** Alternadores `PÚBLICO | MESTRE`, `VANTAGEM | NORMAL | DESVANTAGEM` e sub-abas `BASE | BIO | MAGIAS` (além de acesso rápido a `Inventário`, `Missões / Afazeres`, `Visão geral`, `História`, `Relacionamentos`, `Galeria`, `Ficha técnica`, `Títulos`, `Tokens`, `Anotações` e `Documentos`).
  * **Coluna Esquerda (Atributos, Salvaguardas, Perícias e Proficiências):**
    * **Cards Verticais de Atributos** (`FOR`, `DES`, `CON`, `INT`, `SAB`, `CAR`) com o modificador em destaque e o valor base logo abaixo em um selo oval/circular.
    * **Inspiração** e **Bônus de Proficiência** em destaque.
    * **Salvaguardas** com checkbox de proficiência, valor calculado e nome clicável para rolagem.
    * **Perícias** com checkbox, bônus total, nome (com atributo entre parênteses) e rolagem direta.
    * **Sabedoria Passiva (Percepção)** e bloco de **Proficiências com Ferramentas, Armas, Armaduras e Idiomas**.
  * **Coluna Central (Combate, Vida, Ataques e Conjuração):**
    * Topo com badges visuais de **CA (Classe de Armadura)** (com suporte a bônus de armadura/escudo e tipo de armadura/RD), **Iniciativa** e **Deslocamento**.
    * **Pontos de Vida:** Pontos de Vida Máximo, valor **Atual** em destaque, **Pontos de Vida Temporários**, controles rápidos de **Dano / Cura** com seletor do alvo/recurso (`Pontos de Vida` etc.), **Dados de Vida** (total/atual e tipo, ex.: `D10`) e **Testes contra a Morte** (`Sucessos` e `Falhas` com 3 marcadores cada).
    * **Ataques e Conjuração (Configurável):**
      * Lista compacta exibindo `NOME | ATQ | DANO/TIPO` com rolagem direta ao clicar.
      * Botão de engrenagem/edição expandindo os detalhes: nome, atributo de ataque, checkbox de proficiência, alcance, bônus mágico, alcance de crítico, dados de dano, tipo de dano, crítico, salvaguarda (atributo + CD), efeito do teste e descrição.
      * **Modificador Global de Dano:** Bloco inferior para ativar/desativar bônus extras de dano (ex.: *Smite*, *Fúria*, magias de buff).
  * **Coluna Direita (Características, Recursos e Descanso):**
    * Blocos de **Traços de Personalidade**, **Ideais**, **Vínculos**, **Defeitos** e **Redução/Resistência a Dano** (incluindo opção de ativar/desativar RD).
    * **Recursos da Classe/Raça** com contadores de uso (ex.: *Cura pelas mãos*, *Sentido Divino*), filtro rápido e botões de **Descanso Curto** e **Descanso Longo** para restaurar recursos e dados de vida automaticamente.
  * **Abas Complementares da Ficha:**
    * **Inventário:** Itens, equipamentos, cargas/quantidade e acesso direto a partir da ficha.
    * **Missões / Afazeres:** Objetivos, missões ativas e checklist de afazeres do personagem/grupo.
    * **História, Relacionamentos, Galeria, Títulos, Tokens, Anotações e Documentos:** Espaço para *backstory*, vínculos com NPCs/PCs, galeria de imagens, títulos conquistados, tokens vinculados, anotações pessoais e documentos anexados.
  * **Integração com API de Dados do Sistema:**
    * Suporte à consulta/importação direta de itens, magias, armas, raças e habilidades a partir de APIs públicas de RPG (ex.: API oficial/SRD de D&D 5e) ou base JSON local *offline*, preenchendo automaticamente os blocos da ficha.

### 2.2. Criador de Handouts e Documentos (`handout-studio`)
Ferramenta integrada para **criar, personalizar, salvar e enviar documentos dentro do próprio sistema**, sem precisar de editores de imagem externos.

* **Galeria de Categorias e Modelos Pré-prontos:**
  * Tela inicial com filtro por categoria (exibindo a contagem de modelos) e opção **Sua imagem** (upload personalizado).
  * **Documentos pessoais e impressos:** Cartas, Bilhetes e notas, Jornais, Revistas, Livros, Relatórios e fichas, Envelopes, Cartões-postais, Telegramas, Pastas e dossiês, Cheques e dinheiro, Cartões de visita.
  * **Mídia, pistas e investigação:** Mapas, Fotos, Fitas e gravações, Murais de cortiça, Lousas e quadros, Escrita na parede, Ingressos e passagens, Câmeras (CCTV), Rolos de filme, Cartazes, Convites, Etiquetas e Outros.
  * Ao selecionar uma categoria (ex.: *Revistas*), exibir modelos prontos (ex.: *Capa de revista moderna*, *Páginas de revista*).

* **Editor de Conteúdo e Texto:**
  * Campos dinâmicos conforme o modelo (ex.: nome/título, chamadas menores, descrição/corpo de texto e troca da imagem de capa).
  * Controles de tipografia: seletor de fonte (ex.: *Elegante*), cor da tinta e tamanho da letra.

* **Papel e Envelhecimento:**
  * **Tipo de papel:** *Branco moderno*, *Amarelado*, *Pergaminho*, *Branco antigo*, *Cinza amassado*, *Kraft*, *Manchado de sangue*.
  * **Textura:** seletor de textura de fundo.
  * **Envelhecimento:** controle deslizante (`0%` a `100%`) e opção de ativar **bordas queimadas**.
  * **Verso do papel:** suporte opcional à edição da parte de trás do documento.

* **Camadas de Manchas, Carimbos e Marcas:**
  * Biblioteca de sobreposições arrastáveis diretamente sobre o canvas do documento:
    * **Sangue** (respingos)
    * **Café e manchas** (tinta derramada, marcas de xícara)
    * **Carimbos e marcas** (ex.: carimbo `CONFIDENCIAL`, símbolos ocultistas)
    * **Objetos**
  * **Controles do elemento selecionado:** mover, redimensionar, girar, ajustar transparência, alterar cor, espelhar, duplicar, ordenar camadas (trazer para frente / enviar para trás) e excluir.

* **Exportação, Pré-visualização e Integração:**
  * **Baixar imagem (`PNG`)** e **Imprimir**.
  * **Visualização 3D no mapa:** prévia interativa de como o documento aparece na mesa.
  * **Enviar para uma campanha:** salva o handout diretamente na seção de documentos da campanha selecionada, com controle de visibilidade (`private_gm` | `shared_players`).

### 2.3. Criador de Mapas (`map-creator`)
Ferramenta integrada para **criar e editar mapas dentro do próprio sistema**, a partir do zero ou usando modelos prontos.

* **Galeria de Modelos Base:**
  * Opção **Em branco** (escolher estilo/textura base como pergaminho, floresta/terreno, pedra e desenhar livremente).
  * Modelos pré-prontos de partida:
    * **Mapa-múndi** (continentes, reinos, serras e mares)
    * **Região** (reino com cidades, rios e estradas)
    * **Ilha** (ilha para explorar)
    * **Masmorra** (salas, corredores e portas)
    * **Caverna** (galerias naturais e lagos)
    * **Vila** (casas, plantações e rio)
    * **Cidade** (muralhas, bairros e castelo)
    * **Castelo** (planta com torres, salão e pátio)
    * **Taverna** (salão, cozinha e quartos)
    * **Floresta** (clareira com trilha e riacho)
* **Criação Assistida por Texto (Opcional):**
  * Campo de prompt no topo (ex.: *"reino com três cidades, um vulcão e uma floresta amaldiçoada"*) para gerar uma base inicial que o usuário pode editar depois.
* **Modal de Configuração Inicial do Mapa:**
  * Campo para **Nome do mapa**.
  * Definição do **Tamanho em quadrados** (largura × altura, ex.: `48 x 36`).
  * Seleção de **estilo/textura** ao iniciar um mapa em branco.
  * Pré-visualização antes de abrir o editor.
* **Editor Livre por Cima da Base:**
  * Desenhar, apagar, pintar terrenos e alterar qualquer elemento sobre o modelo gerado ou em branco.
* **Biblioteca "Meus Mapas Desenhados":**
  * Listagem dos mapas salvos pelo usuário (com miniatura, nome e tipo), permitindo reabrir para editar, duplicar ou enviar diretamente para uma campanha/cena no VTT.

### 2.4. Gestão de Campanhas e *Lore* (`campaign-manager`)
* **Painel Centralizado:** Árvore de pastas/entidades reunindo sessões, cenas, NPCs, facções, locais, itens, documentos/handouts, mapas e segredos.
* **Visibilidade Granular:** Controle por item (`private_gm` | `shared_players`) para notas, pistas, handouts e segredos.
* **Relações Cruzadas:** Suporte a menções/links internos entre notas (ex.: `@NPC`, `@Local`, `@Handout`).
* **Diário e Linha do Tempo:** Registro cronológico por sessão com pendências e resumo pós-jogo.

### 2.5. Mesa Virtual / VTT (`vtt-engine`)
* **Camadas do Mapa:** Fundo (imagem/cenário ou mapa criado no `map-creator`), Objetos, Tokens e Camada do Mestre (armadilhas, gatilhos, notas ocultas).
* **Grade e Medição:** Grade quadrada, hexagonal ou livre; régua de distância e gabaritos de área (cone, esfera, linha).
* **Névoa de Guerra (*Fog of War*):** Revelação manual e/ou linha de visão dinâmica (*line of sight*) com bloqueadores de luz.
* **Clima e Efeitos Visuais:** Overlays sincronizados de chuva, neblina, neve e partículas.
* **Gestão de Tokens:**
  * Criação nativa de tokens com recorte circular/quadrado e bordas configuráveis (aliado, inimigo, neutro).
  * Sincronização de barra de PV/recurso e ícones de condição diretamente com a ficha vinculada.
* **Iniciativa e Combate:** Fila de turnos integrada aos tokens, destaque do token ativo e contagem de duração de efeitos por rodada.

### 2.6. Utilitários de Mestre (`gm-tools`)
* **Bestiário:**
  * Banco de criaturas filtrável por sistema, ND/Nível, tipo, tamanho e origem (`official` | `homebrew`).
  * Criação nativa de novas criaturas com *stat block* compacto e adição rápida ao combate/mapa.
* **Forja de Nomes e Geradores:**
  * Gerador de nomes (NPCs, cidades, tavernas, itens) por cultura/tema.
  * Tabelas aleatórias editáveis para ganchos, tesouros e encontros.
* **Áudio e Trilha Sonora:**
  * Mixer com canais independentes para trilha sonora (música) e ambiência em *loop* (chuva, taverna, floresta).
  * *Soundboard* com efeitos pontuais e suporte a arquivos locais.

### 2.7. Visão Mobile / Segunda Tela (`companion-view`)
* Interface responsiva leve (servida localmente ou via rede) para que jogadores acompanhem ficha, rolagens, handouts e mapa pelo celular durante a sessão presencial ou online.

---

## 3. Modelo de Dados Sugerido (Entidades Principais)

```json
{
  "Campaign": ["id", "name", "system_id", "description", "created_at", "updated_at"],
  "SystemSchema": ["id", "name", "version", "attributes", "saving_throws", "skills", "resources", "formulas"],
  "Character": [
    "id", "campaign_id", "type (pc|npc)", "name", "race_species", "subrace", "creature_type",
    "classes_json", "level", "background_ascendant", "alignment", "xp", "inspiration",
    "hp_current", "hp_max", "hp_temp", "hit_dice_total", "hit_dice_current", "hit_die_type",
    "death_saves_success", "death_saves_fail", "damage_resistances_json",
    "ac", "initiative_bonus", "speed", "proficiency_bonus", "passive_perception",
    "roll_visibility (public|gm)", "roll_mode (advantage|normal|disadvantage)",
    "attributes_json", "saving_throws_json", "skills_json", "proficiencies_languages_json",
    "attacks_spells_json", "global_damage_modifiers_json", "features_resources_json",
    "personality_traits", "ideals", "bonds", "flaws",
    "inventory_json", "quests_tasks_json", "custom_tabs_json",
    "lore", "titles_json", "gallery", "relationships", "visibility"
  ],
  "Handout": [
    "id", "campaign_id", "category", "template_id", "title", "fields_json",
    "paper_type", "texture_id", "aging_percent", "burned_edges", "backside_json",
    "font_family", "ink_color", "font_size", "overlays_json",
    "rendered_png_path", "preview_3d_enabled", "visibility", "created_at"
  ],
  "CustomMap": [
    "id", "campaign_id", "name", "template_type (blank|world|region|island|dungeon|cave|village|city|castle|tavern|forest)",
    "grid_width", "grid_height", "base_style", "prompt_text",
    "layers_json", "thumbnail_path", "rendered_image_path", "created_at", "updated_at"
  ],
  "LoreEntry": ["id", "campaign_id", "category (location|faction|item|note|handout)", "title", "content_md", "tags", "visibility"],
  "MapScene": ["id", "campaign_id", "custom_map_id", "name", "image_path", "grid_type", "grid_size", "fog_state_json", "weather_effect"],
  "Token": ["id", "scene_id", "entity_id (character|creature)", "x", "y", "scale", "border_color", "conditions", "is_visible"],
  "Creature": ["id", "system_id", "name", "cr_level", "type", "stat_block_json", "is_homebrew"],
  "SessionLog": ["id", "campaign_id", "number", "date", "summary_md", "roll_history_json"]
}
```

---

## 4. APIs, Integrações e Padrões Recomendados

1. **API de Sistemas / SRD (ex.: D&D 5e):** Integração opcional para buscar e importar itens, magias, armas, monstros e características diretamente para a ficha e o bestiário, mantendo cache local *offline*.
2. **API Interna de Plugins / Homebrew:** Carregamento dinâmico de pacotes `.json` para novos sistemas, bestiários, templates de handouts, modelos de mapas e tabelas de geração.
3. **Importação de Mapas VTT:** Suporte ao padrão aberto `.uvtt` / `.dd2vtt` (importa imagem, grade, paredes e fontes de luz).
4. **Webhooks (Discord):** Envio opcional de rolagens de dados, turnos de iniciativa e resumos de sessão para canais externos.
5. **Servidor Local (LAN / WebSocket):** Endpoint local para sincronizar `MapScene`, `Token`, `Fog`, `Weather`, `Handout`, `Audio` e `Companion View` em tempo real.
6. **Backup e Portabilidade:** Exportação/Importação de pacote completo da campanha (arquivo `.zip` contendo JSONs + assets de imagem/áudio/handouts/mapas).

---

## 5. Ordem de Implementação Sugerida (Roadmap)

1. **Fase 0 (Auditoria):** Executar o **Protocolo Obrigatório de Auditoria Prévia (Seção 0)** e mapear o status de cada item (`[CONCLUÍDO]`, `[PARCIAL]`, `[PENDENTE]`).
2. **Fase 1 (Core & Ficha Visual):** Banco local + `SystemSchema` + CRUD de `Campaign`, `Character` (com layout visual de 3 colunas estilo folha/Roll20, barra de rolagem Público/Mestre e Vantagem/Normal/Desvantagem, testes contra a morte, ataques/conjuração configuráveis, modificadores globais de dano, abas de inventário/missões/história/relacionamentos/galería/tokens/anotações/documentos e botões de descanso curto/longo) e `LoreEntry` com visibilidade.
3. **Fase 2 (Criação Nativa & Utilitários):** `Handout Studio` + `Map Creator` + Rolador de dados com log + `Bestiário` + `Forja de Nomes`.
4. **Fase 3 (VTT):** `MapScene` (integrando mapas do `Map Creator`) + criação/gestão de `Token` + régua/grade + `Fog of War` + rastreador de iniciativa.
5. **Fase 4 (Imersão & Rede):** Mixer de áudio + `Handouts` com visualização 3D no mapa + `Companion View` (celular na mesa) + webhooks.

---

## 6. Instrução Direta para a IA AntiGravity

> **Primeiro passo obrigatório:** Faça uma verificação completa do projeto atual e gere um checklist comparando cada módulo e requisito deste documento com o que já existe (`[CONCLUÍDO]`, `[PARCIAL]` ou `[PENDENTE]`). **Não reescreva** o que já estiver concluído e funcionando.
>
> **Após a auditoria:** Implemente ou complete **apenas** os itens `[PARCIAL]` e `[PENDENTE]`, seguindo a ordem do **Roadmap (Seção 5)**. Garanta que o usuário possa **criar tudo dentro do próprio sistema** (fichas, sistemas próprios, criaturas, tokens, mapas e documentos/handouts).
> * No módulo `character-engine`, **priorize a aparência visual de folha clássica de RPG (estilo Roll20)** em 3 colunas — evitando aspecto de planilha genérica — com cards verticais de atributos, barra de rolagem (`PÚBLICO | MESTRE`, `VANTAGEM | NORMAL | DESVANTAGEM`), ataques e conjurações configuráveis com engrenagem de edição, modificador global de dano, testes contra a morte, recursos com descanso curto/longo, acesso a inventário/missões/demais abas e suporte a importação via API do sistema (ex.: D&D 5e).
> * No módulo `handout-studio`, implemente o seletor de categorias e templates, edição de texto/tipografia, opções de papel/envelhecimento/bordas queimadas, camadas arrastáveis de manchas e carimbos, exportação em PNG e salvamento direto na campanha.
> * No módulo `map-creator`, implemente a galeria de modelos base, modal de configuração inicial (nome, tamanho em quadrados e estilo/textura base), suporte opcional a descrição por texto, canvas para desenhar/apagar/editar por cima e a biblioteca **Meus mapas desenhados** integrada ao VTT.
>
> Mantenha a persistência *offline-first* e valide cada entidade conforme o **Modelo de Dados (Seção 3)**.