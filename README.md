# Plexi

**Vários terminais juntos, que não morrem quando a janela fecha. Feito para quem roda vários agentes de IA e servidores ao mesmo tempo.**

O Plexi junta terminais lado a lado, em abas, com o [tmux](https://github.com/tmux/tmux) por trás: cada
painel é uma sessão do tmux, então se o app fechar, travar ou for reiniciado, tudo continua rodando e
volta exatamente onde estava. Em cima disso vêm um painel dos agentes (Claude Code e afins), uma IDE
leve que junta os erros de todos os terminais, acesso pelo celular e um visual neutro que dá para
personalizar inteiro, se você quiser.

![Plexi com três terminais](docs/plexi.png)

## O que tem

**Terminais**
- **Não morrem**: cada painel é uma sessão do tmux num servidor só do Plexi. Fechou o app? Abre de novo e está tudo lá.
- **Divisões e abas**: divide ao lado e embaixo, arrasta a divisória, troca painéis de lugar arrastando o cabeçalho, maximiza.
- **Nome, cor e git** em cada painel: branch, mudanças, commits à frente/atrás.
- **Layouts salvos**: uma aba inteira (pastas e comandos de cada painel) abre com um clique.
- **Comandos favoritos** a um clique, no painel atual ou num novo.
- **Mandar para vários**: o que você digita vai para todos os painéis da aba (⌥⌘I).
- **Buscar em todos os terminais** (⇧⌘F), até 5.000 linhas de cada, e pular direto para o resultado.
- **Arrastar arquivo** para o terminal cola o caminho.

**Agentes**
- **Painel de agentes** (⇧⌘A): quem está trabalhando, quem pede você, quem terminou, há quanto tempo, a pasta, o branch e o último pedido. Responda dali mesmo.
- **Avisos exatos** pelos hooks do Claude Code, com notificação do macOS, contador no Dock e som (opcional).

**IDE leve** (⌘E)
- Árvore de arquivos e editor (o mesmo motor do VS Code), carregado só quando você abre.
- **Problemas**: os erros de tsc, eslint, Next, Node e afins que aparecem em qualquer terminal viram uma lista; clicou, abre na linha certa, com sublinhado no editor.
- **⌘-clique em `arquivo:linha`** no terminal abre no editor (ou no VS Code, se preferir).

**Celular** (app para Android e iPhone)
- Pareie pelo QR code ou **entre com o GitHub**: o app acha seus Macs de qualquer lugar, sem estar na mesma rede.
- Veja os agentes (quem trabalha, quem pede você), abra qualquer terminal, digite e responda o Claude.
- **Notificação** no celular quando um agente termina ou pede você; tocar abre o terminal certo.
- **Cifrado de ponta a ponta** (NaCl) direto ou pelo relay; celular novo pela conta só entra com a sua aprovação no Mac, conferindo um código de 6 dígitos.
- Sem app? Também abre no navegador do celular (QR com chave secreta, só no Tailscale ou no Wi-Fi de casa).

**Qualquer shell**
- Cada painel pode abrir em zsh, bash, fish, sh, Nushell, PowerShell… (os que estiverem instalados). Escolha um padrão no Estúdio ou um por painel na paleta (⌘K).
- O cabeçalho mostra o que está rodando com nome amigável: Node, Python, Docker, SSH, Vim, Git, Claude…

**Do seu jeito (opcional)**
- O padrão é neutro e sóbrio. No Estúdio (⌘,) dá para trocar tudo: 9 modelos prontos, vidro, imagem de fundo (e um tema montado com as cores dela), animações em ASCII, efeitos, 8 estilos de movimento, letreiro e animação de entrada, sons, fonte e cores do terminal.
- Ou peça para a IA: "deixa mais escuro com detalhes em verde" e o Claude Code edita os arquivos do Plexi.

**Leve**
- Placa de vídeo nos terminais quando o fundo é opaco; abas escondidas não desenham; nada consulta nada com a janela escondida; o editor só carrega quando é aberto.

![Estúdio de personalização](docs/estudio.png)

## Baixar

Na página de [Releases](https://github.com/ChaconLucas/plexi/releases):

- **Mac (Apple Silicon)**: `Plexi-<versão>-mac.zip`. Descompacte e arraste para Aplicativos. O app não é assinado pela Apple: na primeira vez o macOS bloqueia; vá em Ajustes do Sistema → Privacidade e Segurança → **Abrir mesmo assim**. Precisa do tmux (`brew install tmux`).
- **Android**: `Plexi-<versão>.apk`. Abra no celular e permita instalar de fora da loja.
- **iPhone**: em breve pelo TestFlight.

## Gerar você mesmo

Precisa de macOS (Apple Silicon), [Node.js](https://nodejs.org) 20+ e tmux.

```sh
brew install tmux
git clone https://github.com/ChaconLucas/plexi.git
cd plexi
npm install
npm run app     # gera o Plexi.app e instala em /Applications (ou: npm start)
```

Testes (cifra, pareamento, relay, travas do editor e leitura de erros):

```sh
npm test
```

App do celular (Android):

```sh
cd celular-app
npm install
npm run apk     # precisa do Android SDK e do Java 17; assina com a sua própria chave
```

Relay (para o login com GitHub): veja [relay/README.md](relay/README.md).

## Atalhos

| Ação | Tecla |
|---|---|
| Dividir ao lado / abaixo | ⌘D / ⇧⌘D |
| Fechar painel | ⌘W |
| Nova aba / ir para a aba N | ⌘T / ⌘1…9 |
| Maximizar painel / modo foco | ⇧⌘↩ / ⌥⌘↩ |
| Mudar de painel | ⌥⌘ + setas |
| Agentes / Buscar / Editor | ⇧⌘A / ⇧⌘F / ⌘E |
| Favoritos / Mandar para vários | ⇧⌘C / ⌥⌘I |
| Paleta de comandos | ⌘K |
| Estúdio | ⌘, |
| Chamar o Plexi de qualquer app | ⌃⌥Espaço |

Todos os atalhos mudam no `config.json`.

## Avisos exatos do Claude Code

Ligue o `bin/plexi-avisar` nos hooks do Claude Code (`~/.claude/settings.json`). Fora do Plexi ele não faz nada.

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar inicio" }] }],
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar trabalhando" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar pede" }] }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar pronto" }] }]
  }
}
```

Sem os hooks, o Plexi adivinha pelo movimento do terminal.

## Personalizar à mão (ou com qualquer IA)

Tudo mora em `~/.config/plexi/` e o Plexi recarrega sozinho quando um arquivo muda: `tema.json` (tokens de
design), `estilo.css` (CSS livre), `config.json` (atalhos, avisos, sons, janela, celular, editor),
`layouts.json`, `favoritos.json` e `temas/`. O `LEIA-ME-IA.md` dessa pasta explica cada token, feito
para uma IA ler e editar.

## Como funciona

- **Electron** com [xterm.js](https://xtermjs.org) e [node-pty](https://github.com/microsoft/node-pty); cada painel roda `tmux attach` numa sessão própria (`tmux -L plexi`).
- Editor: [Monaco](https://microsoft.github.io/monaco-editor/). Celular: HTTP + WebSocket ([ws](https://github.com/websockets/ws)) com chave secreta.
- Sem conta, sem telemetria. Tudo local.

## Segurança

Veja o [SECURITY.md](SECURITY.md): isolamento da janela, fuses do Electron, editor limitado à sua pasta e sem pastas de chaves, e o celular com chave secreta, só no Tailscale, conferência de origem, bloqueio de tentativas e modo só olhar.

## Licença

MIT
