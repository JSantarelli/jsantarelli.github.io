(() => {
  const PAGE = 12;
  const SLIDES = 3;
  const $ = (selector, root = document) => root.querySelector(selector);
  const ui = Object.fromEntries(['search','category','region','type','grid','count','empty','more','menu','menuToggle','menuClose','menuSearch','detail','card'].map(id => [id, $('#' + id)]));
  const state = { sort: 'year', dir: -1, limit: PAGE, view: 'grid', project: null, slide: 0 };

  const normalize = text => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
  const unique = values => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const meta = p => [p.year, p.location].filter(Boolean).join(' - ');
  const element = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

  // Muestra la imagen del proyecto o, si falta, el nombre de archivo esperado.
  function setImage(box, name, alt) {
    const img = Object.assign(new Image(), { src: `images/${name}.jpg`, alt, loading: 'lazy' });
    img.onerror = () => box.replaceChildren(name);
    box.replaceChildren(img);
  }

  // Acepta links youtu.be, watch?v=, shorts, live y embed.
  const youtubeId = url => url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/)?.[1];

  // Cada ítem del carrusel: link de YouTube, ruta .mp4 o nombre de imagen.
  function setMedia(box, item, alt) {
    const video = youtubeId(item);
    if (video) {
      const frame = document.createElement('iframe');
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow = 'encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.title = alt;
      frame.src = `https://www.youtube-nocookie.com/embed/${video}?rel=0`;
      box.replaceChildren(frame);
    } else if (/\.mp4(\?.*)?$/i.test(item)) {
      const player = Object.assign(document.createElement('video'), { src: item, controls: true, playsInline: true, preload: 'metadata' });
      player.setAttribute('aria-label', alt);
      player.onerror = () => box.replaceChildren(item);
      box.replaceChildren(player);
    } else {
      setImage(box, item, alt);
    }
  }

  function filtered() {
    const query = normalize(ui.search.value.trim());
    const category = ui.category.value, region = ui.region.value, type = ui.type.value;
    return PROJECTS
      .filter(p => (!category || p.categories.includes(category))
        && (!region || p.region === region)
        && (!type || p.type === type)
        && normalize([p.client, p.detail, p.industry, p.location, p.year, ...p.tech].join(' ')).includes(query))
      .sort((a, b) => state.dir * (state.sort === 'year' ? a.year - b.year : a.client.localeCompare(b.client, 'es'))
        || a.client.localeCompare(b.client, 'es'));
  }

  function createCard(project) {
    const node = ui.card.content.firstElementChild.cloneNode(true);
    setImage($('.media', node), project.id, project.client);
    $('h4', node).textContent = project.client;
    $('small', node).textContent = meta(project);
    // Orden de los tags: categorías, estado, tipo.
    const tag = $('.tag', node);
    tag.textContent = project.type;
    tag.classList.add('tag-type');
    const categories = Object.assign(document.createElement('span'), { className: 'cats' });
    categories.append(...project.categories.filter(Boolean)
      .map(category => Object.assign(element('span', category), { className: 'tag tag-outline' })));
    tag.before(categories);
    if (project.status) {
      const status = Object.assign(element('span', project.status), { className: 'tag tag-status' });
      status.dataset.type = project.status;
      tag.before(status);
    }
    const button = $('.open', node);
    button.setAttribute('aria-label', `Ver proyecto: ${project.client}, ${project.year}`);
    button.addEventListener('click', () => showDetail(project));
    return node;
  }

  // Texto breve: usa p.description si existe; si no, lo arma con los datos del proyecto.
  const describe = p => p.description
    || `${p.type} de ${p.categories.join(' y ')} para ${p.client} (${p.year}). Rubro: ${p.industry}.`;

  // Si el proyecto tiene p.media se usa esa lista; si no, las imágenes id, id-2, id-3, etc.
  function showSlide(index) {
    const { id, client, images = SLIDES, media } = state.project;
    const items = media?.length ? media : Array.from({ length: images }, (_, i) => i ? `${id}-${i + 1}` : id);
    state.slide = (index + items.length) % items.length;
    setMedia($('.media', ui.detail), items[state.slide], `${client}, ${state.slide + 1} de ${items.length}`);
    ui.detail.querySelectorAll('.arrow').forEach(arrow => { arrow.hidden = items.length < 2; });
  }

  function showDetail(p) {
    state.project = p;
    showSlide(0);
    $('h2', ui.detail).textContent = p.client;
    $('.subtitle', ui.detail).textContent = p.detail;
    $('.description', ui.detail).textContent = describe(p);
    const rows = { 'Año': p.year, 'Ubicación': p.location, 'Industria': p.industry, 'Categoría': p.categories.join(', '), 'Tipo': p.type, 'Estado': p.status, 'Tecnologías': p.tech.join(', ') };
    $('dl', ui.detail).replaceChildren(...Object.entries(rows).filter(([, v]) => v).flatMap(([k, v]) => [element('dt', k), element('dd', v)]));
    ui.detail.showModal();
    ui.detail.scrollTop = 0;
  }

  function render() {
    const list = filtered();
    ui.grid.replaceChildren(...list.slice(0, state.limit).map(createCard));
    ui.count.textContent = `${list.length} ${list.length === 1 ? 'proyecto encontrado' : 'proyectos encontrados'}`;
    ui.empty.hidden = list.length > 0;
    ui.more.hidden = list.length <= state.limit;
    document.querySelectorAll('[data-sort]').forEach(button => {
      const active = button.dataset.sort === state.sort;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active);
      button.textContent = (button.dataset.sort === 'year' ? 'Fecha' : 'Alfabético') + (active ? (state.dir > 0 ? ' ↑' : ' ↓') : '');
    });
  }

  function refresh() {
    state.limit = PAGE;
    render();
  }

  // Panel lateral: <dialog> modal (Escape lo cierra y el foco vuelve solo).
  function openMenu() {
    ui.menu.showModal();
    ui.menuToggle.setAttribute('aria-expanded', 'true');
  }

  function setView(view) {
    state.view = view;
    ui.grid.classList.toggle('list', view === 'list');
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  }

  ui.category.append(...unique(PROJECTS.flatMap(p => p.categories)).map(c => new Option(c)));
  ui.region.append(...unique(PROJECTS.map(p => p.region)).map(r => new Option(r)));
  ui.type.append(...unique(PROJECTS.map(p => p.type)).map(t => new Option(t)));

  ui.detail.querySelectorAll('[data-step]').forEach(arrow => arrow.addEventListener('click', () => showSlide(state.slide + Number(arrow.dataset.step))));
  ui.detail.addEventListener('keydown', e => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step && e.target.tagName !== 'VIDEO') showSlide(state.slide + step);
  });
  // Al cerrar, quitar el contenido para que el video no siga sonando.
  ui.detail.addEventListener('close', () => $('.media', ui.detail).replaceChildren());
  let touchX = 0;
  const carousel = $('.carousel', ui.detail);
  carousel.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
  carousel.addEventListener('touchend', e => {
    const distance = e.changedTouches[0].clientX - touchX;
    if (e.target.tagName !== 'VIDEO' && Math.abs(distance) > 50) showSlide(state.slide - Math.sign(distance));
  });
  ui.search.addEventListener('input', refresh);
  [ui.category, ui.region, ui.type].forEach(control => control.addEventListener('change', refresh));
  document.querySelectorAll('[data-sort]').forEach(button => button.addEventListener('click', () => {
    const { sort } = button.dataset;
    state.dir = sort === state.sort ? -state.dir : (sort === 'year' ? -1 : 1);
    state.sort = sort;
    refresh();
  }));
  // En pantallas chicas la lista es la vista fija; en escritorio se respeta la elegida.
  const small = matchMedia('(max-width: 800px)');
  let desktopView = state.view;
  const applyView = () => setView(small.matches ? 'list' : desktopView);
  small.addEventListener('change', applyView);
  applyView();
  document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => { desktopView = button.dataset.view; applyView(); }));
  $('#moreToggle').addEventListener('click', e => {
    const open = $('.filters').classList.toggle('expanded');
    e.currentTarget.setAttribute('aria-expanded', open);
  });
  ui.more.addEventListener('click', () => { state.limit += PAGE; render(); });
  ui.menuToggle.addEventListener('click', openMenu);
  ui.menuClose.addEventListener('click', () => ui.menu.close());
  ui.menu.addEventListener('click', e => { if (e.target === ui.menu) ui.menu.close(); }); // clic en el fondo
  ui.menu.addEventListener('close', () => ui.menuToggle.setAttribute('aria-expanded', 'false'));
  ui.menuSearch.addEventListener('click', () => { ui.menu.close(); ui.search.focus(); });
  $('#searchToggle').addEventListener('click', () => ui.search.focus());
  $('#year').textContent = new Date().getFullYear();
  render();
})();