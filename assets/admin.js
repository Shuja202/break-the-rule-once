import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const cfg = window.APP_CONFIG;
const $ = (sel) => document.querySelector(sel);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];
const RELATION = {
  me: "Ordered for themselves",
  my_child: "Their child",
  another_parent: "Another parent",
  someone_else: "Someone else",
};
const STATUS_LABEL = {
  pending: "To check",
  verified: "Paid, to announce",
  announced: "Announced",
  rejected: "Rejected",
};
const tierById = Object.fromEntries(cfg.tiers.map((t) => [t.id, t]));
const rupees = (n) => "Rs " + Number(n).toLocaleString("en-PK");

// Everything typed by visitors goes through this before it touches the page.
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const isConfigured = !cfg.supabaseUrl.includes("YOUR-PROJECT") && !cfg.supabaseAnonKey.startsWith("YOUR-");
if (!isConfigured) {
  $("#not-configured").hidden = false;
  throw new Error("Supabase is not configured in assets/config.js");
}

const supabase = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

let orders = [];
let shots = {};
let filter = "pending";

// Login -------------------------------------------------------------------------

async function showRightView() {
  const { data } = await supabase.auth.getSession();
  const loggedIn = !!data.session;
  $("#login-view").hidden = loggedIn;
  $("#orders-view").hidden = !loggedIn;
  if (loggedIn) loadOrders();
}

$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const btn = $("#login-button");
  $("#login-error").hidden = true;
  btn.disabled = true;
  btn.textContent = "Logging in…";
  const { error } = await supabase.auth.signInWithPassword({
    email: f.email.value.trim(),
    password: f.password.value,
  });
  btn.disabled = false;
  btn.textContent = "Log in";
  if (error) {
    $("#login-error").textContent = "That email and password don't match an admin account. Check them and try again.";
    $("#login-error").hidden = false;
    return;
  }
  f.password.value = "";
  showRightView();
});

$("#logout").addEventListener("click", async () => {
  await supabase.auth.signOut();
  orders = [];
  $("#orders").innerHTML = "";
  showRightView();
});

// Orders ------------------------------------------------------------------------

async function loadOrders() {
  $("#orders-error").hidden = true;
  const { data, error } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
  if (error) {
    $("#orders-error").textContent = "Couldn't load orders: " + error.message;
    $("#orders-error").hidden = false;
    return;
  }
  orders = data;
  if (orders.length === 0) {
    $("#orders-error").textContent =
      "No orders yet. If you expected some, check that your email is in the admins table (see README).";
    $("#orders-error").hidden = false;
  }

  const paths = orders.map((o) => o.screenshot_path).filter(Boolean);
  shots = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from(cfg.screenshotBucket).createSignedUrls(paths, 3600);
    (signed || []).forEach((s) => { if (s.signedUrl) shots[s.path] = s.signedUrl; });
  }
  render();
}

function daysUntil(day, month) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let next = new Date(today.getFullYear(), month - 1, day);
  if (next < today) next = new Date(today.getFullYear() + 1, month - 1, day);
  return Math.round((next - today) / 86400000);
}

function whenText(o) {
  const d = daysUntil(o.birthday_day, o.birthday_month);
  const date = `${o.birthday_day} ${MONTHS[o.birthday_month - 1]}`;
  if (d === 0) return `${date}, today`;
  if (d === 1) return `${date}, tomorrow`;
  return `${date}, in ${d} days`;
}

function announcement(o) {
  const name = o.celebrant_name;
  const lines = ["Breaking the group rule once 🎂", ""];
  if (o.celebrant_relation === "my_child") {
    lines.push(`Happy birthday to ${name}, one of our super talented kids!`);
  } else {
    lines.push(`Happy birthday, ${name}!`);
  }
  // These are the buyer's notes, so edit them into your own words before posting.
  if (o.compliment) lines.push("", o.compliment);
  if (o.quiet_help) lines.push("", o.quiet_help);
  if (!o.compliment && !o.quiet_help && o.tier !== "chai" && o.message_note) lines.push("", o.message_note);
  return lines.join("\n");
}

