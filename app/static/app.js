const state = {
  sections: [],
  members: [],
  events: [],
  selectedMemberId: null,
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
  },
  membersTotal: document.querySelector("#membersTotal"),
  membersActive: document.querySelector("#membersActive"),
  membersPassive: document.querySelector("#membersPassive"),
  membersLeft: document.querySelector("#membersLeft"),
  sectionSummary: document.querySelector("#sectionSummary"),
  upcomingEvents: document.querySelector("#upcomingEvents"),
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

function sectionOptions(includeAll = true) {
  const all = includeAll ? '<option value="">Alle</option>' : "";
  return all + state.sections.map((section) => (
    `<option value="${section.slug}">${section.name}</option>`
  )).join("");
}

function badge(section) {
  return `<span class="badge" style="background:${section.color}">${section.name}</span>`;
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
  els.sectionSummary.innerHTML = summary.sections.map((section) => `
    <article class="section-card">
      <div class="section-name">
        <span class="color-dot" style="background:${section.color}"></span>
        <span>${section.name}</span>
      </div>
      <strong>${section.member_count}</strong>
    </article>
  `).join("");
  els.upcomingEvents.innerHTML = summary.upcoming_events.map(renderEventCard).join("");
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

function renderEventCard(event) {
  const section = event.section_name ? `<span class="badge" style="background:${event.section_color}">${event.section_name}</span>` : "";
  return `
    <article class="event-card">
      <div class="panel-head" style="margin:0">
        <strong>${event.title}</strong>
        ${section}
      </div>
      <div class="event-meta">
        <span>${formatDateTime(event.starts_at)}</span>
        <span>${event.location}</span>
      </div>
      ${event.description ? `<span class="muted">${event.description}</span>` : ""}
    </article>
  `;
}

async function loadEvents() {
  const params = new URLSearchParams();
  if (els.eventSectionFilter.value) params.set("section", els.eventSectionFilter.value);
  state.events = await api(`/api/events?${params.toString()}`);
  els.eventCount.textContent = `${state.events.length} Termine`;
  els.eventList.innerHTML = state.events.map(renderEventCard).join("");
}

async function createEvent(event) {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const payload = Object.fromEntries(formData.entries());
  await api("/api/events", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  event.currentTarget.reset();
  showToast("Termin angelegt");
  await loadEvents();
  await loadDashboard();
}

function switchView(view) {
  state.currentView = view;
  const titles = { dashboard: "Dashboard", members: "Mitglieder", calendar: "Kalender" };
  els.pageTitle.textContent = titles[view];
  Object.entries(els.views).forEach(([key, element]) => {
    element.classList.toggle("active-view", key === view);
  });
  els.navLinks.forEach((link) => link.classList.toggle("active", link.dataset.view === view));
  if (view === "members") loadMembers().catch((error) => showToast(error.message));
  if (view === "calendar") loadEvents().catch((error) => showToast(error.message));
}

async function refreshAll() {
  await loadBase();
  await loadDashboard();
  if (state.currentView === "members") await loadMembers();
  if (state.currentView === "calendar") await loadEvents();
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
}

bindEvents();
refreshAll().catch((error) => showToast(error.message));
