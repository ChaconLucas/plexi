# Plexi

**Vários terminais juntos num app de vidro, que não morrem quando a janela fecha.**

O Plexi junta vários terminais lado a lado, em abas, com o [tmux](https://github.com/tmux/tmux) por trás:
cada painel é uma sessão do tmux, então se o app fechar, travar ou for reiniciado, tudo continua
rodando e volta exatamente onde estava. Por cima disso vem um visual 100% personalizável, com
temas, fundo animado em ASCII, imagem, movimento e uma IA que muda o visual pelo que você pedir.

Feito para quem roda vários agentes de IA (Claude Code, Codex…) e servidores ao mesmo tempo.

![Plexi com três terminais](docs/plexi.png)

## O que tem

- **Terminais que não morrem**: cada painel é uma sessão do tmux num servidor só do Plexi. Fechou o app? Abre de novo e está tudo lá.
- **Divisões e abas**: divide ao lado e embaixo, arrasta a divisória, troca painéis de lugar arrastando o cabeçalho, joga um painel para outra aba, maximiza.
- **Nome e cor** em cada painel e em cada aba.
- **Layouts salvos**: uma aba inteira (pastas e comandos de início de cada painel) abre com um clique.
- **Servidores ligados**: lista o que está escutando em cada porta, mostra de qual painel nasceu, abre no navegador e desliga (levando junto o `npm exec`/`pnpm exec`).
- **Avisos do Claude Code**: o painel acende quando o Claude termina ou pede atenção, com notificação do macOS e contador no Dock.
- **Paleta de comandos** (⌘K): todas as ações, painéis, layouts, temas e sessões soltas do tmux.
- **Estúdio de personalização** (⌘,):
  - 8 modelos prontos (Roxo e rosa, Synthwave, Matrix, CRT Retrô, Aurora, Brasa, Grafite, Papel) e um botão que sorteia um visual;
  - vidro: transparência da janela e dos painéis, desfoque nativo do macOS;
  - fundo: imagem sua (com desfoque, brilho e movimento), gradiente animado e 9 animações em ASCII (estrelas, matrix, ondas, chuva, neve, pontos que seguem o mouse, fogo, jogo da vida, constelação);
  - efeitos: scanlines, vinheta, granulado, brilho no texto;
  - 8 estilos de movimento (suave, mola, deslizar, zoom, elástico, retrô, glitch ou nenhum);
  - letreiro ASCII com 8 estilos e animação de entrada em cada terminal novo (decodificar, digitando, matrix, boot, brilho, explosão), mais uma tela de abertura;
  - fonte, cursor e as 16 cores do terminal.
- **Personalizar com IA**: descreve o que quer ("fundo de estrelas, rosa neon e cantos retos") e o Claude Code edita os arquivos do Plexi. Dá para trocar por outra IA na configuração.

![Estúdio de personalização](docs/estudio.png)

## Instalar

Precisa de macOS, [Node.js](https://nodejs.org) 20+ e tmux.

```sh
brew install tmux
git clone https://github.com/ChaconLucas/plexi.git
cd plexi
npm install
npm start
```

## Atalhos

| Ação | Tecla |
|---|---|
| Dividir ao lado / abaixo | ⌘D / ⇧⌘D |
| Fechar painel | ⌘W |
| Nova aba / ir para a aba N | ⌘T / ⌘1…9 |
| Maximizar painel | ⇧⌘↩ |
| Mudar de painel | ⌥⌘ + setas |
| Renomear painel | ⌘R |
| Paleta de comandos | ⌘K |
| Servidores ligados / Layouts | ⇧⌘S / ⇧⌘L |
| Estúdio | ⌘, |
| Fonte maior / menor | ⌘= / ⌘- |

Todos os atalhos mudam no `config.json`.

## Personalizar à mão (ou com qualquer IA)

Tudo mora em `~/.config/plexi/` e o Plexi recarrega sozinho quando um arquivo muda:

| Arquivo | Para quê |
|---|---|
| `tema.json` | Tokens de design: cores, vidro, forma, fundo, efeitos, movimento, ASCII, terminal |
| `estilo.css` | CSS livre por cima de tudo (cada token vira uma variável CSS: `cores.destaque` → `--cores-destaque`) |
| `config.json` | Atalhos, avisos, terminal, servidores, comando da IA |
| `layouts.json` | Layouts salvos |
| `temas/*.json` | Modelos prontos; salve os seus pelo Estúdio |
| `LEIA-ME-IA.md` | Guia completo dos tokens, feito para uma IA ler e editar |

## Avisos exatos do Claude Code (opcional)

Por padrão o Plexi percebe que o Claude terminou quando o terminal fica em silêncio. Para avisos
exatos, ligue o `bin/plexi-avisar` nos hooks do Claude Code (`~/.claude/settings.json`). Fora do
Plexi ele não faz nada.

```json
{
  "hooks": {
    "Stop": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar pronto" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "/caminho/para/plexi/bin/plexi-avisar pede" }] }]
  }
}
```

## Como funciona

- **Electron** com [xterm.js](https://xtermjs.org) para desenhar os terminais e [node-pty](https://github.com/microsoft/node-pty) para conectá-los.
- Cada painel roda `tmux attach` numa sessão própria (`tmux -L plexi`); a janela só assiste as sessões.
- Sem servidor, sem conta, sem telemetria. Tudo local.

## Licença

MIT
