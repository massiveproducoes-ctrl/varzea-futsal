# Especificação Funcional do Produto (v1.0)

## 1. Contexto

### 1.1 Problema
O futsal de várzea no Pará, na Região Norte e no Nordeste movimenta uma audiência expressiva por meio de torneios locais e regionais, atletas de destaque, ginásios tradicionais e criadores de conteúdo e transmissão independentes. Apesar dessa relevância cultural e esportiva, resultados de jogos, chaveamentos, premiações individuais e vídeos de lances permanecem fragmentados em perfis dispersos e desaparecem em 24 horas nos Stories ou se perdem em feeds guiados por algoritmos. Como consequência, torcedores não conseguem consultar um histórico confiável das competições, jogadores não acumulam um registro verificável de suas conquistas e criadores independentes perdem descoberta contínua de seus materiais.

### 1.2 Objetivo
Criar um portal **mobile-first** que combine placares e resultados limpos (no estilo simplificado de aplicativos de acompanhamento esportivo como SofaScore/FotMob) com uma vitrine prioritária de **vídeos verticais 9:16** (gols, edits, narrações, highlights, dribles, defesas e resenha), mapeando de forma integrada:
- Torneios, suas fases finais e jogos/desafios avulsos;
- Partidas e resultados validados;
- Equipes cadastradas de apoio para padronização de confrontos e pódios;
- Jogadores e seu histórico oficial de conquistas ("Passaporte da Várzea");
- Influenciadores e canais de mídia/transmissão independentes;
- Ginásios que sediam a cena.

---

## 2. Perfis de Usuário

| ID | Perfil | Descrição e Escopo de Atuação |
|---|---|---|
| **PU01** | **Visitante / Torcedor** | Consome placares, torneios, chaveamentos, perfis de jogadores, diretórios de mídias e ginásios e vídeos verticais 9:16 sem necessidade de login ou cadastro. |
| **PU02** | **Colaborador da Cena** | Jogador, torcedor, organizador de torneio, narrador ou criador que envia resultados de partidas, vídeos/lances ou informações da cena pelo formulário público sem criar conta, fornecendo obrigatoriamente evidência verificável (link ou print de prova). |
| **PU03** | **Curador / Admin** | Operador autorizado com acesso restrito ao painel administrativo para revisar provas enviadas, aprovar ou rejeitar submissões e manter a curadoria editorial de torneios, equipes, partidas, jogadores, canais, ginásios e vídeos. |

---

## 3. Histórias de Usuário

- **HU01 (PU01):** Como Visitante, quero abrir a página inicial no celular e ver imediatamente criadores/canais da cena, placares recentes filtráveis por recorte territorial (`PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`) e uma vitrine de vídeos verticais 9:16 por categoria, para acompanhar o melhor do futsal de várzea sem depender de Stories que expiram.
- **HU02 (PU01):** Como Visitante, quero navegar por um diretório de torneios e filtrar por região e status, para encontrar competições em andamento ou já encerradas na minha localidade.
- **HU03 (PU01):** Como Visitante, quero acessar a página de um torneio e ver pódio, elencos premiados, artilheiro, MVP, ginásio sede, canal de transmissão, chaveamento das fases finais e mural de vídeos, para ter o panorama completo da competição em um só lugar.
- **HU04 (PU01):** Como Visitante, quero abrir a página de uma partida e alternar entre Vídeos, Resumo e Chaveamento (quando aplicável), para ver o placar, assistir aos lances do jogo e entender como aquele resultado impactou a fase final.
- **HU05 (PU01):** Como Visitante, quero consultar o perfil de um jogador ("Passaporte da Várzea") com sua estante de troféus calculada automaticamente e seus clipes, para conhecer sua trajetória real e seus melhores lances.
- **HU06 (PU01):** Como Visitante, quero explorar o Radar da Cena dividido em Jogadores, Mídias/Influenciadores e Ginásios, para descobrir atletas, canais independentes que transmitem os jogos e quadras onde os torneios acontecem.
- **HU07 (PU02):** Como Colaborador da Cena, quero enviar um resultado de partida, um vídeo 9:16 ou uma atualização de torneio/jogador/canal/ginásio por um formulário simples e sem cadastro, anexando link ou print de prova com garantia de privacidade do meu contato e print, para contribuir com a memória da várzea.
- **HU08 (PU03):** Como Curador/Admin, quero visualizar uma fila organizada de envios pendentes com suas provas privadas e origem do dado, para validar a veracidade antes de publicar no portal.
- **HU09 (PU03):** Como Curador/Admin, quero corrigir dados incompletos durante a revisão e aprovar ou rejeitar uma submissão com motivo padronizado, para manter a qualidade e confiabilidade do acervo.
- **HU10 (PU03):** Como Curador/Admin, quero cadastrar e atualizar diretamente torneios, equipes, partidas (incluindo desafios avulsos), pódios com jogadores participantes, prêmios individuais, jogadores, canais, ginásios e vídeos, além de receber alertas para jogos presos em `AO VIVO`, para operar a curadoria com precisão.

