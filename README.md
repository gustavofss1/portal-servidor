# Portal do Servidor — Pacote de Mundo, Chave de Acesso & Zalith Launcher 2

Site estático pronto para rodar grátis no **GitHub Pages**, com **3 abas** e uma **Página do Criador** embutida:

1. **Pacote de Mundo** — botão de download, vídeo tutorial de instalação e histórico de **Novidades** rolando para baixo, separado entre **Bedrock UI** e **Mod Energia** (incluindo link de download por versão quando enviado).
2. **Chave Acesso Servidor** — chave/endereço com botão de copiar ao lado, **status automático em tempo real** e **aviso editável embaixo** quando o servidor estiver parado.
3. **Zalith Launcher 2** — link para o site oficial do launcher + **2 vídeos tutoriais** (**1. Como baixar** e **2. Como configurar**).

## Página do Criador (no rodapé)

Pelo botão **Página do Criador** (ou acessando `#criador` na URL), usando seu token pessoal do GitHub salvo apenas no seu aparelho, você consegue:

- **Enviar Pacote de Mundo:** subir o arquivo do pacote (`.zip`, `.mrpack`, `.jar`, `.mcpack`, etc.) direto do celular ou PC, escolher se a atualização foi em **Bedrock UI**, **Mod Energia** ou **Os 2**, escrever o **número da versão** e **o que mudou** — atualizando o download principal e registrando tudo no histórico lá embaixo automaticamente.
- **Enviar Vídeos:** subir vídeos direto do aparelho (`.mp4` / `.webm`) ou colar links do YouTube / Google Drive para os 3 tutoriais do site.
- **Servidor & Aviso:** alterar o aviso exibido quando o servidor estiver parado, a chave de acesso e o IP de status automático.
- **Histórico:** visualizar e remover versões antigas de Bedrock UI e Mod Energia.

> **Limite de tamanho no envio direto:** o GitHub aceita arquivos diretos pelo navegador até **45 MB**. Para pacotes ou vídeos maiores que 45 MB, basta subir no Google Drive, GitHub Releases ou YouTube e colar o link no campo logo abaixo do seletor de arquivo.

## Como colocar no ar (GitHub Pages)

1. Suba os arquivos desta pasta para um repositório **público** no seu GitHub (ex.: `portal-servidor`).
2. No repositório, abra **Settings → Pages**.
3. Em **Build and deployment → Source**, deixe **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, depois clique em **Save**.
4. Em ~1 minuto seu site estará online em `https://seu-usuario.github.io/portal-servidor/`.

## Como criar seu Token do GitHub (1 minuto)

1. Acesse [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new).
2. Em **Repository access**, selecione **Only select repositories** → escolha o repositório deste site.
3. Em **Repository permissions**, abra **Contents** e marque **Read and write**.
4. Clique em **Generate token**, copie o código (`github_pat_...`), abra **Página do Criador** no rodapé do site e cole lá.
