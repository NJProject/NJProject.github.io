
import { db } from "../firebase-config.js";

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

const TRIP_START = "2027-02-18";
const TRIP_END = "2027-03-10";

const PARTICIPANTS = [
  "Nicolas", "Julianne", "Théo",
  "Maxence", "Raphaël", "Elian"
];

const CITIES = [
  "Osaka", "Nara", "Kyoto", "Kanazawa",
  "Tokyo", "Fuji", "Excursion"
];

const TYPES = [
  ["activity", "Activité"],
  ["meal", "Repas"],
  ["transport", "Transport"],
  ["free", "Temps libre"],
  ["other", "Autre"]
];

const root = document.getElementById("travelAgendaRoot");

if (root) {
  let events = [];
  let selectedDate = TRIP_START;
  let editingId = null;

  const dates = makeDates();

  function makeDates() {
    const result = [];
    const current = new Date(`${TRIP_START}T12:00:00`);
    const end = new Date(`${TRIP_END}T12:00:00`);

    while (current <= end) {
      result.push(current.toISOString().slice(0, 10));
      current.setDate(current.getDate() + 1);
    }

    return result;
  }

  function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatDate(date, options = {}) {
    return new Date(`${date}T12:00:00`).toLocaleDateString(
      "fr-FR",
      options
    );
  }

  function getDayEvents() {
    return events
      .filter(event => event.date === selectedDate)
      .sort((a, b) =>
        (a.startTime || "").localeCompare(b.startTime || "")
      );
  }

  function emptyForm() {
    return {
      title: "",
      type: "activity",
      date: selectedDate,
      startTime: "09:00",
      endTime: "10:00",
      city: "Osaka",
      participants: [...PARTICIPANTS],
      notes: ""
    };
  }

  function render() {
    const dayEvents = getDayEvents();
    const selectedIndex = dates.indexOf(selectedDate);

    root.innerHTML = `
      <div class="ta-heading">
        <div>
          <p class="ta-eyebrow">JAPON · 2027</p>
          <h2>Agenda du voyage</h2>
          <p>Du 18 février au 10 mars 2027 · Programme partagé</p>
        </div>
        <button type="button" class="ta-primary" data-action="new">
          + Ajouter
        </button>
      </div>

      <div class="ta-date-strip">
        ${dates.map((date, index) => {
          const count = events.filter(e => e.date === date).length;

          return `
            <button type="button"
              class="ta-date ${date === selectedDate ? "active" : ""}"
              data-date="${date}">
              <span>${formatDate(date, { weekday: "short" })}</span>
              <strong>${formatDate(date, { day: "numeric" })}</strong>
              <small>${date.slice(5, 7) === "02" ? "FÉV." : "MARS"}</small>
              ${count ? `<i>${count}</i>` : ""}
            </button>
          `;
        }).join("")}
      </div>

      <div class="ta-day-nav">
        <button type="button" data-action="previous"
          ${selectedIndex === 0 ? "disabled" : ""}>
          ← Précédent
        </button>

        <h3>${formatDate(selectedDate, {
          weekday: "long", day: "numeric", month: "long", year: "numeric"
        })}</h3>

        <button type="button" data-action="next"
          ${selectedIndex === dates.length - 1 ? "disabled" : ""}>
          Suivant →
        </button>
      </div>

      <div class="ta-layout">
        <section class="ta-timeline">
          <div class="ta-list-heading">
            <strong>Déroulement de la journée</strong>
            <span>${dayEvents.length} élément(s)</span>
          </div>

          ${dayEvents.length ? `
            <div class="ta-events">
              ${dayEvents.map(event => {
                const label = TYPES.find(t => t[0] === event.type)?.[1] || "Autre";

                return `
                  <article class="ta-event type-${escapeHtml(event.type)}">
                    <div class="ta-time">
                      <strong>${escapeHtml(event.startTime)}</strong>
                      <span>${escapeHtml(event.endTime)}</span>
                    </div>

                    <button type="button" class="ta-event-card"
                      data-edit="${event.id}">
                      <span class="ta-event-meta">
                        ${label} · ${escapeHtml(event.city)}
                      </span>
                      <strong>${escapeHtml(event.title)}</strong>
                      ${event.notes ? `<p>${escapeHtml(event.notes)}</p>` : ""}
                      <small>
                        ${event.participants?.length || 0}/6 participants
                        · Modifier →
                      </small>
                    </button>
                  </article>
                `;
              }).join("")}
            </div>
          ` : `
            <div class="ta-empty">
              <strong>Aucun événement prévu</strong>
              <p>Cette journée est encore libre.</p>
              <button type="button" data-action="new">
                Ajouter un événement
              </button>
            </div>
          `}
        </section>

        <aside class="ta-editor">
          <div class="ta-editor-heading">
            <div>
              <span class="ta-eyebrow">
                ${editingId ? "MODIFICATION" : "NOUVEL ÉVÉNEMENT"}
              </span>
              <h3>${editingId ? "Modifier" : "Ajouter au planning"}</h3>
            </div>
          </div>

          <form id="ta-form">
            <label>
              Nom de l'événement
              <input name="title" required maxlength="120"
                placeholder="Ex. Visite du musée">
            </label>

            <label>
              Type
              <select name="type">
                ${TYPES.map(([value, label]) =>
                  `<option value="${value}">${label}</option>`
                ).join("")}
              </select>
            </label>

            <label>
              Date
              <input name="date" type="date"
                min="${TRIP_START}" max="${TRIP_END}" required>
            </label>

            <div class="ta-time-fields">
              <label>
                Début
                <input name="startTime" type="time" value="09:00">
              </label>
              <label>
                Fin
                <input name="endTime" type="time" value="10:00">
              </label>
            </div>

            <label>
              Ville
              <select name="city">
                ${CITIES.map(city =>
                  `<option value="${city}">${city}</option>`
                ).join("")}
              </select>
            </label>

            <fieldset class="ta-participants">
              <legend>Participants</legend>
              <div>
                ${PARTICIPANTS.map(name => `
                  <label>
                    <input type="checkbox" name="participants"
                      value="${name}" checked>
                    ${name}
                  </label>
                `).join("")}
              </div>
            </fieldset>

            <label>
              Notes et détails
              <textarea name="notes" rows="4"
                placeholder="Adresse, prix, réservation, informations utiles..."></textarea>
            </label>

            <p class="ta-error" id="ta-error" role="alert"></p>

            <button class="ta-primary ta-save" type="submit">
              ${editingId ? "Enregistrer les modifications" : "Ajouter à l'agenda"}
            </button>

            ${editingId ? `
              <button class="ta-delete" type="button" data-action="delete">
                Supprimer cet événement
              </button>
            ` : ""}
          </form>
        </aside>
      </div>
    `;
    
    fillForm();
  }

  function fillForm(event = null) {
    const form = root.querySelector("#ta-form");
    if (!form) return;

    const data = event || emptyForm();

    for (const field of [
      "title", "type", "date", "startTime",
      "endTime", "city", "notes"
    ]) {
      if (form.elements[field]) {
        form.elements[field].value = data[field] || "";
      }
    }

    const selected = data.participants || [];

    form.querySelectorAll('[name="participants"]').forEach(input => {
      input.checked = selected.includes(input.value);
    });
  }

  function showError(message) {
    const element = root.querySelector("#ta-error");
    if (element) element.textContent = message;
  }

  function newEvent() {
    editingId = null;
    render();
  }

  function editEvent(id) {
    const event = events.find(item => item.id === id);
    if (!event) return;

    editingId = id;
    render();
    fillForm(event);

    root.querySelector(".ta-editor")?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });
  }

  async function saveEvent(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const payload = {
      title: String(data.get("title") || "").trim(),
      type: String(data.get("type") || "activity"),
      date: String(data.get("date") || ""),
      startTime: String(data.get("startTime") || ""),
      endTime: String(data.get("endTime") || ""),
      city: String(data.get("city") || "Osaka"),
      participants: data.getAll("participants"),
      notes: String(data.get("notes") || "").trim(),
      updatedAt: serverTimestamp()
    };

    if (!payload.title) {
      showError("Le nom de l'événement est obligatoire.");
      return;
    }

    if (payload.date < TRIP_START || payload.date > TRIP_END) {
      showError("La date doit être comprise entre le 18 février et le 10 mars 2027.");
      return;
    }

    if (
      payload.startTime &&
      payload.endTime &&
      payload.endTime <= payload.startTime
    ) {
      showError("L'heure de fin doit être après l'heure de début.");
      return;
    }

    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    button.textContent = "Enregistrement…";

    try {
      if (editingId) {
        await updateDoc(doc(db, "travelAgenda", editingId), payload);
      } else {
        await addDoc(collection(db, "travelAgenda"), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }

      selectedDate = payload.date;
      editingId = null;
      render();
    } catch (error) {
      console.error(error);
      showError("Impossible d'enregistrer. Vérifie les règles Firestore.");
      button.disabled = false;
      button.textContent = "Réessayer";
    }
  }

  async function removeEvent() {
    if (!editingId) return;

    if (!confirm("Supprimer définitivement cet événement ?")) return;

    try {
      await deleteDoc(doc(db, "travelAgenda", editingId));
      editingId = null;
      render();
    } catch (error) {
      console.error(error);
      showError("La suppression a échoué.");
    }
  }

  root.addEventListener("click", event => {
    const dateButton = event.target.closest("[data-date]");
    if (dateButton) {
      selectedDate = dateButton.dataset.date;
      editingId = null;
      render();
      return;
    }

    const editButton = event.target.closest("[data-edit]");
    if (editButton) {
      editEvent(editButton.dataset.edit);
      return;
    }

    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;

    const action = actionButton.dataset.action;
    const index = dates.indexOf(selectedDate);

    if (action === "new") newEvent();
    if (action === "delete") removeEvent();

    if (action === "previous" && index > 0) {
      selectedDate = dates[index - 1];
      editingId = null;
      render();
    }

    if (action === "next" && index < dates.length - 1) {
      selectedDate = dates[index + 1];
      editingId = null;
      render();
    }
  });

  root.addEventListener("submit", event => {
    if (event.target.id === "ta-form") saveEvent(event);
  });

  onSnapshot(
    collection(db, "travelAgenda"),
    snapshot => {
      events = snapshot.docs
        .map(item => ({ id: item.id, ...item.data() }))
        .filter(item => item.date >= TRIP_START && item.date <= TRIP_END);

      render();
    },
    error => {
      console.error("Erreur Firestore :", error);
      root.innerHTML = `
        <p class="ta-error">
          Impossible de charger l'agenda partagé.
          Vérifie la connexion Firebase et les règles Firestore.
        </p>
      `;
    }
  );

  render();
}