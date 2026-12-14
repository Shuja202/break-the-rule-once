import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const cfg = window.APP_CONFIG;
const isConfigured = !cfg.supabaseUrl.includes("YOUR-PROJECT") && !cfg.supabaseAnonKey.startsWith("YOUR-");
const supabase = isConfigured ? createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

const $ = (sel) => document.querySelector(sel);
const rupees = (n) => "Rs " + n.toLocaleString("en-PK");

// Fill in names from the config ---------------------------------------------

document.querySelectorAll("[data-group]").forEach((el) => { el.textContent = cfg.groupName; });

// Menu ------------------------------------------------------------------------

$("#menu-list").innerHTML = cfg.tiers.map((t) => `
  <li class="menu-item">
    <div class="menu-head"><span>${t.name}</span><span class="leader"></span><span class="price">${rupees(t.price)}</span></div>
    <p>${t.gets}</p>
  </li>`).join("");

$("#tier-options").innerHTML = cfg.tiers.map((t, i) => `
  <label class="tier-option">
    <input type="radio" name="tier" value="${t.id}" ${i === 0 ? "checked" : ""}>
    <strong>${t.name}</strong>
    <span class="tier-price">${rupees(t.price)}</span>
  </label>`).join("");

// Birthday selects --------------------------------------------------------------

const daySel = $("#birthday-day");
const monthSel = $("#birthday-month");
daySel.innerHTML = `<option value="">Day</option>` +
  Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
monthSel.innerHTML = `<option value="">Month</option>` +
  MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("");

// Payment box -------------------------------------------------------------------

const form = $("#order-form");

function selectedTier() {
  const id = form.elements.tier.value;
  return cfg.tiers.find((t) => t.id === id) || cfg.tiers[0];
}

function updatePayment() {
  const method = cfg.payment[form.elements.payment_method.value];
  $("#qr-image").src = method.qr;
  $("#qr-image").alt = `${method.label} QR code`;
  $("#pay-account").textContent = `${method.label}: ${method.accountTitle}, ${method.accountNumber}`;
  $("#pay-amount").textContent = rupees(selectedTier().price);
}

form.addEventListener("change", (e) => {
  if (["tier", "payment_method"].includes(e.target.name)) updatePayment();
});
updatePayment();

// Screenshot preview --------------------------------------------------------------

const fileInput = $("#screenshot");
const preview = $("#screenshot-preview");

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file && file.type.startsWith("image/") && !/heic|heif/i.test(file.type)) {
    preview.src = URL.createObjectURL(file);
    preview.hidden = false;
  } else {
    preview.hidden = true;
  }
});

// Submit ------------------------------------------------------------------------

const errorBox = $("#form-error");
const submitBtn = $("#submit-button");

function showError(message, field) {
  errorBox.textContent = message;
  errorBox.hidden = false;
  if (field) field.focus();
}

function validate() {
  const f = form.elements;
  const required = [
    [f.celebrant_name, "Add the name of the person whose birthday it is."],
    [f.celebrant_relation, "Choose who the birthday person is."],
    [f.birthday_day, "Choose the day of the birthday."],
    [f.birthday_month, "Choose the month of the birthday."],
    [f.payer_name, "Add your name."],
    [f.payer_whatsapp, "Add your WhatsApp number."],
  ];
  for (const [field, msg] of required) {
    if (!field.value.trim()) return [msg, field];
  }

  const digits = f.payer_whatsapp.value.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    return ["Check your WhatsApp number. It should be 11 digits, like 0300 1234567.", f.payer_whatsapp];
  }

  const day = Number(f.birthday_day.value);
  const month = Number(f.birthday_month.value);
  const daysInMonth = new Date(2024, month, 0).getDate(); // 2024 is a leap year, so 29 Feb is allowed
  if (day > daysInMonth) {
    return [`${MONTHS[month - 1]} only has ${daysInMonth} days. Check the birthday.`, f.birthday_day];
  }

  const file = fileInput.files[0];
  if (!file) return ["Upload a screenshot of your payment.", fileInput];
  if (!/^image\/(png|jpeg|webp|heic|heif)$/.test(file.type)) {
    return ["The screenshot must be a PNG, JPG, WEBP or HEIC image.", fileInput];
  }
  if (file.size > cfg.maxScreenshotMB * 1024 * 1024) {
    return [`The screenshot is too large. Keep it under ${cfg.maxScreenshotMB} MB.`, fileInput];
  }
  return null;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  errorBox.hidden = true;

  // Bots fill in the hidden field; people never see it.
  if (form.elements.website.value) return;

  const problem = validate();
  if (problem) return showError(...problem);

  if (!supabase) {
    return showError("The order form isn't connected yet. Message Shuja directly for now.");
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Sending…";

  const f = form.elements;
  const tier = selectedTier();
  const file = fileInput.files[0];
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const id = crypto.randomUUID();
  const path = `${new Date().toISOString().slice(0, 7)}/${id}.${ext || "jpg"}`;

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
      message_note: f.message_note.value.trim() || null,
      tier: tier.id,
      amount_pkr: tier.price,
      payment_method: f.payment_method.value,
      transaction_id: f.transaction_id.value.trim() || null,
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
  preview.hidden = true;
  updatePayment();
  $("#done").hidden = true;
  form.hidden = false;
  form.scrollIntoView();
});
