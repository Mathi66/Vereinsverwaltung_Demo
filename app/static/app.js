const state = {
  sections: [],
  members: [],
  events: [],
  newsletter: [],
  selectedMemberId: null,
  editingEventId: null,
  currentView: "dashboard",
};

const els = {
  pageTitle: document.querySelector("#pageTitle"),
  refreshButton: document.querySelector("#refreshButton"),
  navLinks: document.querySelectorAll(".nav-link"),
  views: {
    dashboard: document.querySelector("#dashboardView"),
    members: document.querySelector("#membersView"),
    calendar: document.querySelector("#calendarView"),
    newsletter: document.querySelector("#newsletterView"),
  },
  membersTotal: document.querySelector("#membersTotal"),
  membersActive: document.querySelector("#membersActive"),
  membersPassive: document.querySelector("#membersPassive"),
  membersLeft: document.querySelector("#membersLeft"),
  latestNewsletterTitle: document.querySelector("#latestNewsletterTitle"),
  sectionSummary: document.querySelector("#sectionSummary"),
  upcomingEvents: document.querySelector("#upcomingEvents"),
  dashboardNewsCount: document.querySelector("#dashboardNewsCount"),
  latestNews: document.querySelector("#latestNews"),
  memberSearch: document.querySelector("#memberSearch"),
  sectionFilter: document.querySelector("#sectionFilter"),
  statusFilter: document.querySelector("#statusFilter"),
  memberRows: document.querySelector("#memberRows"),
  memberCount: document.querySelector("#memberCount"),
  memberDetail: document.querySelector("#memberDetail"),
  eventSectionFilter: document.querySelector("#eventSectionFilter"),
  eventSectionInput: document.querySelector("#eventSectionInput"),
  eventList: document.querySelector("#eventList"),
  eventCount: document.querySelector("#eventCount"),
  eventForm: document.querySelector("#eventForm"),
  eventFormTitle: document.querySelector("#eventFormTitle"),
  eventCancelButton: document.querySelector("#eventCancelButton"),
  newsletterCount: document.querySelector("#newsletterCount"),
  newsletterList: document.querySelector("#newsletterList"),
  newsletterForm: document.querySelector("#newsletterForm"),
  toast: document.querySelector("#toast"),
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "API Fehler");
  }
  return data;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  window.setTimeout(() => els.toast.classList.remove("show"), 2400);
}

function statusLabel(status) {
  return { active: "Aktiv", passive: "Passiv", left: "Ausgetreten" }[status] || status;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
  }).format(new Date(value));
}

function toDateTimeLocal(value) {
  return value ? String(value).slice(0, 16) : "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function sectionOptions(includeAll = true) {
  const all = includeAll ? '<option value="">Alle</option>' : "";
  return all + state.sections.map((section) => (
    `<option value="${section.slug}">${section.name}</option>`
  )).join("");
}

function newsletterTargetOptions() {
  return '<option value="all">Alle Mitglieder</option>' + state.sections.map((section) => (
    `<option value="section:${section.slug}">${section.name}</option>`
  )).join("");
}

function newsletterTargetMeta(selectedTarget) {
  if (selectedTarget === "all") {
    return {
      label: "Alle Mitglieder",
      background: "#fed7aa",
      color: "#7c2d12",
    };
  }
  const [, sectionSlug = ""] = selectedTarget.split(":");
  const section = state.sections.find((item) => item.slug === sectionSlug);
  return {
    label: section ? section.name : "Sparte",
    background: section ? section.color : "#e5e7eb",
    color: "#ffffff",
  };
}

function badge(section) {
  return `<span class="badge" style="background:${section.color}">${section.name}</span>`;
}

function trashButton(attributes) {
  return `
    <button class="trash-action" type="button" ${attributes} aria-label="Loeschen" title="Loeschen">
      <span class="trash-icon" aria-hidden="true">
        <span class="trash-lid"></span>
        <span class="trash-can"></span>
      </span>
    </button>
  `;
}

function renderNewsCard(news, withActions = false) {
  const title = escapeHtml(news.title);
  const category = escapeHtml(news.category);
  const body = escapeHtml(news.body);
  const author = escapeHtml(news.author);
  const actions = withActions ? `
    <label class="newsletter-target">
      <span>Versandziel</span>
      <select data-news-target="${news.id}">
        ${newsletterTargetOptions()}
      </select>
    </label>
    <div class="news-actions">
      <button class="send-action" type="button" data-news-action="send" data-news-id="${news.id}" data-news-title="${title}" style="--send-bg:#fed7aa;--send-color:#7c2d12;">Rundmail senden</button>
      ${trashButton(`data-news-action="delete" data-news-id="${news.id}"`)}
    </div>
  ` : "";
  return `
    <article class="news-card">
      <div class="news-meta">
        <span class="news-category">${category}</span>
        <span>${formatDate(news.published_at)}</span>
      </div>
      <h3>${title}</h3>
      <p>${body}</p>
      <span class="muted">${author}</span>
      ${actions}
    </article>
  `;
}

