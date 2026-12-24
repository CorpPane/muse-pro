<img src="assets/icon.svg" width="72" height="72" alt="">

# Muse PRO

Pastas, auto-aprovar cuidadoso, uso semanal e atalhos de prompt para o [Muse AI](https://muse.ai), o agente pessoal de IA da Meta.
Uma extensão para Chrome, **100% grátis e open source**.

[Chrome Web Store](https://chromewebstore.google.com/detail/lgkojppadnnpccncebnpffhpemgbjpid) · [Read in English](README.md) · [Privacidade](PRIVACY.md) · [O que mudou](CHANGELOG.md)

<img src="docs/images/folders.png" width="700" alt="A barra lateral do Muse AI com conversas dentro de pastas coloridas">

## Grátis, e só isso

Sem plano pago, sem conta, sem chave de licença, sem anúncio e sem rastreamento. O código usa a [licença MIT](LICENSE): use, mude e compartilhe. Suas pastas, seus prompts e suas preferências ficam no seu navegador, e a extensão não fala com nenhum servidor nosso.

## O que ela faz

**Pastas na barra lateral.** Arraste conversas para pastas coloridas ou use o botão em cada conversa. A pasta pode se encher sozinha: com a palavra `fatura`, toda conversa com "Fatura" no título entra nela. As linhas continuam sendo as do Muse, então abrir, renomear e apagar funcionam como antes.

**Auto-aprovar com freio.** O Muse pergunta antes de cada ação. O Muse PRO pode responder por você quando o pedido só lê alguma coisa, ou também em mudanças do dia a dia, como enviar uma mensagem. Apagar, dar acesso, dinheiro e conta sempre esperam por você. Vem desligado. [Como ele decide](#como-o-auto-aprovar-decide).

**Uso semanal.** Quanto da semana você já usou, se está acima do ritmo constante e quando acabaria.

**Atalhos de prompt.** Digite `/nome` na caixa de mensagem ou aperte uma tecla. Lacunas como `{{cliente}}` são perguntadas antes de inserir, e `{{date}}` se preenche sozinha.

**E o resto.** Ver só as não lidas, horário em todas as conversas, canais no fim da lista, som quando a resposta fica pronta ou quando falta uma decisão sua, e a conversa aberta salva em Markdown.

| Atalhos | Uso | Auto-aprovar |
| --- | --- | --- |
| <img src="docs/images/shortcuts.png" alt="A lista de atalhos acima da caixa de mensagem"> | <img src="docs/images/usage.png" alt="Uso semanal com gráfico e previsão"> | <img src="docs/images/activity.png" alt="Dois pedidos de leitura aprovados e um pagamento deixado para a pessoa"> |

Em português, inglês e espanhol, com tema claro e escuro.

## Instalar

**Pela loja:** [Muse PRO na Chrome Web Store](https://chromewebstore.google.com/detail/lgkojppadnnpccncebnpffhpemgbjpid). Cada versão passa por revisão lá, então a loja pode estar atrás deste repositório.

**Pelo código:** não precisa compilar nada.

1. Baixe este repositório (**Code → Download ZIP**) e descompacte.
2. Abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `extension`.

Também deve funcionar no Edge, no Brave e em outros navegadores com base no Chromium 120 ou mais novo.

Se você usa a versão da loja, desligue-a antes de carregar esta. Para trazer suas pastas, exporte um backup em uma e importe na outra.

## Como o auto-aprovar decide

Ele lê as palavras do cartão, no seu computador, em português, inglês e espanhol, e segue uma regra: **na dúvida, deixa para você**.

Ele trabalha com [uma lista de palavras que conhece](extension/core/approval-words.js), e não com uma lista de palavras a evitar. "Pesquisar na web e reservar uma mesa" não é só leitura, e "pesquisar na web e" seguido de um verbo que ele nunca viu também não. O aviso na página diz por que ele esperou e, quando há uma, a palavra que o fez esperar.

| O pedido | Só leitura | Leitura e mudanças do dia a dia |
| --- | --- | --- |
| Pesquisa, lista, lê | aprova | aprova |
| Envia mensagem, cria, edita, agenda, arquiva | deixa para você | aprova |
| Apaga, cancela, compartilha arquivo, dá acesso a alguém | deixa para você | deixa para você |
| Paga, compra, assina, reserva mesa, transfere | deixa para você | deixa para você |
| Senha, código, chave, conta, permissão | deixa para você | deixa para você |
| Algo que ele não entende | deixa para você | deixa para você |
| Tem uma palavra que você escolheu | deixa para você | deixa para você |

Antes de apertar o botão, ele espera o cartão parar de mudar, lê de novo e julga de novo. Se vierem mais de 20 pedidos em um minuto, ele se desliga e avisa. Só dá para ligar pelo popup, nunca por algo na página.

Isto é um filtro de texto, não uma garantia. Um pedido pode ser escrito de um jeito que esconde o que faz. Quando um erro sairia caro, use "Só leitura" ou deixe desligado. Se achar um cartão que deveria ter esperado, isso é [falha de segurança](SECURITY.md) e queremos saber.

## Permissões

| Permissão | Para quê |
| --- | --- |
| `https://muse.ai/*` | O único site em que ela funciona |
| `storage` | Guarda suas pastas, atalhos e preferências neste navegador |
| `offscreen` | Toca os sons curtos |

## Quer mexer no código?

JavaScript e CSS puros, sem dependência e sem compilação: o que está em `extension/` é o que o navegador roda. A organização e os comandos estão no [README em inglês](README.md#for-developers), e o caminho para contribuir, no [CONTRIBUTING.md](CONTRIBUTING.md). Pode escrever em português.

O Muse não tem um jeito público de estender a página, então uma mudança no site pode quebrar algo aqui.

## Quem faz

A equipe do [CorpPane](https://corppane.com), uma central de trabalho para agentes de IA que roda no seu servidor. O Muse PRO não precisa do CorpPane. As licenças são diferentes: esta extensão é open source (MIT), e o CorpPane tem código-fonte público e é grátis para uso pessoal e interno.

O Muse PRO é um projeto independente, sem afiliação, patrocínio ou endosso da Meta. Muse é marca de seu titular.