---

## 4. Requisitos Funcionais

- **RF01 — Home Híbrida: Faixa de Criadores e Canais**
  A página inicial deve apresentar no topo uma faixa horizontal dedicada a criadores de conteúdo, influenciadores e canais de mídia/transmissão independentes, exibindo identificação visual, nome e UF/região, com acesso direto aos detalhes do canal ou criador. A ordenação padrão deve exibir primeiro os criadores marcados como **destaque editorial** pela curadoria, seguidos pelos criadores com vídeo publicado mais recentemente no portal (usando ordem alfabética como critério de desempate).

- **RF02 — Home Híbrida: Faixa de Jogos e Finais com Filtro Territorial**
  A página inicial deve exibir uma faixa de partidas em andamento (`AO VIVO`), finais, resultados recentes e jogos agendados em cartões compactos de placar (equipes com nome/sigla e escudo opcional, placar, fase/torneio ou indicação de desafio avulso, data/hora e UF), com filtro imediato por recorte territorial (`Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`) e navegação direta para a Página da Partida. A ordenação padrão deve seguir a prioridade: `AO VIVO` primeiro → partidas de fases finais encerradas mais recentes → demais partidas encerradas mais recentes → partidas agendadas mais próximas.

- **RF03 — Home Híbrida: Vitrine Prioritária de Vídeos Verticais (9:16)**
  A página inicial deve apresentar uma vitrine prioritária de vídeos em proporção vertical `9:16` com filtro por categoria (`Todos`, `Gols`, `Edits`, `Narrações`, `Highlights`, `Dribles`, `Defesas`, `Resenha`). Cada item deve exibir capa/prévia vertical, título curto, categoria, duração, vínculo contextual (torneio, partida ou jogador) e crédito visível ao criador/canal original. A ordenação padrão deve exibir primeiro os vídeos marcados como **destaque editorial**, seguidos por ordem cronológica de publicação (mais recentes primeiro).

- **RF04 — Diretório de Torneios**
  O portal deve disponibilizar uma tela de listagem de torneios com busca textual por nome ou cidade e filtros por recorte territorial (`Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`) e status (`Em andamento`, `Encerrado`, `Previsto`). Cada torneio listado deve informar nome, cidade/UF, período, status e equipe campeã (quando encerrado).

- **RF05 — Página do Torneio**
  Cada torneio deve possuir página dedicada exibindo:
  1. Cabeçalho com nome, edição/ano, cidade/UF, período e status;
  2. Pódio oficial (equipe campeã, equipe vice-campeã e terceiro lugar quando aplicável), com possibilidade de exibir os jogadores vinculados ao elenco campeão e vice daquela edição;
  3. Premiações individuais oficiais (Artilheiro e MVP, com link para o respectivo Perfil do Jogador quando cadastrado);
  4. Ginásio(s) sede e canal(is) de transmissão independente vinculados;
  5. Chaveamento das fases finais em jogo único (ex.: oitavas, quartas, semifinais, final e disputa de 3º lugar opcional) e, quando houver, lista simples de partidas da fase de grupos, todas com acesso às páginas das partidas;
  6. Mural de vídeos `9:16` vinculados ao torneio.

