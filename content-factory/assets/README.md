# Acervo Local de Fotos de Referência — Content Factory

Esta pasta armazena fotografias reais de quadras, ginásios, equipes e torcidas da várzea paraense/norte-nordeste usadas na produção de capas de carrosséis e artes editoriais.

## Convenção de Pastas

```text
content-factory/assets/photos/<torneio>/<ano>/
  ├── quadra-lotada.jpg
  ├── elenco-campeao.jpg
  └── comemoracao-gol.png
```

Exemplo:
- `content-factory/assets/photos/serie-a-benevides/2026/abertura.jpg`
- `content-factory/assets/photos/copa-ouro-itaituba/2019/final-ginasio.jpg`

## Regra Editorial Obrigatória (Geração com IA Visual)

Sempre que utilizar `gerar_imagem_tcs` ou `gerar_video_tcs` para criar capas, cartazes ou vinhetas:

1. **Use sempre uma foto real da pasta `photos/` como imagem de referência** para preservar autenticidade de uniformes, iluminação de ginásio, arquibancadas e identidade regional.
2. **Nunca gere fotos artificiais "genéricas de futebol europeu"** sem referência local da várzea.
3. Os arquivos dentro de `content-factory/assets/photos/**` ficam **ignorados pelo Git** (`.gitignore`) para não inflar o repositório; apenas este `README.md` é versionado.

## Uso nos scripts locais

```bash
# Validar execução sem abrir navegador (smoke test)
node content-factory/render-cards.js --dry-run

# Gerar carrossel com foto real de capa
node content-factory/render-cards.js --demo --bg-image=content-factory/assets/photos/serie-a-benevides/2026/abertura.jpg
```
