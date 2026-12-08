(() => {
  'use strict';

  const STORAGE_KEYS = {
    token: 'portal_servidor_gh_token',
    repoMeta: 'portal_servidor_gh_meta',
  };

  const MAX_DIRECT_UPLOAD_BYTES = 45 * 1024 * 1024; // 45 MB (limite prático seguro via GitHub Contents API)
  const WARN_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB (aviso de envio grande)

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
    serverState: 'checking',
    lastStatusData: null,
    statusTimer: null,
    pendingFiles: {
      pack: null,
      videoWorld: null,
      videoZalith1: null,
      videoZalith2: null,
    },
    pendingReleaseLinked: false,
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
      } else if (
        val &&
        typeof val === 'object' &&
        base[key] &&
        typeof base[key] === 'object' &&
        !Array.isArray(base[key])
      ) {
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
    }, 3000);
  }

  function formatNowTime() {
    return new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDatePT() {
    return new Date().toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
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

  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function sanitizeFilename(name) {
    return (name || 'arquivo')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        if (commaIdx === -1) {
          reject(new Error('Não foi possível ler o arquivo selecionado.'));
          return;
        }
        resolve(result.slice(commaIdx + 1));
      };
      reader.onerror = () => reject(new Error('Falha ao ler arquivo do aparelho.'));
      reader.readAsDataURL(file);
    });
  }

  function isSafeDownloadUrl(url) {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (trimmed.startsWith('blob:') || trimmed.startsWith('uploads/') || trimmed.startsWith('./uploads/')) {
      return true;
    }
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  }

  /* ========================================================================
     Parser inteligente de Vídeo (YouTube, Google Drive, Vimeo, MP4/Blob)
     ======================================================================== */

  function parseVideoSource(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return { type: 'empty' };

    if (url.startsWith('blob:')) {
      return { type: 'video', src: url };
    }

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

    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
    if (driveMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
      };
    }

    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      };
    }

    if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(url) && isSafeDownloadUrl(url)) {
      return { type: 'video', src: url };
    }

    if (isSafeDownloadUrl(url)) {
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
      video.playsInline = true;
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

    const placeholderBtn = document.createElement('button');
    placeholderBtn.type = 'button';
    placeholderBtn.className = 'video-poster-btn';
    placeholderBtn.setAttribute('aria-label', `Enviar vídeo: ${label}`);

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
      <span class="video-placeholder-note">Criador: envie o vídeo ou cole o link na Página do Criador.</span>
    `;

    placeholderBtn.append(img, overlay, center);
    placeholderBtn.addEventListener('click', () => openAdminModal('videos'));
    container.appendChild(placeholderBtn);
  }

  /* ========================================================================
     Renderização das 3 Abas
     ======================================================================== */

  function renderSite() {
    const cfg = state.config;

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
    if (isSafeDownloadUrl(cfg.worldPack.downloadUrl)) {
      downloadBtn.href = cfg.worldPack.downloadUrl.trim();
      downloadBtn.dataset.ready = 'true';
      if (cfg.worldPack.fileName) {
        downloadBtn.setAttribute('download', cfg.worldPack.fileName);
      } else {
        downloadBtn.removeAttribute('download');
      }
      downloadNote.hidden = true;
    } else {
      downloadBtn.href = '#pacote';
      downloadBtn.dataset.ready = 'false';
      downloadBtn.removeAttribute('download');
    }

    renderVideoStage(
      $('world-video-container'),
      cfg.worldPack.tutorialVideoUrl,
      cfg.worldPack.tutorialTitle || 'Vídeo tutorial do Pacote de Mundo'
    );

    // Histórico / Novidades (Bedrock UI e Mod Energia)
    renderNewsFeed($('bedrock-news-list'), cfg.news.bedrockUi || []);
    renderNewsFeed($('energia-news-list'), cfg.news.modEnergia || []);
    $('bedrock-count').textContent = String((cfg.news.bedrockUi || []).length);
    $('energia-count').textContent = String((cfg.news.modEnergia || []).length);
    applyNewsFilter(state.newsFilter);

    // Aba 2: Chave Acesso Servidor
    $('server-access-key').textContent = cfg.server.accessKey || 'Defina a chave na Página do Criador';
    $('server-access-hint').textContent = cfg.server.accessHint || '';
    $('server-edition-tag').textContent =
      cfg.server.edition === 'bedrock' ? 'Bedrock Edition' : 'Java Edition';
    renderOfflineNotice();

    // Aba 3: Zalith Launcher 2
    $('zalith-title').textContent = cfg.zalith.title || 'Zalith Launcher 2';
    $('zalith-description').textContent = cfg.zalith.description || '';
    $('zalith-official-label').textContent =
      cfg.zalith.officialButtonLabel || 'Abrir site oficial do Zalith Launcher 2';
    $('zalith-official-link').href = isSafeDownloadUrl(cfg.zalith.officialUrl)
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
      empty.textContent = 'Nenhuma atualização registrada nesta seção ainda.';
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
      if (item.bothMods) {
        const bothBadge = document.createElement('span');
        bothBadge.className = 'news-both-badge';
        bothBadge.textContent = 'Bedrock UI + Mod Energia';
        meta.appendChild(bothBadge);
      }
      if (item.date) {
        const dt = document.createElement('span');
        dt.className = 'news-date';
        dt.textContent = item.date;
        meta.appendChild(dt);
      }

      const title = document.createElement('h4');
      title.className = 'news-entry-title';
      title.textContent = item.title || (item.version ? `Atualização ${item.version}` : 'Atualização');

      const summary = document.createElement('p');
      summary.className = 'news-entry-summary';
      summary.textContent = item.summary || '';

      article.append(meta, title, summary);

      if (isSafeDownloadUrl(item.downloadUrl)) {
        const foot = document.createElement('div');
        foot.className = 'news-entry-foot';
        const link = document.createElement('a');
        link.className = 'news-download-link';
        link.href = item.downloadUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        if (item.fileName) link.setAttribute('download', item.fileName);
        link.textContent = item.fileSize
          ? `Baixar arquivo desta versão (${item.fileSize})`
          : 'Baixar arquivo desta versão';
        foot.appendChild(link);
        article.appendChild(foot);
      }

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
      // Fallback abaixo
    }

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
        motd: 'Troque o endereço de exemplo na Página do Criador pelo IP real do servidor para consultar online/offline automaticamente.',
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
     Página do Criador — Upload de Pacote, Vídeos, Histórico e Token GitHub
     ======================================================================== */

  function getSavedToken() {
    return localStorage.getItem(STORAGE_KEYS.token) || '';
  }

  function getSavedRepoMeta() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.repoMeta);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignora
    }
    const detected = detectGitHubPagesRepo();
    return {
      owner: detected?.owner || state.config.site.githubOwner || 'gustavofss1',
      repo: detected?.repo || state.config.site.githubRepo || 'portal-servidor',
      branch: state.config.site.githubBranch || 'main',
    };
  }

  function switchAdminTab(tabKey) {
    const valid = ['pacote', 'videos', 'servidor', 'historico'];
    const target = valid.includes(tabKey) ? tabKey : 'pacote';
    document.querySelectorAll('.admin-subtab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminTab === target);
    });
    valid.forEach((k) => {
      const pane = $(`admin-pane-${k}`);
      if (!pane) return;
      const active = k === target;
      pane.hidden = !active;
      pane.classList.toggle('is-active', active);
    });
  }

  function clearPendingFiles() {
    state.pendingFiles = {
      pack: null,
      videoWorld: null,
      videoZalith1: null,
      videoZalith2: null,
    };
    state.pendingReleaseLinked = false;

    const inputs = ['upload-pack-file', 'upload-video-world', 'upload-video-zalith1', 'upload-video-zalith2'];
    inputs.forEach((id) => {
      const el = $(id);
      if (el) el.value = '';
    });

    updatePackDropzoneUI();
    updateVideoSlotUI('videoWorld', 'badge-video-world', 'clear-video-world-btn');
    updateVideoSlotUI('videoZalith1', 'badge-video-zalith1', 'clear-video-zalith1-btn');
    updateVideoSlotUI('videoZalith2', 'badge-video-zalith2', 'clear-video-zalith2-btn');
  }

  function updatePackDropzoneUI() {
    const file = state.pendingFiles.pack;
    const zone = $('pack-dropzone');
    const titleEl = $('pack-file-label');
    const metaEl = $('pack-file-meta');
    const clearBtn = $('clear-pack-file-btn');

    if (!file) {
      zone.classList.remove('has-file');
      titleEl.textContent = 'Escolher arquivo do Pacote de Mundo';
      metaEl.textContent =
        'Aceita .zip, .mrpack, .jar, .mcpack — envio direto até 45 MB (acima disso, cole o link abaixo)';
      clearBtn.hidden = true;
      return;
    }

    const sizeStr = formatFileSize(file.size);
    zone.classList.add('has-file');
    titleEl.textContent = `${file.name} (${sizeStr})`;
    clearBtn.hidden = false;

    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      metaEl.textContent =
        `Este arquivo tem ${sizeStr} e passa do limite de 45 MB do envio direto pelo GitHub. Suba no Google Drive ou GitHub Releases e cole o link abaixo.`;
    } else if (file.size > WARN_UPLOAD_BYTES) {
      metaEl.textContent =
        `Pronto para enviar (${sizeStr}). Arquivo grande — mantenha a aba aberta até concluir o envio.`;
    } else {
      metaEl.textContent =
        `Pronto para enviar para o site (${sizeStr}). Escolha a categoria, versão e o que mudou abaixo.`;
    }
  }

  function updateVideoSlotUI(slotKey, badgeId, clearBtnId) {
    const file = state.pendingFiles[slotKey];
    const badge = $(badgeId);
    const clearBtn = $(clearBtnId);

    badge.className = 'upload-slot-badge';
    if (!file) {
      badge.textContent = 'Sem arquivo pendente';
      clearBtn.hidden = true;
      return;
    }

    const sizeStr = formatFileSize(file.size);
    clearBtn.hidden = false;
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      badge.textContent = `${file.name} (${sizeStr}) — acima de 45 MB (use link YouTube/Drive)`;
      badge.classList.add('is-warn');
    } else {
      badge.textContent = `Pronto: ${file.name} (${sizeStr})`;
      badge.classList.add('has-file');
    }
  }

  function handlePackFileSelected(file) {
    if (!file) return;
    state.pendingFiles.pack = file;
    $('edit-world-size').value = formatFileSize(file.size);
    updatePackDropzoneUI();
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      setAdminFeedback(
        `O arquivo "${file.name}" tem ${formatFileSize(file.size)}. O envio direto no GitHub aceita até 45 MB — para arquivos maiores, suba no Google Drive/MediaFire e cole o link no campo abaixo.`,
        'error'
      );
    } else {
      $('admin-save-feedback').hidden = true;
    }
  }

  function handleVideoFileSelected(slotKey, file, badgeId, clearBtnId) {
    if (!file) return;
    state.pendingFiles[slotKey] = file;
    updateVideoSlotUI(slotKey, badgeId, clearBtnId);
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      setAdminFeedback(
        `O vídeo "${file.name}" tem ${formatFileSize(file.size)} (limite do envio direto: 45 MB). Para vídeos longos, suba no YouTube (Não listado) ou Google Drive e cole o link.`,
        'error'
      );
    } else {
      $('admin-save-feedback').hidden = true;
    }
  }

  function openAdminModal(initialTab = 'pacote') {
    state.draftConfig = structuredClone(state.config);
    clearPendingFiles();
    populateAdminForm();
    switchAdminTab(initialTab);
    $('admin-save-feedback').hidden = true;
    $('admin-modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function closeAdminModal() {
    $('admin-modal').hidden = true;
    document.body.style.overflow = '';
    if (window.location.hash === '#admin' || window.location.hash === '#criador') {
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
      statusEl.textContent = 'Token salvo neste aparelho. Pronto para enviar arquivos e publicar.';
      statusEl.classList.add('is-ok');
    } else {
      statusEl.textContent =
        'Seu token fica salvo apenas neste aparelho — ninguém mais consegue enviar ou alterar arquivos.';
    }

    // Aba 1: Enviar Pacote de Mundo
    $('edit-world-download-url').value =
      cfg.worldPack.downloadUrl && !cfg.worldPack.downloadUrl.startsWith('blob:')
        ? cfg.worldPack.downloadUrl
        : '';
    $('edit-world-mc').value = cfg.worldPack.mcVersion || '';
    $('edit-world-size').value = cfg.worldPack.fileSize || '';
    $('edit-world-desc').value = cfg.worldPack.description || '';
    $('release-version-input').value = '';
    $('release-title-input').value = '';
    $('release-changelog-input').value = '';
    $('release-pending-note').textContent =
      'Ao clicar em "Salvar e publicar no site", o arquivo e o histórico vão juntos para o ar.';

    // Aba 2: Vídeos
    $('edit-world-video').value =
      cfg.worldPack.tutorialVideoUrl && !cfg.worldPack.tutorialVideoUrl.startsWith('blob:')
        ? cfg.worldPack.tutorialVideoUrl
        : '';
    $('edit-zalith-video-1').value =
      cfg.zalith.downloadTutorial?.videoUrl && !cfg.zalith.downloadTutorial.videoUrl.startsWith('blob:')
        ? cfg.zalith.downloadTutorial.videoUrl
        : '';
    $('edit-zalith-video-2').value =
      cfg.zalith.setupTutorial?.videoUrl && !cfg.zalith.setupTutorial.videoUrl.startsWith('blob:')
        ? cfg.zalith.setupTutorial.videoUrl
        : '';
    $('edit-zalith-url').value = cfg.zalith.officialUrl || '';

    // Aba 3: Servidor & Aviso + Geral
    $('edit-offline-notice').value = cfg.server.offlineNotice || '';
    $('edit-offline-title').value = cfg.server.offlineNoticeTitle || 'Aviso do servidor';
    $('edit-always-show-notice').checked = Boolean(cfg.server.alwaysShowNotice);
    $('edit-access-key').value = cfg.server.accessKey || '';
    $('edit-status-address').value = cfg.server.statusAddress || '';
    $('edit-server-edition').value = cfg.server.edition || 'java';
    $('edit-access-hint').value = cfg.server.accessHint || '';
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
      p.textContent = 'Nenhuma versão no histórico.';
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
      title.textContent = item.title || item.version || 'Atualização';

      const meta = document.createElement('div');
      meta.className = 'admin-news-row-meta';
      meta.textContent = [item.version, item.date, item.bothMods ? 'Os 2 mods' : '']
        .filter(Boolean)
        .join(' • ');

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

  function getSelectedModTarget() {
    const checked = document.querySelector('input[name="release-mod-target"]:checked');
    return checked ? checked.value : 'both';
  }

  /**
   * Se o criador preencheu versão + texto do que mudou (e opcionalmente um arquivo),
   * registra essa atualização no topo do histórico (Bedrock UI, Mod Energia ou Os 2)
   * e atualiza versão/tamanho do Pacote de Mundo.
   */
  function applyPendingReleaseToDraft({ requireFields = false, downloadUrlOverride = null } = {}) {
    const version = $('release-version-input').value.trim();
    const changelog = $('release-changelog-input').value.trim();
    const customTitle = $('release-title-input').value.trim();
    const target = getSelectedModTarget();
    const packFile = state.pendingFiles.pack;
    const externalUrl = $('edit-world-download-url').value.trim();
    const sizeText = $('edit-world-size').value.trim() || (packFile ? formatFileSize(packFile.size) : '');

    if (!version && !changelog) {
      if (requireFields) {
        setAdminFeedback(
          'Preencha o número da versão e o texto do que mudou para registrar no histórico.',
          'error'
        );
        return false;
      }
      return true;
    }

    if (!version || !changelog) {
      setAdminFeedback(
        'Para adicionar ao histórico, informe tanto o número da versão quanto o texto do que mudou.',
        'error'
      );
      return false;
    }

    const entryDownloadUrl = downloadUrlOverride || externalUrl || '';
    const entryBase = {
      id: `rel-${Date.now()}`,
      version,
      date: formatDatePT(),
      title: customTitle || `Atualização ${version}`,
      summary: changelog,
      bothMods: target === 'both',
      fileSize: sizeText,
      fileName: packFile ? packFile.name : '',
      downloadUrl: entryDownloadUrl,
      _attachPackUpload: Boolean(packFile && !downloadUrlOverride),
    };

    if (target === 'bedrockUi' || target === 'both') {
      state.draftConfig.news.bedrockUi.unshift({ ...entryBase, id: `${entryBase.id}-b` });
    }
    if (target === 'modEnergia' || target === 'both') {
      state.draftConfig.news.modEnergia.unshift({ ...entryBase, id: `${entryBase.id}-e` });
    }

    state.draftConfig.worldPack.version = version;
    if (sizeText) state.draftConfig.worldPack.fileSize = sizeText;
    if (entryDownloadUrl) state.draftConfig.worldPack.downloadUrl = entryDownloadUrl;
    if (packFile) state.draftConfig.worldPack.fileName = packFile.name;

    state.pendingReleaseLinked = true;
    $('release-version-input').value = '';
    $('release-title-input').value = '';
    $('release-changelog-input').value = '';
    renderAdminNewsLists();

    const targetLabel =
      target === 'both' ? 'Bedrock UI e Mod Energia' : target === 'bedrockUi' ? 'Bedrock UI' : 'Mod Energia';
    $('release-pending-note').textContent = `Versão ${version} adicionada ao histórico (${targetLabel})!`;
    return true;
  }

  function attachUploadedPackUrlToHistory(downloadUrl, fileName, fileSize) {
    ['bedrockUi', 'modEnergia'].forEach((cat) => {
      (state.draftConfig.news[cat] || []).forEach((item) => {
        if (item._attachPackUpload) {
          item.downloadUrl = downloadUrl;
          item.fileName = fileName;
          item.fileSize = fileSize;
          delete item._attachPackUpload;
        }
      });
    });
  }

  function stripInternalFlags(cfg) {
    ['bedrockUi', 'modEnergia'].forEach((cat) => {
      (cfg.news[cat] || []).forEach((item) => {
        delete item._attachPackUpload;
      });
    });
    return cfg;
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

    const typedDownloadUrl = $('edit-world-download-url').value.trim();
    if (typedDownloadUrl) {
      cfg.worldPack.downloadUrl = typedDownloadUrl;
    }
    const typedSize = $('edit-world-size').value.trim();
    if (typedSize) cfg.worldPack.fileSize = typedSize;
    cfg.worldPack.mcVersion = $('edit-world-mc').value.trim();
    cfg.worldPack.description = $('edit-world-desc').value.trim();

    const vWorld = $('edit-world-video').value.trim();
    if (vWorld || !state.pendingFiles.videoWorld) cfg.worldPack.tutorialVideoUrl = vWorld;

    cfg.zalith.officialUrl = $('edit-zalith-url').value.trim();
    const vZ1 = $('edit-zalith-video-1').value.trim();
    if (vZ1 || !state.pendingFiles.videoZalith1) cfg.zalith.downloadTutorial.videoUrl = vZ1;
    const vZ2 = $('edit-zalith-video-2').value.trim();
    if (vZ2 || !state.pendingFiles.videoZalith2) cfg.zalith.setupTutorial.videoUrl = vZ2;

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
      const res = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github+json',
          },
        }
      );

      if (!res.ok) {
        statusEl.textContent = `GitHub recusou a conexão (HTTP ${res.status}). Confira o token e o repositório.`;
        statusEl.className = 'admin-help-text is-err';
        return false;
      }

      const repoData = await res.json();
      const canPush = Boolean(repoData.permissions?.push);

      localStorage.setItem(STORAGE_KEYS.token, token);
      localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));
      $('forget-token-btn').hidden = false;

      if (canPush) {
        statusEl.textContent = `Conectado em ${owner}/${repo} com permissão de envio de arquivos.`;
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

  async function uploadBinaryToGitHub({ owner, repo, branch, token, repoPath, file, commitMessage }) {
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      throw new Error(
        `"${file.name}" tem ${formatFileSize(file.size)} e ultrapassa o limite de 45 MB do envio direto. Use um link externo (Google Drive / YouTube).`
      );
    }

    const base64Content = await fileToBase64(file);
    const encodedPath = repoPath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
    };

    let existingSha = null;
    const checkRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
      headers,
      cache: 'no-store',
    });
    if (checkRes.ok) {
      const info = await checkRes.json();
      existingSha = info.sha;
    }

    const body = {
      message: commitMessage,
      content: base64Content,
      branch,
    };
    if (existingSha) body.sha = existingSha;

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!putRes.ok) {
      const errData = await putRes.json().catch(() => ({}));
      throw new Error(errData.message || `Erro HTTP ${putRes.status} ao enviar ${file.name}`);
    }

    const data = await putRes.json();
    return (
      data.content?.download_url ||
      `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`
    );
  }

  async function publishAllToGitHub() {
    // Se preencheu versão + changelog e clicou direto em publicar, registra automaticamente no histórico
    if (!applyPendingReleaseToDraft({ requireFields: false })) {
      return;
    }

    const updated = collectDraftFromForm();
    const owner = updated.site.githubOwner;
    const repo = updated.site.githubRepo;
    const branch = updated.site.githubBranch || 'main';
    const token = $('admin-gh-token').value.trim() || getSavedToken();

    if (!token) {
      setAdminFeedback(
        'Cole seu token do GitHub acima para enviar arquivos e publicar, ou clique em "Visualizar agora" para testar localmente.',
        'error'
      );
      return;
    }

    // Valida tamanho de todos os arquivos pendentes antes de começar o envio
    const queued = [
      { key: 'pack', file: state.pendingFiles.pack, label: 'Pacote de Mundo' },
      { key: 'videoWorld', file: state.pendingFiles.videoWorld, label: 'Vídeo do Pacote de Mundo' },
      { key: 'videoZalith1', file: state.pendingFiles.videoZalith1, label: 'Vídeo 1 do Zalith' },
      { key: 'videoZalith2', file: state.pendingFiles.videoZalith2, label: 'Vídeo 2 do Zalith' },
    ].filter((q) => Boolean(q.file));

    const oversized = queued.find((q) => q.file.size > MAX_DIRECT_UPLOAD_BYTES);
    if (oversized) {
      setAdminFeedback(
        `${oversized.label} ("${oversized.file.name}" — ${formatFileSize(oversized.file.size)}) passa de 45 MB. Remova o arquivo e cole um link do Google Drive ou YouTube.`,
        'error'
      );
      return;
    }

    localStorage.setItem(STORAGE_KEYS.token, token);
    localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));
    $('forget-token-btn').hidden = false;

    const publishBtn = $('admin-publish-btn');
    publishBtn.disabled = true;
    publishBtn.textContent = 'Enviando…';

    try {
      const totalSteps = queued.length + 1;
      let step = 0;

      // 1. Envia Pacote de Mundo (se selecionado)
      if (state.pendingFiles.pack) {
        step += 1;
        const f = state.pendingFiles.pack;
        setAdminFeedback(
          `(${step}/${totalSteps}) Enviando Pacote de Mundo "${f.name}" (${formatFileSize(f.size)})…`,
          ''
        );
        const safeVer = sanitizeFilename(updated.worldPack.version || 'versao');
        const safeName = sanitizeFilename(f.name);
        const repoPath = `uploads/pacotes/${safeVer}-${Date.now()}-${safeName}`;
        const rawUrl = await uploadBinaryToGitHub({
          owner,
          repo,
          branch,
          token,
          repoPath,
          file: f,
          commitMessage: `Envia Pacote de Mundo ${updated.worldPack.version || ''} (${f.name})`,
        });

        updated.worldPack.downloadUrl = rawUrl;
        updated.worldPack.fileName = f.name;
        updated.worldPack.fileSize = formatFileSize(f.size);
        attachUploadedPackUrlToHistory(rawUrl, f.name, formatFileSize(f.size));
      }

      // 2. Envia os vídeos selecionados
      const videoSlots = [
        {
          key: 'videoWorld',
          prefix: 'tutorial-pacote',
          apply: (url) => {
            updated.worldPack.tutorialVideoUrl = url;
          },
        },
        {
          key: 'videoZalith1',
          prefix: 'zalith-baixar',
          apply: (url) => {
            updated.zalith.downloadTutorial.videoUrl = url;
          },
        },
        {
          key: 'videoZalith2',
          prefix: 'zalith-configurar',
          apply: (url) => {
            updated.zalith.setupTutorial.videoUrl = url;
          },
        },
      ];

      for (const slot of videoSlots) {
        const f = state.pendingFiles[slot.key];
        if (!f) continue;
        step += 1;
        setAdminFeedback(
          `(${step}/${totalSteps}) Enviando vídeo "${f.name}" (${formatFileSize(f.size)})…`,
          ''
        );
        const safeName = sanitizeFilename(f.name);
        const repoPath = `uploads/videos/${slot.prefix}-${Date.now()}-${safeName}`;
        const rawUrl = await uploadBinaryToGitHub({
          owner,
          repo,
          branch,
          token,
          repoPath,
          file: f,
          commitMessage: `Envia vídeo ${slot.prefix} (${f.name})`,
        });
        slot.apply(rawUrl);
      }

      // 3. Atualiza config.json com tudo + histórico
      step += 1;
      setAdminFeedback(`(${step}/${totalSteps}) Salvando histórico e configurações no site…`, '');

      const cleanConfig = stripInternalFlags(structuredClone(updated));
      const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/config.json`;
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      };

      let currentSha = null;
      const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, {
        headers,
        cache: 'no-store',
      });
      if (getRes.ok) {
        const fileInfo = await getRes.json();
        currentSha = fileInfo.sha;
      } else if (getRes.status !== 404) {
        throw new Error(`Erro ao ler config.json atual (HTTP ${getRes.status})`);
      }

      const payload = {
        message: `Atualiza portal pela Página do Criador (${formatDateTimePT()})`,
        content: utf8ToBase64(`${JSON.stringify(cleanConfig, null, 2)}\n`),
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

      state.config = structuredClone(cleanConfig);
      state.draftConfig = structuredClone(cleanConfig);
      clearPendingFiles();
      renderSite();
      renderAdminNewsLists();
      checkServerStatus();
      setAdminFeedback(
        'Tudo enviado e salvo no GitHub! O site público atualiza automaticamente em cerca de 30 segundos.',
        'success'
      );
      showToast('Arquivos e histórico publicados no site!');
    } catch (err) {
      setAdminFeedback(`Não foi possível publicar: ${err.message}`, 'error');
    } finally {
      publishBtn.disabled = false;
      publishBtn.textContent = 'Salvar e publicar no site';
    }
  }

  function applyLocalPreview() {
    if (!applyPendingReleaseToDraft({ requireFields: false })) {
      return;
    }

    const updated = collectDraftFromForm();

    // Cria URLs temporárias locais para testar downloads e vídeos enviados direto na pré-visualização!
    if (state.pendingFiles.pack) {
      const blobUrl = URL.createObjectURL(state.pendingFiles.pack);
      const sizeStr = formatFileSize(state.pendingFiles.pack.size);
      updated.worldPack.downloadUrl = blobUrl;
      updated.worldPack.fileName = state.pendingFiles.pack.name;
      updated.worldPack.fileSize = sizeStr;
      attachUploadedPackUrlToHistory(blobUrl, state.pendingFiles.pack.name, sizeStr);
    }
    if (state.pendingFiles.videoWorld) {
      updated.worldPack.tutorialVideoUrl = URL.createObjectURL(state.pendingFiles.videoWorld);
    }
    if (state.pendingFiles.videoZalith1) {
      updated.zalith.downloadTutorial.videoUrl = URL.createObjectURL(state.pendingFiles.videoZalith1);
    }
    if (state.pendingFiles.videoZalith2) {
      updated.zalith.setupTutorial.videoUrl = URL.createObjectURL(state.pendingFiles.videoZalith2);
    }

    state.config = stripInternalFlags(structuredClone(updated));
    renderSite();
    checkServerStatus();
    closeAdminModal();
    showToast('Pré-visualização aplicada nesta tela (ainda não enviado ao GitHub).');
  }

  function downloadConfigJson() {
    applyPendingReleaseToDraft({ requireFields: false });
    const updated = stripInternalFlags(structuredClone(collectDraftFromForm()));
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
      // Mantém DEFAULT_CONFIG se aberto offline / file://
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

    $('world-download-btn').addEventListener('click', (e) => {
      if ($('world-download-btn').dataset.ready !== 'true') {
        e.preventDefault();
        const note = $('world-download-note');
        note.textContent =
          'Arquivo ainda não enviado. Abra a Página do Criador no rodapé para enviar o Pacote de Mundo.';
        note.hidden = false;
      }
    });

    document.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => applyNewsFilter(btn.dataset.newsFilter));
    });

    $('copy-key-btn').addEventListener('click', copyAccessKey);
    $('refresh-status-btn').addEventListener('click', checkServerStatus);

    // Página do Criador
    $('open-admin-btn').addEventListener('click', () => openAdminModal('pacote'));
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

    // Upload Pacote de Mundo (clique + arrastar e soltar)
    const packInput = $('upload-pack-file');
    const packZone = $('pack-dropzone');
    packInput.addEventListener('change', () => {
      if (packInput.files?.[0]) handlePackFileSelected(packInput.files[0]);
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      packZone.addEventListener(evt, (e) => {
        e.preventDefault();
        packZone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      packZone.addEventListener(evt, (e) => {
        e.preventDefault();
        packZone.classList.remove('is-dragover');
      });
    });
    packZone.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) handlePackFileSelected(file);
    });
    $('clear-pack-file-btn').addEventListener('click', () => {
      state.pendingFiles.pack = null;
      packInput.value = '';
      updatePackDropzoneUI();
    });

    // Assistente GitHub Releases (arquivos até 2 GB, sem aviso de vírus)
    $('open-gh-release-btn').addEventListener('click', () => {
      const owner = $('admin-gh-owner').value.trim() || state.config.site.githubOwner || 'gustavofss1';
      const repo = $('admin-gh-repo').value.trim() || state.config.site.githubRepo || 'portal-servidor';
      const ver = $('release-version-input').value.trim();
      const params = new URLSearchParams();
      if (ver) {
        params.set('tag', ver);
        params.set('title', `Pacote de Mundo ${ver}`);
      }
      const url = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/new${params.toString() ? `?${params.toString()}` : ''}`;
      window.open(url, '_blank', 'noopener,noreferrer');

      const st = $('release-fetch-status');
      st.className = 'admin-help-text';
      st.textContent =
        'Arraste seu arquivo lá no GitHub em "Attach binaries", clique em "Publish release", depois volte aqui e clique no botão 2.';
      st.hidden = false;
    });

    $('fetch-gh-release-btn').addEventListener('click', async () => {
      const owner = $('admin-gh-owner').value.trim() || state.config.site.githubOwner || 'gustavofss1';
      const repo = $('admin-gh-repo').value.trim() || state.config.site.githubRepo || 'portal-servidor';
      const token = $('admin-gh-token').value.trim() || getSavedToken();
      const st = $('release-fetch-status');
      const btn = $('fetch-gh-release-btn');

      btn.disabled = true;
      st.hidden = false;
      st.className = 'admin-help-text';
      st.textContent = 'Procurando o último arquivo publicado no GitHub Releases…';

      try {
        const headers = { Accept: 'application/vnd.github+json' };
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=10`,
          { headers, cache: 'no-store' }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const releases = await res.json();
        const found = Array.isArray(releases)
          ? releases.find((r) => Array.isArray(r.assets) && r.assets.length > 0)
          : null;

        if (!found) {
          st.className = 'admin-help-text is-err';
          st.textContent =
            'Nenhum arquivo encontrado em Releases ainda. Clique no botão 1, anexe o arquivo lá e clique em "Publish release" primeiro.';
          return;
        }

        const asset = found.assets[0];
        const sizeStr = formatFileSize(asset.size);

        // Limpa eventual arquivo local > 45 MB selecionado antes
        state.pendingFiles.pack = null;
        packInput.value = '';
        updatePackDropzoneUI();

        $('edit-world-download-url').value = asset.browser_download_url;
        if (sizeStr) $('edit-world-size').value = sizeStr;
        if (!$('release-version-input').value.trim() && found.tag_name) {
          $('release-version-input').value = found.tag_name;
        }
        state.draftConfig.worldPack.fileName = asset.name;

        st.className = 'admin-help-text is-ok';
        st.textContent = `Encontrado: "${asset.name}" (${sizeStr}) — link preenchido automaticamente! Agora escolha Bedrock UI / Mod Energia / Os 2, escreva o que mudou e clique em "Salvar e publicar no site".`;
        showToast(`Arquivo ${asset.name} (${sizeStr}) puxado do GitHub!`);
      } catch (err) {
        st.className = 'admin-help-text is-err';
        st.textContent = `Não foi possível consultar o GitHub Releases (${err.message}).`;
      } finally {
        btn.disabled = false;
      }
    });

    // Adicionar atualização ao histórico
    $('add-release-draft-btn').addEventListener('click', () => {
      if (applyPendingReleaseToDraft({ requireFields: true })) {
        setAdminFeedback(
          'Atualização adicionada ao histórico! Agora clique em "Salvar e publicar no site" (ou "Visualizar agora").',
          'success'
        );
      }
    });

    // Upload dos 3 vídeos
    const videoBindings = [
      { inputId: 'upload-video-world', key: 'videoWorld', badgeId: 'badge-video-world', clearId: 'clear-video-world-btn' },
      { inputId: 'upload-video-zalith1', key: 'videoZalith1', badgeId: 'badge-video-zalith1', clearId: 'clear-video-zalith1-btn' },
      { inputId: 'upload-video-zalith2', key: 'videoZalith2', badgeId: 'badge-video-zalith2', clearId: 'clear-video-zalith2-btn' },
    ];
    videoBindings.forEach(({ inputId, key, badgeId, clearId }) => {
      const input = $(inputId);
      input.addEventListener('change', () => {
        if (input.files?.[0]) handleVideoFileSelected(key, input.files[0], badgeId, clearId);
      });
      $(clearId).addEventListener('click', () => {
        state.pendingFiles[key] = null;
        input.value = '';
        updateVideoSlotUI(key, badgeId, clearId);
      });
    });

    $('admin-preview-btn').addEventListener('click', applyLocalPreview);
    $('admin-publish-btn').addEventListener('click', publishAllToGitHub);
    $('admin-download-json-btn').addEventListener('click', downloadConfigJson);

    window.addEventListener('hashchange', handleHashRoute);
  }

  function handleHashRoute() {
    const hash = (window.location.hash || '').replace('#', '').toLowerCase();
    if (hash === 'admin' || hash === 'criador') {
      openAdminModal('pacote');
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

    state.statusTimer = setInterval(() => {
      if (!document.hidden) checkServerStatus();
    }, 60000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