- **RF06 — Página da Partida**
  Cada partida (pertencente a um torneio ou cadastrada como jogo/desafio avulso) deve possuir página dedicada contendo cabeçalho de placar limpo (torneio ou rótulo de desafio avulso, fase quando aplicável, data, ginásio, status, equipes, placar regulamentar e placar de pênaltis quando houver) e abas navegáveis:
  1. **Vídeos:** clipes verticais `9:16` vinculados à partida;
  2. **Resumo:** registros principais da partida (gols com autores quando disponíveis, observações relevantes e crédito do canal que transmitiu/registrou o confronto);
  3. **Chaveamento:** visualização da posição do confronto dentro da chave das fases finais do torneio. Para partidas que não pertencem a uma fase eliminatória (partidas de fase de grupos ou jogos/desafios avulsos), a aba `Chaveamento` deve ser ocultada automaticamente, mantendo apenas `Vídeos` e `Resumo`.

- **RF07 — Perfil do Jogador ("Passaporte da Várzea")**
  Cada jogador deve possuir página de perfil estruturada como "Passaporte da Várzea", exibindo:
  1. Ficha básica (nome, apelido de quadra, posição, cidade/UF, equipe atual ou recente e links públicos opcionais);
  2. **Estante de Troféus calculada automaticamente**, consolidando títulos de campeão e vice-campeão (derivados dos elencos do pódio vinculados ao atleta em cada edição de torneio encerrado) e prêmios individuais (Artilheiro e MVP atribuídos em torneios encerrados), com referência clicável a cada torneio conquistado;
  3. Galeria de clipes `9:16` em que o jogador está vinculado.

- **RF08 — Radar da Cena**
  O portal deve oferecer a tela **Radar da Cena** organizada em três abas navegáveis, todas com busca por nome e filtro por recorte territorial (`Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`):
  1. **Jogadores:** listagem com acesso ao "Passaporte da Várzea" e resumo de títulos/prêmios;
  2. **Mídias/Influenciadores:** diretório de canais de transmissão, páginas de cobertura, narradores e criadores independentes, com especialidade, região de atuação, link externo principal e vídeos creditados no portal;
  3. **Ginásios:** catálogo de quadras e ginásios com cidade/UF, bairro/referência e relação de torneios e partidas sediados.

- **RF09 — Consumo e Atribuição de Vídeos Verticais**
  Ao selecionar qualquer vídeo `9:16` na Home, no mural do torneio, na Página da Partida, no Passaporte do Jogador ou no Radar da Cena, o portal deve exibir a reprodução incorporada em proporção vertical `9:16` sempre que a plataforma externa de origem permitir. Quando a plataforma de origem restringir a reprodução interna, o portal deve exibir a capa vertical `9:16` com um botão explícito para assistir no canal/publicação original. Em ambos os casos, devem constar categoria oficial, duração, entidades relacionadas e crédito explícito com link ao criador ou canal autor.

- **RF10 — Formulário Público de Envio com Prova**
  O portal deve disponibilizar um formulário acessível publicamente sem login para que o Colaborador da Cena envie contribuições tipificadas (resultado de partida de torneio ou desafio avulso, vídeo/lance `9:16` via link público externo, torneio, jogador, canal/influenciador ou ginásio). O formulário deve exigir informações mínimas do item enviado, **ao menos um comprovante verificável (link público ou print/imagem de prova)** e nome/contato opcional do colaborador, registrando automaticamente o status inicial como `Pendente` e a **origem do dado** no modelo de submissões. Prints de prova e contato do colaborador devem permanecer estritamente privados para uso exclusivo da curadoria.

