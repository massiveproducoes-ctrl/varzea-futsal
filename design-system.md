# Varzea Futsal — Design System

Identidade visual oficial do portal esportivo **Varzea Futsal** (dark mode plano, tipografia esportiva de alto contraste e uso cirúrgico do verde-limão `#BDFF06`).

## 1. Tokens de Cor (Flat Dark Mode)

| Token CSS | Valor | Uso |
|---|---|---|
| `--color-bg` | `#09090B` | Fundo principal da página, navbar e rodapé |
| `--color-surface` | `#121215` | Cards, tabelas, modais e drawers |
| `--color-surface-elevated` | `#1A1A1F` | Hover sutil de cards interativos |
| `--color-border` | `#242429` | Bordas estruturais 1px de todos os containers |
| `--color-border-strong` | `#34343D` | Bordas de foco e destaque sutil |
| `--color-text` | `#FAFAFA` | Texto principal |
| `--color-text-muted` | `#A1A1AA` | Subtítulos, metadados e labels |
| `--color-text-subtle` | `#71717A` | Datas, contadores secundários |
| `--color-accent` | `#BDFF06` | **Uso cirúrgico:** CTA primário, badge `AO VIVO`, badge `Campeão`, líder da tabela e reação/badge de destaque |
| `--color-accent-ink` | `#09090B` | Texto sobre fundo `#BDFF06` (contraste AAA) |

## 2. Regras Invioláveis (Constituição C07–C11)

1. **Zero sombras decorativas:** Proibido `box-shadow`, `text-shadow` e `drop-shadow` em CSS/JS/HTML. A separação de camadas usa exclusivamente contraste de superfície (`#09090B` vs `#121215`) e borda `1px solid #242429`.
2. **Zero gradientes decorativos:** Proibido `linear-gradient`, `radial-gradient` e `conic-gradient` em superfícies/botões/cards (única exceção documentada: scrim de legibilidade sobre mídia no hover em `components.css`).
3. **Touch & Mobile-first:** Ações de hover sobre cards do Mosaico Bento existem exclusivamente em `@media (hover: hover) and (pointer: fine)` — nunca obstruem mídia em dispositivos touch.
4. **Zero `<iframe>` de lives:** Cards e modais de jogos `AO VIVO` sempre abrem o link do canal oficial em nova aba (`target="_blank" rel="noopener noreferrer"`).
5. **Motion acessível:** Qualquer animação sutil (ex.: pulso do badge `🔥 Em alta`) só ativa dentro de `@media (prefers-reduced-motion: no-preference)`.

## 3. Tipografia

- **UI / Títulos:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`
- **Placar, datas, estatísticas e códigos:** `'JetBrains Mono', ui-monospace, monospace` com `font-variant-numeric: tabular-nums`.

## 4. Arquitetura de Interação (`modalHost.js`)

Novas interações rápidas não criam páginas extras nem quebram a posição de rolagem da Home:

- **`center`**: modal centralizado no desktop; converte automaticamente para **bottom-sheet** em telas `<= 640px`.
- **`sheet`**: bottom-sheet ancorado na base da viewport (mobile-first).
- **`drawer`**: painel lateral direito para tabelas de classificação e consultas rápidas.
- **Acessibilidade obrigatória:** `role="dialog"`, `aria-modal="true"`, foco contido (focus trap), fechamento por `Esc`, clique no backdrop, botão `✕` e botão Voltar do navegador (`history.pushState` + `popstate`), preservando `window.scrollY`.
