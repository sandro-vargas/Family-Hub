# 📋 Familien-App — ToDo & Roadmap (v2, nach Reitern strukturiert)

Dieses Dokument bündelt alle offenen Aufgaben sowie die abgeschlossenen Meilensteine der v2-Roadmap.

---

## 🌐 Übergreifende Themen, Navigation & iPad Modus

### Offene Aufgaben:
- [ ] **Mobil-Ansicht & Responsiveness:**
  - [ ] Ausführlicher Praxistest auf Smartphones (Pixel / iPhone) und iPad im Alltag.
- [ ] **Supabase Migration ausführen:**
  - [ ] `supabase/migrations/0002_todos_recurrence_and_order.sql` im Supabase SQL-Editor ausführen (für `category_slug` optional, `recurrence_interval`, `sort_order`).

### Bereits abgeschlossen:
- [x] **Navigation angepasst:** Tab **„Essensplan“** (`/meals`) komplett entfernt; Tab **„Bedarf“** (`/needs`) direkt neben **„Einkauf“** (`/shopping`) platziert (`Home → Einkauf → Bedarf → Kalender → ToDos → Freizeit → Setup`).
- [x] **Einheitliches 10-Sekunden-Undo & Sofort-Entfernen:** Erledigte Einträge bei **ToDos**, **Einkauf** und **Bedarf** werden sofort entfernt (inkl. 10-Sekunden-Undo-Banner mit Wiederherstellung).
- [x] **iPad Modus ausgebaut:** Einheitliches 3-Bausteine-Dashboard im 2-Spalten-Querformat-Layout, **1-Tap-Adult-Profil-Auswahl („Sandro“ / „Jenni“)** mit 2-Minuten-Session beim Eintragen, **5-Minuten-Auto-Return** zum Home Screen, zeitgesteuerter Dark Mode (`19:00–07:00`) und Screen Wake Lock.
- [x] **Multi-Device-Sync:** 20-Sekunden-Hintergrund-Polling + Focus/Online-Refresh zusätzlich zu Supabase Realtime.
- [x] Familien-Login (`/login`) mit SHA-256 Session-Token, IP-Brute-Force-Sperre und 1-Jahres-Cookie.

---

## 🏠 Reiter: Home (`/`)

### Bereits abgeschlossen:
- [x] **Einheitliches 3-Bausteine-Dashboard (Handy, Desktop & iPad):**
  - [x] „Heute auf einen Blick“-Zeile oben (Datum, Uhrzeit, Wetter Grüt, heutige Termine).
  - [x] Entschlackte 7-Tage-Wochenübersicht (ohne Auto-Einträge/Toggle) inkl. Direkt-`+` pro Tag zum schnellen Termin-Anlegen.
  - [x] Kompakte Status-Pills für **Einkauf** und **Bedarf**.
  - [x] Gefilterte ToDo-Übersicht: Zeigt **nur wichtige regelmässige ToDos** (fällig/überfällig oder hohe Priorität) **oder kategorisierte ToDos** (inkl. Sofort-Entfernen + 10s-Undo).

---

## 🛒 Reiter: Einkauf (`/shopping`)

### Bereits abgeschlossen:
- [x] **Erledigte Einkäufe sofort entfernen + 10-Sekunden-Undo-Banner**.
- [x] Einträge editierbar, automatische Kategorie-Zuweisung (Fallback „Sonstiges“), Smart-Merge & Supermarkt-Sortierung.

---

## 📦 Reiter: Bedarf (`/needs`)

### Bereits abgeschlossen:
- [x] Im Dock direkt neben **„Einkauf“** platziert.
- [x] **Erledigte Bedarfs-Einträge sofort entfernen + 10-Sekunden-Undo-Banner**.
- [x] Listenansicht nach Priorität absteigend sortiert & Einträge editierbar (Titel, Notiz, Priorität).

---

## 📅 Reiter: Kalender (`/calendar`)

### Bereits abgeschlossen:
- [x] **ToDos & Essen nicht mehr im Kalender:** Keine automatische Erstellung/Synchronisation von ToDo-Deadlines oder Essensplänen im Kalender.
- [x] **Farblegende & Auto-Toggle bereinigt:** `ToDo (Auto)`, `Ausflug (Auto)` und `Essen (Auto)` entfernt; nur noch Personenfarben + Grau (`> 1 Person`).
- [x] Google Kalender 2-Wege-Sync über `GOOGLE_CALENDAR_ID` & Service Account inkl. automatischem Hintergrund-Sync und Kürzel-Zuordnung (`S:`, `J:`, `C:`, `S+C`, etc.).

---

## ✅ Reiter: ToDos (`/todos`)

### Bereits abgeschlossen:
- [x] **Keine Standard-Kategorie:** Default beim Erstellen ist „Keine Kategorie“ (`null`); Kategorie im Edit-Modus jederzeit änder- oder entfernbar.
- [x] **Erledigte ToDos sofort entfernen** inkl. **10-Sekunden-Undo-Banner**.
- [x] **Drag & Drop innerhalb derselben Priorität** (`Hoch`, `Normal`, `Niedrig`) über `sort_order`.
- [x] **Regelmässige / wiederkehrende ToDos:**
  - [x] Separater Bereich „Regelmässige“ mit 6 Periodizitäten (`Wöchentlich`, `Alle 2 Wochen`, `Monatlich`, `Quartalsweise`, `Halbjährlich`, `Jährlich`), Default-Kategorie **`Haushalt`**, automatischer Aufnahme in die Gesamtübersicht mit Fälligkeitsdatum & `🔁`-Badge, automatischem Neu-Erscheinen nach dem Abhaken (`Erledigungsdatum + Periodizität`) und voller Editierbarkeit.

---

## 🧭 Reiter: Freizeit (`/leisure`)

### Bereits abgeschlossen:
- [x] **Redesign für Paar & Familie:**
  - [x] Modus-Umschalter ganz oben: **Familie** | **Paarzeit** | **Alle**.
  - [x] Kompakter **Wochenend-Check** (dieses & nächstes Wochenende inkl. Wetter & Kalender-Abgleich „Noch frei“).
  - [x] Aufgeräumte 3-Tab-Struktur: **Aktuelle Events**, **Unsere Ideen (Bucket-List)** inkl. Zufalls-Idee und **KI-Ideenfinder**.
