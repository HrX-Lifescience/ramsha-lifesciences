import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 4173);
const ADMIN_KEY = process.env.ADMIN_KEY || "ramsha-admin-2026";
const DATA_DIR = path.join(__dirname, "data");
const PUBLIC_DIR = path.join(__dirname, "public");

const DATA_FILES = {
  site: path.join(DATA_DIR, "site.json"),
  products: path.join(DATA_DIR, "products.json"),
  inquiries: path.join(DATA_DIR, "inquiries.json"),
  newsletter: path.join(DATA_DIR, "newsletter.json"),
  analytics: path.join(DATA_DIR, "analytics.json")
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ico": "image/x-icon",
  ".csv": "text/csv; charset=utf-8"
};

async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function writeJson(file, value) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2), "utf8");
}

function send(res, status, payload, headers = {}) {
  const body = typeof payload === "string" ? payload : JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": headers["Content-Type"] || "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers
  });
  res.end(body);
}

function notFound(res) {
  send(res, 404, { ok: false, error: "Not found" });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("Request too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function clean(value, max = 600) {
  return String(value || "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "").trim());
}

function requireAdmin(req, res) {
  const key = req.headers["x-admin-key"] || "";
  if (key !== ADMIN_KEY) {
    send(res, 401, { ok: false, error: "Admin key required" });
    return false;
  }
  return true;
}

function clientMeta(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "")
    .split(",")[0]
    .trim();
  const ua = clean(req.headers["user-agent"], 240);
  const ipHash = createHash("sha256").update(ip || "local").digest("hex").slice(0, 16);
  return { ipHash, userAgent: ua };
}

function scoreInquiry(payload) {
  let score = 20;
  const text = `${payload.company} ${payload.message} ${payload.country} ${payload.category}`.toLowerCase();
  if (payload.company) score += 15;
  if (payload.phone) score += 10;
  if (payload.email) score += 10;
  if (/distributor|import|export|bulk|api|oem|private label|third party|manufactur/.test(text)) score += 20;
  if (/urgent|quote|price|moq|sample|catalog|coa/.test(text)) score += 15;
  if (payload.quantity) score += 10;
  return Math.min(score, 100);
}

function matchProducts(products, query) {
  const q = String(query.searchParams.get("search") || "").trim().toLowerCase();
  const category = String(query.searchParams.get("category") || "").trim().toLowerCase();
  const division = String(query.searchParams.get("division") || "").trim().toLowerCase();
  return products.filter(product => {
    const haystack = [
      product.name,
      product.category,
      product.division,
      product.form,
      product.grade,
      product.summary,
      ...(product.applications || [])
    ].join(" ").toLowerCase();
    return (!q || haystack.includes(q))
      && (!category || product.category.toLowerCase() === category)
      && (!division || product.division.toLowerCase() === division);
  });
}

function catalogCsv(products) {
  const rows = [
    ["Name", "Category", "Division", "Form", "Grade", "Applications", "Documents", "Status"]
  ];
  for (const item of products) {
    rows.push([
      item.name,
      item.category,
      item.division,
      item.form,
      item.grade,
      (item.applications || []).join("; "),
      (item.documents || []).join("; "),
      item.status
    ]);
  }
  return rows
    .map(row => row.map(cell => `"${String(cell || "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

function mergeSite(existing, patch) {
  const next = structuredClone(existing);
  const editableCompanyFields = ["legalName", "shortName", "domain", "apiDomain", "email", "phone", "whatsapp", "officeAddress", "positioning", "statusNote"];
  if (patch.company && typeof patch.company === "object") {
    next.company ||= {};
    for (const field of editableCompanyFields) {
      if (field in patch.company) next.company[field] = clean(patch.company[field], 900);
    }
  }
  if (patch.social && typeof patch.social === "object") {
    next.social ||= {};
    for (const key of ["linkedin", "instagram", "facebook", "youtube", "x"]) {
      if (key in patch.social) next.social[key] = clean(patch.social[key], 500);
    }
  }
  if (Array.isArray(patch.markets)) {
    next.markets = patch.markets.map(item => clean(item, 80)).filter(Boolean).slice(0, 60);
  }
  return next;
}

async function handleApi(req, res, url) {
  if (url.pathname === "/api/health") {
    send(res, 200, {
      ok: true,
      name: "Ramsha Lifesciences Platform",
      time: new Date().toISOString()
    });
    return;
  }

  if (url.pathname === "/api/site" && req.method === "GET") {
    const [site, products] = await Promise.all([
      readJson(DATA_FILES.site, {}),
      readJson(DATA_FILES.products, [])
    ]);
    send(res, 200, {
      ok: true,
      site,
      categories: [...new Set(products.map(item => item.category))],
      divisions: [...new Set(products.map(item => item.division))]
    });
    return;
  }

  if (url.pathname === "/api/products" && req.method === "GET") {
    const products = await readJson(DATA_FILES.products, []);
    const results = matchProducts(products, url);
    send(res, 200, { ok: true, count: results.length, products: results });
    return;
  }

  if (url.pathname.startsWith("/api/products/") && req.method === "GET") {
    const id = decodeURIComponent(url.pathname.replace("/api/products/", ""));
    const products = await readJson(DATA_FILES.products, []);
    const product = products.find(item => item.id === id);
    if (!product) return notFound(res);
    send(res, 200, { ok: true, product });
    return;
  }

  if (url.pathname === "/api/catalog.csv" && req.method === "GET") {
    const products = await readJson(DATA_FILES.products, []);
    send(res, 200, catalogCsv(products), {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": "attachment; filename=ramsha-product-catalog.csv"
    });
    return;
  }

  if (url.pathname === "/api/inquiries" && req.method === "POST") {
    const payload = await readBody(req);
    const inquiry = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      name: clean(payload.name, 120),
      email: clean(payload.email, 160),
      phone: clean(payload.phone, 80),
      company: clean(payload.company, 160),
      country: clean(payload.country, 120),
      category: clean(payload.category, 140),
      productId: clean(payload.productId, 120),
      quantity: clean(payload.quantity, 120),
      message: clean(payload.message, 1600),
      consent: Boolean(payload.consent),
      source: clean(payload.source, 80) || "website",
      leadScore: 0,
      meta: clientMeta(req)
    };
    if (!inquiry.name || !isEmail(inquiry.email) || !inquiry.phone || !inquiry.company || !inquiry.message) {
      send(res, 422, { ok: false, error: "Name, email, phone, company and message are required." });
      return;
    }
    inquiry.leadScore = scoreInquiry(inquiry);
    const inquiries = await readJson(DATA_FILES.inquiries, []);
    inquiries.unshift(inquiry);
    await writeJson(DATA_FILES.inquiries, inquiries.slice(0, 2000));
    send(res, 201, {
      ok: true,
      inquiryId: inquiry.id,
      leadScore: inquiry.leadScore,
      message: "Inquiry captured. Ramsha Lifesciences can now follow up with the buyer."
    });
    return;
  }

  if (url.pathname === "/api/newsletter" && req.method === "POST") {
    const payload = await readBody(req);
    const email = clean(payload.email, 160);
    if (!isEmail(email)) {
      send(res, 422, { ok: false, error: "Valid email required." });
      return;
    }
    const newsletter = await readJson(DATA_FILES.newsletter, []);
    const exists = newsletter.some(item => item.email.toLowerCase() === email.toLowerCase());
    if (!exists) {
      newsletter.unshift({
        id: randomUUID(),
        email,
        segment: clean(payload.segment, 80) || "general",
        createdAt: new Date().toISOString(),
        meta: clientMeta(req)
      });
      await writeJson(DATA_FILES.newsletter, newsletter.slice(0, 5000));
    }
    send(res, 201, { ok: true, subscribed: true });
    return;
  }

  if (url.pathname === "/api/analytics" && req.method === "POST") {
    const payload = await readBody(req);
    const analytics = await readJson(DATA_FILES.analytics, []);
    analytics.unshift({
      id: randomUUID(),
      event: clean(payload.event, 100),
      label: clean(payload.label, 180),
      path: clean(payload.path, 240),
      language: clean(payload.language, 20),
      createdAt: new Date().toISOString(),
      meta: clientMeta(req)
    });
    await writeJson(DATA_FILES.analytics, analytics.slice(0, 10000));
    send(res, 202, { ok: true });
    return;
  }

  if (url.pathname === "/api/chat" && req.method === "POST") {
    const payload = await readBody(req);
    const message = clean(payload.message, 1000);
    const lower = message.toLowerCase();
    let intent = "general";
    let reply = "Tell me your product category, target country, required quantity and whether you need API, private label, third party manufacturing, R&D formulation or OEM support. The Ramsha team can route it as a qualified inquiry.";
    if (/catalog|product|api|ingredient|excipient|oil|vitamin|capsule|tablet/.test(lower)) {
      intent = "product";
      reply = "Ramsha handles APIs, nutraceutical ingredients, herbal extracts, essential oils, excipients, amino acids, minerals and OEM finished products. Share the product name, quantity, target country and document needs such as COA, MSDS or specification sheet.";
    } else if (/private|label|oem|third|manufactur|formulation|brand/.test(lower)) {
      intent = "oem";
      reply = "For private label, OEM or third party manufacturing, share dosage form, formula idea, packaging size, target market, expected MOQ and launch timeline. The system can convert that into a project inquiry.";
    } else if (/price|quote|moq|sample|buy|order/.test(lower)) {
      intent = "quote";
      reply = "For a quote, send product name, grade, quantity, delivery country, required documents and company details. Quotes are inquiry based because availability and pricing change by batch and market.";
    } else if (/contact|phone|email|whatsapp/.test(lower)) {
      intent = "contact";
      reply = "You can contact Ramsha Lifesciences at +91 9313554794 or ramshawalaharsh27@gmail.com. WhatsApp is available from the floating contact button.";
    }
    send(res, 200, { ok: true, intent, reply });
    return;
  }

  if (url.pathname === "/api/admin/summary" && req.method === "GET") {
    if (!requireAdmin(req, res)) return;
    const [site, products, inquiries, newsletter, analytics] = await Promise.all([
      readJson(DATA_FILES.site, {}),
      readJson(DATA_FILES.products, []),
      readJson(DATA_FILES.inquiries, []),
      readJson(DATA_FILES.newsletter, []),
      readJson(DATA_FILES.analytics, [])
    ]);
    const recentInquiries = inquiries.slice(0, 20);
    const hotLeads = inquiries.filter(item => item.leadScore >= 70).length;
    const eventCounts = analytics.reduce((acc, item) => {
      acc[item.event] = (acc[item.event] || 0) + 1;
      return acc;
    }, {});
    send(res, 200, {
      ok: true,
      site,
      totals: {
        products: products.length,
        inquiries: inquiries.length,
        hotLeads,
        newsletter: newsletter.length,
        analytics: analytics.length
      },
      eventCounts,
      recentInquiries
    });
    return;
  }

  if (url.pathname === "/api/admin/site" && req.method === "PUT") {
    if (!requireAdmin(req, res)) return;
    const payload = await readBody(req);
    const site = await readJson(DATA_FILES.site, {});
    const updated = mergeSite(site, payload);
    await writeJson(DATA_FILES.site, updated);
    send(res, 200, { ok: true, site: updated });
    return;
  }

  if (url.pathname === "/api/admin/export" && req.method === "GET") {
    if (!requireAdmin(req, res)) return;
    const [site, products, inquiries, newsletter, analytics] = await Promise.all([
      readJson(DATA_FILES.site, {}),
      readJson(DATA_FILES.products, []),
      readJson(DATA_FILES.inquiries, []),
      readJson(DATA_FILES.newsletter, []),
      readJson(DATA_FILES.analytics, [])
    ]);
    send(res, 200, {
      ok: true,
      exportedAt: new Date().toISOString(),
      site,
      products,
      inquiries,
      newsletter,
      analytics
    });
    return;
  }

  if (url.pathname === "/api/admin/inquiries.csv" && req.method === "GET") {
    if (!requireAdmin(req, res)) return;
    const inquiries = await readJson(DATA_FILES.inquiries, []);
    const rows = [
      ["Created At", "Name", "Email", "Phone", "Company", "Country", "Category", "Quantity", "Lead Score", "Message"]
    ];
    for (const lead of inquiries) {
      rows.push([
        lead.createdAt,
        lead.name,
        lead.email,
        lead.phone,
        lead.company,
        lead.country,
        lead.category,
        lead.quantity,
        lead.leadScore,
        lead.message
      ]);
    }
    send(res, 200, rows
      .map(row => row.map(cell => `"${String(cell || "").replace(/"/g, '""')}"`).join(","))
      .join("\n"), {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=ramsha-inquiries.csv"
      });
    return;
  }

  notFound(res);
}

function serveStatic(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const resolved = path.resolve(PUBLIC_DIR, `.${pathname}`);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    send(res, 403, "Forbidden", { "Content-Type": "text/plain; charset=utf-8" });
    return;
  }
  const target = existsSync(resolved) ? resolved : path.join(PUBLIC_DIR, "index.html");
  const ext = path.extname(target);
  res.writeHead(200, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": "no-store"
  });
  createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
      return;
    }
    serveStatic(req, res, url);
  } catch (error) {
    send(res, 500, {
      ok: false,
      error: error.message || "Server error"
    });
  }
});

server.listen(PORT, () => {
  console.log(`Ramsha Lifesciences platform running at http://localhost:${PORT}`);
  console.log(`Admin API key: ${ADMIN_KEY}`);
});
