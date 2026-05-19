const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const state = {
  site: null,
  products: [],
  categories: [],
  divisions: [],
  selectedProductId: "",
  adminKey: "",
  language: localStorage.getItem("ramsha_language") || "en"
};

const copy = {
  en: {
    inquiry: "Inquiry",
    products: "Products",
    services: "Services",
    quality: "Quality",
    global: "Global"
  },
  hi: {
    inquiry: "Inquiry",
    products: "Products",
    services: "Services",
    quality: "Quality",
    global: "Global"
  },
  ar: {
    inquiry: "Inquiry",
    products: "Products",
    services: "Services",
    quality: "Quality",
    global: "Global"
  },
  fr: {
    inquiry: "Inquiry",
    products: "Produits",
    services: "Services",
    quality: "Qualite",
    global: "Global"
  }
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    throw new Error(payload.error || "Request failed");
  }
  return payload;
}

function track(event, label = "") {
  api("/api/analytics", {
    method: "POST",
    body: JSON.stringify({
      event,
      label,
      path: location.pathname + location.hash,
      language: state.language
    })
  }).catch(() => {});
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function optionList(values, placeholder = "All") {
  return `<option value="">${placeholder}</option>${values
    .map(value => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`)
    .join("")}`;
}

async function bootstrap() {
  const sitePayload = await api("/api/site");
  state.site = sitePayload.site;
  state.categories = sitePayload.categories;
  state.divisions = sitePayload.divisions;
  $("#languageSwitch").value = state.language;
  renderSiteBasics();
  renderServices();
  renderQuality();
  renderMarkets();
  renderLogos();
  renderSocialLinks();
  renderFilters();
  await loadProducts();
  bindEvents();
  initCanvas();
  initObservers();
  addChatMessage("assistant", "Share your product, quantity, target country and document needs. I will route it like a buyer inquiry.");
  track("page_view", "home");
}

function renderSiteBasics() {
  const { company } = state.site;
  document.title = `${company.legalName} | Premium Pharma Export Platform`;
  $("#contactPhone").textContent = company.phone;
  $("#contactPhone").href = `tel:${company.phone.replace(/\s/g, "")}`;
  $("#contactEmail").textContent = company.email;
  $("#contactEmail").href = `mailto:${company.email}`;
  $("#contactWhatsapp").href = company.whatsapp;
  $("#footerAddress").textContent = company.officeAddress;
  $("#heroSignal").textContent = company.statusNote;
}

function renderServices() {
  $("#serviceGrid").innerHTML = state.site.services
    .map(service => `
      <article class="service-card">
        <small>${escapeHtml(service.title)}</small>
        <h3>${escapeHtml(service.summary)}</h3>
        <p>${escapeHtml(service.details)}</p>
      </article>
    `)
    .join("");
}

function renderQuality() {
  $("#qualityList").innerHTML = state.site.qualityPillars
    .map(item => `<div class="quality-item">${escapeHtml(item)}</div>`)
    .join("");
}

function renderMarkets() {
  $("#marketGrid").innerHTML = state.site.markets
    .map(market => `<div class="market-pill">${escapeHtml(market)}</div>`)
    .join("");
}

function renderLogos() {
  $("#logoGrid").innerHTML = state.site.logoConcepts
    .map((logo, index) => `
      <article class="logo-card">
        <div class="logo-sigil">${index === 0 ? "RL" : index === 1 ? "R+" : index === 2 ? "R*" : "RH"}</div>
        <small>${escapeHtml(logo.style)}</small>
        <h3>${escapeHtml(logo.name)}</h3>
        <p>${escapeHtml(logo.meaning)}</p>
      </article>
    `)
    .join("");
}

function renderFilters() {
  $("#categoryFilter").innerHTML = optionList(state.categories);
  $("#divisionFilter").innerHTML = optionList(state.divisions);
  $("#inquiryCategory").innerHTML = optionList(state.categories, "Select category");
  $("#heroCategory").innerHTML = optionList(state.categories, "Select need");
}

async function loadProducts() {
  const params = new URLSearchParams({
    search: $("#productSearch")?.value || "",
    category: $("#categoryFilter")?.value || "",
    division: $("#divisionFilter")?.value || ""
  });
  const payload = await api(`/api/products?${params}`);
  state.products = payload.products;
  renderProducts();
}

function renderProducts() {
  const grid = $("#productGrid");
  if (!state.products.length) {
    grid.innerHTML = `<p>No products found. Try another category or search term.</p>`;
    return;
  }
  grid.innerHTML = state.products
    .map(product => `
      <article class="product-card" data-product-id="${escapeHtml(product.id)}">
        <header>
          <div>
            <small>${escapeHtml(product.category)}</small>
            <h3>${escapeHtml(product.name)}</h3>
          </div>
          <span class="lead-score">${escapeHtml(product.division.replace("Ramsha ", ""))}</span>
        </header>
        <p>${escapeHtml(product.summary)}</p>
        <div class="tag-list">
          ${(product.applications || []).slice(0, 3).map(item => `<span>${escapeHtml(item)}</span>`).join("")}
        </div>
        <div class="modal-actions">
          <button class="button secondary" data-open-product="${escapeHtml(product.id)}">Details</button>
          <button class="button primary" data-quote-product="${escapeHtml(product.id)}">Quote</button>
        </div>
      </article>
    `)
    .join("");
}

async function openProduct(id) {
  const { product } = await api(`/api/products/${encodeURIComponent(id)}`);
  $("#productModalContent").innerHTML = `
    <p class="eyebrow">${escapeHtml(product.category)} | ${escapeHtml(product.division)}</p>
    <h2>${escapeHtml(product.name)}</h2>
    <p>${escapeHtml(product.summary)}</p>
    <div class="tag-list">
      <span>${escapeHtml(product.form)}</span>
      <span>${escapeHtml(product.grade)}</span>
      <span>${escapeHtml(product.status)}</span>
    </div>
    <h3>Applications</h3>
    <p>${escapeHtml((product.applications || []).join(", "))}</p>
    <h3>Documents</h3>
    <p>${escapeHtml((product.documents || []).join(", "))}</p>
    <div class="modal-actions">
      <button class="button primary" data-quote-product="${escapeHtml(product.id)}">Request quote</button>
      <a class="button secondary" href="/api/catalog.csv">Catalog CSV</a>
    </div>
  `;
  $("#productModal").showModal();
  track("product_open", product.name);
}

function quoteProduct(id) {
  const product = state.products.find(item => item.id === id);
  if (!product) return;
  state.selectedProductId = id;
  $("#inquiryCategory").value = product.category;
  const message = $("[name='message']", $("#inquiryForm"));
  message.value = `I am interested in ${product.name}. Please share quote, MOQ, documents and export availability.`;
  $("#productModal").close();
  location.hash = "inquiry";
  track("quote_prefill", product.name);
}

function bindEvents() {
  $("#navToggle").addEventListener("click", () => {
    const nav = $("#siteNav");
    nav.classList.toggle("open");
    $("#navToggle").setAttribute("aria-expanded", String(nav.classList.contains("open")));
  });

  $$("#siteNav a").forEach(link => {
    link.addEventListener("click", () => $("#siteNav").classList.remove("open"));
  });

  $$("[data-track]").forEach(element => {
    element.addEventListener("click", () => track("click", element.dataset.track));
  });

  $("#languageSwitch").addEventListener("change", event => {
    state.language = event.target.value;
    localStorage.setItem("ramsha_language", state.language);
    applyLanguage();
    track("language_change", state.language);
  });

  ["input", "change"].forEach(type => {
    $("#productSearch").addEventListener(type, debounce(loadProducts, 250));
    $("#categoryFilter").addEventListener(type, loadProducts);
    $("#divisionFilter").addEventListener(type, loadProducts);
  });

  $("#productGrid").addEventListener("click", event => {
    const details = event.target.closest("[data-open-product]");
    const quote = event.target.closest("[data-quote-product]");
    if (details) openProduct(details.dataset.openProduct);
    if (quote) quoteProduct(quote.dataset.quoteProduct);
  });

  $("#productModalContent").addEventListener("click", event => {
    const quote = event.target.closest("[data-quote-product]");
    if (quote) quoteProduct(quote.dataset.quoteProduct);
  });

  $("#modalClose").addEventListener("click", () => $("#productModal").close());

  $("#inquiryForm").addEventListener("submit", submitInquiry);
  $("#heroLeadForm").addEventListener("submit", submitHeroLead);
  $("#newsletterForm").addEventListener("submit", submitNewsletter);
  $("#adminLogin").addEventListener("submit", loadAdmin);
  $("#settingsForm").addEventListener("submit", saveSettings);
  $("#chatToggle").addEventListener("click", openChat);
  $("#chatClose").addEventListener("click", closeChat);
  $("#chatForm").addEventListener("submit", submitChat);
}

function renderSocialLinks() {
  const labels = {
    linkedin: "LinkedIn",
    instagram: "Instagram",
    facebook: "Facebook",
    youtube: "YouTube",
    x: "X"
  };
  const initials = {
    linkedin: "in",
    instagram: "ig",
    facebook: "fb",
    youtube: "yt",
    x: "x"
  };
  const links = Object.entries(labels).map(([key, label]) => {
    const href = state.site.social?.[key] || "";
    const attrs = href
      ? `href="${escapeHtml(href)}" target="_blank" rel="noreferrer" data-empty="false"`
      : `href="#admin" data-empty="true"`;
    return `<a class="social-link" ${attrs} data-social="${key}">
      <span class="social-icon">${initials[key]}</span>
      <span>${label}</span>
    </a>`;
  }).join("");
  $("#socialGrid").innerHTML = links;
  $("#footerSocial").innerHTML = links;
  $("#chatSocial").innerHTML = links;
}

function applyLanguage() {
  const lang = copy[state.language] || copy.en;
  const labels = [
    ["#siteNav a[href='#products']", lang.products],
    ["#siteNav a[href='#services']", lang.services],
    ["#siteNav a[href='#quality']", lang.quality],
    ["#siteNav a[href='#global']", lang.global],
    ["#siteNav .nav-cta", lang.inquiry]
  ];
  labels.forEach(([selector, text]) => {
    const node = $(selector);
    if (node) node.textContent = text;
  });
  document.documentElement.lang = state.language;
}

async function submitInquiry(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  payload.consent = Boolean(payload.consent);
  payload.productId = state.selectedProductId;
  payload.source = "website";
  const status = $("#formStatus");
  status.textContent = "Submitting...";
  try {
    const result = await api("/api/inquiries", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    status.textContent = `Inquiry captured. Lead score ${result.leadScore}/100.`;
    form.reset();
    state.selectedProductId = "";
    track("inquiry_submit", payload.category || "general");
  } catch (error) {
    status.textContent = error.message;
  }
}

async function submitHeroLead(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  payload.consent = Boolean(payload.consent);
  payload.source = "hero";
  const status = $("#heroLeadStatus");
  status.textContent = "Capturing inquiry...";
  try {
    const result = await api("/api/inquiries", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    status.textContent = `Captured. Lead score ${result.leadScore}/100.`;
    form.reset();
    track("hero_lead_submit", payload.category || "start");
  } catch (error) {
    status.textContent = error.message;
  }
}

async function submitNewsletter(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const payload = Object.fromEntries(new FormData(form));
  await api("/api/newsletter", {
    method: "POST",
    body: JSON.stringify(payload)
  });
  form.reset();
  track("newsletter_submit", "footer");
}

async function loadAdmin(event) {
  event.preventDefault();
  state.adminKey = $("#adminKey").value;
  const payload = await api("/api/admin/summary", {
    headers: { "x-admin-key": state.adminKey }
  });
  renderAdmin(payload);
  $("#adminDashboard").hidden = false;
}

function renderAdmin(payload) {
  const statMap = [
    ["Products", payload.totals.products],
    ["Inquiries", payload.totals.inquiries],
    ["Hot leads", payload.totals.hotLeads],
    ["Subscribers", payload.totals.newsletter],
    ["Events", payload.totals.analytics]
  ];
  $("#adminStats").innerHTML = statMap
    .map(([label, value]) => `<div class="metric-card"><strong>${value}</strong><span>${label}</span></div>`)
    .join("");

  const form = $("#settingsForm");
  form.officeAddress.value = payload.site.company.officeAddress || "";
  form.phone.value = payload.site.company.phone || "";
  form.email.value = payload.site.company.email || "";
  form.domain.value = payload.site.company.domain || "";
  form.linkedin.value = payload.site.social?.linkedin || "";
  form.instagram.value = payload.site.social?.instagram || "";
  form.facebook.value = payload.site.social?.facebook || "";
  form.youtube.value = payload.site.social?.youtube || "";
  form.x.value = payload.site.social?.x || "";

  $("#leadList").innerHTML = payload.recentInquiries.length
    ? payload.recentInquiries.map(lead => `
      <article class="lead-card">
        <div>
          <h3>${escapeHtml(lead.company)} | ${escapeHtml(lead.name)}</h3>
          <p>${escapeHtml(lead.category || "General")} | ${escapeHtml(lead.country || "Country not set")} | ${escapeHtml(lead.message)}</p>
          <small>${escapeHtml(lead.email)} | ${escapeHtml(lead.phone)} | ${new Date(lead.createdAt).toLocaleString()}</small>
        </div>
        <span class="lead-score">${lead.leadScore}</span>
      </article>
    `).join("")
    : "<p>No inquiries yet.</p>";
}

async function saveSettings(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const raw = Object.fromEntries(new FormData(form));
  const payload = {
    company: {
      officeAddress: raw.officeAddress,
      phone: raw.phone,
      email: raw.email,
      domain: raw.domain
    },
    social: {
      linkedin: raw.linkedin,
      instagram: raw.instagram,
      facebook: raw.facebook,
      youtube: raw.youtube,
      x: raw.x
    }
  };
  const result = await api("/api/admin/site", {
    method: "PUT",
    headers: { "x-admin-key": state.adminKey },
    body: JSON.stringify(payload)
  });
  state.site = result.site;
  renderSiteBasics();
  renderSocialLinks();
  await loadAdmin({ preventDefault() {} });
  track("admin_settings_saved", "site");
}

function openChat() {
  $("#chatPanel").hidden = false;
  $("#chatToggle").setAttribute("aria-expanded", "true");
  track("chat_open", "assistant");
}

function closeChat() {
  $("#chatPanel").hidden = true;
  $("#chatToggle").setAttribute("aria-expanded", "false");
}

function addChatMessage(role, message) {
  const node = document.createElement("div");
  node.className = `chat-message ${role}`;
  node.textContent = message;
  $("#chatLog").append(node);
  $("#chatLog").scrollTop = $("#chatLog").scrollHeight;
}

async function submitChat(event) {
  event.preventDefault();
  const input = event.currentTarget.message;
  const message = input.value.trim();
  if (!message) return;
  addChatMessage("user", message);
  input.value = "";
  const result = await api("/api/chat", {
    method: "POST",
    body: JSON.stringify({ message })
  });
  addChatMessage("assistant", result.reply);
  track("chat_message", result.intent);
}

function debounce(fn, wait) {
  let timeout;
  return (...args) => {
    clearTimeout(timeout);
    timeout = setTimeout(() => fn(...args), wait);
  };
}

function initObservers() {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        track("section_view", entry.target.dataset.section || entry.target.id);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.35 });
  $$(".section-observe").forEach(section => observer.observe(section));
}

function initCanvas() {
  const canvas = $("#heroCanvas");
  const ctx = canvas.getContext("2d");
  const pointer = { x: 0.6, y: 0.34 };
  const nodes = Array.from({ length: 44 }, (_, index) => ({
    x: Math.random(),
    y: Math.random(),
    r: index % 7 === 0 ? 2.8 : 1.7,
    vx: (Math.random() - 0.5) * 0.0007,
    vy: (Math.random() - 0.5) * 0.0007,
    tone: index % 4
  }));

  function resize() {
    canvas.width = Math.floor(canvas.clientWidth * devicePixelRatio);
    canvas.height = Math.floor(canvas.clientHeight * devicePixelRatio);
  }

  function draw() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#f8fcfb";
    ctx.fillRect(0, 0, w, h);

    const px = pointer.x * w;
    const py = pointer.y * h;
    nodes.forEach(node => {
      node.x += node.vx;
      node.y += node.vy;
      if (node.x < 0 || node.x > 1) node.vx *= -1;
      if (node.y < 0 || node.y > 1) node.vy *= -1;
    });

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        const ax = a.x * w;
        const ay = a.y * h;
        const bx = b.x * w;
        const by = b.y * h;
        const distance = Math.hypot(ax - bx, ay - by);
        if (distance < w * 0.16) {
          ctx.strokeStyle = `rgba(22, 122, 104, ${0.14 - distance / (w * 1.1)})`;
          ctx.lineWidth = 1 * devicePixelRatio;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }
    }

    nodes.forEach(node => {
      const x = node.x * w;
      const y = node.y * h;
      const proximity = Math.max(0, 1 - Math.hypot(x - px, y - py) / (w * 0.34));
      const colors = ["#25a6a6", "#d6a545", "#e56b4a", "#1b2a41"];
      ctx.fillStyle = colors[node.tone];
      ctx.globalAlpha = 0.62 + proximity * 0.38;
      ctx.beginPath();
      ctx.arc(x, y, (node.r + proximity * 2.5) * devicePixelRatio, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    for (let ring = 0; ring < 3; ring += 1) {
      ctx.strokeStyle = `rgba(214,165,69,${0.34 - ring * 0.08})`;
      ctx.lineWidth = 1.2 * devicePixelRatio;
      ctx.beginPath();
      ctx.ellipse(w * 0.72, h * 0.54, w * (0.2 + ring * 0.04), h * (0.14 + ring * 0.025), -0.28 + ring * 0.16, 0, Math.PI * 2);
      ctx.stroke();
    }
    requestAnimationFrame(draw);
  }

  resize();
  addEventListener("resize", resize);
  canvas.addEventListener("pointermove", event => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = (event.clientX - rect.left) / rect.width;
    pointer.y = (event.clientY - rect.top) / rect.height;
  });
  draw();
}

bootstrap().catch(error => {
  document.body.insertAdjacentHTML("afterbegin", `<div class="form-status">${escapeHtml(error.message)}</div>`);
});