- **RF11 — Painel Admin de Aprovação (Fila de Curadoria)**
  O portal deve oferecer um painel restrito ao Curador/Admin contendo fila de submissões filtrável por status (`Pendente`, `Aprovada`, `Rejeitada`), tipo de contribuição e origem do dado. Para cada submissão, o curador deve conseguir inspecionar o link ou print de prova privado e o contato opcional do colaborador, editar/normalizar campos antes da publicação, aprovar (criando ou atualizando a entidade oficial correspondente no portal) ou rejeitar selecionando um **motivo padronizado** (`Prova ilegível ou insuficiente`, `Link inacessível ou expirado`, `Submissão duplicada`, `Informação conflitante com fonte oficial` ou `Conteúdo fora do escopo do portal`) com observação interna opcional. O painel também deve exibir alerta visual de curadoria para qualquer partida que permaneça com status `AO VIVO` há mais de 3 horas.

- **RF12 — Gestão Editorial Administrativa**
  O painel restrito ao Curador/Admin deve permitir criar, editar e remover/ocultar diretamente registros oficiais de:
  - Torneios, chaveamentos de fases finais, pódios (incluindo vínculo da lista de jogadores participantes das equipes campeã e vice da edição) e prêmios individuais (Artilheiro e MVP);
  - **Equipes** como entidade cadastral simples de apoio (nome oficial, abreviação/sigla, cidade/UF e escudo opcional), reutilizável entre torneios e partidas;
  - Partidas (de torneios ou jogos/desafios avulsos) e seus placares/resumos;
  - Jogadores, canais/influenciadores, ginásios e vídeos `9:16` (incluindo marcação de destaque editorial na Home).
  Registros criados diretamente pelo painel devem registrar automaticamente a origem do dado como curadoria manual.

---

## 5. Regras de Negócio

- **RN01 — Acesso Público para Consumo e Moderação Obrigatória para Publicação**
  Todo conteúdo oficial aprovado é visível sem login ou cadastro para qualquer Visitante. Nenhuma submissão recebida via Formulário Público pode aparecer diretamente nas telas públicas do portal antes da aprovação explícita de um Curador/Admin.

- **RN02 — Prova Obrigatória, Privacidade e Rastreabilidade de Origem nas Submissões**
  Toda submissão pública deve conter obrigatoriamente pelo menos uma evidência verificável: um link público de prova (postagem, vídeo, transmissão ou tabela oficial do torneio) ou um print/imagem comprobatória. Prints de prova e dados de contato do colaborador são **estritamente privados** (restritos ao Painel Admin e nunca exibidos ao público). O modelo de submissões deve obrigatoriamente armazenar o campo de link/print de prova e o campo de **origem do dado** (contemplando na v1.0 submissão comunitária e curadoria manual, já estruturado para aceitar origens automatizadas futuras da Etapa 2 sem redesenho do fluxo de aprovação).

- **RN03 — Cálculo Automático e Auditável da Estante de Troféus**
  A Estante de Troféus no "Passaporte da Várzea" não pode ser preenchida como texto livre desvinculado. Suas contagens e badges devem ser calculadas automaticamente a partir de torneios com status `Encerrado`:
  - **Títulos coletivos (Campeão e Vice):** derivados exclusivamente da vinculação explícita do jogador ao elenco da equipe campeã ou vice-campeã naquela edição do torneio, permitindo que o mesmo atleta acumule conquistas por equipes diferentes ao longo de sua trajetória;
  - **Prêmios individuais (Artilheiro e MVP):** derivados exclusivamente da atribuição oficial do jogador no torneio encerrado.
  Qualquer correção editorial no torneio de origem deve refletir imediatamente na Estante de Troféus dos atletas afetados.

- **RN04 — Origem Externa, Classificação Estrita e Crédito Obrigatório de Vídeos 9:16**
  Na v1.0, todo vídeo publicado no portal deve ser referenciado exclusivamente por **link público externo** (acompanhado de capa/prévia vertical `9:16`), pertencer obrigatoriamente a uma das sete categorias oficiais (`Gols`, `Edits`, `Narrações`, `Highlights`, `Dribles`, `Defesas`, `Resenha`) e exibir crédito visível com link ao criador ou canal de origem (não é permitida publicação de vídeo sem atribuição de fonte).

