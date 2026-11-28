# Guia Operacional — Fábrica de Conteúdo Autoral + MCP `tcs-spy`

Este diretório (`content-factory/`) é o motor local de produção editorial do **Varzea Futsal** (Cards PNG, Carrosséis `1080×1350`, Stories `1080×1920` e Reels Remotion `9:16`).

---

## 1. Quando usar o MCP `tcs-spy` (`gerar_imagem_tcs` / `gerar_video_tcs`)

Sempre que forem solicitadas **capas especiais**, **carrosséis temáticos** ou **artes de arquivo histórico** da várzea (ex.: *Copa Ouro de Itaituba*, finais clássicas de Benevides/Belém, homenagens a lendas da quadra, capas de documentário curto), utilize as ferramentas do servidor MCP **`tcs-spy`**:

- **`gerar_imagem_tcs`**: capas de carrossel (`1080×1350`), fundos atmosféricos de ginásio lotado, ilustrações editoriais e posters de finais históricas.
- **`gerar_video_tcs`**: vinhetas curtas de abertura (`3s–5s` em `9:16`) para compor com `VarzeaReel` no Remotion em edições especiais/históricas.

---

## 2. Regra Obrigatória de Referência Visual (Realismo da Várzea)

1. **SEMPRE passe fotos reais de quadra, arquibancada e torcida paraense/nortista como referência visual** ao chamar `gerar_imagem_tcs` ou `gerar_video_tcs`.
2. **Por quê:** evitar que o modelo gere arenas europeias genéricas ou pisos sintéticos artificiais; manter a identidade autêntica do futsal de várzea (ginásio municipal cheio, pintura de quadra gasta, iluminação de refletor, energia de torcida colada na linha lateral).
3. Guarde as fotos reais de referência em `content-factory/assets/references/` antes de disparar o prompt.

---

## 3. Direção de Arte Obrigatória (Design System Varzea Futsal)

Todo prompt enviado ao `tcs-spy` deve respeitar a linguagem visual do portal:

- **Base escura editorial:** `#09090B` / `#121215` (contraste fotográfico documental, iluminação dramática real de ginásio à noite).
- **Acento cirúrgico:** `#BDFF06` (verde-lima elétrico usado apenas em detalhes pontuais — nunca saturar a cena inteira nem gerar estética neon cyberpunk).
- **Composição limpa para tipografia:** deixar área negativa/escura controlada para receber o monograma **VF**, placar ou título dos templates HTML/CSS e Remotion sem poluição visual.
- **Zero texto gerado por IA dentro da imagem** (toda tipografia Geist / Geist Mono e o logo VF são sobrepostos em vetor limpo pelos templates de `content-factory/templates/` e `content-factory/remotion/`).

---

## 4. Fluxo Padrão de Saída e Alimentação dos Templates

1. Salve todos os arquivos gerados pelo `tcs-spy` em `content-factory/assets/` usando nomes em inglês/kebab-case:
   - Capas: `content-factory/assets/cover-<slug>.png`
   - Vinhetas: `content-factory/assets/clip-<slug>.mp4`
2. Injete a capa gerada diretamente no Carrossel da Rodada:
   ```bash
   node content-factory/render-cards.js --moment-id=<UUID> --bg-image=content-factory/assets/cover-<slug>.png
   ```
3. Para Reels autorais (ou edições de arquivo histórico com vinheta `tcs-spy`):
   ```bash
   node content-factory/render-reel.js --moment-id=<UUID>
   # ou usando um vídeo local / gerado pelo tcs-spy:
   node content-factory/render-reel.js --moment-id=<UUID> --video=content-factory/assets/clip-<slug>.mp4
   ```
4. Os PNGs e MP4s finais prontos para postar no Instagram saem em `content-factory/output/` (ignorado pelo Git).
