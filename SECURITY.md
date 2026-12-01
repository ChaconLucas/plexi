# Segurança do Plexi

O Plexi dá acesso a terminais, então segurança vem primeiro. Este é o modelo.

## O que o Plexi protege

**A janela do app (Electron)**
- `contextIsolation`, `sandbox` e sem `nodeIntegration`; a página só fala com o processo principal por uma lista fechada de funções.
- Toda mensagem interna confere a origem: só a página do próprio Plexi é atendida.
- A janela nunca navega para fora, não abre janelas, não aceita `webview` e não tem permissão de câmera, microfone, localização etc.
- Política de conteúdo (CSP) sem scripts de fora; o texto dos terminais e dos agentes entra sempre como texto, nunca como HTML.
- Links só abrem com ⌘-clique e só se forem `http(s)`.
- App empacotado com *fuses* do Electron: não roda como Node (`ELECTRON_RUN_AS_NODE`), ignora `NODE_OPTIONS` e `--inspect`, só carrega o código de dentro do `app.asar` e confere a integridade dele.
- Os ganchos de teste (`PLEXI_JS`, `PLEXI_PRINT`) só existem fora do app instalado.

**Os seus arquivos**
- `~/.config/plexi/` fica só com o dono (pasta `700`, arquivos `600`).
- O editor só abre e grava dentro da sua pasta pessoal e nunca em `.ssh`, `.gnupg`, `.aws`, `.kube`, `.docker`, chaveiros, `gh` e afins.
- "Desligar servidor" só encerra processos que estão escutando numa porta.
- A IA de personalização roda o Claude Code só com ferramentas de arquivo, dentro de `~/.config/plexi/`, sem terminal e sem internet.

**O tmux**
- Servidor próprio (`tmux -L plexi`), com o socket só do dono.
- `allow-passthrough off`: programas dentro do tmux não mandam códigos direto para o Plexi.

**Plexi no celular** (desligado por padrão)
- Só liga quando você pede e escuta apenas no IP do Tailscale (ou da rede de casa, se escolher).
- Chave secreta de 192 bits, comparada em tempo constante, guardada fora da pasta de configuração (`~/Library/Application Support/Plexi`, `600`).
- Cookie `HttpOnly` + `SameSite=Strict`, válido por 30 dias; "Gerar chave nova" derruba todos os aparelhos.
- Confere o endereço (`Host`) e a origem (`Origin`) de cada conexão: bloqueia DNS rebinding e sites tentando se conectar pelo seu navegador.
- Bloqueia o IP por 15 minutos depois de 10 chaves erradas.
- Cabeçalhos de segurança (CSP, `X-Frame-Options`, `nosniff`, `no-referrer`, `no-store`).
- Só abre os terminais que estão no Plexi; modo **só olhar** (o celular não digita); desliga sozinho depois de um tempo sem uso; avisa no Mac a cada aparelho que conecta, com lista e botão para derrubar.

## O que fica com você

- **Na rede de casa a conexão não é cifrada.** Fora de casa, use o Tailscale (cifrado de ponta a ponta).
- **Quem tem o link do celular controla seus terminais** (a não ser no modo só olhar). Trate como senha.
- **O app não é assinado pela Apple** (assinatura local, *ad-hoc*). Instale só gerando você mesmo a partir deste código.
- **Ferramentas de build** (`electron-builder`) ainda têm avisos moderados no `npm audit`; nada disso vai para dentro do app (`npm audit --omit=dev` limpo).

## Achou um problema?

Abra um aviso privado em *Security → Report a vulnerability* neste repositório. Não abra issue pública.
