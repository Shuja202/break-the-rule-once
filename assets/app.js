import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const cfg = window.APP_CONFIG;
const isConfigured = !cfg.supabaseUrl.includes("YOUR-PROJECT") && !cfg.supabaseAnonKey.startsWith("YOUR-");
const supabase = isConfigured ? createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

// Raast QR codes (sendkardo-qr). Loaded separately so the form still works if the CDN is down.
const raast = import("https://cdn.jsdelivr.net/npm/sendkardo-qr@0.1.3/+esm").catch((err) => {
  console.warn("sendkardo-qr didn't load, using the fixed QR image if there is one", err);
  return null;
});

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const $ = (sel) => document.querySelector(sel);
const rupees = (n) => "Rs " + n.toLocaleString("en-PK");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const form = $("#order-form");
const f = form.elements;

document.querySelectorAll("[data-group]").forEach((el) => { el.textContent = cfg.groupName; });

// Coffee cards ------------------------------------------------------------------

$("#tier-options").innerHTML = cfg.tiers.map((t, i) => `
  <label class="tier-option">
    <input type="radio" name="tier" value="${esc(t.id)}" ${i === 0 ? "checked" : ""}>
    <span class="tier-check" aria-hidden="true"></span>
    <span class="tier-name">${esc(t.name)}</span>
    <span class="tier-price">${rupees(t.price)}</span>
    <span class="tier-gets">${esc(t.gets)}</span>
  </label>`).join("");

function selectedTier() {
  return cfg.tiers.find((t) => t.id === f.tier.value) || cfg.tiers[0];
}

// Show only the questions the chosen coffee needs. Hidden fields are disabled,
// so they're skipped by validation and never sent.
function updateAsks() {
  const asks = selectedTier().asks || [];
  ["compliment", "quiet_help"].forEach((name) => {
    const on = asks.includes(name);
    $(`#ask-${name}`).hidden = !on;
    f[name].disabled = !on;
    f[name].required = on;
  });
}

// Name the birthday person in the questions once it's typed.
f.celebrant_name.addEventListener("input", () => {
  const name = f.celebrant_name.value.trim().split(/\s+/)[0];
  document.querySelectorAll("[data-who]").forEach((el) => { el.textContent = name || el.dataset.who; });
});

// Sentence starters drop a beginning into the box, so nobody faces an empty one.
document.querySelectorAll(".starters").forEach((group) => {
  group.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const box = f[group.dataset.for];
    const start = btn.textContent.replace(/…$/, " ");
    box.value = box.value.trim() ? `${box.value.trim()} ${start}` : start;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  });
});

// Birthday: month buttons, then a day grid ----------------------------------------

$("#months").innerHTML = MONTHS.map((m, i) => `
  <label class="cell"><input type="radio" name="birthday_month" value="${i + 1}" ${i === 0 ? "required" : ""}>
    <span><abbr title="${m}">${m.slice(0, 3)}</abbr></span></label>`).join("");

$("#days").innerHTML = Array.from({ length: 31 }, (_, i) => `
  <label class="cell"><input type="radio" name="birthday_day" value="${i + 1}" ${i === 0 ? "required" : ""}>
    <span>${i + 1}</span></label>`).join("");

function updateDays() {
  const month = Number(f.birthday_month.value);
  // 2024 is a leap year, so 29 February stays possible.
  const max = month ? new Date(2024, month, 0).getDate() : 31;
  document.querySelectorAll('input[name="birthday_day"]').forEach((input) => {
    const off = Number(input.value) > max;
    input.disabled = off;
    if (off && input.checked) input.checked = false;
  });
  const day = f.birthday_day.value;
  $("#birthday-picked").textContent = day && month ? `${day} ${MONTHS[month - 1]}` : "";
}

// Payment ---------------------------------------------------------------------

const methods = Object.entries(cfg.payment);
$("#pay-methods").hidden = methods.length < 2;
$("#pay-methods").innerHTML = methods.length < 2
  ? `<input type="hidden" name="payment_method" value="${esc(methods[0][0])}">`
  : methods.map(([key, m], i) => `
  <label class="pay-method pay-${esc(key)}">
    <input type="radio" name="payment_method" value="${esc(key)}" ${i === 0 ? "checked" : ""}>
    ${m.logo
      ? `<img src="${esc(m.logo)}" alt="${esc(m.label)}" width="72" height="72">`
      : `<span class="pay-dot" aria-hidden="true"></span><span>${esc(m.label)}</span>`}
  </label>`).join("");

const qrImg = $("#qr-image");
const qrSave = $("#qr-save");
let qrRun = 0;