- **RN05 — Recorte Territorial Padronizado e Herança de UF da Partida**
  Toda entidade geográfica do portal (torneio, equipe, ginásio, jogador e canal) deve possuir UF brasileira válida. Os filtros territoriais do portal devem oferecer:
  - `Todos` (sem restrição de UF);
  - Seleção individual para `PA`, `AP` e `AM`;
  - Agrupamento `NE`, reunindo exclusivamente os 9 estados da Região Nordeste (`AL`, `BA`, `CE`, `MA`, `PB`, `PE`, `PI`, `RN`, `SE`);
  - Agrupamento `Outros (NO/BR)`, reunindo os demais estados do Norte (`AC`, `RO`, `RR`, `TO`) e as demais UFs brasileiras.
  A UF utilizada para exibir e filtrar uma **partida** na Home deve ser herdada da UF do **ginásio sede**; caso a partida não tenha ginásio informado, herda a UF do **torneio** (ou a UF registrada diretamente na partida, no caso de desafio avulso sem ginásio).

- **RN06 — Ciclo de Vida de Partidas, Formatos de Jogo e Controle de `AO VIVO`**
  Toda partida na v1.0 ocorre em **jogo único** e assume um único status por vez: `Agendada`, `AO VIVO`, `Encerrada`, `Adiada` ou `Cancelada`. O status `AO VIVO` representa indicação editorial manual de jogo em andamento (sem atualização minuto a minuto) e deve gerar alerta interno no Painel Admin caso permaneça ativo por mais de 3 horas sem encerramento. Em confrontos eliminatórios de fase final encerrados com empate no tempo regulamentar, o registro do resultado dos pênaltis ou critério oficial de desempate é obrigatório para avançar a equipe vencedora no chaveamento. Partidas de fase de grupos e jogos/desafios avulsos não integram chaveamento eliminatório.

---

## 6. Casos de Borda

- **CB01 — Link externo de vídeo expirado, privado ou bloqueado para reprodução interna:** Se a plataforma de origem bloquear reprodução incorporada, o portal deve apresentar automaticamente a capa `9:16` com botão para assistir no canal original (`RF09`). Se o link ficar indisponível/removido na origem, o cartão não deve quebrar o layout da tela; deve exibir estado informativo de indisponibilidade e permitir ao Curador/Admin substituir o link ou ocultar o item.
- **CB02 — Envio duplicado do mesmo resultado ou vídeo:** Caso múltiplos colaboradores submetam o mesmo placar ou o mesmo lance, o painel de curadoria deve permitir ao Curador/Admin rejeitar a duplicata com o motivo padronizado `Submissão duplicada` sem duplicar a partida ou o vídeo no portal.
- **CB03 — Empate em partida eliminatória sem pênaltis informados:** Se uma submissão de partida de mata-mata trouxer placar empatado sem desempate informado, o Curador/Admin não pode avançar automaticamente uma equipe no chaveamento até confirmar e registrar os pênaltis ou o critério oficial.
- **CB04 — Jogador conhecido apenas por apelido ou com homônimos:** Na várzea é comum haver atletas com o mesmo apelido em cidades diferentes; o portal deve distinguir jogadores exibindo apelido acompanhado de nome (quando disponível) e cidade/UF no Radar da Cena e na seleção de vínculos do painel administrativo.
- **CB05 — Torneio encerrado sem todos os dados opcionais:** Caso um torneio histórico não tenha registro confirmado de terceiro lugar, lista completa de atletas do pódio, MVP ou transmissão oficial, a Página do Torneio deve exibir normalmente os blocos confirmados e omitir ou sinalizar de forma limpa os campos sem informação, sem exibir erros.
- **CB06 — Filtro territorial ou categoria sem registros:** Quando o visitante filtrar a Home, o Diretório de Torneios ou o Radar da Cena por uma combinação sem resultados (ex.: `AP` + categoria `Defesas` ou `Outros (NO/BR)` sem torneios cadastrados), o portal deve exibir um estado vazio claro em português com chamada direta para o Formulário Público de Envio.
- **CB07 — Submissão pública sem prova ou com link/arquivo inválido:** Se o colaborador tentar enviar o formulário sem preencher link nem anexar print de prova, ou informar formato inválido, o envio deve ser bloqueado com orientação clara sobre o campo obrigatório.
- **CB08 — Alteração retroativa de pódio, elenco campeão/vice ou prêmio individual:** Se o Curador/Admin corrigir o elenco campeão/vice, o artilheiro ou o MVP de um torneio já encerrado, a Estante de Troféus dos jogadores afetados deve refletir a atualização automaticamente, removendo créditos indevidos e atribuindo aos atletas corretos.
- **CB09 — Partida de fase de grupos ou desafio avulso acessada pelo visitante:** Ao abrir a Página da Partida de um jogo que não faz parte de fase eliminatória, a aba `Chaveamento` não deve ser exibida, garantindo que o visitante navegue apenas entre `Vídeos` e `Resumo` sem telas vazias quebradas.
- **CB10 — Partida deixada em `AO VIVO` após o término real:** Se um jogo permanecer com status `AO VIVO` por mais de 3 horas, o Painel Admin deve destacá-lo com alerta visual para que o Curador/Admin atualize o placar e altere o status para `Encerrada`, `Adiada` ou `Cancelada`.

