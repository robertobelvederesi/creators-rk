# RK Creators

Plataforma da agência para gerir creators UGC, as marcas clientes, os conteúdos e as comunidades do WhatsApp. São três áreas no mesmo sistema:

- **Agência** (`/agencia`): operação completa (campanhas, aprovação de vídeos, creators, marcas, WhatsApp, financeiro, vendas e engajamento).
- **Marca** (`/marca`): a marca pede campanhas, aprova os vídeos com comentários no tempo do vídeo, baixa o conteúdo, escolhe creators na vitrine e acompanha resultados.
- **Creator** (`/app`): app para celular com oportunidades, entregas, ganhos, cupons, missões, lives e perfil (kit de mídia).

O acesso é por código enviado ao e-mail, sem senha. O projeto é isolado: tem banco próprio (SQLite, num arquivo) e não depende de nenhum serviço externo para funcionar.

## Protótipo

`npm run build:prototype` gera `prototipo/rk-creators-prototipo.html`: a plataforma inteira (mesmas telas e mesmas regras) rodando no navegador, com dados de exemplo, WhatsApp simulado e um painel para trocar de papel e simular eventos (mensagem de creator, venda com cupom, cadastro novo, avançar o relógio).

## Rodar localmente

Requer Node 22.13 ou mais novo.

```bash
npm install
cp .env.example .env          # preencha ADMIN_EMAIL
DEMO_MODE=true npm run dev    # com dados de exemplo e WhatsApp simulado
```

Abra http://localhost:5173. No modo demonstração, entre com `marina@rkcreators.com.br` (agência), `marketing@lumiskin.example.com` (marca) ou `ana@email.example.com` (creator). O código de acesso aparece na tela.

Outros comandos:

| Comando | O que faz |
| --- | --- |
| `npm test` | testes do núcleo (acesso, papéis, vendas, comissões, webhook) |
| `npm run typecheck` | checagem de tipos do servidor e do site |
| `npm run build` e `npm start` | build e servidor de produção na porta 3000 |
| `npm run build:prototype` | gera o protótipo em um HTML só |

## Produção

```bash
cp .env.example .env   # PUBLIC_URL, ADMIN_EMAIL e, se quiser, as chaves abaixo
docker compose up -d --build
```

Tudo fica na pasta `data/` (banco, vídeos e sessão do WhatsApp). Faça backup dela. Coloque um proxy com HTTPS na frente (Caddy, Nginx ou o do seu provedor).

Depois do primeiro acesso:

1. **WhatsApp**: em Central WhatsApp → Conexão, leia o QR code com o celular da agência (WhatsApp Business). Use um número só para isso.
2. **Comunidade**: crie a comunidade e os grupos no celular, como administrador. Em Central WhatsApp → Comunidade e grupos, clique em sincronizar e defina a função de cada grupo (avisos, segmento, marca). Com a adição automática ligada, cada creator aprovado entra sozinho nos grupos marcados como automáticos que combinam com o perfil dele.
3. **Marcas**: cadastre a marca, os acessos dela e, se a loja permitir, configure o webhook de vendas.

### Chaves opcionais

| Variável | Para quê | Sem ela |
| --- | --- | --- |
| `RESEND_API_KEY` | enviar o código de acesso por e-mail (resend.com, plano gratuito) | o código aparece no log do servidor |
| `GEMINI_API_KEY` ou `GROQ_API_KEY` | parecer da IA sobre os vídeos e sugestão de legendas (ambos com plano gratuito) | a checagem automática (cupom, menção, duração) continua; a IA fica desligada |

### Vendas por cupom

Cada marca tem um endereço de webhook (Marcas → a marca → Integração da loja). Ele aceita o pedido no formato da Shopify ou neste formato simples:

```json
{ "pedido": "1234", "valor": 189.9, "cupom": "ANA10", "status": "pago", "data": "2026-12-01T14:00:00Z" }
```

Use `"status": "cancelado"` para estornar a comissão. Também dá para lançar vendas à mão ou colar uma planilha em Vendas e cupons.

## Estrutura

```
core/      regras de negócio e API (rodam no servidor e no protótipo)
server/    Fastify, SQLite (node:sqlite), uploads, e-mail e WhatsApp (Baileys)
web/       site em React (agência, marca e creator) e o protótipo
scripts/   build do protótipo
```

O WhatsApp usa o Baileys, que conecta como o WhatsApp Web. Não é a API oficial: envie com moderação (a plataforma já espaça as mensagens) e mantenha o celular conectado.
