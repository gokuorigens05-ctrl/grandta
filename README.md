# GrandTA

Jogo estilo GTA clássico (visão de cima), feito com HTML5 Canvas e JavaScript puro. Sem dependências e sem build.

## Como jogar

Abra o `index.html` no navegador, clique em **Jogar** e atropele pedestres para ganhar pontos.

| Tecla | Ação |
|---|---|
| WASD / Setas | Andar ou dirigir |
| E | Entrar / sair do carro |
| Espaço | Freio de mão (no carro) |
| M | Abrir e fechar o mapa |
| Esc | Pausar e voltar ao menu (no mapa, fecha o mapa) |

**No mapa:** scroll do mouse aproxima e afasta, arrastar com o botão esquerdo move o mapa, clique marca o destino e traça a rota (que aparece só no minimapa e no mapa, nunca no mundo do jogo), e o botão direito remove o destino. Ao chegar, o destino some e aparece o aviso "Você chegou ao seu destino". O jogo fica pausado enquanto o mapa está aberto.

No menu, você também pode usar as setas ↑ ↓ e Enter.

## O que tem no jogo

- Cidade com prédios detalhados (telhados com ar-condicionado, claraboias e caixas d'água), calçadas, árvores e faixas de pedestres
- Pedestres e personagem com animação de caminhada
- Carros com vidros, faróis, lanternas que acendem ao frear e rodas da frente que viram com o volante
- Física de carro realista: câmbio automático de 5 marchas, 0 a 100 km/h em cerca de 8 s, velocidade máxima de 175 km/h, frenagem de 100 a 0 em cerca de 45 m e curvas que dependem da velocidade
- Minimapa circular no canto inferior esquerdo e painel de velocidade, marcha e giro do motor no canto inferior direito
- Mapa grande (tecla M) com zoom, arrastar e marcação de destino, com rota pelas ruas (menor caminho) que se recalcula conforme você anda

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `index.html` | Estrutura do menu e da tela do jogo |
| `style.css` | Visual do menu |
| `game.js` | Todo o código do jogo |

Mantenha os três na mesma pasta.

> As fontes do menu (Bowlby One e Barlow Condensed) vêm do Google Fonts. Sem internet, o navegador usa fontes parecidas do sistema e tudo continua funcionando.

## Publicar no GitHub Pages

1. Crie um repositório e envie os quatro arquivos.
2. Vá em **Settings → Pages**.
3. Em **Source**, escolha a branch `main` e a pasta `/ (root)`.
4. Salve. O jogo fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

## Próximos passos (ideias)

- Trânsito com IA
- Polícia e nível de procurado
- Missões e dinheiro
- Controles por toque para celular
- Sons e sprites
