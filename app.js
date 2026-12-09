(() => {
  'use strict';

  const STORAGE_KEYS = {
    token: 'portal_servidor_gh_token',
    repoMeta: 'portal_servidor_gh_meta',
  };

  const MAX_DIRECT_UPLOAD_BYTES = 45 * 1024 * 1024;

  const DEFAULT_CONFIG = {
    site: {
      name: 'Forja & Núcleo',
      githubOwner: 'gustavofss1',
      githubRepo: 'portal-servidor',
      githubBranch: 'main',
    },
    worldPack: {
      title: 'Pacote de Mundo',
      version: 'v2.4',
      mcVersion: 'Java 1.21.1',
      mobileDownloadUrl: '',
      mobileFileName: '',
      mobileFileSize: '',
      pcDownloadUrl: '',
      pcFileName: '',
      pcFileSize: '',
      downloadUrl: '',
      fileName: '',
      fileSize: '',
      tutorialTitle: 'Vídeo tutorial',
      tutorialVideoUrl: '',
    },
    news: {
      bedrockUi: [
        {
          id: 'bui-1',
          version: 'v1.6',
          date: 'Recente',
          title: 'Atualização v1.6',
          summary: 'Inventário e menus adaptados para toque no celular.',
        },
        {
          id: 'bui-2',
          version: 'v1.5',
          date: 'Anterior',
          title: 'Atualização v1.5',
          summary: 'HUD compacto com coordenadas e armadura.',
        },
      ],
      modEnergia: [
        {
          id: 'eng-1',
          version: 'v2.2',
          date: 'Recente',
          title: 'Atualização v2.2',
          summary: 'Gerador térmico de cobre e cabos isolados.',
        },
        {
          id: 'eng-2',
          version: 'v2.1',
          date: 'Anterior',
          title: 'Atualização v2.1',
          summary: 'Bateria modular e painel de consumo.',
        },
      ],
    },
    server: {
      accessKey: 'jogar.seuservidor.exemplo.com',
      statusAddress: '',
      edition: 'java',
      offlineNoticeTitle: 'Aviso',
      offlineNotice: 'Servidor em manutenção no momento.',
      alwaysShowNotice: false,
      noticeUpdatedAt: '',
    },
    zalith: {
      title: 'Zalith Launcher 2',
      officialUrl: 'https://github.com/ZalithLauncher/ZalithLauncher2/releases',
      officialButtonLabel: 'Abrir site oficial',
      downloadTutorial: {
        title: 'Como baixar',
        videoUrl: '',
      },
      setupTutorial: {
        title: 'Como configurar',
        videoUrl: '',
      },
    },
    ruleCategories: [
      {
        id: 'cat-1',
        name: 'Geral',
        rules: [
          { id: 'r-1', title: 'Respeito', description: 'Trate todos os jogadores com respeito.' },
          { id: 'r-2', title: 'Sem trapaças', description: 'Proibido hack, x-ray ou qualquer vantagem ilegal.' },
        ],
      },
    ],
  };

  let state = {
    config: structuredClone(DEFAULT_CONFIG),
    draftConfig: null,
    activeTab: 'pacote',
    newsFilter: 'all',
    serverState: 'checking',
    statusTimer: null,
    pendingFiles: {
      packMobile: null,
      packPc: null,
      videoWorld: null,
      videoZalith1: null,
      videoZalith2: null,
    },
    editingCatId: null,
    editingRuleId: null,
    tokenVerified: false,
    verifiedToken: '',
    isPublishing: false,
    lastConfigSha: '',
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
    }, 2600);
  }

  function formatNowTime() {
    return new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function formatDatePT() {
    return new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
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

  function base64ToUtf8(b64) {
    const binary = atob((b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const idx = result.indexOf(',');
        if (idx === -1) return reject(new Error('Erro ao ler arquivo.'));
        resolve(result.slice(idx + 1));
      };
      reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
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
     Player de Vídeo (YouTube, Google Drive, Vimeo, MP4 / Blob)
     ======================================================================== */

  function parseVideoSource(rawUrl) {
    const url = (rawUrl || '').trim();
    if (!url) return { type: 'empty' };
    if (url.startsWith('blob:')) return { type: 'video', src: url };

    const ytMatch = url.match(
      /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (ytMatch) {
      const id = ytMatch[1];
      return {
        type: 'youtube',
        id,
        isShorts: /youtube\.com\/shorts\//i.test(url),
        embedUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
        thumbUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      };
    }

    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
    if (driveMatch) {
      return { type: 'iframe', embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview` };
    }

    const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeoMatch) {
      return {
        type: 'iframe',
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
        vimeoUrl: `https://vimeo.com/${vimeoMatch[1]}`,
      };
    }

    if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(url) && isSafeDownloadUrl(url)) {
      return { type: 'video', src: url };
    }

    if (isSafeDownloadUrl(url)) return { type: 'external', url };
    return { type: 'empty' };
  }

  function resetVideoAspect(container) {
    container.classList.remove('is-vertical', 'is-horizontal');
    container.style.aspectRatio = '';
    container.style.removeProperty('--video-ratio');
  }

  function applyVideoAspect(container, width, height) {
    if (!container || !width || !height) return;
    const rawRatio = width / height;
    const clampedRatio = Math.max(0.4, Math.min(2.4, rawRatio));
    const isVertical = height > width;
    container.style.aspectRatio = `${width} / ${height}`;
    container.style.setProperty('--video-ratio', String(clampedRatio));
    container.classList.toggle('is-vertical', isVertical);
    container.classList.toggle('is-horizontal', !isVertical);
  }

  async function probeOEmbedAspect(container, token, oembedUrl) {
    try {
      const res = await fetch(oembedUrl);
      if (!res.ok) return;
      const data = await res.json();
      if (container.dataset.renderToken !== token) return;
      if (data.width && data.height) {
        applyVideoAspect(container, Number(data.width), Number(data.height));
      }
    } catch {
      // mantém proporção padrão se oEmbed não estiver disponível
    }
  }

  function renderVideoStage(container, rawUrl, label) {
    if (!container) return;
    const renderToken = String((Number(container.dataset.renderToken) || 0) + 1);
    container.dataset.renderToken = renderToken;
    container.innerHTML = '';
    resetVideoAspect(container);

    const posterFallback = container.dataset.poster || 'assets/hero-world.jpg';
    const parsed = parseVideoSource(rawUrl);

    if (parsed.type === 'youtube') {
      if (parsed.isShorts) {
        applyVideoAspect(container, 9, 16);
      } else {
        applyVideoAspect(container, 16, 9);
        probeOEmbedAspect(
          container,
          renderToken,
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${parsed.id}`)}&format=json`
        );
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'video-poster-btn';
      btn.setAttribute('aria-label', label);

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
      `;

      btn.append(img, overlay, center);
      btn.addEventListener('click', () => {
        const iframe = document.createElement('iframe');
        iframe.src = parsed.embedUrl;
        iframe.title = label;
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        iframe.allowFullscreen = true;
        container.innerHTML = '';
        container.appendChild(iframe);
      });
      container.appendChild(btn);
      return;
    }

    if (parsed.type === 'iframe') {
      applyVideoAspect(container, 16, 9);
      if (parsed.vimeoUrl) {
        probeOEmbedAspect(
          container,
          renderToken,
          `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(parsed.vimeoUrl)}`
        );
      }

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
      const src = parsed.src;
      video.src = !src.startsWith('blob:') && !src.includes('#') ? `${src}#t=0.001` : src;
      video.controls = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.preload = 'metadata';

      const syncDimensions = () => {
        if (container.dataset.renderToken !== renderToken) return;
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          applyVideoAspect(container, video.videoWidth, video.videoHeight);
        }
      };
      video.addEventListener('loadedmetadata', syncDimensions);
      video.addEventListener('loadeddata', syncDimensions);
      video.addEventListener('resize', syncDimensions);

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
      center.innerHTML = `<span class="play-emblem"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5-11-6.5z"/></svg></span><span class="video-poster-caption">Abrir vídeo</span>`;
      link.append(img, overlay, center);
      container.appendChild(link);
      return;
    }

    const placeholder = document.createElement('div');
    placeholder.className = 'video-poster-btn is-empty';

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
      <span class="video-poster-caption">Em breve</span>
    `;

    placeholder.append(img, overlay, center);
    container.appendChild(placeholder);
  }

  /* ========================================================================
     Renderização do Site
     ======================================================================== */

  function renderSite() {
    const cfg = state.config;

    document.title = cfg.site.name || 'Forja & Núcleo';
    $('site-name').textContent = cfg.site.name || 'Forja & Núcleo';
    $('footer-brand-line').textContent = cfg.site.name || 'Forja & Núcleo';

    // Aba 1: Pacote de Mundo (Celular + PC)
    const wp = cfg.worldPack;
    $('world-title').textContent = wp.title || 'Pacote de Mundo';
    $('world-version').textContent = wp.version || '—';
    $('world-mc-version').textContent = wp.mcVersion || '—';
    $('world-tutorial-title').textContent = wp.tutorialTitle || 'Vídeo tutorial';

    const mobileUrl = (wp.mobileDownloadUrl || wp.downloadUrl || '').trim();
    const mobileSize = (wp.mobileFileSize || (wp.mobileDownloadUrl ? '' : wp.fileSize) || '').trim();
    const mobileName = (wp.mobileFileName || (wp.mobileDownloadUrl ? '' : wp.fileName) || '').trim();

    const pcUrl = (wp.pcDownloadUrl || '').trim();
    const pcSize = (wp.pcFileSize || '').trim();
    const pcName = (wp.pcFileName || '').trim();

    const mobileBtn = $('world-download-mobile-btn');
    const pcBtn = $('world-download-pc-btn');
    const downloadNote = $('world-download-note');
    downloadNote.hidden = true;

    $('world-download-mobile-label').textContent = mobileSize ? `Baixar Celular (${mobileSize})` : 'Baixar Celular';
    if (isSafeDownloadUrl(mobileUrl)) {
      mobileBtn.href = mobileUrl;
      mobileBtn.dataset.ready = 'true';
      if (mobileName) mobileBtn.setAttribute('download', mobileName);
      else mobileBtn.removeAttribute('download');
    } else {
      mobileBtn.href = '#pacote';
      mobileBtn.dataset.ready = 'false';
      mobileBtn.removeAttribute('download');
    }

    $('world-download-pc-label').textContent = pcSize ? `Baixar PC (${pcSize})` : 'Baixar PC';
    if (isSafeDownloadUrl(pcUrl)) {
      pcBtn.href = pcUrl;
      pcBtn.dataset.ready = 'true';
      if (pcName) pcBtn.setAttribute('download', pcName);
      else pcBtn.removeAttribute('download');
    } else {
      pcBtn.href = '#pacote';
      pcBtn.dataset.ready = 'false';
      pcBtn.removeAttribute('download');
    }

    renderVideoStage(
      $('world-video-container'),
      cfg.worldPack.tutorialVideoUrl,
      cfg.worldPack.tutorialTitle || 'Vídeo tutorial'
    );

    renderNewsFeed($('bedrock-news-list'), cfg.news.bedrockUi || []);
    renderNewsFeed($('energia-news-list'), cfg.news.modEnergia || []);
    $('bedrock-count').textContent = String((cfg.news.bedrockUi || []).length);
    $('energia-count').textContent = String((cfg.news.modEnergia || []).length);
    applyNewsFilter(state.newsFilter);

    // Aba 2: Chave Acesso Servidor
    $('server-access-key').textContent = cfg.server.accessKey || '—';
    $('server-edition-tag').textContent = cfg.server.edition === 'bedrock' ? 'Bedrock' : 'Java';
    renderOfflineNotice();

    // Aba 3: Zalith Launcher 2
    $('zalith-title').textContent = cfg.zalith.title || 'Zalith Launcher 2';
    $('zalith-official-label').textContent = cfg.zalith.officialButtonLabel || 'Abrir site oficial';
    $('zalith-official-link').href = isSafeDownloadUrl(cfg.zalith.officialUrl)
      ? cfg.zalith.officialUrl.trim()
      : 'https://github.com/ZalithLauncher/ZalithLauncher2/releases';

    $('zalith-video-1-title').textContent = cfg.zalith.downloadTutorial?.title || 'Como baixar';
    renderVideoStage($('zalith-video-1-container'), cfg.zalith.downloadTutorial?.videoUrl, 'Como baixar');

    $('zalith-video-2-title').textContent = cfg.zalith.setupTutorial?.title || 'Como configurar';
    renderVideoStage($('zalith-video-2-container'), cfg.zalith.setupTutorial?.videoUrl, 'Como configurar');

    // Aba 4: Regras
    renderRulesList();
  }

  function ensureRuleCategories(cfg) {
    if (Array.isArray(cfg.ruleCategories)) return cfg.ruleCategories;
    if (Array.isArray(cfg.rules) && cfg.rules.length) {
      cfg.ruleCategories = [
        {
          id: 'cat-migrated',
          name: 'Geral',
          rules: cfg.rules.map((r, i) => ({
            id: r.id || `r-${i + 1}`,
            title: r.title || `Regra ${i + 1}`,
            description: r.description || '',
          })),
        },
      ];
      delete cfg.rules;
      return cfg.ruleCategories;
    }
    cfg.ruleCategories = [];
    return cfg.ruleCategories;
  }

  function renderRulesList() {
    const container = $('rules-list');
    if (!container) return;
    const categories = ensureRuleCategories(state.config);
    container.innerHTML = '';

    if (!categories.length) {
      const box = document.createElement('div');
      box.className = 'rule-category-block';
      const p = document.createElement('p');
      p.className = 'rules-empty-cat';
      p.textContent = 'Nenhuma regra cadastrada ainda.';
      box.appendChild(p);
      container.appendChild(box);
      return;
    }

    categories.forEach((cat, catIdx) => {
      const catNum = catIdx + 1;
      const block = document.createElement('section');
      block.className = 'rule-category-block';

      const head = document.createElement('div');
      head.className = 'rule-category-head';

      const badge = document.createElement('span');
      badge.className = 'rule-cat-num';
      badge.textContent = String(catNum);

      const h3 = document.createElement('h3');
      h3.className = 'rule-cat-title';
      h3.textContent = cat.name || `Categoria ${catNum}`;

      head.append(badge, h3);
      block.appendChild(head);

      const rules = Array.isArray(cat.rules) ? cat.rules : [];
      if (!rules.length) {
        const empty = document.createElement('p');
        empty.className = 'rules-empty-cat';
        empty.textContent = 'Nenhuma regra nesta categoria.';
        block.appendChild(empty);
      } else {
        const ol = document.createElement('ol');
        ol.className = 'rules-list';

        rules.forEach((rule, ruleIdx) => {
          const li = document.createElement('li');
          li.className = 'rule-card';

          const num = document.createElement('span');
          num.className = 'rule-num';
          num.textContent = `${catNum}.${ruleIdx + 1}`;

          const content = document.createElement('div');
          content.className = 'rule-content';

          const title = document.createElement('h4');
          title.className = 'rule-title';
          title.textContent = rule.title || `Regra ${catNum}.${ruleIdx + 1}`;
          content.appendChild(title);

          if (rule.description) {
            const desc = document.createElement('p');
            desc.className = 'rule-desc';
            desc.textContent = rule.description;
            content.appendChild(desc);
          }

          li.append(num, content);
          ol.appendChild(li);
        });

        block.appendChild(ol);
      }

      container.appendChild(block);
    });
  }

  function renderNewsFeed(container, items) {
    container.innerHTML = '';
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'news-empty';
      empty.textContent = 'Sem atualizações.';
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

      const hasCustomTitle =
        Boolean(item.title) && item.title.trim() !== `Atualização ${(item.version || '').trim()}`;
      if (hasCustomTitle) {
        const heading = document.createElement('h4');
        heading.className = 'news-entry-title';
        heading.textContent = item.title;
        article.append(meta, heading);
      } else {
        article.append(meta);
      }

      if (item.summary) {
        const summary = document.createElement('p');
        summary.className = 'news-entry-summary';
        summary.textContent = item.summary;
        article.append(summary);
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
     Abas
     ======================================================================== */

  function switchTab(tabName, updateHash = true) {
    const valid = ['pacote', 'chave', 'zalith', 'regras'];
    const target = valid.includes(tabName) ? tabName : 'pacote';
    state.activeTab = target;

    document.querySelectorAll('.tab-trigger').forEach((btn) => {
      const active = btn.dataset.tab === target;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });

    valid.forEach((key) => {
      const panel = $(`panel-${key}`);
      if (!panel) return;
      const active = key === target;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });

    const scroller = $('page-scroll');
    if (scroller) scroller.scrollTop = 0;

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }
  }

  /* ========================================================================
     Status Automático do Servidor + Aviso Quando Parado
     ======================================================================== */

  function getTargetServerAddress() {
    const srv = state.config.server || {};
    return (srv.statusAddress || srv.accessKey || '').trim();
  }

  function isPlaceholderAddress(addr) {
    if (!addr) return true;
    const lower = addr.toLowerCase();
    return lower.includes('exemplo.com') || lower.includes('seuservidor') || lower.includes('example.com');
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
      (srv.alwaysShowNotice || state.serverState === 'offline' || state.serverState === 'unconfigured');

    box.hidden = !shouldShow;
    if (!shouldShow) return;

    box.classList.toggle('is-offline', state.serverState === 'offline');
    titleEl.textContent = srv.offlineNoticeTitle || 'Aviso';
    bodyEl.textContent = text;

    if (srv.noticeUpdatedAt) {
      timeEl.textContent = srv.noticeUpdatedAt;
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

    headerLed.classList.add(`status-${status}`);
    serverLed.classList.add(`status-${status}`);
    $('header-status-text').textContent = headerText;

    const titles = {
      online: 'Online',
      offline: 'Offline',
      checking: 'Verificando…',
      unconfigured: 'IP não configurado',
    };
    $('server-status-title').textContent = titles[status] || 'Status';

    const motdEl = $('server-status-motd');
    if (motd) {
      motdEl.textContent = motd;
      motdEl.hidden = false;
    } else {
      motdEl.hidden = true;
    }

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
      // Fallback
    }

    const fallbackUrl = `https://api.mcsrvstat.us/${isBedrock ? 'bedrock/' : ''}3/${encodeURIComponent(address)}`;
    const res2 = await fetch(fallbackUrl, { cache: 'no-store' });
    if (!res2.ok) throw new Error('Falha');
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
        motd: '',
        headerText: 'Offline',
      });
      return;
    }

    applyStatusUI({
      status: 'checking',
      playersText: '…',
      versionText: '…',
      motd: '',
      headerText: 'Verificando…',
    });

    try {
      const result = await fetchMcStatus(address, edition);
      if (result.online) {
        const playersLabel =
          result.playersMax > 0 ? `${result.playersOnline} / ${result.playersMax}` : String(result.playersOnline);
        applyStatusUI({
          status: 'online',
          playersText: playersLabel,
          versionText: result.version || 'Online',
          motd: result.motd,
          headerText: `Online · ${playersLabel}`,
        });
      } else {
        applyStatusUI({
          status: 'offline',
          playersText: '0',
          versionText: 'Offline',
          motd: '',
          headerText: 'Offline',
        });
      }
    } catch {
      applyStatusUI({
        status: 'offline',
        playersText: '—',
        versionText: 'Offline',
        motd: '',
        headerText: 'Offline',
      });
    }
  }

  /* ========================================================================
     Copiar Chave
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
      label.textContent = 'Copiado!';
      iconDefault.hidden = true;
      iconDone.hidden = false;
      showToast('Chave copiada.');

      clearTimeout(copyAccessKey._timer);
      copyAccessKey._timer = setTimeout(() => {
        btn.classList.remove('is-copied');
        label.textContent = 'Copiar';
        iconDefault.hidden = false;
        iconDone.hidden = true;
      }, 2000);
    }
  }

  /* ========================================================================
     Página do Criador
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

  function setAuthGateStatus(message, kind = '') {
    const el = $('auth-gate-status');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'admin-help-text auth-gate-status';
    if (kind) el.classList.add(`is-${kind}`);
    el.hidden = !message;
  }

  function setAdminUnlocked(unlocked, labelText = '') {
    state.tokenVerified = Boolean(unlocked);
    const panel = $('admin-modal-panel');
    if (panel) panel.classList.toggle('is-locked', !unlocked);
    $('admin-modal-title').textContent = unlocked ? 'Página do Criador' : 'Acesso restrito';
    $('admin-auth-gate').hidden = unlocked;
    $('admin-workspace').hidden = !unlocked;
    $('admin-modal-foot').hidden = !unlocked;

    if (unlocked) {
      const led = $('token-led');
      const statusEl = $('token-connection-status');
      if (led) led.className = 'status-led status-online';
      if (statusEl) {
        statusEl.className = 'admin-help-text is-ok';
        statusEl.textContent = labelText || 'Conectado';
      }
      setAuthGateStatus('');
    } else {
      const fb = $('admin-save-feedback');
      if (fb) fb.hidden = true;
    }
  }

  function switchAdminTab(tabKey) {
    const valid = ['pacote', 'videos', 'zalith', 'regras', 'servidor', 'historico'];
    const target = valid.includes(tabKey) ? tabKey : 'pacote';
    document.querySelectorAll('.admin-subtab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminTab === target);
    });
    valid.forEach((k) => {
      const pane = $(`admin-pane-${k}`);
      if (!pane) return;
      pane.hidden = k !== target;
    });
  }

  function clearPendingFiles() {
    state.pendingFiles = {
      packMobile: null,
      packPc: null,
      videoWorld: null,
      videoZalith1: null,
      videoZalith2: null,
    };
    [
      'upload-pack-mobile',
      'upload-pack-pc',
      'upload-video-world',
      'upload-video-zalith1',
      'upload-video-zalith2',
    ].forEach((id) => {
      const el = $(id);
      if (el) el.value = '';
    });
    updateFileSlotUI('packMobile', 'badge-pack-mobile', 'clear-pack-mobile-btn', 'Releases');
    updateFileSlotUI('packPc', 'badge-pack-pc', 'clear-pack-pc-btn', 'Releases');
    updateFileSlotUI('videoWorld', 'badge-video-world', 'clear-video-world-btn', 'link');
    updateFileSlotUI('videoZalith1', 'badge-video-zalith1', 'clear-video-zalith1-btn', 'link');
    updateFileSlotUI('videoZalith2', 'badge-video-zalith2', 'clear-video-zalith2-btn', 'link');
  }

  function updateFileSlotUI(slotKey, badgeId, clearBtnId, fallbackHint = 'link') {
    const file = state.pendingFiles[slotKey];
    const badge = $(badgeId);
    const clearBtn = $(clearBtnId);
    if (!badge || !clearBtn) return;

    badge.className = 'upload-slot-badge';
    if (!file) {
      badge.hidden = true;
      clearBtn.hidden = true;
      return;
    }

    const sizeStr = formatFileSize(file.size);
    badge.hidden = false;
    clearBtn.hidden = false;
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      badge.textContent = `${sizeStr} (>45 MB: use ${fallbackHint})`;
      badge.classList.add('is-warn');
    } else {
      badge.textContent = `${file.name} (${sizeStr})`;
      badge.classList.add('has-file');
    }
  }

  function handlePackFileSelected(slotKey, file, badgeId, clearBtnId, sizeInputId) {
    if (!file) return;
    state.pendingFiles[slotKey] = file;
    const sizeInput = $(sizeInputId);
    if (sizeInput) sizeInput.value = formatFileSize(file.size);
    updateFileSlotUI(slotKey, badgeId, clearBtnId, 'Releases');
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      setAdminFeedback(`Arquivo com ${formatFileSize(file.size)} (>45 MB). Use "1. GitHub Releases (até 2 GB)".`, 'error');
    } else {
      $('admin-save-feedback').hidden = true;
    }
  }

  function handleVideoFileSelected(slotKey, file, badgeId, clearBtnId) {
    if (!file) return;
    state.pendingFiles[slotKey] = file;
    updateFileSlotUI(slotKey, badgeId, clearBtnId, 'link');
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      setAdminFeedback(`Vídeo com ${formatFileSize(file.size)} (>45 MB). Cole link do YouTube ou Drive.`, 'error');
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
    $('release-fetch-status').hidden = true;
    const picker = $('release-assets-picker');
    if (picker) {
      picker.innerHTML = '';
      picker.hidden = true;
    }

    const savedToken = getSavedToken();
    const meta = getSavedRepoMeta();
    $('admin-modal').hidden = false;

    if (savedToken && state.tokenVerified && state.verifiedToken === savedToken) {
      setAdminUnlocked(true, `Conectado (${meta.owner}/${meta.repo})`);
      return;
    }

    setAdminUnlocked(false);
    if (savedToken) {
      $('admin-gh-token').value = savedToken;
      verifyGitHubToken({ silent: true });
    } else {
      setAuthGateStatus('');
      setTimeout(() => $('admin-gh-token')?.focus(), 50);
    }
  }

  function closeAdminModal() {
    $('admin-modal').hidden = true;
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
    $('repo-advanced-fields').hidden = true;

    const wp = cfg.worldPack;
    const mobileUrl = wp.mobileDownloadUrl || wp.downloadUrl || '';
    const mobileSize = wp.mobileFileSize || (wp.mobileDownloadUrl ? '' : wp.fileSize) || '';

    $('edit-world-version').value = wp.version || '';
    $('edit-world-mc').value = wp.mcVersion || '';
    $('edit-world-download-mobile').value = mobileUrl && !mobileUrl.startsWith('blob:') ? mobileUrl : '';
    $('edit-world-size-mobile').value = mobileSize;
    $('edit-world-download-pc').value =
      wp.pcDownloadUrl && !wp.pcDownloadUrl.startsWith('blob:') ? wp.pcDownloadUrl : '';
    $('edit-world-size-pc').value = wp.pcFileSize || '';

    $('mod-bedrock-version').value = '';
    $('mod-bedrock-title').value = '';
    $('mod-bedrock-desc').value = '';
    $('mod-energia-version').value = '';
    $('mod-energia-title').value = '';
    $('mod-energia-desc').value = '';
    updateModFormsVisibility();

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
    $('edit-zalith-btn-label').value = cfg.zalith.officialButtonLabel || 'Abrir site oficial';

    $('edit-offline-notice').value = cfg.server.offlineNotice || '';
    $('edit-always-show-notice').checked = Boolean(cfg.server.alwaysShowNotice);
    $('edit-access-key').value = cfg.server.accessKey || '';
    $('edit-status-address').value = cfg.server.statusAddress || '';
    $('edit-server-edition').value = cfg.server.edition || 'java';
    $('edit-site-name').value = cfg.site.name || '';
    $('new-rule-cat-name').value = '';
    $('new-rule-title').value = '';
    $('new-rule-desc').value = '';
    state.editingCatId = null;
    state.editingRuleId = null;

    ensureRuleCategories(state.draftConfig);
    renderAdminNewsLists();
    renderAdminRulesList();
  }

  function renderAdminRulesList(selectedCatId = null) {
    const container = $('admin-rules-list');
    const select = $('new-rule-category');
    if (!container || !select) return;

    const categories = ensureRuleCategories(state.draftConfig);
    categories.forEach((cat, ci) => {
      if (!cat.id) cat.id = `cat-${ci + 1}-${Date.now()}`;
      if (!Array.isArray(cat.rules)) cat.rules = [];
      cat.rules.forEach((r, ri) => {
        if (!r.id) r.id = `r-${ci + 1}-${ri + 1}-${Date.now()}`;
      });
    });

    const prevValue = selectedCatId || select.value;

    // Atualiza dropdown de categorias
    select.innerHTML = '';
    if (!categories.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Crie uma categoria acima';
      select.appendChild(opt);
      select.disabled = true;
    } else {
      select.disabled = false;
      categories.forEach((cat, idx) => {
        const opt = document.createElement('option');
        opt.value = cat.id;
        opt.textContent = `${idx + 1}. ${cat.name}`;
        select.appendChild(opt);
      });
      if (categories.some((c) => c.id === prevValue)) {
        select.value = prevValue;
      } else {
        select.value = categories[categories.length - 1].id;
      }
    }

    container.innerHTML = '';
    if (!categories.length) {
      const p = document.createElement('p');
      p.className = 'admin-help-text';
      p.textContent = 'Nenhuma categoria criada ainda.';
      container.appendChild(p);
      return;
    }

    categories.forEach((cat, catIdx) => {
      const catNum = catIdx + 1;
      const group = document.createElement('div');
      group.className = 'admin-cat-group';

      const head = document.createElement('div');
      head.className = 'admin-cat-head';

      if (state.editingCatId === cat.id) {
        const editRow = document.createElement('div');
        editRow.className = 'inline-edit-row';

        const catBadge = document.createElement('span');
        catBadge.className = 'admin-rule-num admin-rule-cat-badge';
        catBadge.textContent = String(catNum);

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'compact-input';
        nameInput.value = cat.name || '';
        nameInput.placeholder = 'Nome da categoria';

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn btn-verdigris btn-sm';
        saveBtn.dataset.inlineSave = 'true';
        saveBtn.textContent = 'Salvar';
        const doSaveCat = () => {
          const val = nameInput.value.trim();
          if (!val) return;
          cat.name = val;
          state.editingCatId = null;
          renderAdminRulesList(cat.id);
        };
        saveBtn.addEventListener('click', doSaveCat);
        nameInput.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            doSaveCat();
          }
        });

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'btn btn-slate btn-sm';
        cancelBtn.textContent = 'Cancelar';
        cancelBtn.addEventListener('click', () => {
          state.editingCatId = null;
          renderAdminRulesList(cat.id);
        });

        editRow.append(catBadge, nameInput, saveBtn, cancelBtn);
        head.appendChild(editRow);
      } else {
        const labelWrap = document.createElement('div');
        labelWrap.className = 'admin-cat-label';

        const catBadge = document.createElement('span');
        catBadge.className = 'admin-rule-num admin-rule-cat-badge';
        catBadge.textContent = String(catNum);

        const catName = document.createElement('span');
        catName.className = 'admin-cat-name';
        catName.textContent = cat.name;

        labelWrap.append(catBadge, catName);

        const catControls = document.createElement('div');
        catControls.className = 'rule-order-btns';

        const upCatBtn = document.createElement('button');
        upCatBtn.type = 'button';
        upCatBtn.className = 'btn-order';
        upCatBtn.title = 'Subir categoria';
        upCatBtn.textContent = '↑';
        upCatBtn.disabled = catIdx === 0;
        upCatBtn.addEventListener('click', () => {
          if (catIdx === 0) return;
          [categories[catIdx - 1], categories[catIdx]] = [categories[catIdx], categories[catIdx - 1]];
          renderAdminRulesList(cat.id);
        });

        const downCatBtn = document.createElement('button');
        downCatBtn.type = 'button';
        downCatBtn.className = 'btn-order';
        downCatBtn.title = 'Descer categoria';
        downCatBtn.textContent = '↓';
        downCatBtn.disabled = catIdx === categories.length - 1;
        downCatBtn.addEventListener('click', () => {
          if (catIdx === categories.length - 1) return;
          [categories[catIdx], categories[catIdx + 1]] = [categories[catIdx + 1], categories[catIdx]];
          renderAdminRulesList(cat.id);
        });

        const editCatBtn = document.createElement('button');
        editCatBtn.type = 'button';
        editCatBtn.className = 'btn-edit-item';
        editCatBtn.textContent = 'Editar';
        editCatBtn.addEventListener('click', () => {
          state.editingCatId = cat.id;
          state.editingRuleId = null;
          renderAdminRulesList(cat.id);
        });

        const delCatBtn = document.createElement('button');
        delCatBtn.type = 'button';
        delCatBtn.className = 'btn-remove-item';
        delCatBtn.textContent = '✕';
        delCatBtn.title = 'Remover categoria';
        delCatBtn.addEventListener('click', () => {
          categories.splice(catIdx, 1);
          if (state.editingCatId === cat.id) state.editingCatId = null;
          renderAdminRulesList();
        });

        catControls.append(upCatBtn, downCatBtn, editCatBtn, delCatBtn);
        head.append(labelWrap, catControls);
      }

      group.appendChild(head);

      const rulesWrap = document.createElement('div');
      rulesWrap.className = 'admin-cat-rules';

      const rules = cat.rules;
      if (!rules.length) {
        const empty = document.createElement('div');
        empty.className = 'admin-rule-row';
        empty.innerHTML = '<span class="admin-help-text">Sem regras ainda.</span>';
        rulesWrap.appendChild(empty);
      } else {
        rules.forEach((rule, ruleIdx) => {
          const row = document.createElement('div');
          row.className = 'admin-rule-row';

          if (state.editingRuleId === rule.id) {
            const box = document.createElement('div');
            box.className = 'inline-edit-box';

            const topGrid = document.createElement('div');
            topGrid.className = 'form-grid-2';

            const catField = document.createElement('label');
            catField.className = 'field';
            catField.innerHTML = '<span>Categoria</span>';
            const catSelect = document.createElement('select');
            categories.forEach((c, idx) => {
              const opt = document.createElement('option');
              opt.value = c.id;
              opt.textContent = `${idx + 1}. ${c.name}`;
              catSelect.appendChild(opt);
            });
            catSelect.value = cat.id;
            catField.appendChild(catSelect);

            const titleField = document.createElement('label');
            titleField.className = 'field';
            titleField.innerHTML = '<span>Título</span>';
            const titleInput = document.createElement('input');
            titleInput.type = 'text';
            titleInput.value = rule.title || '';
            titleField.appendChild(titleInput);

            topGrid.append(catField, titleField);

            const descField = document.createElement('label');
            descField.className = 'field';
            descField.innerHTML = '<span>Descrição</span>';
            const descInput = document.createElement('textarea');
            descInput.rows = 2;
            descInput.value = rule.description || '';
            descField.appendChild(descInput);

            const actions = document.createElement('div');
            actions.className = 'inline-edit-actions';

            const saveRuleBtn = document.createElement('button');
            saveRuleBtn.type = 'button';
            saveRuleBtn.className = 'btn btn-verdigris btn-sm';
            saveRuleBtn.dataset.inlineSave = 'true';
            saveRuleBtn.textContent = 'Salvar';
            saveRuleBtn.addEventListener('click', () => {
              const nextTitle = titleInput.value.trim();
              if (!nextTitle) {
                setAdminFeedback('O título da regra não pode ficar vazio.', 'error');
                return;
              }
              rule.title = nextTitle;
              rule.description = descInput.value.trim();

              const destCatId = catSelect.value;
              if (destCatId && destCatId !== cat.id) {
                const destCat = categories.find((c) => c.id === destCatId);
                if (destCat) {
                  rules.splice(ruleIdx, 1);
                  if (!Array.isArray(destCat.rules)) destCat.rules = [];
                  destCat.rules.push(rule);
                }
              }

              state.editingRuleId = null;
              $('admin-save-feedback').hidden = true;
              renderAdminRulesList(destCatId || cat.id);
            });

            const cancelRuleBtn = document.createElement('button');
            cancelRuleBtn.type = 'button';
            cancelRuleBtn.className = 'btn btn-slate btn-sm';
            cancelRuleBtn.textContent = 'Cancelar';
            cancelRuleBtn.addEventListener('click', () => {
              state.editingRuleId = null;
              renderAdminRulesList(cat.id);
            });

            actions.append(saveRuleBtn, cancelRuleBtn);
            box.append(topGrid, descField, actions);
            row.appendChild(box);
          } else {
            const num = document.createElement('span');
            num.className = 'admin-rule-num';
            num.textContent = `${catNum}.${ruleIdx + 1}`;

            const info = document.createElement('div');
            info.className = 'admin-rule-text';

            const title = document.createElement('div');
            title.className = 'admin-news-row-title';
            title.textContent = rule.title;
            info.appendChild(title);

            if (rule.description) {
              const meta = document.createElement('div');
              meta.className = 'admin-news-row-meta';
              meta.textContent = rule.description.slice(0, 90);
              info.appendChild(meta);
            }

            const controls = document.createElement('div');
            controls.className = 'rule-order-btns';

            const upBtn = document.createElement('button');
            upBtn.type = 'button';
            upBtn.className = 'btn-order';
            upBtn.title = 'Subir regra';
            upBtn.textContent = '↑';
            upBtn.disabled = ruleIdx === 0;
            upBtn.addEventListener('click', () => {
              if (ruleIdx === 0) return;
              [rules[ruleIdx - 1], rules[ruleIdx]] = [rules[ruleIdx], rules[ruleIdx - 1]];
              renderAdminRulesList(cat.id);
            });

            const downBtn = document.createElement('button');
            downBtn.type = 'button';
            downBtn.className = 'btn-order';
            downBtn.title = 'Descer regra';
            downBtn.textContent = '↓';
            downBtn.disabled = ruleIdx === rules.length - 1;
            downBtn.addEventListener('click', () => {
              if (ruleIdx === rules.length - 1) return;
              [rules[ruleIdx], rules[ruleIdx + 1]] = [rules[ruleIdx + 1], rules[ruleIdx]];
              renderAdminRulesList(cat.id);
            });

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'btn-edit-item';
            editBtn.textContent = 'Editar';
            editBtn.addEventListener('click', () => {
              state.editingRuleId = rule.id;
              state.editingCatId = null;
              renderAdminRulesList(cat.id);
            });

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn-remove-item';
            delBtn.textContent = '✕';
            delBtn.title = 'Remover regra';
            delBtn.addEventListener('click', () => {
              rules.splice(ruleIdx, 1);
              if (state.editingRuleId === rule.id) state.editingRuleId = null;
              renderAdminRulesList(cat.id);
            });

            controls.append(upBtn, downBtn, editBtn, delBtn);
            row.append(num, info, controls);
          }

          rulesWrap.appendChild(row);
        });
      }

      group.appendChild(rulesWrap);
      container.appendChild(group);
    });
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
      p.textContent = 'Vazio.';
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
      title.textContent = [item.version, item.date].filter(Boolean).join(' • ') || 'Atualização';

      const meta = document.createElement('div');
      meta.className = 'admin-news-row-meta';
      meta.textContent = (item.summary || item.title || '').slice(0, 80);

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

  function updateModFormsVisibility() {
    const target = getSelectedModTarget();
    const bForm = $('mod-form-bedrock');
    const eForm = $('mod-form-energia');
    if (bForm) bForm.hidden = target === 'modEnergia';
    if (eForm) eForm.hidden = target === 'bedrockUi';
  }

  function applyPendingReleaseToDraft(requireAtLeastOne = false) {
    const target = getSelectedModTarget();
    const allowBedrock = target === 'bedrockUi' || target === 'both';
    const allowEnergia = target === 'modEnergia' || target === 'both';

    const bVer = $('mod-bedrock-version').value.trim();
    const bTitle = $('mod-bedrock-title').value.trim();
    const bDesc = $('mod-bedrock-desc').value.trim();
    const addBedrock = allowBedrock && Boolean(bVer || bTitle || bDesc);

    const eVer = $('mod-energia-version').value.trim();
    const eTitle = $('mod-energia-title').value.trim();
    const eDesc = $('mod-energia-desc').value.trim();
    const addEnergia = allowEnergia && Boolean(eVer || eTitle || eDesc);

    if (!addBedrock && !addEnergia) {
      if (requireAtLeastOne) {
        setAdminFeedback('Preencha versão, título ou descrição para adicionar.', 'error');
        return false;
      }
      return true;
    }

    const dateStr = formatDatePT();
    const nowId = Date.now();
    const bothAdded = addBedrock && addEnergia;

    if (addBedrock) {
      state.draftConfig.news.bedrockUi.unshift({
        id: `rel-${nowId}-b`,
        version: bVer,
        date: dateStr,
        title: bTitle,
        summary: bDesc,
        bothMods: bothAdded,
      });
    }

    if (addEnergia) {
      state.draftConfig.news.modEnergia.unshift({
        id: `rel-${nowId}-e`,
        version: eVer,
        date: dateStr,
        title: eTitle,
        summary: eDesc,
        bothMods: bothAdded,
      });
    }

    $('mod-bedrock-version').value = '';
    $('mod-bedrock-title').value = '';
    $('mod-bedrock-desc').value = '';
    $('mod-energia-version').value = '';
    $('mod-energia-title').value = '';
    $('mod-energia-desc').value = '';
    renderAdminNewsLists();
    return true;
  }

  function stripInternalFlags(cfg) {
    ['bedrockUi', 'modEnergia'].forEach((cat) => {
      (cfg.news[cat] || []).forEach((item) => delete item._attachPackUpload);
    });
    return cfg;
  }

  function collectDraftFromForm() {
    const cfg = state.draftConfig;
    const prevNotice = (state.config.server.offlineNotice || '').trim();
    const nextNotice = $('edit-offline-notice').value.trim();

    cfg.site.name = $('edit-site-name').value.trim() || 'Forja & Núcleo';
    cfg.site.githubOwner = $('admin-gh-owner').value.trim() || 'gustavofss1';
    cfg.site.githubRepo = $('admin-gh-repo').value.trim() || 'portal-servidor';
    cfg.site.githubBranch = $('admin-gh-branch').value.trim() || 'main';

    cfg.server.offlineNotice = nextNotice;
    cfg.server.alwaysShowNotice = $('edit-always-show-notice').checked;
    cfg.server.accessKey = $('edit-access-key').value.trim();
    cfg.server.statusAddress = $('edit-status-address').value.trim();
    cfg.server.edition = $('edit-server-edition').value || 'java';
    if (nextNotice && nextNotice !== prevNotice) {
      cfg.server.noticeUpdatedAt = formatDateTimePT();
    }

    const typedPackVersion = $('edit-world-version').value.trim();
    if (typedPackVersion) cfg.worldPack.version = typedPackVersion;
    cfg.worldPack.mcVersion = $('edit-world-mc').value.trim();

    const mobileUrl = $('edit-world-download-mobile').value.trim();
    const pcUrl = $('edit-world-download-pc').value.trim();
    if (mobileUrl || !state.pendingFiles.packMobile) cfg.worldPack.mobileDownloadUrl = mobileUrl;
    if (pcUrl || !state.pendingFiles.packPc) cfg.worldPack.pcDownloadUrl = pcUrl;
    cfg.worldPack.mobileFileSize = $('edit-world-size-mobile').value.trim();
    cfg.worldPack.pcFileSize = $('edit-world-size-pc').value.trim();
    cfg.worldPack.downloadUrl = cfg.worldPack.mobileDownloadUrl || cfg.worldPack.pcDownloadUrl || '';
    cfg.worldPack.fileSize = cfg.worldPack.mobileFileSize || cfg.worldPack.pcFileSize || '';

    const vWorld = $('edit-world-video').value.trim();
    if (vWorld || !state.pendingFiles.videoWorld) cfg.worldPack.tutorialVideoUrl = vWorld;

    cfg.zalith.officialUrl = $('edit-zalith-url').value.trim();
    cfg.zalith.officialButtonLabel = $('edit-zalith-btn-label').value.trim() || 'Abrir site oficial';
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

  async function verifyGitHubToken({ silent = false } = {}) {
    const owner = $('admin-gh-owner').value.trim() || 'gustavofss1';
    const repo = $('admin-gh-repo').value.trim() || 'portal-servidor';
    const branch = $('admin-gh-branch').value.trim() || 'main';
    const token = $('admin-gh-token').value.trim();
    const btn = $('verify-token-btn');

    if (!token) {
      setAdminUnlocked(false);
      setAuthGateStatus('Digite o token de acesso.', 'err');
      return false;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Verificando…';
    }
    setAuthGateStatus('Verificando…');

    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });

      if (!res.ok) {
        if (silent) {
          localStorage.removeItem(STORAGE_KEYS.token);
          $('admin-gh-token').value = '';
        }
        state.verifiedToken = '';
        setAdminUnlocked(false);
        setAuthGateStatus(silent ? 'Token expirado ou inválido.' : 'Token inválido.', 'err');
        return false;
      }

      const repoData = await res.json();
      const canPush = Boolean(repoData.permissions?.push);

      if (!canPush) {
        if (silent) {
          localStorage.removeItem(STORAGE_KEYS.token);
          $('admin-gh-token').value = '';
        }
        state.verifiedToken = '';
        setAdminUnlocked(false);
        setAuthGateStatus('Token sem permissão de edição.', 'err');
        return false;
      }

      localStorage.setItem(STORAGE_KEYS.token, token);
      localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));
      state.verifiedToken = token;

      const latest = await fetchLatestConfigFromGitHub({ owner, repo, branch, token });
      if (latest?.config) {
        state.config = structuredClone(latest.config);
        state.draftConfig = structuredClone(latest.config);
        populateAdminForm();
        renderSite();
      }

      setAdminUnlocked(true, `Conectado (${owner}/${repo})`);
      if (!silent) showToast('Acesso liberado!');
      return true;
    } catch {
      setAdminUnlocked(false);
      setAuthGateStatus('Erro de conexão. Tente novamente.', 'err');
      return false;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Entrar';
      }
    }
  }

  async function fetchLatestConfigFromGitHub({ owner, repo, branch, token }) {
    if (!owner || !repo || !token) return null;
    try {
      const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/config.json`;
      const res = await fetch(`${apiBase}?ref=${encodeURIComponent(branch || 'main')}&_=${Date.now()}`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.content) return null;
      const parsed = JSON.parse(base64ToUtf8(data.content));
      state.lastConfigSha = data.sha || '';
      return { config: deepMerge(DEFAULT_CONFIG, parsed), sha: data.sha || '' };
    } catch {
      return null;
    }
  }

  function commitOpenRuleInlineEdit() {
    const activeInlineSave = document.querySelector('[data-inline-save="true"]');
    if (activeInlineSave) activeInlineSave.click();
  }

  async function uploadBinaryToGitHub({ owner, repo, branch, token, repoPath, file, commitMessage }) {
    if (file.size > MAX_DIRECT_UPLOAD_BYTES) {
      throw new Error(`"${file.name}" passa de 45 MB. Use GitHub Releases (até 2 GB).`);
    }

    const base64Content = await fileToBase64(file);
    const encodedPath = repoPath.split('/').map(encodeURIComponent).join('/');
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
    const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      let existingSha = null;
      const checkRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}&_=${Date.now()}`, {
        headers,
        cache: 'no-store',
      });
      if (checkRes.ok) existingSha = (await checkRes.json()).sha;

      const body = { message: commitMessage, content: base64Content, branch };
      if (existingSha) body.sha = existingSha;

      const putRes = await fetch(apiUrl, {
        method: 'PUT',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (putRes.ok) {
        const data = await putRes.json();
        return (
          data.content?.download_url ||
          `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(branch)}/${encodedPath}`
        );
      }

      if (attempt < 3 && (putRes.status === 409 || putRes.status === 422 || putRes.status >= 500)) {
        await sleep(450 * attempt);
        continue;
      }

      const errData = await putRes.json().catch(() => ({}));
      throw new Error(errData.message || `HTTP ${putRes.status}`);
    }
    throw new Error('Falha ao enviar arquivo.');
  }

  async function publishAllToGitHub() {
    if (state.isPublishing) return;

    const token = $('admin-gh-token').value.trim() || getSavedToken();
    if (!state.tokenVerified || !token) {
      setAdminUnlocked(false);
      setAuthGateStatus('Informe o token para continuar.', 'err');
      return;
    }

    commitOpenRuleInlineEdit();
    if (!applyPendingReleaseToDraft()) return;

    const updated = collectDraftFromForm();
    const owner = updated.site.githubOwner;
    const repo = updated.site.githubRepo;
    const branch = updated.site.githubBranch || 'main';

    const queued = [
      { key: 'packMobile', file: state.pendingFiles.packMobile },
      { key: 'packPc', file: state.pendingFiles.packPc },
      { key: 'videoWorld', file: state.pendingFiles.videoWorld },
      { key: 'videoZalith1', file: state.pendingFiles.videoZalith1 },
      { key: 'videoZalith2', file: state.pendingFiles.videoZalith2 },
    ].filter((q) => Boolean(q.file));

    const oversized = queued.find((q) => q.file.size > MAX_DIRECT_UPLOAD_BYTES);
    if (oversized) {
      setAdminFeedback(`"${oversized.file.name}" passa de 45 MB. Use GitHub Releases ou link.`, 'error');
      return;
    }

    localStorage.setItem(STORAGE_KEYS.token, token);
    localStorage.setItem(STORAGE_KEYS.repoMeta, JSON.stringify({ owner, repo, branch }));

    state.isPublishing = true;
    const publishBtn = $('admin-publish-btn');
    publishBtn.disabled = true;
    publishBtn.textContent = 'Publicando…';

    try {
      const totalSteps = queued.length + 1;
      let step = 0;

      const packSlots = [
        {
          key: 'packMobile',
          tag: 'celular',
          apply: (url, f) => {
            updated.worldPack.mobileDownloadUrl = url;
            updated.worldPack.mobileFileName = f.name;
            updated.worldPack.mobileFileSize = formatFileSize(f.size);
            updated.worldPack.downloadUrl = url;
            updated.worldPack.fileName = f.name;
            updated.worldPack.fileSize = formatFileSize(f.size);
          },
        },
        {
          key: 'packPc',
          tag: 'pc',
          apply: (url, f) => {
            updated.worldPack.pcDownloadUrl = url;
            updated.worldPack.pcFileName = f.name;
            updated.worldPack.pcFileSize = formatFileSize(f.size);
          },
        },
      ];

      for (const slot of packSlots) {
        const f = state.pendingFiles[slot.key];
        if (!f) continue;
        step += 1;
        setAdminFeedback(`(${step}/${totalSteps}) Enviando ${f.name}…`, '');
        const safeVer = sanitizeFilename(updated.worldPack.version || 'versao');
        const repoPath = `uploads/pacotes/${slot.tag}-${safeVer}-${Date.now()}-${sanitizeFilename(f.name)}`;
        const rawUrl = await uploadBinaryToGitHub({
          owner,
          repo,
          branch,
          token,
          repoPath,
          file: f,
          commitMessage: `Envia pacote ${slot.tag} ${updated.worldPack.version || ''}`,
        });
        slot.apply(rawUrl, f);
      }

      const videoSlots = [
        { key: 'videoWorld', prefix: 'tutorial-pacote', apply: (u) => { updated.worldPack.tutorialVideoUrl = u; } },
        { key: 'videoZalith1', prefix: 'zalith-baixar', apply: (u) => { updated.zalith.downloadTutorial.videoUrl = u; } },
        { key: 'videoZalith2', prefix: 'zalith-configurar', apply: (u) => { updated.zalith.setupTutorial.videoUrl = u; } },
      ];

      for (const slot of videoSlots) {
        const f = state.pendingFiles[slot.key];
        if (!f) continue;
        step += 1;
        setAdminFeedback(`(${step}/${totalSteps}) Enviando ${f.name}…`, '');
        const repoPath = `uploads/videos/${slot.prefix}-${Date.now()}-${sanitizeFilename(f.name)}`;
        const rawUrl = await uploadBinaryToGitHub({
          owner,
          repo,
          branch,
          token,
          repoPath,
          file: f,
          commitMessage: `Envia video ${slot.prefix}`,
        });
        slot.apply(rawUrl);
      }

      step += 1;
      setAdminFeedback(`(${step}/${totalSteps}) Salvando no site…`, '');

      const cleanConfig = stripInternalFlags(structuredClone(updated));
      const apiBase = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/config.json`;
      const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
      const encodedJson = utf8ToBase64(`${JSON.stringify(cleanConfig, null, 2)}\n`);

      let putData = null;
      for (let attempt = 1; attempt <= 3; attempt += 1) {
        let currentSha = state.lastConfigSha || null;
        const getRes = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}&_=${Date.now()}`, {
          headers,
          cache: 'no-store',
        });
        if (getRes.ok) {
          currentSha = (await getRes.json()).sha;
        }

        const payload = {
          message: `Atualiza portal (${formatDateTimePT()})`,
          content: encodedJson,
          branch,
        };
        if (currentSha) payload.sha = currentSha;

        const putRes = await fetch(apiBase, {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (putRes.ok) {
          putData = await putRes.json();
          break;
        }

        if (attempt < 3 && (putRes.status === 409 || putRes.status === 422 || putRes.status >= 500)) {
          state.lastConfigSha = '';
          await sleep(450 * attempt);
          continue;
        }

        const errBody = await putRes.json().catch(() => ({}));
        throw new Error(errBody.message || `HTTP ${putRes.status}`);
      }

      if (putData?.content?.sha) {
        state.lastConfigSha = putData.content.sha;
      }

      state.config = structuredClone(cleanConfig);
      state.draftConfig = structuredClone(cleanConfig);
      clearPendingFiles();
      populateAdminForm();
      renderSite();
      checkServerStatus();
      setAdminFeedback('Publicado! O site atualiza em ~30s.', 'success');
      showToast('Publicado!');
    } catch (err) {
      setAdminFeedback(`Erro: ${err.message}`, 'error');
    } finally {
      state.isPublishing = false;
      publishBtn.disabled = false;
      publishBtn.textContent = 'Salvar e publicar';
    }
  }

  function applyLocalPreview() {
    if (!state.tokenVerified) return;
    commitOpenRuleInlineEdit();
    if (!applyPendingReleaseToDraft()) return;
    const updated = collectDraftFromForm();

    if (state.pendingFiles.packMobile) {
      const f = state.pendingFiles.packMobile;
      updated.worldPack.mobileDownloadUrl = URL.createObjectURL(f);
      updated.worldPack.mobileFileName = f.name;
      updated.worldPack.mobileFileSize = formatFileSize(f.size);
    }
    if (state.pendingFiles.packPc) {
      const f = state.pendingFiles.packPc;
      updated.worldPack.pcDownloadUrl = URL.createObjectURL(f);
      updated.worldPack.pcFileName = f.name;
      updated.worldPack.pcFileSize = formatFileSize(f.size);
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
    showToast('Pré-visualização aplicada.');
  }

  /* ========================================================================
     Eventos e Inicialização
     ======================================================================== */

  async function loadConfig() {
    const detected = detectGitHubPagesRepo();
    const savedToken = getSavedToken();
    let loadedFromApi = false;

    if (savedToken) {
      const meta = getSavedRepoMeta();
      const latest = await fetchLatestConfigFromGitHub({
        owner: detected?.owner || meta.owner,
        repo: detected?.repo || meta.repo,
        branch: meta.branch || 'main',
        token: savedToken,
      });
      if (latest?.config) {
        state.config = latest.config;
        loadedFromApi = true;
      }
    }

    if (!loadedFromApi) {
      try {
        const res = await fetch(`config.json?t=${Date.now()}`, { cache: 'no-store' });
        if (res.ok) state.config = deepMerge(DEFAULT_CONFIG, await res.json());
      } catch {
        // mantém padrão
      }
    }

    if (detected) {
      state.config.site.githubOwner = detected.owner;
      state.config.site.githubRepo = detected.repo;
    }
  }

  function bindEvents() {
    document.querySelectorAll('.tab-trigger').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $('brand-home-link').addEventListener('click', (e) => {
      e.preventDefault();
      switchTab('pacote');
      $('page-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('header-status-btn').addEventListener('click', () => {
      switchTab('chave');
      $('page-scroll')?.scrollTo({ top: 0, behavior: 'smooth' });
    });

    [
      { id: 'world-download-mobile-btn', label: 'Celular' },
      { id: 'world-download-pc-btn', label: 'PC' },
    ].forEach(({ id, label }) => {
      $(id).addEventListener('click', (e) => {
        if ($(id).dataset.ready !== 'true') {
          e.preventDefault();
          const note = $('world-download-note');
          note.textContent = `Versão ${label} ainda não enviada.`;
          note.hidden = false;
        }
      });
    });

    document.querySelectorAll('[data-news-filter]').forEach((btn) => {
      btn.addEventListener('click', () => applyNewsFilter(btn.dataset.newsFilter));
    });

    $('copy-key-btn').addEventListener('click', copyAccessKey);
    $('refresh-status-btn').addEventListener('click', checkServerStatus);

    // Acesso oculto ao Painel do Criador (5 toques no nome do rodapé, Ctrl+Shift+K ou #criador)
    let secretTapCount = 0;
    let secretTapTimer = null;
    $('footer-brand-line').addEventListener('click', () => {
      secretTapCount += 1;
      clearTimeout(secretTapTimer);
      if (secretTapCount >= 5) {
        secretTapCount = 0;
        openAdminModal('pacote');
        return;
      }
      secretTapTimer = setTimeout(() => {
        secretTapCount = 0;
      }, 2200);
    });

    $('close-admin-btn').addEventListener('click', closeAdminModal);
    $('admin-modal').addEventListener('click', (e) => {
      if (e.target === $('admin-modal')) closeAdminModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('admin-modal').hidden) {
        closeAdminModal();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openAdminModal('pacote');
      }
    });

    $('toggle-repo-advanced-btn').addEventListener('click', () => {
      $('repo-advanced-fields').hidden = !$('repo-advanced-fields').hidden;
    });

    $('verify-token-btn').addEventListener('click', () => verifyGitHubToken());
    $('admin-gh-token').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        verifyGitHubToken();
      }
    });
    $('forget-token-btn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.token);
      state.verifiedToken = '';
      $('admin-gh-token').value = '';
      setAdminUnlocked(false);
      setAuthGateStatus('');
      showToast('Sessão encerrada.');
      setTimeout(() => $('admin-gh-token')?.focus(), 50);
    });

    document.querySelectorAll('.admin-subtab').forEach((btn) => {
      btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
    });

    // Upload Celular & PC (até 45 MB)
    const packBindings = [
      {
        inputId: 'upload-pack-mobile',
        key: 'packMobile',
        badgeId: 'badge-pack-mobile',
        clearId: 'clear-pack-mobile-btn',
        sizeId: 'edit-world-size-mobile',
      },
      {
        inputId: 'upload-pack-pc',
        key: 'packPc',
        badgeId: 'badge-pack-pc',
        clearId: 'clear-pack-pc-btn',
        sizeId: 'edit-world-size-pc',
      },
    ];
    packBindings.forEach(({ inputId, key, badgeId, clearId, sizeId }) => {
      const input = $(inputId);
      input.addEventListener('change', () => {
        if (input.files?.[0]) handlePackFileSelected(key, input.files[0], badgeId, clearId, sizeId);
      });
      $(clearId).addEventListener('click', () => {
        state.pendingFiles[key] = null;
        input.value = '';
        updateFileSlotUI(key, badgeId, clearId, 'Releases');
      });
    });

    // GitHub Releases (até 2 GB) — carrega arquivos para Celular e/ou PC
    $('open-gh-release-btn').addEventListener('click', () => {
      const owner = $('admin-gh-owner').value.trim() || state.config.site.githubOwner || 'gustavofss1';
      const repo = $('admin-gh-repo').value.trim() || state.config.site.githubRepo || 'portal-servidor';
      const ver = $('edit-world-version').value.trim();
      const params = new URLSearchParams();
      if (ver) {
        params.set('tag', ver);
        params.set('title', `Pacote ${ver}`);
      }
      $('open-gh-release-btn').href =
        `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases/new${params.toString() ? `?${params.toString()}` : ''}`;
    });

    function assignReleaseAsset(platform, asset, tagName) {
      const sizeStr = formatFileSize(asset.size);
      if (platform === 'mobile') {
        state.pendingFiles.packMobile = null;
        $('upload-pack-mobile').value = '';
        updateFileSlotUI('packMobile', 'badge-pack-mobile', 'clear-pack-mobile-btn', 'Releases');
        $('edit-world-download-mobile').value = asset.browser_download_url;
        if (sizeStr) $('edit-world-size-mobile').value = sizeStr;
        state.draftConfig.worldPack.mobileFileName = asset.name;
      } else {
        state.pendingFiles.packPc = null;
        $('upload-pack-pc').value = '';
        updateFileSlotUI('packPc', 'badge-pack-pc', 'clear-pack-pc-btn', 'Releases');
        $('edit-world-download-pc').value = asset.browser_download_url;
        if (sizeStr) $('edit-world-size-pc').value = sizeStr;
        state.draftConfig.worldPack.pcFileName = asset.name;
      }
      if (tagName && !$('edit-world-version').value.trim()) {
        $('edit-world-version').value = tagName;
      }
    }

    $('fetch-gh-release-btn').addEventListener('click', async () => {
      const owner = $('admin-gh-owner').value.trim() || state.config.site.githubOwner || 'gustavofss1';
      const repo = $('admin-gh-repo').value.trim() || state.config.site.githubRepo || 'portal-servidor';
      const token = $('admin-gh-token').value.trim() || getSavedToken();
      const st = $('release-fetch-status');
      const picker = $('release-assets-picker');
      const btn = $('fetch-gh-release-btn');

      btn.disabled = true;
      st.hidden = false;
      st.className = 'admin-help-text';
      st.textContent = 'Buscando…';
      picker.innerHTML = '';
      picker.hidden = true;

      try {
        const headers = { Accept: 'application/vnd.github+json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(
          `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/releases?per_page=10`,
          { headers, cache: 'no-store' }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const releases = await res.json();
        const allAssets = [];
        if (Array.isArray(releases)) {
          releases.forEach((rel) => {
            (rel.assets || []).forEach((asset) => {
              allAssets.push({ asset, tag: rel.tag_name || '' });
            });
          });
        }

        if (!allAssets.length) {
          st.className = 'admin-help-text is-err';
          st.textContent = 'Nenhum arquivo publicado em Releases ainda.';
          return;
        }

        // Auto-preenche se o nome do arquivo indicar claramente celular ou pc
        let autoMobile = false;
        let autoPc = false;
        for (const { asset, tag } of allAssets) {
          const low = (asset.name || '').toLowerCase();
          if (!autoMobile && /(celular|mobile|android|zalith|phone|cell)/.test(low)) {
            assignReleaseAsset('mobile', asset, tag);
            autoMobile = true;
          } else if (!autoPc && /(^|[^a-z])(pc|desktop|windows|win|computador)([^a-z]|$)/.test(low)) {
            assignReleaseAsset('pc', asset, tag);
            autoPc = true;
          }
        }

        // Mostra a lista dos últimos arquivos para atribuir com 1 clique em Celular ou PC
        allAssets.slice(0, 8).forEach(({ asset, tag }) => {
          const row = document.createElement('div');
          row.className = 'release-asset-row';

          const info = document.createElement('div');
          info.className = 'release-asset-info';
          info.textContent = asset.name;
          const sz = document.createElement('span');
          sz.className = 'release-asset-size';
          sz.textContent = `(${formatFileSize(asset.size)})`;
          info.appendChild(sz);

          const btns = document.createElement('div');
          btns.className = 'release-asset-btns';

          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.className = 'btn btn-copper btn-sm';
          mBtn.textContent = 'Celular';
          mBtn.addEventListener('click', () => {
            assignReleaseAsset('mobile', asset, tag);
            showToast(`Celular: ${asset.name}`);
          });

          const pBtn = document.createElement('button');
          pBtn.type = 'button';
          pBtn.className = 'btn btn-verdigris btn-sm';
          pBtn.textContent = 'PC';
          pBtn.addEventListener('click', () => {
            assignReleaseAsset('pc', asset, tag);
            showToast(`PC: ${asset.name}`);
          });

          btns.append(mBtn, pBtn);
          row.append(info, btns);
          picker.appendChild(row);
        });

        picker.hidden = false;
        st.className = 'admin-help-text is-ok';
        st.textContent = `${allAssets.length} arquivo(s) encontrado(s) — toque em Celular ou PC:`;
      } catch (err) {
        st.className = 'admin-help-text is-err';
        st.textContent = `Erro ao buscar (${err.message}).`;
      } finally {
        btn.disabled = false;
      }
    });

    // Seletor Bedrock UI / Mod Energia / Os 2 + botão Adicionar ao histórico
    document.querySelectorAll('input[name="release-mod-target"]').forEach((radio) => {
      radio.addEventListener('change', updateModFormsVisibility);
    });

    $('add-mod-news-btn').addEventListener('click', () => {
      if (applyPendingReleaseToDraft(true)) {
        setAdminFeedback('Adicionado ao histórico! Clique em "Salvar e publicar".', 'success');
        showToast('Adicionado ao histórico!');
      }
    });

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
        updateFileSlotUI(key, badgeId, clearId, 'link');
      });
    });

    $('add-rule-cat-btn').addEventListener('click', () => {
      const name = $('new-rule-cat-name').value.trim();
      if (!name) {
        setAdminFeedback('Escreva o nome da categoria.', 'error');
        return;
      }
      const categories = ensureRuleCategories(state.draftConfig);
      const newCat = { id: `cat-${Date.now()}`, name, rules: [] };
      categories.push(newCat);
      $('new-rule-cat-name').value = '';
      $('admin-save-feedback').hidden = true;
      renderAdminRulesList(newCat.id);
    });

    $('new-rule-cat-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('add-rule-cat-btn').click();
      }
    });

    $('add-rule-btn').addEventListener('click', () => {
      const catId = $('new-rule-category').value;
      const title = $('new-rule-title').value.trim();
      const description = $('new-rule-desc').value.trim();
      const categories = ensureRuleCategories(state.draftConfig);
      const cat = categories.find((c) => c.id === catId);

      if (!cat) {
        setAdminFeedback('Crie uma categoria primeiro.', 'error');
        return;
      }
      if (!title) {
        setAdminFeedback('Escreva o título da regra.', 'error');
        return;
      }
      if (!Array.isArray(cat.rules)) cat.rules = [];
      cat.rules.push({
        id: `r-${Date.now()}`,
        title,
        description,
      });
      $('new-rule-title').value = '';
      $('new-rule-desc').value = '';
      $('admin-save-feedback').hidden = true;
      renderAdminRulesList(cat.id);
    });

    $('new-rule-title').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('add-rule-btn').click();
      }
    });

    $('admin-preview-btn').addEventListener('click', applyLocalPreview);
    $('admin-publish-btn').addEventListener('click', publishAllToGitHub);

    window.addEventListener('hashchange', handleHashRoute);
  }

  function handleHashRoute() {
    const hash = (window.location.hash || '').replace('#', '').toLowerCase();
    if (hash === 'admin' || hash === 'criador') {
      openAdminModal('pacote');
      return;
    }
    if (['pacote', 'chave', 'zalith', 'regras'].includes(hash)) {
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
