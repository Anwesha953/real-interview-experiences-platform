// InterviewVault frontend
// Uses the same-origin API when served by Flask locally, otherwise the PythonAnywhere backend.
const API_BASE = ["localhost", "127.0.0.1"].includes(location.hostname)
  ? ""
  : "https://Anwesha2005.pythonanywhere.com";

const PAGE_SIZE = 8;

const els = {
  feed: document.getElementById("feedList"),
  empty: document.getElementById("emptyState"),
  error: document.getElementById("errorState"),
  retry: document.getElementById("retryBtn"),
  loadMore: document.getElementById("loadMore"),
  resultCount: document.getElementById("resultCount"),
  search: document.getElementById("searchInput"),
  company: document.getElementById("companyFilter"),
  role: document.getElementById("roleFilter"),
  sort: document.getElementById("sortSelect"),
  clear: document.getElementById("clearFilters"),
  chips: document.getElementById("topicChips"),
  form: document.getElementById("experienceForm"),
  submit: document.getElementById("submitBtn"),
  formMessage: document.getElementById("formMessage"),
  companyList: document.getElementById("companyList"),
  roleList: document.getElementById("roleList"),
  statPosts: document.getElementById("statPosts"),
  statCompanies: document.getElementById("statCompanies"),
  statRoles: document.getElementById("statRoles"),
  theme: document.getElementById("themeToggle"),
  toast: document.getElementById("toast"),
};

const state = { posts: [], topic: "", shown: PAGE_SIZE };

/* ---------- helpers ---------- */

