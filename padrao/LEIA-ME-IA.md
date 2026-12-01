# Plexi: guia para quem for personalizar (pessoa ou IA)

O Plexi é um app de terminais: vários terminais lado a lado, com o tmux por trás.
Tudo o que é visual ou comportamento mora **nesta pasta** (`~/.config/plexi/`) e o Plexi
**recarrega sozinho** quando um arquivo muda. Não precisa reiniciar.

Escreva em português do Brasil. Se o pedido for vago, prefira o estilo do tema atual
(cores, vidro e brilho) e mude só o necessário.

## Arquivos

| Arquivo | Para quê |
|---|---|
| `tema.json` | Tokens de design: cores, vidro, forma, fontes, cores do terminal. **Comece por aqui.** |
| `estilo.css` | CSS livre por cima de tudo, para o que os tokens não cobrem. |
| `config.json` | Atalhos, avisos, comportamento do terminal, filtro dos servidores, comando da IA. |
| `layouts.json` | Layouts salvos (árvore de divisões com nome, cor, pasta e comando de cada painel). |
| `favoritos.json` | Comandos favoritos: lista de `{ nome, comando, onde }` (`onde`: `atual` ou `novo`). |
| `temas/*.json` | Modelos prontos (visual inteiro). Quem tiver o mesmo formato do `tema.json` aparece no Estúdio. |
| `fundos/` | Imagens de fundo escolhidas no Estúdio. |
| `tmux.conf` | Configuração do tmux do Plexi (só vale para sessões novas). |
| `estado.json` | Abas e painéis abertos agora. **Não edite**: o Plexi reescreve o tempo todo. |

## tema.json

- Cores aceitam `#RRGGBB`, `#RRGGBBAA` ou `rgba(...)`. Transparência deixa o vidro aparecer.
- `cores.*`: interface. `fundo` é a janela, `superficie` são abas e cabeçalhos, `superficieForte` são
  gavetas e menus, `destaque`/`destaque2` são os acentos (o gradiente vai de um ao outro), `foco` é a borda do painel ativo.
- `paineis`: lista de cores oferecidas para pintar cada painel.
- `vidro.vibrancia`: liga ou desliga o desfoque nativo do macOS atrás da janela. `vidro.desfoque` é o
  blur (px) das gavetas e menus, e `vidro.brilho` (0–1) é o reflexo no topo dos cabeçalhos.
- `forma.*`: raio dos cantos, espaço entre painéis, espessura da borda de foco, alturas (px).
- `fonte.*`: fonte da interface. `terminal.fonte` e `terminal.tamanho` são a fonte do terminal.
- `terminal.cursor`: `bar`, `block` ou `underline`. `terminal.opacidadeInativo`: 0–1 para os painéis sem foco.
- `terminal.cores`: fundo, texto, cursor, seleção e as 16 cores ANSI (`preto`…`brancoClaro`).
- `animacao.duracaoMs`: duração das transições.
- `vidro.opacidade` / `vidro.opacidadePaineis` (0–1): quanto a janela e os painéis tapam o que está atrás
  (menor = mais transparente). `vidro.desfoqueDoMac` (true/false) desfoca o que está atrás da janela;
  `vidro.material`: `under-window`, `hud`, `fullscreen-ui`, `sidebar`, `popover`, `menu`, `sheet`.
  `vidro.desfoquePaineis` (px) desfoca atrás de cada painel.
- `fundo.imagem`: caminho absoluto de uma imagem (as escolhidas ficam em `fundos/`). Com
  `imagemOpacidade`, `imagemDesfoque`, `imagemBrilho`, `imagemSaturacao`, `imagemAjuste` (`cover`, `contain`,
  `repeat`) e `imagemMovimento` (`parado`, `kenburns`, `flutuar`, `respirar`).
- `fundo.ascii`: animação em ASCII atrás de tudo: `nenhum`, `estrelas`, `matrix`, `ondas`, `chuva`, `neve`,
  `pontos` (reage ao mouse), `fogo`, `vida` (jogo da vida), `constelacao`. Com `asciiOpacidade`,
  `asciiVelocidade`, `asciiTamanho` (px) e `asciiCaracteres` (troca os caracteres, ex.: `"01"`, `"░▒▓█"`).
- `fundo.gradiente` (true/false) com `gradienteCores` (3 cores), `gradienteOpacidade`, `gradienteVelocidade` (s por ciclo).
- `efeitos`: `scanlines` (true/false), `vinheta` (0–0.9), `granulado` (0–0.4), `brilhoTexto` (px).
- `movimento.modelo`: `nenhum`, `suave`, `mola`, `deslizar`, `zoom`, `elastico`, `retro`, `glitch`.
  `movimento.velocidade`: multiplicador (2 = duas vezes mais rápido).
