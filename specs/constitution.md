# Constituição do Projeto

Este documento estabelece as regras arquiteturais, técnicas, visuais, de nomenclatura e de governança **imutáveis e verificáveis** do projeto. Todas as especificações técnicas (`plan.md`), tarefas (`tasks.md`) e implementações em `src/` devem cumprir integralmente cada cláusula abaixo.

---

## 1. Stack Tecnológica Obrigatória

- **C01 — Frontend:** Deve ser implementado exclusivamente em **HTML5, CSS3 e JavaScript puro** (vanilla JS, sem frameworks de UI como React, Vue, Angular ou Svelte), com abordagem **mobile-first** e compatível com hospedagem estática no **Cloudflare Pages**.
- **C02 — Backend:** Deve ser implementado exclusivamente em **Node.js com Express**, compatível com implantação direta no **Railway**.
- **C03 — Banco de Dados e Storage:** A persistência relacional e o armazenamento de arquivos devem utilizar exclusivamente **Supabase (PostgreSQL e Supabase Storage)**.

---

## 2. Arquitetura e Organização do Código

- **C04 — Isolamento do Código-Fonte:** Todo código-fonte gerado (frontend, backend, scripts de banco de dados e testes) deve residir exclusivamente dentro do diretório `src/`. Nenhum arquivo de código-fonte de aplicação pode ser criado fora de `src/`.
- **C05 — Separação Estrita em Três Camadas (Backend):** O backend deve manter separação rígida entre três camadas distintas:
  1. **Rotas HTTP (`routes`):** Responsáveis exclusivamente por receber requisições HTTP, validar formato de entrada, acionar a camada de serviços e devolver respostas HTTP. É proibido conter regras de negócio ou chamadas diretas ao banco de dados/Supabase nesta camada.
  2. **Camada de Serviços (`services`):** Responsável exclusivamente por regras de negócio, validações de domínio e orquestração de casos de uso. É proibido importar ou manipular objetos HTTP (`req`, `res`, `next`) e executar queries diretas ao banco nesta camada.
  3. **Camada de Repositórios/Dados (`repositories`):** Responsável exclusivamente por leitura e escrita no Supabase (PostgreSQL e Storage). É proibido conter regras de negócio ou objetos HTTP nesta camada.
- **C06 — Controle de Dependências Externas:** Nenhuma biblioteca ou dependência externa nova (seja via `package.json` ou via CDN no frontend) pode ser adicionada sem justificativa técnica escrita e registrada previamente em `specs/plan.md`.

---

## 3. Design System Obrigatório

- **C07 — Dark Mode Nativo Exclusivo:** A interface deve operar exclusivamente em dark mode utilizando exatamente os seguintes tokens de cor:
  - Fundo principal: `#09090B`
  - Superfícies de cards e blocos: `#121215`
  - Bordas estruturais: `1px solid #242429`
- **C08 — Uso Cirúrgico da Cor de Destaque (`#BDFF06`):** A cor `#BDFF06` é reservada exclusivamente para:
  - Indicador de status `AO VIVO`;
  - Badges de campeão;
  - Botões de ação primária (CTAs).
  É proibido utilizar `#BDFF06` como fundo de página, fundo de card genérico ou cor padrão de texto corrido.
- **C09 — Proibição de Gradientes:** É proibido o uso de qualquer gradiente CSS (`linear-gradient`, `radial-gradient`, `conic-gradient` ou variantes `repeating-*`).
- **C10 — Proibição de Sombras:** É proibido o uso de qualquer drop shadow ou sombra projetada (`box-shadow`, `text-shadow` e `filter: drop-shadow`). A hierarquia visual deve ser construída exclusivamente por contraste de superfície (`#09090B` vs. `#121215`), bordas de `1px` (`#242429`), espaçamento e tipografia.
- **C11 — Tipografia Obrigatória:**
  - `Geist`: obrigatória para toda a interface, navegação, rótulos, corpo de texto e títulos.
  - `Geist Mono`: obrigatória para todos os dados numéricos/tabulares e metadados curtos de placares, datas, UFs e durações.

---

## 4. Convenções de Código, Idioma e Versionamento

- **C12 — Idioma do Código:** Todos os nomes de arquivos, diretórios, variáveis, funções, classes, rotas/endpoints, tabelas, colunas e identificadores técnicos devem ser escritos em **inglês**.
- **C13 — Idioma da Interface:** Todos os textos visíveis ao usuário final (títulos, rótulos, botões, filtros, estados vazios, placeholders e mensagens de erro ou sucesso) devem ser escritos em **português (PT-BR)**.
- **C14 — Padrão de Commits:** Todo commit no repositório deve seguir estritamente o padrão **Conventional Commits** (`<tipo>[escopo opcional]: <descrição>`, utilizando tipos padronizados como `feat`, `fix`, `docs`, `refactor`, `style`, `test`, `chore`, `ci`, `build` ou `perf`).

---

## 5. Governança

- **C15 — Hierarquia Normativa:** Em caso de conflito entre documentos, prevalece a ordem: `specs/constitution.md` > `specs/spec.md` > `specs/plan.md` > `specs/tasks.md` > código em `src/`. Se `specs/plan.md` contradizer `specs/constitution.md`, o `specs/plan.md` deve ser alterado para se adequar à constituição.
- **C16 — Alterações na Constituição:** Qualquer inclusão, modificação ou remoção de cláusula em `specs/constitution.md` exige um **commit separado e exclusivo** para este arquivo, sem alterações simultâneas em código ou nos demais arquivos de `specs/`.
