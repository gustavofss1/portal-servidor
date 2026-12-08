(() => {
  'use strict';

  const STORAGE_KEYS = {
    token: 'portal_servidor_gh_token',
    repoMeta: 'portal_servidor_gh_meta',
  };

  const DEFAULT_CONFIG = {
    site: {
      name: 'Forja & Núcleo',
      subtitle: 'Portal oficial do servidor',
      githubOwner: 'gustavofss1',
      githubRepo: 'portal-servidor',
      githubBranch: 'main',
    },
    worldPack: {
      title: 'Pacote de Mundo',
      description:
        'Conjunto completo pronto para jogar no servidor, reunindo a interface redesenhada do Bedrock UI e toda a linha industrial do Mod Energia com configurações já ajustadas para celular e PC.',
      version: 'v2.4',
      fileSize: '148 MB',
      mcVersion: 'Java 1.21.1',
      downloadUrl: '',
      downloadLabel: 'Baixar Pacote de Mundo',
      tutorialTitle: 'Como instalar o pacote',
      tutorialDescription:
        'Passo a passo rápido para importar o arquivo no Zalith Launcher 2 ou no Minecraft Java sem erro de versão.',
      tutorialVideoUrl: '',
    },
    news: {
      bedrockUi: [
        {
          id: 'bui-1',
          version: 'v1.6',
          date: 'Atualização recente',
          title: 'Inventário e menus adaptados para toque',
          summary:
            'Botões de craft rápido, barras maiores para tela de celular e leitura limpa das descrições de itens sem sair do visual Bedrock.',
        },
        {
          id: 'bui-2',
          version: 'v1.5',
          date: 'Novidade',
          title: 'HUD compacto com coordenadas e armadura',
          summary:
            'Indicador discreto de posição, durabilidade do equipamento e efeitos ativos no canto da tela sem poluir a visão.',
        },
        {
          id: 'bui-3',
          version: 'v1.4',
          date: 'Ajuste visual',
          title: 'Tela inicial e seleção de servidores unificadas',
          summary: 'Menus com transição mais leve e menos consumo de memória no Android.',
        },
      ],
      modEnergia: [
        {
          id: 'eng-1',
          version: 'v2.2',
          date: 'Atualização recente',
          title: 'Gerador térmico de cobre e cabos isolados',
          summary:
            'Nova linha de geração contínua usando minério de cobre, com distribuição por cabos de baixa perda para bases grandes.',
        },
        {
          id: 'eng-2',
          version: 'v2.1',
          date: 'Novidade',
          title: 'Bateria modular e painel de consumo',
          summary:
            'Acumule energia excedente para manter máquinas ligadas à noite e acompanhe a carga direto no bloco.',
        },
        {
          id: 'eng-3',
          version: 'v2.0',
          date: 'Balanceamento',
          title: 'Forno elétrico e triturador recalibrados',
          summary:
            'Consumo ajustado para progressão justa no multiplayer sem pesar no TPS do servidor.',
        },
      ],
    },
    server: {
      accessKey: 'jogar.seuservidor.exemplo.com',
      statusAddress: '',
      edition: 'java',
      accessHint:
        'Copie a chave acima e cole no campo de endereço do servidor dentro do Minecraft Java.',
      offlineNoticeTitle: 'Aviso do servidor',
      offlineNotice:
        'O servidor está pausado no momento para manutenção e testes dos mods. Assim que voltar a ficar online, o status acima muda automaticamente.',
      alwaysShowNotice: false,
      noticeUpdatedAt: '',
    },
    zalith: {
      title: 'Zalith Launcher 2',
      description:
        'Launcher moderno de Minecraft: Java Edition para Android, com suporte aos nossos mods, controles configuráveis na tela e renderização otimizada.',
      officialUrl: 'https://github.com/ZalithLauncher/ZalithLauncher2/releases',
      officialButtonLabel: 'Abrir site oficial do Zalith Launcher 2',
      securityTip:
        'Baixe sempre pelo canal oficial para evitar sites falsos cheios de anúncios.',
      downloadTutorial: {
        title: 'Como baixar o Zalith Launcher 2',
        description:
          'Qual versão do APK escolher no site oficial e como instalar com segurança no seu Android.',
        videoUrl: '',
      },
      setupTutorial: {
        title: 'Como configurar o Zalith Launcher 2',
        description:
          'Configuração recomendada de memória RAM, renderizador gráfico e importação do Pacote de Mundo.',
        videoUrl: '',
      },
    },
  };

  let state = {
    config: structuredClone(DEFAULT_CONFIG),
    draftConfig: null,
    activeTab: 'pacote',
    newsFilter: 'all',
    serverState: 'checking', // 'checking' | 'online' | 'offline' | 'unconfigured'
    lastStatusData: null,
    statusTimer: null,
  };

  const $ = (id) => document.getElementById(id);

  /* ========================================================================
     Utilidades
     ======================================================================== */

  function deepMerge(base, override) {
    if (!override || typeof override !== 'object') return structuredClone(base);
    const out = Array.isArray(base) ? [...base] : { ...base };
    for (const key of Object.keys(override)) {
      const val = override[key];
      if (Array.isArray(val)) {
        out[key] = structuredClone(val);
      } else if (val && typeof val === 'object' && base[key] && typeof base[key] === 'object' && !Array.isArray(base[key])) {
        out[key] = deepMerge(base[key], val);
      } else if (val !== undefined) {
        out[key] = val;
      }
    }
    return out;
  }

  function detectGitHubPagesRepo() {
    const host = window.location.hostname || '';
    if (host.endsWith('.github.io')) {
      const owner = host.replace('.github.io', '');
      const segments = (window.location.pathname || '/').split('/').filter(Boolean);
      const repo = segments[0] || `${owner}.github.io`;
      return { owner, repo };
    }
    return null;
  }

  function showToast(message) {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  function formatNowTime() {
    return new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDateTimePT() {
    return new Date().toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function isSafeHttpUrl(url) {
    if (!url || typeof url !== 'string') return false;
    try {
      const parsed = new URL(url.trim());
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }

  /* ========================================================================
     Parser inteligente de Vídeo (YouTube, Google Drive, Vimeo, MP4)
     ======================================================================== */

  function parseVideoSource(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return { type: 'empty' };

    // YouTube watch / share / shorts / embed
    const ytMatch = url.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (ytMatch) {
      const id = ytMatch[1];
      return {
        type: 'youtube',
        id,
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        thumbUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    }

    // Google Drive file link
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
    if (driveMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      };
    }

    // Vimeo
    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      };
    }

    // Vídeo direto (.mp4 / .webm / .ogg)
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url) && isSafeHttpUrl(url)) {
      return { type: 'video', src: url };
    }

    if (isSafeHttpUrl(url)) {
      return { type: 'external', url };
    }

    return { type: 'empty' };
  }

  function renderVideoStage(container, rawUrl, label) {
    if (!container) return;
    container.innerHTML = '';
    const posterFallback = container.dataset.poster || 'assets/hero-world.jpg';
    const parsed = parseVideoSource(rawUrl);

    if (parsed.type === 'youtube') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'video-poster-btn';
      btn.setAttribute('aria-label', `Reproduzir vídeo: ${label}`);

      const img = document.createElement('img');
      img.className = 'video-poster-img';
      img.src = parsed.thumbUrl;
      img.alt = label;
      img.loading = 'lazy';
      img.onerror = () => {
        img.src = posterFallback;
      };

      const overlay = document.createElement('span');
      overlay.className = 'video-poster-overlay';

      const center = document.createElement('span');
      center.className = 'video-poster-center';
      center.innerHTML = `
        <span class="play-emblem" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>
        </span>
        <span class="video-poster-caption">Assistir vídeo tutorial</span>
      `;

      btn.append(img, overlay, center);
      btn.addEventListener('click', () => {
        const iframe = document.createElement('iframe');
        iframe.src = parsed.embedUrl;
        iframe.title = label;
        iframe.allow =
          'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        iframe.allowFullscreen = true;
        container.innerHTML = '';
        container.appendChild(iframe);
      });

      container.appendChild(btn);
      return;
    }

    if (parsed.type === 'iframe') {
      const iframe = document.createElement('iframe');
      iframe.src = parsed.embedUrl;
      iframe.title = label;
      iframe.allow = 'autoplay; fullscreen';
      iframe.allowFullscreen = true;
      container.appendChild(iframe);
      return;
    }

    if (parsed.type === 'video') {
      const video = document.createElement('video');
      video.src = parsed.src;
      video.controls = true;
      video.preload = 'metadata';
      video.poster = posterFallback;
      container.appendChild(video);
      return;
    }

    if (parsed.type === 'external') {
      const link = document.createElement('a');
      link.href = parsed.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.className = 'video-poster-btn';
      link.style.textDecoration = 'none';

      const img = document.createElement('img');
      img.className = 'video-poster-img';
      img.src = posterFallback;
      img.alt = label;

      const overlay = document.createElement('span');
      overlay.className = 'video-poster-overlay';

      const center = document.createElement('span');
      center.className = 'video-poster-center';
      center.innerHTML = `
        <span class="play-emblem" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>
        </span>
        <span class="video-poster-caption">Abrir vídeo tutorial</span>
      `;
      link.append(img, overlay, center);
      container.appendChild(link);
      return;
    }

    // Estado ainda sem vídeo configurado — limpo e convidativo
    const placeholderBtn = document.createElement('button');
    placeholderBtn.type = 'button';
    placeholderBtn.className = 'video-poster-btn';
    placeholderBtn.setAttribute('aria-label', `Configurar vídeo: ${label}`);

    const img = document.createElement('img');
    img.className = 'video-poster-img';
    img.src = posterFallback;
    img.alt = '';

    const overlay = document.createElement('span');
    overlay.className = 'video-poster-overlay';

    const center = document.createElement('span');
    center.className = 'video-poster-center';
    center.innerHTML = `
      <span class="play-emblem" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg>
      </span>
      <span class="video-poster-caption">Vídeo tutorial em breve</span>
      <span class="video-placeholder-note">Administrador: adicione o link do YouTube ou Google Drive na Área Admin.</span>
    `;

    placeholderBtn.append(img, overlay, center);
    placeholderBtn.addEventListener('click', () => openAdminModal('pacote'));
    container.appendChild(placeholderBtn);
  }

  /* ========================================================================
     Renderização das 3 Abas
     ======================================================================== */

  function renderSite() {
    const cfg = state.config;

    // Cabeçalho e rodapé
    document.title = `${cfg.site.name} — Portal do Servidor`;
    $('site-name').textContent = cfg.site.name;
    $('site-subtitle').textContent = cfg.site.subtitle;
    $('footer-brand-line').textContent = `${cfg.site.name} — Portal de acesso e downloads`;

    // Aba 1: Pacote de Mundo
    $('world-title').textContent = cfg.worldPack.title || 'Pacote de Mundo';
    $('world-description').textContent = cfg.worldPack.description || '';
    $('world-version').textContent = cfg.worldPack.version || '—';
    $('world-size').textContent = cfg.worldPack.fileSize || '—';
    $('world-mc-version').textContent = cfg.worldPack.mcVersion || '—';
    $('world-download-label').textContent = cfg.worldPack.downloadLabel || 'Baixar Pacote de Mundo';
    $('world-tutorial-title').textContent = cfg.worldPack.tutorialTitle || 'Vídeo tutorial';
    $('world-tutorial-desc').textContent = cfg.worldPack.tutorialDescription || '';

    const downloadBtn = $('world-download-btn');
    const downloadNote = $('world-download-note');
    if (isSafeHttpUrl(cfg.worldPack.downloadUrl)) {
      downloadBtn.href = cfg.worldPack.downloadUrl.trim();
      downloadBtn.dataset.ready = 'true';
      downloadNote.hidden = true;
    } else {
      downloadBtn.href = '#pacote';
      downloadBtn.dataset.ready = 'false';
    }

    renderVideoStage(
      $('world-video-container'),
      cfg.worldPack.tutorialVideoUrl,
      cfg.worldPack.tutorialTitle || 'Vídeo tutorial do Pacote de Mundo'
    );

    // Novidades (Bedrock UI e Mod Energia)
    renderNewsFeed($('bedrock-news-list'), cfg.news.bedrockUi || [], 'bedrock');
    renderNewsFeed($('energia-news-list'), cfg.news.modEnergia || [], 'energia');
    $('bedrock-count').textContent = String((cfg.news.bedrockUi || []).length);
    $('energia-count').textContent = String((cfg.news.modEnergia || []).length);
    applyNewsFilter(state.newsFilter);

    // Aba 2: Chave Acesso Servidor
    $('server-access-key').textContent = cfg.server.accessKey || 'Defina a chave na Área Admin';
    $('server-access-hint').textContent = cfg.server.accessHint || '';
    $('server-edition-tag').textContent =
      cfg.server.edition === 'bedrock' ? 'Bedrock Edition' : 'Java Edition';
    renderOfflineNotice();

    // Aba 3: Zalith Launcher 2
    $('zalith-title').textContent = cfg.zalith.title || 'Zalith Launcher 2';
    $('zalith-description').textContent = cfg.zalith.description || '';
    $('zalith-official-label').textContent =
      cfg.zalith.officialButtonLabel || 'Abrir site oficial do Zalith Launcher 2';
    $('zalith-official-link').href = isSafeHttpUrl(cfg.zalith.officialUrl)
      ? cfg.zalith.officialUrl.trim()
      : 'https://github.com/ZalithLauncher/ZalithLauncher2/releases';
    $('zalith-security-tip').textContent = cfg.zalith.securityTip || '';

    $('zalith-video-1-title').textContent =
      cfg.zalith.downloadTutorial?.title || 'Como baixar o Zalith Launcher 2';
    $('zalith-video-1-desc').textContent = cfg.zalith.downloadTutorial?.description || '';
    renderVideoStage(
      $('zalith-video-1-container'),
      cfg.zalith.downloadTutorial?.videoUrl,
      cfg.zalith.downloadTutorial?.title || 'Como baixar o Zalith Launcher 2'
    );

    $('zalith-video-2-title').textContent =
      cfg.zalith.setupTutorial?.title || 'Como configurar o Zalith Launcher 2';
    $('zalith-video-2-desc').textContent = cfg.zalith.setupTutorial?.description || '';
    renderVideoStage(
      $('zalith-video-2-container'),
      cfg.zalith.setupTutorial?.videoUrl,
      cfg.zalith.setupTutorial?.title || 'Como configurar o Zalith Launcher 2'
    );
  }

  function renderNewsFeed(container, items) {
    container.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'news-empty';
      empty.textContent = 'Nenhuma novidade publicada nesta seção ainda.';
      container.appendChild(empty);
      return;
    }

    for (const item of items) {
      const article = document.createElement('article');
      article.className = 'news-entry';

      const meta = document.createElement('div');
      meta.className = 'news-entry-meta';

      if (item.version) {
        const ver = document.createElement('span');
        ver.className = 'news-version';
        ver.textContent = item.version;
        meta.appendChild(ver);
      }
      if (item.date) {
        const dt = document.createElement('span');
        dt.className = 'news-date';
        dt.textContent = item.date;
        meta.appendChild(dt);
      }

      const title = document.createElement('h4');
      title.className = 'news-entry-title';
      title.textContent = item.title || 'Atualização';

      const summary = document.createElement('p');
      summary.className = 'news-entry-summary';
      summary.textContent = item.summary || '';

      article.append(meta, title, summary);
      container.appendChild(article);
    }
  }

  function applyNewsFilter(filter) {
    state.newsFilter = filter;
    const cols = $('news-columns');
    const colBedrock = $('news-col-bedrock');
    const colEnergia = $('news-col-energia');

    document.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.newsFilter === filter);
    });

    colBedrock.hidden = filter === 'energia';
    colEnergia.hidden = filter === 'bedrock';
    cols.classList.toggle('is-single', filter !== 'all');
  }

  /* ========================================================================
     Navegação por Abas
     ======================================================================== */

  function switchTab(tabName, updateHash = true) {
    const valid = ['pacote', 'chave', 'zalith'];
    const target = valid.includes(tabName) ? tabName : 'pacote';
    state.activeTab = target;

    document.querySelectorAll('.tab-trigger').forEach((btn) => {
      const active = btn.dataset.tab === target;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    valid.forEach((key) => {
      const panel = $(`panel-${key}`);
      if (!panel) return;
      const active = key === target;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
  }

  /* ========================================================================
     Status Automático do Servidor + Aviso Editável Quando Parado
     ======================================================================== */

  function getTargetServerAddress() {
    const srv = state.config.server || {};
    return (srv.statusAddress || srv.accessKey || '').trim();
  }

  function isPlaceholderAddress(addr) {
    if (!addr) return true;
    const lower = addr.toLowerCase();
    return (
      lower.includes('exemplo.com') ||
      lower.includes('seuservidor') ||
      lower.includes('example.com')
    );
  }

  function renderOfflineNotice() {
    const srv = state.config.server || {};
    const box = $('offline-notice-box');
    const titleEl = $('offline-notice-title');
    const bodyEl = $('offline-notice-body');
    const timeEl = $('offline-notice-time');

    const text = (srv.offlineNotice || '').trim();
    const shouldShow =
      Boolean(text) &&
      (srv.alwaysShowNotice ||
        state.serverState === 'offline' ||
        state.serverState === 'unconfigured');

    box.hidden = !shouldShow;
    if (!shouldShow) return;

    box.classList.toggle('is-offline', state.serverState === 'offline');
    titleEl.textContent = srv.offlineNoticeTitle || 'Aviso do servidor';
    bodyEl.textContent = text;

    if (srv.noticeUpdatedAt) {
      timeEl.textContent = `Atualizado em ${srv.noticeUpdatedAt}`;
      timeEl.hidden = false;
    } else {
      timeEl.hidden = true;
    }
  }

  function applyStatusUI({ status, playersText, versionText, motd, headerText }) {
    state.serverState = status;

    const ledClasses = ['status-online', 'status-offline', 'status-checking', 'status-unconfigured'];
    const headerLed = $('header-status-led');
    const serverLed = $('server-status-led');
    ledClasses.forEach((cls) => {
      headerLed.classList.remove(cls);
      serverLed.classList.remove(cls);
    });

    const mappedClass = `status-${status}`;
    headerLed.classList.add(mappedClass);
    serverLed.classList.add(mappedClass);

    $('header-status-text').textContent = headerText;

    const titles = {
      online: 'Servidor online',
      offline: 'Servidor parado (offline)',
      checking: 'Consultando status…',
      unconfigured: 'Configure o endereço do servidor',
    };
    $('server-status-title').textContent = titles[status] || 'Status do servidor';
    $('server-status-motd').textContent = motd;
    $('metric-players').textContent = playersText;
    $('metric-version').textContent = versionText;
    $('metric-checked').textContent = formatNowTime();

    renderOfflineNotice();
  }

  async function fetchMcStatus(address, edition) {
    const isBedrock = edition === 'bedrock';

    // Primária: mcstatus.io (CORS liberado para navegadores)
    try {
      const endpoint = `https://api.mcstatus.io/v2/status/${isBedrock ? 'bedrock' : 'java'}/${encodeURIComponent(address)}`;
      const res = await fetch(endpoint, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        return {
          online: Boolean(data.online),
          playersOnline: data.players?.online ?? 0,
          playersMax: data.players?.max ?? 0,
          version: data.version?.name_clean || data.version?.name_raw || '—',
          motd: (data.motd?.clean || '').replace(/\s+/g, ' ').trim(),
        };
      }
    } catch {
      // Cai para fallback abaixo
    }

    // Fallback: mcsrvstat.us v3
    const fallbackUrl = `https://api.mcsrvstat.us/${isBedrock ? 'bedrock/' : ''}3/${encodeURIComponent(address)}`;
    const res2 = await fetch(fallbackUrl, { cache: 'no-store' });
    if (!res2.ok) throw new Error('Falha ao consultar API de status');
    const data2 = await res2.json();
    const motdArr = Array.isArray(data2.motd?.clean) ? data2.motd.clean : [];
    return {
      online: Boolean(data2.online),
      playersOnline: data2.players?.online ?? 0,
      playersMax: data2.players?.max ?? 0,
      version: data2.version || '—',
      motd: motdArr.join(' ').replace(/\s+/g, ' ').trim(),
    };
  }

  async function checkServerStatus() {
    const address = getTargetServerAddress();
    const edition = state.config.server?.edition || 'java';

    if (isPlaceholderAddress(address)) {
      applyStatusUI({
        status: 'unconfigured',
        playersText: '—',
        versionText: '—',
        motd: 'Troque o endereço de exemplo na Área Admin pelo IP real do servidor para consultar online/offline automaticamente.',
        headerText: 'IP pendente',
      });
      return;
    }

    applyStatusUI({
      status: 'checking',
      playersText: '…',
      versionText: '…',
      motd: `Consultando ${address} em tempo real…`,
      headerText: 'Verificando…',
    });

    try {
      const result = await fetchMcStatus(address, edition);
      state.lastStatusData = result;

      if (result.online) {
        const playersLabel =
          result.playersMax > 0
            ? `${result.playersOnline} / ${result.playersMax}`
            : String(result.playersOnline);
        applyStatusUI({
          status: 'online',
          playersText: playersLabel,
          versionText: result.version || 'Online',
          motd: result.motd || 'Servidor ativo e aceitando conexões.',
          headerText: `Online · ${playersLabel}`,
        });
      } else {
        applyStatusUI({
          status: 'offline',
          playersText: '0',
          versionText: 'Offline',
          motd: 'O servidor não respondeu no momento.',
          headerText: 'Servidor parado',
        });
      }
    } catch {
      applyStatusUI({
        status: 'offline',
        playersText: '—',
        versionText: 'Indisponível',
        motd: 'Não foi possível consultar o servidor agora. Tente atualizar em alguns instantes.',
        headerText: 'Sem resposta',
      });
    }
  }

  /* ========================================================================
     Copiar Chave de Acesso
     ======================================================================== */

  async function copyAccessKey() {
    const text = (state.config.server?.accessKey || '').trim();
    if (!text) return;

    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand('copy');
      } catch {
        ok = false;
      }
      document.body.removeChild(area);
    }

    const btn = $('copy-key-btn');
    const label = $('copy-key-label');
    const iconDefault = $('copy-icon-default');
    const iconDone = $('copy-icon-done');

    if (ok) {
      btn.classList.add('is-copied');
      label.textContent = 'Chave copiada!';
      iconDefault.hidden = true;
      iconDone.hidden = false;
      showToast('Chave de acesso copiada para a área de transferência.');

      clearTimeout(copyAccessKey._timer);
      copyAccessKey._timer = setTimeout(() => {
        btn.classList.remove('is-copied');
        label.textContent = 'Copiar chave';
        iconDefault.hidden = false;
        iconDone.hidden = true;
      }, 2200);
    } else {
      showToast('Selecione o texto da chave e copie manualmente.');
    }
  }

  /* ========================================================================
     Painel Admin com Token Pessoal do GitHub
     ======================================================================== */

  function getSavedToken() {
    return localStorage.getItem(STORAGE_KEYS.token) || '';
  }

  function getSavedRepoMeta() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.repoMeta);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignora erro de parse
    }
    const detected = detectGitHubPagesRepo();
    return {
      owner: detected?.owner || state.config.site.githubOwner || 'gustavofss1',
      repo: detected?.repo || state.config.site.githubRepo || 'portal-servidor',
      branch: state.config.site.githubBranch || 'main',
    };
  }

  function switchAdminTab(tabKey) {
    document.querySelectorAll('.admin-subtab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminTab === tabKey);
    });
    ['servidor', 'pacote', 'novidades', 'geral'].forEach((k) => {
      const pane = $(`admin-pane-${k}`);
      if (!pane) return;
      const active = k === tabKey;
      pane.hidden = !active;
      pane.classList.toggle('is-active', active);
    });
  }

  function openAdminModal(initialTab = 'servidor') {
    state.draftConfig = structuredClone(state.config);
    populateAdminForm();
    switchAdminTab(initialTab);
    $('admin-save-feedback').hidden = true;
    $('admin-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeAdminModal() {
    $('admin-modal').hidden = true;
    document.body.style.overflow = '';
    if (window.location.hash === '#admin') {
      history.replaceState(null, '', `#${state.activeTab}`);
    }
  }

  function populateAdminForm() {
    const cfg = state.draftConfig;
    const meta = getSavedRepoMeta();
    const token = getSavedToken();

    $('admin-gh-owner').value = meta.owner;
    $('admin-gh-repo').value = meta.repo;
    $('admin-gh-branch').value = meta.branch;
    $('admin-gh-token').value = token;
    $('forget-token-btn').hidden = !token;

    const statusEl = $('token-connection-status');
    statusEl.className = 'admin-help-text';
    if (token) {
      statusEl.textContent = 'Token salvo neste aparelho. Clique em "Conectar" para testar ou salve direto.';
      statusEl.classList.add('is-ok');
    } else {
      statusEl.textContent = 'Seu token fica salvo apenas neste aparelho — ninguém mais tem acesso.';
    }

    // Servidor & Aviso
    $('edit-offline-notice').value = cfg.server.offlineNotice || '';
    $('edit-offline-title').value = cfg.server.offlineNoticeTitle || 'Aviso do servidor';
    $('edit-always-show-notice').checked = Boolean(cfg.server.alwaysShowNotice);
    $('edit-access-key').value = cfg.server.accessKey || '';
    $('edit-status-address').value = cfg.server.statusAddress || '';
    $('edit-server-edition').value = cfg.server.edition || 'java';
    $('edit-access-hint').value = cfg.server.accessHint || '';

    // Pacote & Vídeos
    $('edit-world-download-url').value = cfg.worldPack.downloadUrl || '';
    $('edit-world-version').value = cfg.worldPack.version || '';
    $('edit-world-size').value = cfg.worldPack.fileSize || '';
    $('edit-world-mc').value = cfg.worldPack.mcVersion || '';
    $('edit-world-desc').value = cfg.worldPack.description || '';
    $('edit-world-video').value = cfg.worldPack.tutorialVideoUrl || '';

    $('edit-zalith-url').value = cfg.zalith.officialUrl || '';
    $('edit-zalith-video-1').value = cfg.zalith.downloadTutorial?.videoUrl || '';
    $('edit-zalith-video-2').value = cfg.zalith.setupTutorial?.videoUrl || '';

    // Geral
    $('edit-site-name').value = cfg.site.name || '';
    $('edit-site-subtitle').value = cfg.site.subtitle || '';

    renderAdminNewsLists();
  }

  function renderAdminNewsLists() {
    renderSingleAdminNewsList('bedrockUi', $('admin-list-bedrock'));
    renderSingleAdminNewsList('modEnergia', $('admin-list-energia'));
  }

  function renderSingleAdminNewsList(categoryKey, container) {
    const items = state.draftConfig.news[categoryKey] || [];
    container.innerHTML = '';

    if (!items.length) {
      const p = document.createElement('p');
      p.className = 'admin-help-text';
      p.textContent = 'Nenhum item cadastrado.';
      container.appendChild(p);
      return;
    }

    items.forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'admin-news-row';

      const info = document.createElement('div');
      info.className = 'admin-news-row-text';

      const title = document.createElement('div');
      title.className = 'admin-news-row-title';
      title.textContent = item.title;

      const meta = document.createElement('div');
      meta.className = 'admin-news-row-meta';
      meta.textContent = [item.version, item.date].filter(Boolean).join(' • ');

      info.append(title, meta);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-remove-item';
      delBtn.textContent = 'Remover';
      delBtn.addEventListener('click', () => {
        state.draftConfig.news[categoryKey].splice(idx, 1);
        renderAdminNewsLists();
      });

      row.append(info, delBtn);
      container.appendChild(row);
    });
  }

  function collectDraftFromForm() {
    const cfg = state.draftConfig;
    const prevNotice = (state.config.server.offlineNotice || '').trim();
    const nextNotice = $('edit-offline-notice').value.trim();

    cfg.site.name = $('edit-site-name').value.trim() || 'Forja & Núcleo';
    cfg.site.subtitle = $('edit-site-subtitle').value.trim() || 'Portal oficial do servidor';
    cfg.site.githubOwner = $('admin-gh-owner').value.trim() || 'gustavofss1';
    cfg.site.githubRepo = $('admin-gh-repo').value.trim() || 'portal-servidor';
    cfg.site.githubBranch = $('admin-gh-branch').value.trim() || 'main';

    cfg.server.offlineNotice = nextNotice;
    cfg.server.offlineNoticeTitle = $('edit-offline-title').value.trim() || 'Aviso do servidor';
    cfg.server.alwaysShowNotice = $('edit-always-show-notice').checked;
    cfg.server.accessKey = $('edit-access-key').value.trim();
    cfg.server.statusAddress = $('edit-status-address').value.trim();
    cfg.server.edition = $('edit-server-edition').value || 'java';
    cfg.server.accessHint = $('edit-access-hint').value.trim();
    if (nextNotice && nextNotice !== prevNotice) {
      cfg.server.noticeUpdatedAt = formatDateTimePT();
    }

    cfg.worldPack.downloadUrl = $('edit-world-download-url').value.trim();
    cfg.worldPack.version = $('edit-world-version').value.trim();
    cfg.worldPack.fileSize = $('edit-world-size').value.trim();
    cfg.worldPack.mcVersion = $('edit-world-mc').value.trim();
    cfg.worldPack.description = $('edit-world-desc').value.trim();
    cfg.worldPack.tutorialVideoUrl = $('edit-world-video').value.trim();

    cfg.zalith.officialUrl = $('edit-zalith-url').value.trim();
    cfg.zalith.downloadTutorial.videoUrl = $('edit-zalith-video-1').value.trim();
    cfg.zalith.setupTutorial.videoUrl = $('edit-zalith-video-2').value.trim();

    return cfg;
  }

  function setAdminFeedback(message, kind) {
    const el = $('admin-save-feedback');
    el.textContent = message;
    el.className = 'admin-feedback';
    if (kind) el.classList.add(`is-${kind}`);
    el.hidden = false;
  }

  async function verifyGitHubToken() {
    const owner = $('admin-gh-owner').value.trim();
    const repo = $('admin-gh-repo').value.trim();
    const branch = $('admin-gh-branch').value.trim() || 'main';
    const token = $('admin-gh-token').value.trim();
    const statusEl = $('token-connection-status');

    if (!owner || !repo || !token) {
      statusEl.textContent = 'Preencha usuário, repositório e token para conectar.';
      statusEl.className = 'admin-help-text is-err';
      return false;
    }

    statusEl.textContent = 'Verificando permissão no GitHub…';
    statusEl.className = 'admin-help-text';

    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
        },
      });

      if (!res.ok) {
        statusEl.textContent = `GitHub recusou a conexão (HTTP ${res.status}). Confira o token e o nome do repositório.`;
        statusEl.className = 'admin-help-text is-err';
        return false;
      }

      const repoData = await res.json();
      const canPush = Boolean(repoData.permissions?.push);

      localStorage.setItem(STORAGE_KEYS.token, token);
      localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));
      $('forget-token-btn').hidden = false;

      if (canPush) {
        statusEl.textContent = `Conectado em ${owner}/${repo} com permissão de escrita.`;
        statusEl.className = 'admin-help-text is-ok';
      } else {
        statusEl.textContent =
          'Conectado, mas este token não tem permissão de escrita em Contents (Read and write).';
        statusEl.className = 'admin-help-text is-err';
      }
      return canPush;
    } catch {
      statusEl.textContent = 'Erro de rede ao falar com o GitHub. Verifique sua conexão.';
      statusEl.className = 'admin-help-text is-err';
      return false;
    }
  }

  async function publishConfigToGitHub() {
    const updated = collectDraftFromForm();
    const owner = updated.site.githubOwner;
    const repo = updated.site.githubRepo;
    const branch = updated.site.githubBranch || 'main';
    const token = $('admin-gh-token').value.trim() || getSavedToken();

    if (!token) {
      setAdminFeedback(
        'Cole seu token do GitHub acima para publicar no ar, ou use "Visualizar agora" / "Baixar config.json".',
        'error'
      );
      return;
    }

    localStorage.setItem(STORAGE_KEYS.token, token);
    localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));
    $('forget-token-btn').hidden = false;

    const publishBtn = $('admin-publish-btn');
    publishBtn.disabled = true;
    publishBtn.textContent = 'Publicando…';
    setAdminFeedback('Enviando config.json atualizado para o GitHub…', '');

    const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/config.json`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    };

    try {
      // 1. Busca o SHA atual do config.json (se existir)
      let currentSha = null;
      const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, {
        headers,
        cache: 'no-store',
      });
      if (getRes.ok) {
        const fileInfo = await getRes.json();
        currentSha = fileInfo.sha;
      } else if (getRes.status !== 404) {
        throw new Error(`Erro ao ler arquivo atual (HTTP ${getRes.status})`);
      }

      // 2. Faz o commit da nova configuração
      const jsonString = `${JSON.stringify(updated, null, 2)}\n`;
      const payload = {
        message: `Atualiza portal pelo Painel Admin (${formatDateTimePT()})`,
        content: utf8ToBase64(jsonString),
        branch,
      };
      if (currentSha) payload.sha = currentSha;

      const putRes = await fetch(apiBase, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!putRes.ok) {
        const errBody = await putRes.json().catch(() => ({}));
        throw new Error(errBody.message || `HTTP ${putRes.status}`);
      }

      state.config = structuredClone(updated);
      renderSite();
      checkServerStatus();
      setAdminFeedback(
        'Salvo no GitHub! O site público atualiza automaticamente em cerca de 30 segundos.',
        'success'
      );
      showToast('Alterações publicadas no GitHub!');
    } catch (err) {
      setAdminFeedback(
        `Não foi possível salvar no GitHub: ${err.message}. Confira se o token tem permissão Contents: Read and write.`,
        'error'
      );
    } finally {
      publishBtn.disabled = false;
      publishBtn.textContent = 'Salvar e publicar no site';
    }
  }

  function downloadConfigJson() {
    const updated = collectDraftFromForm();
    const blob = new Blob([`${JSON.stringify(updated, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'config.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Arquivo config.json baixado.');
  }

  /* ========================================================================
     Inicialização e Eventos
     ======================================================================== */

  async function loadConfig() {
    try {
      const res = await fetch(`config.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const remote = await res.json();
        state.config = deepMerge(DEFAULT_CONFIG, remote);
      }
    } catch {
      // Se abrir via file:// ou offline, mantém DEFAULT_CONFIG limpo
    }

    const detected = detectGitHubPagesRepo();
    if (detected) {
      state.config.site.githubOwner = detected.owner;
      state.config.site.githubRepo = detected.repo;
    }
  }

  function bindEvents() {
    // 3 abas principais
    document.querySelectorAll('.tab-trigger').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
      btn.addEventListener('keydown', (e) => {
        const tabs = Array.from(document.querySelectorAll('.tab-trigger'));
        const i = tabs.indexOf(btn);
        if (e.key === 'ArrowRight') {
          const next = tabs[(i + 1) % tabs.length];
          next.focus();
          switchTab(next.dataset.tab);
        } else if (e.key === 'ArrowLeft') {
          const prev = tabs[(i - 1 + tabs.length) % tabs.length];
          prev.focus();
          switchTab(prev.dataset.tab);
        }
      });
    });

    $('brand-home-link').addEventListener('click', (e) => {
      e.preventDefault();
      switchTab('pacote');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('header-status-btn').addEventListener('click', () => {
      switchTab('chave');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Botão de download sem URL configurada ainda
    $('world-download-btn').addEventListener('click', (e) => {
      if ($('world-download-btn').dataset.ready !== 'true') {
        e.preventDefault();
        const note = $('world-download-note');
        note.textContent =
          'Link de download ainda não configurado. Abra a Área Admin no rodapé para colar o link do arquivo.';
        note.hidden = false;
      }
    });

    // Filtros de novidades
    document.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => applyNewsFilter(btn.dataset.newsFilter));
    });

    // Copiar chave e atualizar status
    $('copy-key-btn').addEventListener('click', copyAccessKey);
    $('refresh-status-btn').addEventListener('click', checkServerStatus);

    // Painel Admin
    $('open-admin-btn').addEventListener('click', () => openAdminModal('servidor'));
    $('close-admin-btn').addEventListener('click', closeAdminModal);
    $('admin-modal').addEventListener('click', (e) => {
      if (e.target === $('admin-modal')) closeAdminModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('admin-modal').hidden) closeAdminModal();
    });

    $('toggle-token-guide-btn').addEventListener('click', () => {
      const box = $('token-guide-box');
      box.hidden = !box.hidden;
    });

    $('verify-token-btn').addEventListener('click', verifyGitHubToken);
    $('forget-token-btn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.token);
      $('admin-gh-token').value = '';
      $('forget-token-btn').hidden = true;
      const statusEl = $('token-connection-status');
      statusEl.textContent = 'Token removido deste aparelho.';
      statusEl.className = 'admin-help-text';
      showToast('Token apagado deste aparelho.');
    });

    document.querySelectorAll('.admin-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
    });

    $('add-news-btn').addEventListener('click', () => {
      const cat = $('new-news-category').value;
      const title = $('new-news-title').value.trim();
      const summary = $('new-news-summary').value.trim();
      const version = $('new-news-version').value.trim();
      const date = $('new-news-date').value.trim() || 'Novo';

      if (!title || !summary) {
        setAdminFeedback('Preencha pelo menos o título e o resumo da novidade.', 'error');
        return;
      }

      state.draftConfig.news[cat].unshift({
        id: `${cat}-${Date.now()}`,
        version,
        date,
        title,
        summary,
      });

      $('new-news-title').value = '';
      $('new-news-summary').value = '';
      $('new-news-version').value = '';
      $('new-news-date').value = '';
      $('admin-save-feedback').hidden = true;
      renderAdminNewsLists();
    });

    $('admin-preview-btn').addEventListener('click', () => {
      state.config = structuredClone(collectDraftFromForm());
      renderSite();
      checkServerStatus();
      closeAdminModal();
      showToast('Pré-visualização aplicada nesta tela (ainda não publicado no GitHub).');
    });

    $('admin-publish-btn').addEventListener('click', publishConfigToGitHub);
    $('admin-download-json-btn').addEventListener('click', downloadConfigJson);

    window.addEventListener('hashchange', handleHashRoute);
  }

  function handleHashRoute() {
    const hash = (window.location.hash || '').replace('#', '').toLowerCase();
    if (hash === 'admin') {
      openAdminModal('servidor');
      return;
    }
    if (['pacote', 'chave', 'zalith'].includes(hash)) {
      switchTab(hash, false);
    }
  }

  async function init() {
    await loadConfig();
    bindEvents();
    renderSite();
    handleHashRoute();
    checkServerStatus();

    // Atualiza o status automaticamente a cada 60 segundos enquanto a página estiver visível
    state.statusTimer = setInterval(() => {
      if (!document.hidden) checkServerStatus();
    }, 60000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
