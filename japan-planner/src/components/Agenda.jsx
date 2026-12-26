
import React, { useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc
} from "firebase/firestore";
import { db } from "../firebase";

const TRIP_START = "2027-02-18";
const TRIP_END = "2027-03-10";

const PARTICIPANTS = [
  "Nicolas",
  "Julianne",
  "Théo",
  "Maxence",
  "Raphaël",
  "Elian"
];

const CITIES = [
  "Osaka",
  "Nara",
  "Kyoto",
  "Kanazawa",
  "Tokyo",
  "Fuji",
  "Excursion"
];

const TYPES = [
  ["activity", "Activité"],
  ["meal", "Repas"],
  ["transport", "Transport"],
  ["free", "Temps libre"],
  ["other", "Autre"]
];

function makeTripDates() {
  const dates = [];
  const current = new Date(`${TRIP_START}T12:00:00`);
  const end = new Date(`${TRIP_END}T12:00:00`);

  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

function formatDay(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function formatShortDay(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString("fr-FR", {
    weekday: "short",
    day: "numeric"
  });
}

function emptyForm(date) {
  return {
    title: "",
    type: "activity",
    date,
    startTime: "09:00",
    endTime: "10:00",
    city: "Osaka",
    participants: [...PARTICIPANTS],
    notes: "",
    activityId: ""
  };
}

function timeToMinutes(time) {
  if (!time || !time.includes(":")) return 0;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export default function Agenda({ activities = [] }) {
  const dates = useMemo(() => makeTripDates(), []);
  const [selectedDate, setSelectedDate] = useState(TRIP_START);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm(TRIP_START));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, "travelAgenda"),
      snapshot => {
        const loaded = snapshot.docs.map(item => ({
          id: item.id,
          ...item.data()
        }));

        setEvents(
          loaded.sort((a, b) => {
            const dateCompare = (a.date || "").localeCompare(b.date || "");
            if (dateCompare !== 0) return dateCompare;
            return (a.startTime || "").localeCompare(b.startTime || "");
          })
        );
        setLoading(false);
        setError("");
      },
      err => {
        console.error("Erreur agenda Firestore :", err);
        setError("Impossible de charger l'agenda. Vérifie les règles Firestore.");
        setLoading(false);
      }
    );

    return unsubscribe;
  }, []);

  const dayEvents = useMemo(
    () => events.filter(event => event.date === selectedDate),
    [events, selectedDate]
  );

  const linkedActivities = useMemo(
    () => activities.filter(activity => activity.title),
    [activities]
  );

  function updateForm(field, value) {
    setForm(current => ({ ...current, [field]: value }));
  }

  function startNewEvent() {
    setEditingId(null);
    setForm(emptyForm(selectedDate));
  }

  function startEditEvent(event) {
    setEditingId(event.id);
    setForm({
      title: event.title || "",
      type: event.type || "activity",
      date: event.date || selectedDate,
      startTime: event.startTime || "09:00",
      endTime: event.endTime || "10:00",
      city: event.city || "Osaka",
      participants: event.participants || [],
      notes: event.notes || "",
      activityId: event.activityId || ""
    });
  }

  function chooseActivity(activityId) {
    const activity = linkedActivities.find(item => item.id === activityId);
    if (!activity) {
      updateForm("activityId", "");
      return;
    }

    updateForm("activityId", activityId);
    setForm(current => ({
      ...current,
      activityId,
      title: activity.title,
      city: CITIES.find(city =>
        city.toLowerCase() === (activity.cityName || activity.city || "").toLowerCase()
      ) || current.city
    }));
  }

  function toggleParticipant(name) {
    setForm(current => ({
      ...current,
      participants: current.participants.includes(name)
        ? current.participants.filter(person => person !== name)
        : [...current.participants, name]
    }));
  }

  async function saveEvent(event) {
    event.preventDefault();

    if (!form.title.trim()) {
      setError("Donne un nom à cet élément de l'agenda.");
      return;
    }

    if (!form.date || form.date < TRIP_START || form.date > TRIP_END) {
      setError("La date doit être comprise entre le 18 février et le 10 mars 2027.");
      return;
    }

    if (
      form.startTime &&
      form.endTime &&
      timeToMinutes(form.endTime) <= timeToMinutes(form.startTime)
    ) {
      setError("L'heure de fin doit être après l'heure de début.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      title: form.title.trim(),
      type: form.type,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      city: form.city,
      participants: form.participants,
      notes: form.notes.trim(),
      activityId: form.activityId || "",
      updatedAt: serverTimestamp()
    };

    try {
      if (editingId) {
        await updateDoc(doc(db, "travelAgenda", editingId), payload);
      } else {
        await addDoc(collection(db, "travelAgenda"), {
          ...payload,
          createdAt: serverTimestamp()
        });
      }

      setSelectedDate(form.date);
      setEditingId(null);
      setForm(emptyForm(form.date));
    } catch (err) {
      console.error("Erreur enregistrement agenda :", err);
      setError("Enregistrement impossible. Vérifie les règles Firestore.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(id) {
    if (!window.confirm("Supprimer cet élément de l'agenda ?")) return;

    try {
      await deleteDoc(doc(db, "travelAgenda", id));
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm(selectedDate));
      }
    } catch (err) {
      console.error("Erreur suppression agenda :", err);
      setError("Suppression impossible. Vérifie les règles Firestore.");
    }
  }

  function changeDay(date) {
    setSelectedDate(date);
    setEditingId(null);
    setForm(emptyForm(date));
  }

  const selectedDayIndex = dates.indexOf(selectedDate);
  const previousDate = dates[selectedDayIndex - 1];
  const nextDate = dates[selectedDayIndex + 1];

  return (
    <section className="agenda">
      <div className="agenda-heading">
        <div>
          <p className="eyebrow">Japon · 18 février — 10 mars 2027</p>
          <h2>Agenda du voyage</h2>
          <p>Le programme partagé du groupe, organisé heure par heure.</p>
        </div>
        <button className="agenda-add-button" onClick={startNewEvent}>
          + Ajouter
        </button>
      </div>

      <div className="agenda-date-strip">
        {dates.map((date, index) => {
          const count = events.filter(event => event.date === date).length;

          return (
            <button
              type="button"
              key={date}
              className={`agenda-date ${date === selectedDate ? "active" : ""}`}
              onClick={() => changeDay(date)}
            >
              <span className="agenda-date-number">{formatShortDay(date)}</span>
              <span className="agenda-date-month">
                {index === 0 ? "FÉV." : date.slice(5, 7) === "02" ? "FÉV." : "MARS"}
              </span>
              {count > 0 && <span className="agenda-date-count">{count}</span>}
            </button>
          );
        })}
      </div>

      <div className="agenda-day-navigation">
        <button
          type="button"
          disabled={!previousDate}
          onClick={() => changeDay(previousDate)}
        >
          ← Jour précédent
        </button>
        <h3>{formatDay(selectedDate)}</h3>
        <button
          type="button"
          disabled={!nextDate}
          onClick={() => changeDay(nextDate)}
        >
          Jour suivant →
        </button>
      </div>

      {error && <div className="error">{error}</div>}
      {loading ? (
        <p className="loading">Chargement de l'agenda partagé…</p>
      ) : (
        <div className="agenda-layout">
          <section className="agenda-timeline">
            <div className="agenda-timeline-heading">
              <strong>Déroulement de la journée</strong>
              <span>{dayEvents.length} élément(s)</span>
            </div>

            {dayEvents.length === 0 ? (
              <div className="agenda-empty">
                <span>＋</span>
                <strong>Aucun élément prévu pour cette journée</strong>
                <p>Ajoute une activité, un repas, un trajet ou un moment libre.</p>
                <button onClick={startNewEvent}>Créer le premier élément</button>
              </div>
            ) : (
              <div className="agenda-events">
                {dayEvents.map(event => {
                  const typeLabel = TYPES.find(type => type[0] === event.type)?.[1] || "Autre";

                  return (
                    <article className={`agenda-event type-${event.type || "other"}`} key={event.id}>
                      <div className="agenda-event-time">
                        <strong>{event.startTime || "—"}</strong>
                        <span>{event.endTime || ""}</span>
                      </div>

                      <button
                        type="button"
                        className="agenda-event-card"
                        onClick={() => startEditEvent(event)}
                      >
                        <div className="agenda-event-topline">
                          <span className="agenda-event-type">{typeLabel}</span>
                          <span>{event.city || ""}</span>
                        </div>
                        <strong>{event.title}</strong>
                        {event.notes && <p>{event.notes}</p>}
                        <small>
                          {event.participants?.length || 0}/6 participants · Modifier →
                        </small>
                      </button>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          <aside className="agenda-editor">
            <div className="agenda-editor-heading">
              <div>
                <span className="eyebrow">{editingId ? "Modification" : "Nouvel élément"}</span>
                <h3>{editingId ? "Modifier le programme" : "Ajouter au programme"}</h3>
              </div>
              {editingId && (
                <button
                  type="button"
                  className="agenda-cancel"
                  onClick={startNewEvent}
                >
                  Nouveau
                </button>
              )}
            </div>

            <form onSubmit={saveEvent}>
              <label>
                Nom
                <input
                  value={form.title}
                  onChange={event => updateForm("title", event.target.value)}
                  placeholder="Ex. Visite du musée..."
                  required
                />
              </label>

              <label>
                Activité du catalogue (facultatif)
                <select
                  value={form.activityId}
                  onChange={event => chooseActivity(event.target.value)}
                >
                  <option value="">Aucune activité liée</option>
                  {linkedActivities.map(activity => (
                    <option key={activity.id} value={activity.id}>
                      {activity.cityName || activity.city} — {activity.title}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Type
                <select
                  value={form.type}
                  onChange={event => updateForm("type", event.target.value)}
                >
                  {TYPES.map(([value, label]) => (
                    <option value={value} key={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label>
                Date
                <input
                  type="date"
                  min={TRIP_START}
                  max={TRIP_END}
                  value={form.date}
                  onChange={event => updateForm("date", event.target.value)}
                  required
                />
              </label>

              <div className="agenda-time-fields">
                <label>
                  Début
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={event => updateForm("startTime", event.target.value)}
                  />
                </label>
                <label>
                  Fin
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={event => updateForm("endTime", event.target.value)}
                  />
                </label>
              </div>

              <label>
                Ville
                <select
                  value={form.city}
                  onChange={event => updateForm("city", event.target.value)}
                >
                  {CITIES.map(city => <option key={city}>{city}</option>)}
                </select>
              </label>

              <fieldset className="agenda-participants">
                <legend>Participants</legend>
                <div>
                  {PARTICIPANTS.map(name => (
                    <label key={name}>
                      <input
                        type="checkbox"
                        checked={form.participants.includes(name)}
                        onChange={() => toggleParticipant(name)}
                      />
                      {name}
                    </label>
                  ))}
                </div>
              </fieldset>

              <label>
                Notes et détails
                <textarea
                  rows="4"
                  value={form.notes}
                  onChange={event => updateForm("notes", event.target.value)}
                  placeholder="Adresse, réservation, prix, informations utiles..."
                />
              </label>

              <button className="agenda-save" type="submit" disabled={saving}>
                {saving ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Ajouter à l'agenda"}
              </button>

              {editingId && (
                <button
                  className="agenda-delete"
                  type="button"
                  onClick={() => removeEvent(editingId)}
                >
                  Supprimer cet élément
                </button>
              )}
            </form>
          </aside>
        </div>
      )}
    </section>
  );
}