- `ascii.entrada`: animação quando um terminal novo abre: `nenhuma`, `decodificar`, `digitando`, `matrix`,
  `boot`, `brilho`, `explosao`. `ascii.estilo` do letreiro: `bloco`, `sombra`, `compacto`, `blocoClaro`, `hash`,
  `pontos`, `estrelas`, `sombreado`. `ascii.texto` e `ascii.subtitulo` aceitam `{nome}`, `{pasta}`, `{hora}`, `{aba}`.
  `ascii.duracaoMs`. `ascii.abertura` (true/false), `ascii.textoAbertura` e `ascii.frase`: a tela ao abrir o app.

**Todo token vira variável CSS** com o caminho ligado por hífen:
`cores.destaque` → `--cores-destaque`, `forma.raio` → `--forma-raio` (número puro; use
`calc(var(--forma-raio) * 1px)`), `terminal.cores.fundo` → `--terminal-cores-fundo`.
Você pode **criar tokens novos** no `tema.json` e usá-los no `estilo.css`.

## estilo.css: classes da interface

- `.barra-abas`, `.aba`, `.aba.ativa`, `.aba .ponto`, `.barra-acoes`, `.botao`
- `.area`, `.divisao.h` (lado a lado), `.divisao.v` (empilhado), `.alca` (arrastar o tamanho)
- `.painel`, `.painel.focado`, `.painel.com-aviso`, `.painel[data-cor]` (a cor fica em `--cor-painel`)
- `.cabecalho`, `.cabecalho .nome`, `.cabecalho .detalhe`, `.cabecalho .acoes`
- `.corpo` (onde fica o terminal), `.encerrado` (aviso de sessão encerrada)
- `.gaveta` (servidores, layouts), `.gaveta.estudio` (personalizar), `.paleta` (Cmd+K), `.aviso-rapido` (toasts)
- `.fundo-imagem`, `#fundo-ascii`, `.fundo-gradiente` (camadas do fundo), `.efeitos .scanlines/.vinheta/.granulado`
- `.entrada-ascii .letreiro` e `.legenda` (animação de entrada), `.abertura` (tela ao abrir), `.entrando` (classe do movimento)

## config.json

- `atalhos`: ação → tecla no formato do Electron (`Cmd+Shift+D`, `Cmd+Alt+Left`, `F2`…).
- `terminal.opcaoComoMeta`: Option vira Meta (Alt) no terminal.
- `terminal.shiftEnter`: o que o Shift+Enter manda (o padrão `\u001b\r` faz quebra de linha no Claude Code).
- `terminal.placaDeVideo`: `"auto"` (padrão: liga a placa de vídeo quando o fundo do terminal é opaco), `true` ou `false`.
- `avisos.programas`: regex dos programas que ganham aviso quando param (Claude aparece como versão, ex.: `2.1.334`).
- `avisos.silencioMs` / `avisos.trabalhoMinimoMs`: quanto tempo parado / trabalhando para avisar.
- `servidores.ignorar`: começo do nome dos programas que não aparecem na lista de servidores.
- `ia.comando`: comando que roda o pedido de personalização (`$PLEXI_PEDIDO` traz o pedido).
  Pode trocar por outra IA, ex.: `codex exec --full-auto "$PLEXI_PEDIDO"`.

- `sons`: `ligado`, `estilo` (`sino`, `gota`, `moeda`, `acorde`, `oitoBits`, `suave`, `clique`), `volume` (0–1), `terminou`, `pede`.
- `janela`: `atalhoGlobal` (ex.: `Ctrl+Alt+Space`, vazio desliga), `estiloQuake` (desce do topo), `alturaQuake` (0–1).
- `celular`: `rede` (`tailscale` ou `local`), `porta`, `somenteLeitura`, `desligarSemUsoMin`. A chave secreta do celular **não** fica nesta pasta.
- `editor`: `largura` (0.25–0.85 da janela), `fonteTamanho`, `abrirNoVSCode` (⌘-clique abre no VS Code).

## Regras

- Mantenha os JSON válidos (sem comentários e sem vírgula sobrando). Se quebrar, o Plexi avisa e mantém o anterior.
- Mude só o que foi pedido e diga em 1–3 frases o que mudou.
- Não mexa em `estado.json`.
- O visual padrão é neutro e profissional; só deixe chamativo se o pedido disser.
