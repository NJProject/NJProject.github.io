
import { db } from "../firebase-config.js";

import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

import {
  ACTIVITIES,
  CITIES
} from "../data/activities.js";

const TRIP_START = "2027-02-18";
const TRIP_END = "2027-03-10";

const root = document.getElementById("travelAgendaRoot");

if (root) {
  let confirmedActivities = [];
  let selectedDate = TRIP_START;
  let selectedCity = "Toutes";

  const dates = makeDates();
  const cityOptions = CITIES.filter(city => city !== "Toutes");

  function makeDates() {
    const dates = [];
    const current = new Date(2027, 1, 18);
    const end = new Date(2027, 2, 10);

    while (current <= end) {
      dates.push(
        `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}-${String(current.getDate()).padStart(2, "0")}`
      );

      current.setDate(current.getDate() + 1);
    }

    return dates;
  }

  function escapeHTML(value = "") {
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

  function getDuration(activity) {
    return activity.durationHours * 60 + activity.durationMinutes;
  }

  function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;

    if (!hours && !remaining) return "Non renseignée";

    return [
      hours ? `${hours} h` : "",
      remaining ? `${remaining} min` : ""
    ].filter(Boolean).join(" ");
  }

  function getEndTime(activity) {
    if (!activity.time) return "";

    const duration = getDuration(activity);
    if (!duration) return "";

    const [hours, minutes] = activity.time.split(":").map(Number);

    if (
      !Number.isInteger(hours) ||
      !Number.isInteger(minutes) ||
      hours < 0 || hours > 23 ||
      minutes < 0 || minutes > 59
    ) return "";

    const total = hours * 60 + minutes + duration;
    const endHours = Math.floor((total % 1440) / 60);
    const endMinutes = total % 60;
    const nextDay = Math.floor(total / 1440);

    const time =
      `${String(endHours).padStart(2, "0")}:` +
      `${String(endMinutes).padStart(2, "0")}`;

    return nextDay
      ? `${time} (+${nextDay} j)`
      : time;
  }

  function getDayActivities() {
    return confirmedActivities
      .filter(activity =>
        activity.date === selectedDate &&
        (selectedCity === "Toutes" || activity.city === selectedCity)
      )
      .sort((a, b) =>
        (a.time || "99:99").localeCompare(b.time || "99:99")
      );
  }

  function getDayStats(activities) {
    const duration = activities.reduce(
      (total, activity) => total + getDuration(activity),
      0
    );

    const participants = new Set(
      activities.flatMap(activity => activity.participants)
    );

    return {
      count: activities.length,
      duration,
      participants: participants.size
    };
  }

  function renderDateStrip() {
    return dates.map(date => {
      const count = confirmedActivities.filter(
        activity => activity.date === date
      ).length;

      return `
        <button
          type="button"
          class="ta-date ${date === selectedDate ? "active" : ""}"
          data-date="${date}"
          aria-pressed="${date === selectedDate}"
          aria-label="${formatDate(date, {
            weekday: "long",
            day: "numeric",
            month: "long"
          })}, ${count} réservation(s)"
        >
          <span>${formatDate(date, { weekday: "short" })}</span>
          <strong>${formatDate(date, { day: "numeric" })}</strong>
          <small>${date.slice(5, 7) === "02" ? "FÉV." : "MARS"}</small>
          ${count ? `<i>${count}</i>` : ""}
        </button>
      `;
    }).join("");
  }

  function renderEvent(activity) {
    const endTime = getEndTime(activity);
    const duration = getDuration(activity);

    return `
      <article class="ta-event">
        <div class="ta-time">
          <strong>${activity.time
            ? escapeHTML(activity.time)
            : "— —"}</strong>
          <span>Début</span>
          ${endTime ? `
            <span class="ta-end-time">
              Fin ${escapeHTML(endTime)}
            </span>
          ` : ""}
        </div>

        <div class="ta-event-card">
          <div class="ta-event-topline">
            <span class="ta-event-city">
              ${escapeHTML(activity.city)}
            </span>
            <span class="ta-event-confirmed">
              <span aria-hidden="true">✓</span> Confirmée
            </span>
          </div>

          <h4>${escapeHTML(activity.name)}</h4>

          <div class="ta-event-details">
            <span>
              <span aria-hidden="true">◷</span>
              ${escapeHTML(formatDuration(duration))}
            </span>
            <span>
              <span aria-hidden="true">♙</span>
              ${activity.participants.length}/6 participants
            </span>
          </div>

          <div class="ta-participant-list">
            ${activity.participants.length
              ? escapeHTML(activity.participants.join(" · "))
              : "Aucun participant renseigné"}
          </div>
        </div>
      </article>
    `;
  }

  function render() {
    const activities = getDayActivities();
    const stats = getDayStats(activities);
    const selectedIndex = dates.indexOf(selectedDate);

    root.innerHTML = `
      <header class="ta-heading">
        <div>
          <p class="ta-eyebrow">六人の旅 · JAPON 2027</p>
          <h2>Agenda du voyage</h2>
          <p>18 février — 10 mars 2027</p>
        </div>

        <div class="ta-confirmed-count">
          <strong>${confirmedActivities.length}</strong>
          <span>réservations confirmées</span>
        </div>
      </header>

      <div class="ta-date-heading">
        <span>FÉVRIER — MARS 2027</span>
        <span>${dates.length} jours de voyage</span>
      </div>

      <nav class="ta-date-strip" aria-label="Dates du voyage">
        ${renderDateStrip()}
      </nav>

      <div class="ta-day-nav">
        <button
          type="button"
          data-action="previous"
          ${selectedIndex === 0 ? "disabled" : ""}
          aria-label="Jour précédent"
        >←</button>

        <div>
          <h3>${formatDate(selectedDate, {
            weekday: "long",
            day: "numeric",
            month: "long"
          })}</h3>
          <button type="button" class="ta-back-today"
            data-action="start">
            Première journée du voyage
          </button>
        </div>

        <button
          type="button"
          data-action="next"
          ${selectedIndex === dates.length - 1 ? "disabled" : ""}
          aria-label="Jour suivant"
        >→</button>
      </div>

      <div class="ta-city-filter">
        <label for="ta-city-select">Filtrer par ville</label>
        <select id="ta-city-select" data-city-filter>
          <option value="Toutes">Toutes les villes</option>
          ${cityOptions.map(city => `
            <option value="${escapeHTML(city)}"
              ${selectedCity === city ? "selected" : ""}>
              ${escapeHTML(city)}
            </option>
          `).join("")}
        </select>
      </div>

      <section class="ta-summary" aria-label="Résumé de la journée">
        <article class="ta-stat">
          <span>Réservations</span>
          <strong>${stats.count}</strong>
          <small>confirmées</small>
        </article>

        <article class="ta-stat">
          <span>Temps réservé</span>
          <strong>${stats.duration
            ? escapeHTML(formatDuration(stats.duration))
            : "—"}</strong>
          <small>durée cumulée</small>
        </article>

        <article class="ta-stat">
          <span>Participants</span>
          <strong>${stats.participants}/6</strong>
          <small>personnes différentes</small>
        </article>
      </section>

      <section class="ta-timeline">
        <div class="ta-section-heading">
          <div>
            <h3>Programme de la journée</h3>
            <p>Ordre chronologique des réservations</p>
          </div>
          <span>${stats.count} activité(s)</span>
        </div>

        ${activities.length
          ? `<div class="ta-events">
              ${activities.map(renderEvent).join("")}
            </div>`
          : `
            <div class="ta-empty">
              <span class="ta-empty-icon" aria-hidden="true">日</span>
              <h4>Journée libre</h4>
              <p>
                Aucune réservation confirmée pour cette date.
                Vous pourrez organiser le reste de la journée sur place.
              </p>
              ${selectedCity !== "Toutes"
                ? `<button type="button" data-action="all-cities">
                    Afficher toutes les villes
                  </button>`
                : ""}
            </div>
          `
        }
      </section>

      <footer class="ta-source-note">
        Synchronisation automatique avec
        <a href="/japon-activites.html">les activités à réserver</a>.
        Les réservations sont actualisées en temps réel.
      </footer>
    `;
  }

  root.addEventListener("click", event => {
    const dateButton = event.target.closest("[data-date]");

    if (dateButton) {
      selectedDate = dateButton.dataset.date;
      render();
      return;
    }

    const action = event.target.closest("[data-action]")?.dataset.action;

    if (!action) return;

    const index = dates.indexOf(selectedDate);

    if (action === "previous" && index > 0) {
      selectedDate = dates[index - 1];
    }

    if (action === "next" && index < dates.length - 1) {
      selectedDate = dates[index + 1];
    }

    if (action === "start") {
      selectedDate = TRIP_START;
    }

    if (action === "all-cities") {
      selectedCity = "Toutes";
    }

    render();
  });

  root.addEventListener("change", event => {
    if (event.target.matches("[data-city-filter]")) {
      selectedCity = event.target.value;
      render();
    }
  });

  onSnapshot(
    collection(db, "activityParticipants"),
    snapshot => {
      confirmedActivities = [];

      snapshot.forEach(document => {
        const data = document.data();
        const activity = ACTIVITIES.find(
          item => item.id === document.id
        );

        if (
          !activity ||
          data.reserved !== true ||
          typeof data.date !== "string" ||
          data.date < TRIP_START ||
          data.date > TRIP_END
        ) return;

        confirmedActivities.push({
          id: document.id,
          name: activity.name,
          city: activity.city,
          date: data.date,
          time: typeof data.time === "string" ? data.time : "",
          durationHours: Number(data.durationHours) || 0,
          durationMinutes: Number(data.durationMinutes) || 0,
          participants: Array.isArray(data.participants)
            ? data.participants
            : []
        });
      });

      render();
    },
    error => {
      console.error("Erreur de synchronisation de l'agenda :", error);

      root.innerHTML = `
        <div class="ta-error">
          Impossible de charger les réservations.
          Vérifie la connexion Firebase.
        </div>
      `;
    }
  );

  render();
}