async function loadBase() {
  state.sections = await api("/api/sections");
  els.sectionFilter.innerHTML = sectionOptions(true);
  els.eventSectionFilter.innerHTML = sectionOptions(true);
  els.eventSectionInput.innerHTML = sectionOptions(false);
}

async function loadDashboard() {
  const summary = await api("/api/summary");
  els.membersTotal.textContent = summary.members_total;
  els.membersActive.textContent = summary.status_counts.active || 0;
  els.membersPassive.textContent = summary.status_counts.passive || 0;
  els.membersLeft.textContent = summary.status_counts.left || 0;
  els.latestNewsletterTitle.textContent = summary.latest_newsletter_title || "Noch kein Newsletter";
  els.sectionSummary.innerHTML = summary.sections.map((section) => `
    <article class="section-card">
      <div class="section-name">
        <span class="color-dot" style="background:${section.color}"></span>
        <span>${section.name}</span>
      </div>
      <strong>${section.member_count}</strong>
    </article>
  `).join("");
  els.upcomingEvents.innerHTML = summary.upcoming_events.map((event) => renderEventCard(event)).join("");
  els.dashboardNewsCount.textContent = `${summary.latest_news.length} Eintraege`;
  els.latestNews.innerHTML = summary.latest_news.map((news) => renderNewsCard(news)).join("");
}

async function loadMembers() {
  const params = new URLSearchParams();
  if (els.memberSearch.value.trim()) params.set("search", els.memberSearch.value.trim());
  if (els.sectionFilter.value) params.set("section", els.sectionFilter.value);
  if (els.statusFilter.value) params.set("status", els.statusFilter.value);
  state.members = await api(`/api/members?${params.toString()}`);
  els.memberCount.textContent = `${state.members.length} Eintraege`;
  els.memberRows.innerHTML = state.members.map((member) => `
    <tr class="member-row" data-member-id="${member.id}">
      <td>
        <div class="person">
          <strong>${member.last_name}, ${member.first_name}</strong>
          <span class="muted">${member.member_number} · seit ${member.joined_at}</span>
        </div>
      </td>
      <td><span class="status status-${member.status}">${statusLabel(member.status)}</span></td>
      <td><div class="badge-row">${member.sections.map(badge).join("")}</div></td>
      <td>
        <div class="person">
          <span>${member.email}</span>
          <span class="muted">${member.phone}</span>
        </div>
      </td>
    </tr>
  `).join("");
}

async function selectMember(memberId) {
  state.selectedMemberId = memberId;
  const member = await api(`/api/members/${memberId}`);
  els.memberDetail.innerHTML = `
    <div class="detail-title">
      <div>
        <p class="eyebrow">${member.member_number}</p>
        <h2>${member.first_name} ${member.last_name}</h2>
      </div>
      <span class="status status-${member.status}">${statusLabel(member.status)}</span>
    </div>
    <div class="badge-row" style="margin:14px 0 18px">${member.sections.map(badge).join("")}</div>
    <form id="memberForm" class="form-grid">
      <label><span>Vorname</span><input name="first_name" value="${member.first_name}"></label>
      <label><span>Nachname</span><input name="last_name" value="${member.last_name}"></label>
      <label><span>Status</span>
        <select name="status">
          <option value="active" ${member.status === "active" ? "selected" : ""}>Aktiv</option>
          <option value="passive" ${member.status === "passive" ? "selected" : ""}>Passiv</option>
          <option value="left" ${member.status === "left" ? "selected" : ""}>Ausgetreten</option>
        </select>
      </label>
      <label><span>E-Mail</span><input name="email" value="${member.email}"></label>
      <label><span>Telefon</span><input name="phone" value="${member.phone}"></label>
      <label><span>Strasse</span><input name="street" value="${member.street}"></label>
      <label><span>PLZ</span><input name="postal_code" value="${member.postal_code}"></label>
      <label><span>Ort</span><input name="city" value="${member.city}"></label>
      <label><span>Notiz</span><textarea name="notes" rows="3">${member.notes}</textarea></label>
      <button class="primary-action full" type="submit">Aenderungen speichern</button>
    </form>
  `;
  document.querySelector("#memberForm").addEventListener("submit", saveMember);
}