---

## 7. Critérios de Aceite

- **CA01 (RF01, RF02, RF03):** Ao acessar a Home em tela móvel sem realizar login, o Visitante visualiza: (a) faixa de criadores/canais ordenada por destaque editorial e recência; (b) faixa de jogos/finais ordenada por `AO VIVO` → fases finais recentes → encerrados recentes → agendados próximos, com filtro funcional (`Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`); e (c) vitrine de vídeos `9:16` ordenada por destaque editorial e recência, filtrável pelas sete categorias oficiais.
- **CA02 (RF02, RF04, RF08, RN05):** Ao selecionar `NE`, são exibidos exclusivamente registros vinculados às 9 UFs do Nordeste; ao selecionar `PA`, `AP` ou `AM`, apenas registros da respectiva UF; ao selecionar `Outros (NO/BR)`, apenas registros das demais UFs brasileiras (incluindo `AC`, `RO`, `RR` e `TO`). A UF da partida na Home corresponde à UF do ginásio sede (ou do torneio/partida na ausência de ginásio).
- **CA03 (RF03, RF09, RN04, CB01):** Todo vídeo exibido nas vitrines e murais origina-se de link público externo, preserva apresentação vertical `9:16`, exibe categoria oficial, duração e crédito visível do criador/canal, reproduzindo incorporado quando suportado pela origem ou exibindo capa `9:16` com ação para o canal original quando houver bloqueio.
- **CA04 (RF04, RF05):** Ao selecionar um torneio no Diretório de Torneios, o Visitante acessa a Página do Torneio contendo pódio (com elencos campeão/vice quando vinculados), artilheiro, MVP, ginásio, canal de transmissão, chaveamento das fases finais (e lista de jogos de fase de grupos quando houver) e mural de vídeos associados.
- **CA05 (RF06, RN06, CB09):** Ao selecionar uma partida eliminatória, o Visitante visualiza o cabeçalho de placar (incluindo pênaltis quando aplicável) e alterna entre as abas `Vídeos`, `Resumo` e `Chaveamento`. Ao selecionar uma partida de fase de grupos ou desafio avulso, a aba `Chaveamento` é ocultada automaticamente e apenas `Vídeos` e `Resumo` são exibidas.
- **CA06 (RF07, RN03, CB08):** Ao acessar o "Passaporte da Várzea" de um jogador vinculado ao elenco campeão ou vice de torneios encerrados (mesmo por equipes diferentes) ou premiado como Artilheiro/MVP, sua Estante de Troféus calcula e exibe automaticamente esses reconhecimentos e reflete imediatamente qualquer edição feita pela curadoria no torneio.
- **CA07 (RF08):** No Radar da Cena, o Visitante alterna entre as abas `Jogadores`, `Mídias/Influenciadores` e `Ginásios`, aplicando busca por nome e filtro territorial (`Todos`, `PA`, `AP`, `AM`, `NE`, `Outros (NO/BR)`) com resultados consistentes em cada aba.
- **CA08 (RF10, RN01, RN02, CB07):** Um Colaborador da Cena consegue enviar uma contribuição pelo Formulário Público sem login apenas quando informa os campos obrigatórios e ao menos um link ou print de prova; o registro é salvo como `Pendente` com origem registrada como submissão comunitária, não aparece nas telas públicas até aprovação e mantém print e contato estritamente privados.
- **CA09 (RF11, RN01, RN02, CB02):** Um Visitante sem credencial administrativa não consegue acessar o Painel Admin; um Curador/Admin autenticado visualiza a fila de submissões com a prova privada, o contato opcional e a origem do dado, podendo editar, aprovar (tornando o conteúdo visível no portal) ou rejeitar selecionando um motivo padronizado.
- **CA10 (RF11, RF12, RN06, CB10):** O Curador/Admin consegue criar e editar diretamente torneios, equipes de apoio, partidas (de torneio e desafios avulsos), chaveamentos, pódios com jogadores participantes, premiações individuais, jogadores, canais, ginásios e vídeos (com destaque editorial), além de visualizar alerta no painel para qualquer jogo com status `AO VIVO` há mais de 3 horas.
- **CA11 (CB06):** Qualquer combinação de filtro ou busca sem resultados exibe estado vazio informativo em português com atalho para o Formulário Público de Envio.
- **CA12 (Preparação Futura):** O registro de submissões preserva explicitamente o campo de link/print de prova e o campo de origem do dado, estando pronto para receber fontes automatizadas nas etapas futuras sem exigir reestruturação do fluxo de curadoria da v1.0.

