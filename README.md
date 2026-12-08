# Portal do Servidor — Pacote de Mundo, Chave de Acesso & Zalith Launcher 2

Site estático pronto para rodar grátis no **GitHub Pages**, com **3 abas**:

1. **Pacote de Mundo** — botão de download, vídeo tutorial de instalação e seção de **Novidades** rolando para baixo, separada entre **Bedrock UI** e **Mod Energia**.
2. **Chave Acesso Servidor** — chave/endereço com botão de copiar ao lado, **status automático em tempo real** e **aviso editável embaixo** quando o servidor estiver parado.
3. **Zalith Launcher 2** — link para o site oficial do launcher + **2 vídeos tutoriais** (**1. Como baixar** e **2. Como configurar**).

## Como colocar no ar (GitHub Pages)

1. Suba os arquivos desta pasta para um repositório **público** no seu GitHub (ex.: `portal-servidor`).
2. No repositório, abra **Settings → Pages**.
3. Em **Build and deployment → Source**, deixe **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, depois clique em **Save**.
4. Em ~1 minuto seu site estará online em `https://seu-usuario.github.io/portal-servidor/`.

## Como editar avisos, links, vídeos e novidades pelo próprio site (Token)

O site inclui uma **Área Admin** no rodapé. O token **não** fica salvo no código público — ele fica guardado apenas no navegador do seu aparelho.

1. Acesse [github.com/settings/personal-access-tokens/new](https://github.com/settings/personal-access-tokens/new).
2. Dê um nome (ex.: `Portal Servidor`) e, em **Repository access**, selecione **Only select repositories** → escolha o repositório deste site.
3. Em **Repository permissions**, abra **Contents** e marque **Read and write**.
4. Clique em **Generate token**, copie o token (`github_pat_...`), abra **Área Admin** no rodapé do site e cole lá.
5. Sempre que clicar em **Salvar e publicar no site**, o arquivo `config.json` é atualizado no GitHub e o site reflete a alteração em ~30 segundos.
