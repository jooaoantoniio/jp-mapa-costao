# JP Mapa — Costão do Santinho

Sistema web da **JP Tecnologia** para mapear a infraestrutura de TI do resort Costão do Santinho (Florianópolis/SC). Ele usa o **mapa de satélite real**, organizado em dois níveis:

1. **Mapa:** cada prédio ou área (Recepção, Vila 3, Spa…) é um contorno desenhado sobre o satélite, com o nome e um resumo ("12 salas · 34 equip.").
   - Equipamentos **externos** (câmera no jardim, antena em poste) são marcadores direto no mapa.
2. **Dentro do prédio:** ao tocar no prédio, abre a lista de **andares e salas**. Cada sala mostra os seus equipamentos.

Estrutura: **Prédio → Andar → Sala → Equipamentos**.

## Tecnologia
- HTML, CSS e JavaScript puro, sem build
- [Leaflet 1.9.4](https://leafletjs.com/) com satélite Esri World Imagery e ruas OpenStreetMap
- [Leaflet.markercluster 1.5.3](https://github.com/Leaflet/Leaflet.markercluster) para agrupar marcadores próximos
- [Leaflet-Geoman Free 2.17](https://geoman.io/) para desenhar e editar os contornos
- Dados no **localStorage** e fotos no **IndexedDB**, ambos no próprio navegador, com backup em JSON

```
index.html        Tela de senha + mapa + painéis
css/style.css     Visual e versão para celular
js/storage.js     Tipos, prédios/salas/equipamentos, fotos (IndexedDB), backup, exemplos
js/ui.js          Ícones, modais, formulários, compressão de foto, leitura de CSV
js/map.js         Mapa, marcadores, agrupamento, contornos e GPS
js/app.js         Senha, painéis, cadastro, vistoria, busca, planilha e menu
vercel.json       Deploy estático + cabeçalho noindex
```

## Senha

- **Senha provisória: `costao2026`**
- O aparelho fica liberado até usar **Menu → Sair**.
- ⚠️ É uma proteção básica: impede o acesso casual, mas quem souber ler o código-fonte consegue contornar. Para algo mais forte, migre para login de verdade (Supabase Auth, por exemplo) ou ative a *Vercel Password Protection*.

### Trocar a senha
1. Abra o sistema, aperte **F12** e vá na aba **Console**.
2. Digite `gerarHashSenha('minhaNovaSenha')` e aperte Enter.
3. Copie o código de 64 caracteres.
4. Em `js/app.js`, troque o valor de `SENHA_HASH` e publique de novo.

## Rodar localmente

O GPS, a câmera e a verificação da senha exigem `https://` ou `localhost`:

```bash
cd jp-mapa-costao
npx serve .                 # http://localhost:3000
# ou
python -m http.server 8080  # http://localhost:8080
```

## Publicar na Vercel

1. Envie a pasta `jp-mapa-costao` para um repositório no GitHub.
2. Em [vercel.com/new](https://vercel.com/new), importe o repositório.
   - Se a pasta não for a raiz do repositório, informe `jp-mapa-costao` em **Root Directory**.
3. Em **Framework Preset**, escolha **Other** e deixe o **Build Command** vazio.
4. Clique em **Deploy**. O site já sai com HTTPS, então o GPS e a câmera funcionam no celular.

Pelo terminal: `npm i -g vercel`, depois `cd jp-mapa-costao` e `vercel --prod`.

## Como usar em campo

| Ação | Como fazer |
|---|---|
| Criar prédio | Botão de **área** (à direita) → toque nos cantos do prédio → **Concluir** → nome e cor |
| Criar sala | Toque no prédio → **Nova sala** (nome, andar, responsável) |
| Cadastrar equipamento na sala | Abra a sala → **+ Adicionar equipamento**. Só *tipo* e *nome* são obrigatórios |
| Vários seguidos | Use **Salvar e adicionar outro**: o formulário reabre com o mesmo tipo e o próximo nome |
| Vários iguais (ex.: 8 PCs) | Abra o equipamento → **Duplicar** → quantidade. Os nomes seguem em sequência (PC-SALA104-02, -03…). IP, MAC, patrimônio, série e foto ficam em branco |
| Foto | No formulário: **Tirar foto** (câmera) ou **Galeria**. É reduzida automaticamente para no máximo 200 KB |
| Vistoria | Na sala → **Marcar como vistoriada** (grava a data). O prédio mostra "7 de 12 salas vistoriadas" |
| Equipamento externo | Na lista *Equipamento externo*, escolha o tipo e toque no mapa. Ou use o **GPS** → **Cadastrar equipamento aqui** |
| Corrigir posição (externo) | Arraste o marcador |
| Buscar | Campo do topo: nome, IP, patrimônio, série, sala ou prédio |
| Filtrar o mapa | *Mostrar no mapa* → marque ou desmarque os tipos |

### Sala de servidores (CPD)

1. No prédio do CPD, toque em **Nova sala**, por exemplo "Sala de Servidores", com o responsável da TI.
2. Cadastre cada item do rack com **+ Adicionar equipamento**:
   - **Servidor:** função (AD, ERP, arquivos, NVR…), sistema operacional, rack e posição (U).
   - **Switch / Rack** e **Nobreak:** também têm os campos *Rack* e *Posição no rack*.
3. Tire uma foto da frente do rack e das etiquetas.
4. A lista da sala mostra o IP e a posição (U20, U40…) de cada equipamento.
5. Ao terminar, use **Marcar como vistoriada**.

> O JP Mapa é um **inventário**: ele registra o que existe e onde está. Para saber em tempo real se um servidor caiu, use uma ferramenta de monitoramento instalada dentro da rede, como Uptime Kuma ou Zabbix.

## Importar planilha (CSV)

1. **Menu (☰) → Baixar modelo de planilha.** O arquivo vem vazio, só com o cabeçalho:
   ```
   predio;andar;sala;tipo;nome;marca;modelo;ip;mac;patrimonio;status;observacoes;funcao;so;rack;posicao_rack
   ```
   As 4 últimas colunas são opcionais e servem para a sala de servidores. Planilhas antigas, sem elas, continuam funcionando.
2. Preencha no Excel (uma linha por equipamento) e salve como **CSV**. Funciona tanto "CSV UTF-8" quanto o "CSV (separado por vírgulas)" comum do Excel em português.
3. **Menu → Importar planilha (CSV).** Aparece um resumo antes de confirmar.

Regras:
- **Obrigatórios:** `predio`, `tipo` e `nome`. Linhas sem eles são ignoradas, e o resumo mostra quais foram.
- Prédios e salas que ainda não existem são **criados automaticamente**. Prédios novos ficam *sem desenho*: abra o prédio e toque em **Desenhar no mapa**.
- Sala em branco vira a sala "Geral".
- **Tipo** aceita: computador (também pc, desktop, notebook), impressora, antena (também access point, AP, wi-fi), câmera, catraca, relógio de ponto (ou ponto, REP), servidor (também server, storage, NAS, NVR, DVR), switch ou rack, nobreak (ou UPS). Qualquer outro texto vira "Outro", com o texto original como descrição.
- **Status** aceita: funcionando (padrão), com defeito ou desativado.
- Importar a mesma planilha de novo **não duplica**: um equipamento com o mesmo nome na mesma sala é ignorado.

## Backup e dados

- Os dados ficam **só no aparelho e no navegador** em que foram cadastrados. Para levar a outro aparelho, use **Menu → Exportar backup** de um lado e **Importar backup** do outro. O backup inclui as fotos.
  - **Juntar** adiciona o que é novo e atualiza o que já existe.
  - **Substituir** troca tudo pelo conteúdo do arquivo.
- Limpar os dados do navegador apaga o mapeamento. **Exporte backups com frequência**, principalmente depois de um dia de vistoria.
- Os exemplos (2 prédios, 4 salas e 10 equipamentos) estão em posições aproximadas e têm "(exemplo)" ou "[EXEMPLO]" no nome. Apague-os quando começar o mapeamento real.
- O mapa precisa de internet para baixar as imagens de satélite.

## Atribuições
- Imagens de satélite: Esri, Maxar, Earthstar Geographics e comunidade GIS (Esri World Imagery)
- Mapa de ruas: © colaboradores do OpenStreetMap

O uso da camada Esri World Imagery está sujeito aos [termos da Esri](https://www.esri.com/en-us/legal/terms/full-master-agreement).