async function saveMember(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const payload = Object.fromEntries(formData.entries());
  await api(`/api/members/${state.selectedMemberId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  showToast("Mitglied gespeichert");
  await loadMembers();
  await selectMember(state.selectedMemberId);
  await loadDashboard();
}

function renderEventCard(event, withActions = false) {
  const title = escapeHtml(event.title);
  const location = escapeHtml(event.location);
  const description = escapeHtml(event.description || "");
  const sectionName = escapeHtml(event.section_name || "");
  const section = event.section_name ? `<span class="badge" style="background:${event.section_color}">${sectionName}</span>` : "";
  const actions = withActions ? `
    <div class="news-actions">
      <button class="secondary-action" type="button" data-event-action="edit" data-event-id="${event.id}">Bearbeiten</button>
      ${trashButton(`data-event-action="delete" data-event-id="${event.id}"`)}
    </div>
  ` : "";
  return `
    <article class="event-card">
      <div class="panel-head" style="margin:0">
        <strong>${title}</strong>
        ${section}
      </div>
      <div class="event-meta">
        <span>${formatDateTime(event.starts_at)}</span>
        <span>${location}</span>
      </div>
      ${description ? `<span class="muted">${description}</span>` : ""}
      ${actions}
    </article>
  `;
}

async function loadEvents() {
  const params = new URLSearchParams();
  if (els.eventSectionFilter.value) params.set("section", els.eventSectionFilter.value);
  state.events = await api(`/api/events?${params.toString()}`);
  els.eventCount.textContent = `${state.events.length} Termine`;
  els.eventList.innerHTML = state.events.map((event) => renderEventCard(event, true)).join("");
}

async function loadNewsletter() {
  state.newsletter = await api("/api/newsletter");
  els.newsletterCount.textContent = `${state.newsletter.length} News`;
  els.newsletterList.innerHTML = state.newsletter.map((news) => renderNewsCard(news, true)).join("");
  updateAllNewsletterSendButtons();
}

async function createNewsletter(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const payload = Object.fromEntries(formData.entries());
  await api("/api/newsletter", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  event.currentTarget.reset();
  showToast("Newsletter gespeichert");
  await loadNewsletter();
  await loadDashboard();
}

async function deleteNewsletter(newsletterId) {
  const newsletter = state.newsletter.find((item) => item.id === newsletterId);
  const newsletterTitle = newsletter ? newsletter.title : "Newsletter";
  if (!window.confirm(`Newsletter "${newsletterTitle}" wirklich loeschen?`)) {
    return;
  }
  await api(`/api/newsletter/${newsletterId}`, { method: "DELETE" });
  showToast("Newsletter geloescht");
  await loadNewsletter();
  await loadDashboard();
}

async function sendNewsletter(newsletterId) {
  const targetSelect = document.querySelector(`[data-news-target="${newsletterId}"]`);
  const selectedTarget = targetSelect ? targetSelect.value : "all";
  const targetMeta = newsletterTargetMeta(selectedTarget);
  const sendButton = document.querySelector(`[data-news-action="send"][data-news-id="${newsletterId}"]`);
  const newsletterTitle = sendButton ? sendButton.dataset.newsTitle : "Newsletter";
  if (!window.confirm(`Rundmail "${newsletterTitle}" wirklich an ${targetMeta.label} senden?`)) {
    return;
  }
  const [target, sectionSlug = ""] = selectedTarget.split(":");
  const result = await api(`/api/newsletter/${newsletterId}/send`, {
    method: "POST",
    body: JSON.stringify({
      target,
      section_slug: sectionSlug,
    }),
  });
  showToast(`Rundmail an ${result.recipient_count} Mitglieder (${result.target_label}) markiert`);
}

function updateNewsletterSendButton(newsletterId) {
  const targetSelect = document.querySelector(`[data-news-target="${newsletterId}"]`);
  const sendButton = document.querySelector(`[data-news-action="send"][data-news-id="${newsletterId}"]`);
  if (!targetSelect || !sendButton) return;
  const targetMeta = newsletterTargetMeta(targetSelect.value);
  sendButton.style.setProperty("--send-bg", targetMeta.background);
  sendButton.style.setProperty("--send-color", targetMeta.color);
}

function updateAllNewsletterSendButtons() {
  document.querySelectorAll("[data-news-target]").forEach((targetSelect) => {
    updateNewsletterSendButton(targetSelect.dataset.newsTarget);
  });
}

async function createEvent(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const payload = Object.fromEntries(formData.entries());
  const wasEditing = Boolean(state.editingEventId);
  const path = state.editingEventId ? `/api/events/${state.editingEventId}` : "/api/events";
  const method = state.editingEventId ? "PATCH" : "POST";
  await api(path, {
    method,
    body: JSON.stringify(payload),
  });
  resetEventForm();
  showToast(wasEditing ? "Termin geaendert" : "Termin angelegt");
  await loadEvents();
  await loadDashboard();
  if (state.currentView === "newsletter") await loadNewsletter();
}

function editEvent(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  if (!event) return;
  state.editingEventId = eventId;
  els.eventFormTitle.textContent = "Termin bearbeiten";
  els.eventCancelButton.classList.remove("hidden");
  els.eventForm.elements.title.value = event.title;
  els.eventForm.elements.section_slug.value = event.section_slug || "";
  els.eventForm.elements.starts_at.value = toDateTimeLocal(event.starts_at);
  els.eventForm.elements.ends_at.value = toDateTimeLocal(event.ends_at);
  els.eventForm.elements.location.value = event.location;
  els.eventForm.elements.description.value = event.description || "";
}

function resetEventForm() {
  state.editingEventId = null;
  els.eventForm.reset();
  els.eventFormTitle.textContent = "Termin anlegen";
  els.eventCancelButton.classList.add("hidden");
}

async function deleteEvent(eventId) {
  const event = state.events.find((item) => item.id === eventId);
  const eventTitle = event ? event.title : "Termin";
  if (!window.confirm(`Termin "${eventTitle}" wirklich loeschen? Es wird automatisch ein News-Eintrag erzeugt.`)) {
    return;
  }
  await api(`/api/events/${eventId}`, { method: "DELETE" });
  showToast("Termin geloescht");
  if (state.editingEventId === eventId) resetEventForm();
  await loadEvents();
  await loadDashboard();
  if (state.currentView === "newsletter") await loadNewsletter();
}

function switchView(view) {
  state.currentView = view;
  const titles = { dashboard: "Dashboard", members: "Mitglieder", calendar: "Kalender", newsletter: "Newsletter" };
  els.pageTitle.textContent = titles[view];
  Object.entries(els.views).forEach(([key, element]) => {
    element.classList.toggle("active-view", key === view);
  });
  els.navLinks.forEach((link) => link.classList.toggle("active", link.dataset.view === view));
  if (view === "members") loadMembers().catch((error) => showToast(error.message));
  if (view === "calendar") loadEvents().catch((error) => showToast(error.message));
  if (view === "newsletter") loadNewsletter().catch((error) => showToast(error.message));
}

async function refreshAll() {
  await loadBase();
  await loadDashboard();
  if (state.currentView === "members") await loadMembers();
  if (state.currentView === "calendar") await loadEvents();
  if (state.currentView === "newsletter") await loadNewsletter();
}

function bindEvents() {
  els.navLinks.forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      switchView(link.dataset.view);
    });
  });
  els.refreshButton.addEventListener("click", () => refreshAll().then(() => showToast("Aktualisiert")));
  [els.memberSearch, els.sectionFilter, els.statusFilter].forEach((input) => {
    input.addEventListener("input", () => loadMembers().catch((error) => showToast(error.message)));
  });
  els.memberRows.addEventListener("click", (event) => {
    const row = event.target.closest("[data-member-id]");
    if (row) selectMember(row.dataset.memberId).catch((error) => showToast(error.message));
  });
  els.eventSectionFilter.addEventListener("change", () => loadEvents().catch((error) => showToast(error.message)));
  els.eventForm.addEventListener("submit", createEvent);
  els.eventCancelButton.addEventListener("click", resetEventForm);
  els.eventList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-event-action]");
    if (!button) return;
    if (button.dataset.eventAction === "edit") {
      editEvent(button.dataset.eventId);
    }
    if (button.dataset.eventAction === "delete") {
      deleteEvent(button.dataset.eventId).catch((error) => showToast(error.message));
    }
  });
  els.newsletterForm.addEventListener("submit", createNewsletter);
  els.newsletterList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-news-action]");
    if (!button) return;
    if (button.dataset.newsAction === "delete") {
      deleteNewsletter(button.dataset.newsId).catch((error) => showToast(error.message));
    }
    if (button.dataset.newsAction === "send") {
      sendNewsletter(button.dataset.newsId).catch((error) => showToast(error.message));
    }
  });
  els.newsletterList.addEventListener("change", (event) => {
    const targetSelect = event.target.closest("[data-news-target]");
    if (targetSelect) updateNewsletterSendButton(targetSelect.dataset.newsTarget);
  });
}

bindEvents();
refreshAll().catch((error) => showToast(error.message));
