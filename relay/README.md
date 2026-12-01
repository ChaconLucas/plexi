# Plexi Relay

Liga o app do Plexi no celular ao Plexi do Mac quando eles **não** estão na mesma rede.

- Cada aparelho entra com a **própria conta do GitHub**; o relay confere o token no GitHub e só junta aparelhos da **mesma conta**.
- Tudo o que passa é **cifrado de ponta a ponta** (NaCl) entre o celular e o Mac: o relay não consegue ler nem alterar.
- Celular novo pela conta só entra depois que você **aprova no Mac**, conferindo um código de 6 dígitos que aparece igual nos dois.
- O relay não guarda nada em disco: nem token, nem mensagem.

## Rodar

```sh
cd relay
npm install
PORT=8787 npm start          # produção (precisa de HTTPS na frente: wss://)
RELAY_DEV=1 npm start        # teste local: aceita "dev:<nome>" no lugar do token do GitHub
```

Ou com Docker:

```sh
docker build -t plexi-relay relay/
docker run -p 8787:8787 plexi-relay
```

Coloque atrás de HTTPS (Caddy, Cloudflare, Fly.io, Render…) e use o endereço `wss://seu-dominio/ws`
no Plexi do Mac (Celular → Conta → Relay) e no app (Ajustes → Relay).

## Login com o GitHub

Crie um **OAuth App** em <https://github.com/settings/applications/new>:

- Homepage URL: `https://github.com/ChaconLucas/plexi`
- Callback URL: `https://github.com/ChaconLucas/plexi` (não é usado)
- Marque **Enable Device Flow**

Copie o **Client ID** (é público, não é segredo) para o Plexi do Mac e do app.
Nenhum *client secret* é usado.

## Limites

Mensagens de até 256 KB, 6.000 por minuto por conexão, 20 aparelhos por conta, login em até 10 s.
`GET /saude` responde `ok`.