function escapeHTML(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const norm = (s) => String(s || "").trim().toLowerCase();

function titleCase(s) {
  const t = String(s || "").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

function timeAgo(iso) {
  if (!iso) return "";
  const then = new Date(iso);
  if (isNaN(then)) return "";
  const s = Math.max(0, (Date.now() - then.getTime()) / 1000);
  if (s < 60) return "just now";
  const units = [["year", 31536000], ["month", 2592000], ["week", 604800], ["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [name, secs] of units) {
    const n = Math.floor(s / secs);
    if (n >= 1) return `${n} ${name}${n > 1 ? "s" : ""} ago`;
  }
  return "";
}

function initials(name) {
  const words = String(name || "?").trim().split(/\s+/);
  return (words[0][0] + (words[1] ? words[1][0] : "")).toUpperCase();
}

function hue(name) {
  let h = 0;
  for (const c of norm(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function showToast(text) {
  els.toast.textContent = text;
  els.toast.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove("show"), 2800);
}

function uniqueSorted(values) {
  const map = new Map();
  values.forEach((v) => {
    const key = norm(v);
    if (key && !map.has(key)) map.set(key, titleCase(v));
  });
  return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1]));
}

/* ---------- rendering ---------- */

function cardHTML(post) {
  const company = escapeHTML(post.company);
  const meta = [post.topic, post.level].filter(Boolean).map((t) => `<span class="tag">${escapeHTML(t)}</span>`).join("");
  const when = timeAgo(post.created_at);
  const block = (label, text) =>
    text ? `<div class="qa"><h4>${label}</h4><p>${escapeHTML(text)}</p></div>` : "";

  return `
    <article class="card post">
      <header class="post-head">
        <div class="logo" style="--h:${hue(post.company)}" aria-hidden="true">${escapeHTML(initials(post.company))}</div>
        <div class="post-title">
          <h3>${company}</h3>
          <span class="muted">${escapeHTML(post.role)}</span>
        </div>
        ${when ? `<time class="muted small" datetime="${escapeHTML(post.created_at)}">${when}</time>` : ""}
      </header>
      ${block("Question", post.question1)}
      ${block("Answer given", post.answer)}
      ${block("Interviewer reaction", post.reaction)}
      <footer class="post-foot">
        <div class="tags">${meta}</div>
        <span class="muted small">Posted anonymously</span>
      </footer>
    </article>`;
}

function filteredPosts() {
  const q = norm(els.search.value);
  const company = els.company.value;
  const role = els.role.value;
  let list = state.posts.filter((p) => {
    if (company && norm(p.company) !== company) return false;
    if (role && norm(p.role) !== role) return false;
    if (state.topic && p.topic !== state.topic) return false;
    if (q) {
      const hay = norm([p.company, p.role, p.question1, p.answer, p.reaction, p.topic, p.level].join(" "));
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  if (els.sort.value === "old") list = list.slice().reverse();
  if (els.sort.value === "company") list = list.slice().sort((a, b) => norm(a.company).localeCompare(norm(b.company)));
  return list;
}

function render() {
  const list = filteredPosts();
  const visible = list.slice(0, state.shown);
  els.feed.setAttribute("aria-busy", "false");
  els.feed.innerHTML = visible.map(cardHTML).join("");
  els.empty.classList.toggle("hidden", list.length > 0);
  els.loadMore.classList.toggle("hidden", list.length <= state.shown);

  const filtering = els.search.value || els.company.value || els.role.value || state.topic;
  els.clear.hidden = !filtering;
  els.resultCount.textContent = filtering
    ? `${list.length} of ${state.posts.length} experiences`
    : `${state.posts.length} experiences shared by the community`;
}

function populateFilters() {
  const keepCompany = els.company.value;
  const keepRole = els.role.value;
  const companies = uniqueSorted(state.posts.map((p) => p.company));
  const roles = uniqueSorted(state.posts.map((p) => p.role));

  els.company.innerHTML = `<option value="">All companies</option>` +
    companies.map(([k, v]) => `<option value="${escapeHTML(k)}">${escapeHTML(v)}</option>`).join("");
  els.role.innerHTML = `<option value="">All roles</option>` +
    roles.map(([k, v]) => `<option value="${escapeHTML(k)}">${escapeHTML(v)}</option>`).join("");
  els.company.value = keepCompany;
  els.role.value = keepRole;

  els.companyList.innerHTML = companies.map(([, v]) => `<option value="${escapeHTML(v)}">`).join("");
  els.roleList.innerHTML = roles.map(([, v]) => `<option value="${escapeHTML(v)}">`).join("");

  const topics = [...new Set(state.posts.map((p) => p.topic).filter(Boolean))].sort();
  els.chips.innerHTML = topics.length
    ? [`<button type="button" class="chip${state.topic ? "" : " active"}" data-topic="">All topics</button>`]
        .concat(topics.map((t) => `<button type="button" class="chip${state.topic === t ? " active" : ""}" data-topic="${escapeHTML(t)}">${escapeHTML(t)}</button>`))
        .join("")
    : "";

  els.statPosts.textContent = state.posts.length;
  els.statCompanies.textContent = companies.length;
  els.statRoles.textContent = roles.length;
}

/* ---------- data ---------- */

async function loadPosts() {
  els.error.classList.add("hidden");
  els.feed.setAttribute("aria-busy", "true");
  try {
    const res = await fetch(`${API_BASE}/posts`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.posts = await res.json();
    populateFilters();
    render();
  } catch (err) {
    console.error("Failed to load posts", err);
    els.feed.innerHTML = "";
    els.resultCount.textContent = "";
    els.error.classList.remove("hidden");
  }
}

function clearFilters() {
  els.search.value = "";
  els.company.value = "";
  els.role.value = "";
  state.topic = "";
  state.shown = PAGE_SIZE;
  populateFilters();
  render();
}

/* ---------- form ---------- */

function setMessage(text, type) {
  els.formMessage.textContent = text;
  els.formMessage.className = `form-message ${type || ""}`;
}

function updateCounter(field) {
  const counter = document.querySelector(`.counter[data-for="${field.id}"]`);
  if (counter) counter.textContent = `${field.value.length} / ${field.maxLength}`;
}

els.form.querySelectorAll("textarea").forEach((t) => t.addEventListener("input", () => updateCounter(t)));

els.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(els.form).entries());
  Object.keys(data).forEach((k) => (data[k] = String(data[k]).trim()));

  els.form.querySelectorAll(".invalid").forEach((el) => el.classList.remove("invalid"));
  const missing = ["company", "role", "question1"].filter((k) => !data[k]);
  if (missing.length) {
    missing.forEach((k) => document.getElementById(k).classList.add("invalid"));
    document.getElementById(missing[0]).focus();
    setMessage("Please fill in the fields marked *.", "error");
    return;
  }
  if (data.question1.length < 10) {
    document.getElementById("question1").classList.add("invalid");
    setMessage("Please describe the question in a bit more detail.", "error");
    return;
  }

  els.submit.disabled = true;
  els.submit.textContent = "Submitting…";
  setMessage("", "");
  try {
    const res = await fetch(`${API_BASE}/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(result.error || "Something went wrong. Please try again.");

    els.form.reset();
    els.form.querySelectorAll("textarea").forEach(updateCounter);
    setMessage("Thanks! Your experience is now live.", "success");
    showToast("Experience shared — thank you!");
    if (result.post) {
      state.posts.unshift(result.post);
      populateFilters();
      render();
    } else {
      loadPosts();
    }
  } catch (err) {
    setMessage(err.message === "Failed to fetch" ? "Couldn't reach the server. Please try again." : err.message, "error");
  } finally {
    els.submit.disabled = false;
    els.submit.textContent = "Submit anonymously";
  }
});

/* ---------- events ---------- */

let searchTimer;
els.search.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.shown = PAGE_SIZE; render(); }, 150);
});
[els.company, els.role, els.sort].forEach((el) => el.addEventListener("change", () => { state.shown = PAGE_SIZE; render(); }));
els.clear.addEventListener("click", clearFilters);
els.empty.querySelector("[data-action=clear]").addEventListener("click", clearFilters);
els.retry.addEventListener("click", loadPosts);
els.loadMore.addEventListener("click", () => { state.shown += PAGE_SIZE; render(); });
els.chips.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  state.topic = chip.dataset.topic;
  state.shown = PAGE_SIZE;
  els.chips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === chip));
  render();
});

els.theme.addEventListener("click", () => {
  const dark = document.documentElement.classList.toggle("dark");
  try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
});

loadPosts();