async function updatePayment() {
  const method = cfg.payment[f.payment_method.value];
  const tier = selectedTier();
  $("#pay-amount").textContent = rupees(tier.price);
  $("#pay-title").textContent = cfg.accountTitle;
  $("#pay-number-label").textContent = `${method.label} number`;
  $("#pay-number").textContent = method.accountNumber || "";
  $("#pay-number-row").hidden = !method.accountNumber;
  $("#pay-iban").textContent = (method.iban || "").replace(/\s+/g, "").replace(/(.{4})(?=.)/g, "$1 ");
  $("#pay-iban-row").hidden = !method.iban;
  qrImg.alt = `QR code to pay ${rupees(tier.price)} to ${cfg.accountTitle} (${method.label})`;
  qrSave.download = `coffee-${tier.id}-${f.payment_method.value}-qr.png`;

  const run = ++qrRun;
  const lib = await raast;
  let src = method.qr;
  if (lib && lib.isValidPakistaniIban(method.iban || "")) {
    try {
      src = await lib.createRaastQrDataUrl(
        { iban: method.iban, amount: String(tier.price) },
        { width: 480, margin: 2, errorCorrectionLevel: "M" },
      );
    } catch (err) {
      console.warn("Couldn't make the Raast QR, using the fixed image", err);
    }
  }
  if (run !== qrRun) return; // a newer choice already replaced this one
  // No QR at all (library down and no fixed image): the number and IBAN still work.
  $(".qr").hidden = !src;
  if (!src) return;
  qrImg.src = src;
  qrSave.href = src;
}

document.addEventListener("click", async (e) => {
  const btn = e.target.closest("[data-copy]");
  if (!btn) return;
  const text = $("#" + btn.dataset.copy).textContent.replace(/\s+/g, "");
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = "Copied";
  } catch {
    btn.textContent = "Couldn't copy";
  }
  setTimeout(() => { btn.textContent = "Copy"; }, 1500);
});

form.addEventListener("change", (e) => {
  const name = e.target.name;
  if (name === "tier") { updateAsks(); updatePayment(); }
  if (name === "payment_method") updatePayment();
  if (name === "birthday_month" || name === "birthday_day") updateDays();
});

// Screenshot ------------------------------------------------------------------

const fileInput = $("#screenshot");
const preview = $("#screenshot-preview");
const dialog = $("#shot-dialog");
let previewUrl = "";