function renderTotals() {
  const paid = orders.filter((o) => o.status === "verified" || o.status === "announced");
  const sum = paid.reduce((n, o) => n + o.amount_pkr, 0);
  const count = (s) => orders.filter((o) => o.status === s).length;
  $("#totals").innerHTML = `
    <div><dt>Coffees paid for</dt><dd>${rupees(sum)}</dd></div>
    <div><dt>To check</dt><dd>${count("pending")}</dd></div>
    <div><dt>To announce</dt><dd>${count("verified")}</dd></div>
    <div><dt>Announced</dt><dd>${count("announced")}</dd></div>`;
}

function render() {
  renderTotals();
  let list = filter === "all" ? [...orders] : orders.filter((o) => o.status === filter);
  if ($("#sort").value === "birthday") {
    list.sort((a, b) => daysUntil(a.birthday_day, a.birthday_month) - daysUntil(b.birthday_day, b.birthday_month));
  }

  if (!list.length) {
    $("#orders").innerHTML = `<p class="empty">Nothing here.</p>`;
    return;
  }

  $("#orders").innerHTML = list.map((o) => {
    const tier = tierById[o.tier];
    const shot = shots[o.screenshot_path];
    const wa = String(o.payer_whatsapp).replace(/\D/g, "").replace(/^0/, "92");
    return `
    <article class="order-card" data-id="${esc(o.id)}">
      <div>
        <span class="status status-${esc(o.status)}">${esc(STATUS_LABEL[o.status] || o.status)}</span>
        <h3>${esc(o.celebrant_name)}</h3>
        <p class="when">${esc(whenText(o))}</p>
        <p>${esc(tier ? tier.name : o.tier)}, ${rupees(o.amount_pkr)} by ${esc(cfg.payment[o.payment_method]?.label || o.payment_method)}
          ${o.transaction_id ? `(transaction ${esc(o.transaction_id)})` : ""}</p>
        <p class="order-meta">${esc(RELATION[o.celebrant_relation] || "")}. Ordered by ${esc(o.payer_name)},
          <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${esc(o.payer_whatsapp)}</a>,
          on ${esc(new Date(o.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }))}</p>
        ${o.compliment ? `<p class="order-note"><strong>Admire:</strong> ${esc(o.compliment)}</p>` : ""}
        ${o.quiet_help ? `<p class="order-note"><strong>Quietly does:</strong> ${esc(o.quiet_help)}</p>` : ""}
        ${o.message_note ? `<p class="order-note">${esc(o.message_note)}</p>` : ""}
        <div class="order-actions">
          ${o.status === "pending" ? `<button class="primary" data-act="verified">Mark as paid</button><button data-act="rejected">Reject</button>` : ""}
          ${o.status === "verified" ? `<button data-act="copy">Copy birthday wish</button><button class="primary" data-act="announced">Mark as announced</button>` : ""}
          ${o.status === "announced" || o.status === "rejected" ? `<button data-act="pending">Move back to check</button>` : ""}
        </div>
      </div>
      <div class="shot">
        ${shot ? `<a href="${esc(shot)}" target="_blank" rel="noopener"><img src="${esc(shot)}" alt="Payment screenshot from ${esc(o.payer_name)}"></a>
          <a href="${esc(shot)}" target="_blank" rel="noopener">Open full size</a>` : `<p class="order-meta">Screenshot not available</p>`}
      </div>
    </article>`;
  }).join("");
}

$("#orders").addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const card = btn.closest(".order-card");
  const order = orders.find((o) => o.id === card.dataset.id);
  const act = btn.dataset.act;

  if (act === "copy") {
    await navigator.clipboard.writeText(announcement(order));
    btn.textContent = "Copied";
    setTimeout(() => { btn.textContent = "Copy birthday wish"; }, 1500);
    return;
  }

  btn.disabled = true;
  const { error } = await supabase.from("orders").update({ status: act }).eq("id", order.id);
  if (error) {
    btn.disabled = false;
    $("#orders-error").textContent = "Couldn't update that order: " + error.message;
    $("#orders-error").hidden = false;
    return;
  }
  order.status = act;
  render();
});

document.querySelectorAll("[data-filter]").forEach((b) => {
  b.addEventListener("click", () => {
    filter = b.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    render();
  });
});

$("#sort").addEventListener("change", render);

showRightView();