---

## 8. Fora de Escopo (v1.0)

Os itens abaixo estão **explicitamente excluídos da versão 1.0** e não devem ser implementados nesta entrega:

- **FE01 — Login e cadastro para público geral:** Visitantes e Colaboradores da Cena não criam contas, perfis autenticados, favoritos persistentes ou comentários; apenas o perfil Curador/Admin possui acesso autenticado.
- **FE02 — Mapa de calor:** Não haverá visualização espacial de movimentação ou zonas de atuação em quadra para atletas ou partidas.
- **FE03 — Notas algorítmicas de atletas:** Não haverá cálculo automático de nota de desempenho (ex.: nota de 0 a 10 por partida) nem ranking algorítmico de jogadores.
- **FE04 — Placar minuto a minuto em tempo real:** Não haverá cronômetro sincronizado ao vivo nem atualização lance a lance automática durante as partidas; placares e status `AO VIVO` são atualizados manualmente pela curadoria.
- **FE05 — Hospedagem nativa pesada de vídeos:** O portal não funcionará como plataforma própria de envio, armazenamento, transcodificação ou distribuição de arquivos de vídeo; na v1.0 todos os vídeos verticais `9:16` são referenciados exclusivamente a partir de links públicos externos, mantendo os créditos nos canais de origem.
- **FE06 — Automação de coleta (scraping) e curadoria por IA (Etapa 2):** Não haverá captura automatizada de redes sociais nem extração de placares/lances por inteligência artificial na v1.0. *Restrição de preparação:* o modelo de submissões da v1.0 já contempla campos para **link/print de prova** e **origem do dado**, permitindo conectar essa etapa futuramente na mesma fila de curadoria.
- **FE07 — Geração automática de posts sociais (Etapa 3):** Não haverá criação automatizada de artes, cards ou publicações para redes sociais a partir dos placares e resultados na v1.0.
- **FE08 — Página pública e diretório de Equipes:** Equipes existem na v1.0 apenas como entidade cadastral de apoio gerenciada pela curadoria para padronizar placares, chaveamentos e pódios; não haverá página pública individual de equipe nem aba dedicada de equipes no Radar da Cena.
- **FE09 — Tabelas de pontos corridos e confrontos ida e volta com placar agregado:** Na v1.0 não haverá cálculo automático de pontuação/saldo de gols de fase de grupos nem regras de placar agregado entre duas partidas; confrontos são registrados em jogo único.