function showFile() {
  const file = fileInput.files[0];
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = "";
  $("#upload-drop").hidden = !!file;
  $("#upload-done").hidden = !file;
  if (!file) return;

  const size = file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(1)} MB`;
  $("#upload-name").textContent = `${file.name} · ${size}`;
  previewUrl = URL.createObjectURL(file);
  preview.src = previewUrl;
  $("#shot-full").src = previewUrl;
  $("#upload").classList.remove("is-invalid");
}

// Some browsers can't draw HEIC photos. The file still uploads fine.
preview.addEventListener("error", () => { preview.removeAttribute("src"); });

fileInput.addEventListener("change", showFile);

function openShot() {
  if (preview.getAttribute("src")) dialog.showModal();
}
$("#thumb").addEventListener("click", openShot);
$("#view-shot").addEventListener("click", openShot);

// Light dismiss for browsers without <dialog closedby>.
if (!("closedBy" in HTMLDialogElement.prototype)) {
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right;
    if (!inside) dialog.close();
  });
}

// Dropping a file works on a computer too.
const drop = $("#upload");
["dragenter", "dragover"].forEach((t) => drop.addEventListener(t, (e) => {
  e.preventDefault();
  drop.classList.add("is-dragging");
}));
["dragleave", "drop"].forEach((t) => drop.addEventListener(t, () => drop.classList.remove("is-dragging")));
drop.addEventListener("drop", (e) => {
  e.preventDefault();
  if (!e.dataTransfer.files.length) return;
  fileInput.files = e.dataTransfer.files;
  showFile();
});

// Submit ------------------------------------------------------------------------

const errorBox = $("#form-error");
const submitBtn = $("#submit-button");

let errorAnchor = null;

function clearError() {
  errorBox.hidden = true;
  errorAnchor = null;
  form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
  $("#upload").classList.remove("is-invalid");
}

// The message goes right under the part that needs fixing, so it's on screen on a phone.
function showError(message, target) {
  clearError();
  errorBox.textContent = message;
  errorBox.hidden = false;
  if (!target) {
    submitBtn.before(errorBox);
    return;
  }
  errorAnchor = target.closest(".extra, fieldset.sub, .upload") || target;
  errorAnchor.after(errorBox);
  if (target.type !== "radio" && target !== fileInput) target.setAttribute("aria-invalid", "true");
  if (errorAnchor.matches("fieldset")) errorAnchor.setAttribute("aria-invalid", "true");
  if (target === fileInput) $("#upload").classList.add("is-invalid");
  errorAnchor.scrollIntoView({ block: "center", behavior: "smooth" });
  target.focus({ preventScroll: true });
}

// Clear the message once the person changes the part it was about.
["input", "change"].forEach((type) => form.addEventListener(type, (e) => {
  if (errorAnchor && (errorAnchor === e.target || errorAnchor.contains(e.target))) clearError();
}));

function firstRadio(name) {
  return form.querySelector(`input[name="${name}"]:not(:disabled)`);
}

function validate() {
  const tier = selectedTier();
  const needs = [
    [!f.celebrant_name.value.trim(), "Add the name of the person whose birthday it is.", f.celebrant_name],
    [!f.celebrant_relation.value, "Choose who the birthday person is.", firstRadio("celebrant_relation")],
    [!f.birthday_month.value, "Choose the birthday month.", firstRadio("birthday_month")],
    [!f.birthday_day.value, "Choose the day of the birthday.", firstRadio("birthday_day")],
    [tier.asks.includes("compliment") && !f.compliment.value.trim(),
      "Add one thing you admire about them, so I can write the compliment.", f.compliment],
    [tier.asks.includes("quiet_help") && !f.quiet_help.value.trim(),
      "Tell me what they quietly do for others.", f.quiet_help],
  ];
  for (const [bad, msg, field] of needs) if (bad) return [msg, field];

  const file = fileInput.files[0];
  if (!file) return ["Upload a screenshot of your payment.", fileInput];
  if (!/^image\/(png|jpeg|webp|heic|heif)$/.test(file.type)) {
    return ["The screenshot must be a PNG, JPG, WEBP or HEIC image.", fileInput];
  }
  if (file.size > cfg.maxScreenshotMB * 1024 * 1024) {
    return [`The screenshot is too large. Keep it under ${cfg.maxScreenshotMB} MB.`, fileInput];
  }

  if (!f.payer_name.value.trim()) return ["Add your name.", f.payer_name];
  const digits = f.payer_whatsapp.value.replace(/\D/g, "");
  if (!digits) return ["Add your WhatsApp number.", f.payer_whatsapp];
  if (digits.length < 10 || digits.length > 15) {
    return ["Check your WhatsApp number. It should be 11 digits, like 0300 1234567.", f.payer_whatsapp];
  }
  return null;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearError();

  // Bots fill in the hidden field; people never see it.
  if (f.website.value) return;

  const problem = validate();
  if (problem) return showError(...problem);

  if (!supabase) {
    return showError("The order form isn't connected yet. Message Shuja directly for now.");
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Sending…";

  const tier = selectedTier();
  const file = fileInput.files[0];
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const id = crypto.randomUUID();
  const path = `${new Date().toISOString().slice(0, 7)}/${id}.${ext || "jpg"}`;
  const text = (field) => (field.disabled ? "" : field.value.trim()) || null;

  try {
    const upload = await supabase.storage.from(cfg.screenshotBucket)
      .upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) throw new Error("upload: " + upload.error.message);

    const insert = await supabase.from("orders").insert({
      id,
      payer_name: f.payer_name.value.trim(),
      payer_whatsapp: f.payer_whatsapp.value.trim(),
      celebrant_name: f.celebrant_name.value.trim(),
      celebrant_relation: f.celebrant_relation.value,
      birthday_day: Number(f.birthday_day.value),
      birthday_month: Number(f.birthday_month.value),
      compliment: text(f.compliment),
      quiet_help: text(f.quiet_help),
      tier: tier.id,
      amount_pkr: tier.price,
      payment_method: f.payment_method.value,
      transaction_id: text(f.transaction_id),
      screenshot_path: path,
    });
    if (insert.error) throw new Error("insert: " + insert.error.message);

    const when = `${Number(f.birthday_day.value)} ${MONTHS[Number(f.birthday_month.value) - 1]}`;
    $("#done-text").textContent =
      `Thank you, ${f.payer_name.value.trim()}. I'll check your ${tier.name.toLowerCase()} payment ` +
      `and wish ${f.celebrant_name.value.trim()} a happy birthday in the group on ${when}.`;
    form.hidden = true;
    $("#done").hidden = false;
    $("#done").focus();
  } catch (err) {
    console.error(err);
    showError("Your order didn't go through. Check your internet connection and try again. If it keeps failing, message Shuja on WhatsApp.");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Send my order";
  }
});

$("#another").addEventListener("click", () => {
  form.reset();
  showFile();
  updateAsks();
  updateDays();
  updatePayment();
  document.querySelectorAll("[data-who]").forEach((el) => { el.textContent = el.dataset.who; });
  $("#done").hidden = true;
  form.hidden = false;
  form.scrollIntoView();
});

updateAsks();
updateDays();
updatePayment();
