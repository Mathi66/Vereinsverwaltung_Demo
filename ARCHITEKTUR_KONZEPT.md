# Architektur- und Fachkonzept Vereinsverwaltungsplattform

Stand: 2026-06-05

## 1. Zielbild

Die Plattform verwaltet Stammdaten eines Sportvereins mit mehreren Sparten, z. B. Tennis, Schwimmen und Leichtathletik. Mitglieder koennen einer oder mehreren Sparten zugeordnet sein. Die Verwaltung erfolgt ueber ein modernes Webfrontend mit klarer Bedienfuehrung, schnellen Such- und Filterfunktionen und rollenbasierter Bearbeitung. Zusaetzlich gibt es einen Kalender fuer Vereins- und Spartentermine.

Das System wird als Docker-basierte Webanwendung bereitgestellt. Fuer die erste Ausbaustufe wird ein modularer Monolith empfohlen: fachlich klar getrennte Module, aber ein gemeinsames Backend und eine gemeinsame Datenbank. Das ist fuer einen Sportverein wartbarer, guenstiger und weniger betriebsaufwendig als Microservices.

## 2. Recherchegrundlagen

- Docker Compose eignet sich fuer Multi-Container-Anwendungen und beschreibt Services, Netzwerke und Volumes in einer Compose-Datei: https://docs.docker.com/compose/
- PostgreSQL unterstuetzt robuste Datenintegritaet ueber Primary Keys, Foreign Keys, Unique- und Check-Constraints: https://www.postgresql.org/docs/current/ddl-constraints.html
- OWASP ASVS bietet Anforderungen und Pruefpunkte fuer sichere Webanwendungen: https://owasp.org/www-project-application-security-verification-standard/
- OWASP Top 10 nennt Broken Access Control und Authentication Failures als zentrale Risiken fuer Webanwendungen: https://owasp.org/Top10/
- FullCalendar unterstuetzt Kalenderansichten, Ressourcen/Sparten-Zuordnung und Events mit mehreren Ressourcen: https://fullcalendar.io/docs
- Datenschutz durch Technikgestaltung und datenschutzfreundliche Voreinstellungen ist ein Kernprinzip der DSGVO: https://www.edpb.europa.eu/our-work-tools/our-documents/guidelines/guidelines-42019-article-25-data-protection-design-and_en

## 3. Empfohlener Technologie-Stack

### Frontend

- React + TypeScript + Vite
- TanStack Router fuer typisierte Navigation
- TanStack Query fuer API-Zustand, Caching und optimistische Updates
- Komponentenbibliothek: shadcn/ui oder Radix UI + Tailwind CSS
- Kalender: FullCalendar mit deutschem Locale, Monats-/Wochen-/Listenansicht

Begruendung: React/TypeScript ist sehr gut fuer datenintensive Verwaltungsoberflaechen geeignet. TanStack Query reduziert Fehler bei Lade-, Fehler- und Aktualisierungszustaenden. FullCalendar ist fuer den Kalenderteil schneller und verlaesslicher als eine Eigenentwicklung.

### Backend

- Node.js + NestJS oder Fastify mit TypeScript
- Prisma ORM fuer Datenmodell, Migrationen und typsicheren Datenzugriff
- PostgreSQL als relationale Datenbank
- Zod oder class-validator fuer Eingabevalidierung
- OpenAPI/Swagger fuer API-Dokumentation

Begruendung: Ein TypeScript-Stack ueber Frontend und Backend reduziert Reibung. PostgreSQL passt sehr gut, weil Mitgliedschaften, Sparten, Rollen und Termine starke relationale Beziehungen haben.

### Betrieb

- Docker Compose fuer lokale Entwicklung und kleine bis mittlere Produktivumgebung
- Services: reverse-proxy, frontend, api, postgres, optional worker, backup
- Caddy oder Traefik als Reverse Proxy mit TLS
- Postgres-Volume fuer persistente Daten
- Separates Backup-Volume oder S3-kompatibles Backup-Ziel

## 4. Zielarchitektur

```mermaid
flowchart LR
    U["Benutzer im Browser"] --> P["Reverse Proxy / TLS"]
    P --> F["Frontend: React SPA"]
    P --> A["Backend API: NestJS/Fastify"]
    A --> DB[("PostgreSQL")]
    A --> W["Worker: Mail, Erinnerungen, Exporte"]
    W --> DB
    W --> M["SMTP / Mailprovider"]
    A --> B["Backup/Export-Speicher"]
```

### Module

- Mitgliederverwaltung: Personendaten, Kontaktdaten, Status, Notizen, Historie
- Spartenverwaltung: Sparten, Rollen innerhalb einer Sparte, Trainer/Ansprechpartner
- Mitglied-Sparten-Zuordnung: mehrere Sparten je Mitglied, Eintritt/Austritt je Sparte
- Kalender: Vereinsweite und spartenspezifische Termine, Wiederholungen, Export
- Benutzer und Rollen: Vorstand, Verwaltung, Spartenleitung, Trainer, Leserechte
- Audit/Protokoll: Nachvollziehbarkeit bei sensiblen Aenderungen
- Import/Export: CSV-Import, CSV/Excel-Export, optional SEPA/Beitragsmodul spaeter

## 5. Kerndatenmodell

```mermaid
erDiagram
    MEMBER ||--o{ MEMBER_SECTION : "ist zugeordnet"
    SECTION ||--o{ MEMBER_SECTION : "hat Mitglieder"
    SECTION ||--o{ EVENT : "hat Termine"
    MEMBER ||--o{ MEMBER_CONTACT : "hat Kontakte"
    USER ||--o{ AUDIT_LOG : "verursacht"
    ROLE ||--o{ USER_ROLE : "wird vergeben"
    USER ||--o{ USER_ROLE : "hat Rollen"

    MEMBER {
      uuid id PK
      string member_number
      string first_name
      string last_name
      date birth_date
      string status
      date joined_at
      date left_at
    }

    SECTION {
      uuid id PK
      string name
      string slug
      boolean active
    }

    MEMBER_SECTION {
      uuid member_id FK
      uuid section_id FK
      date joined_at
      date left_at
      string role_in_section
    }

    EVENT {
      uuid id PK
      uuid section_id FK
      string title
      timestamptz starts_at
      timestamptz ends_at
      string location
      string recurrence_rule
    }
```

Wichtig: Die Beziehung Mitglied zu Sparte ist bewusst als Zwischentabelle modelliert. So kann ein Mitglied parallel in Tennis und Schwimmen aktiv sein, und pro Sparte koennen Historie, Rolle und Austrittsdatum separat gepflegt werden.

## 6. UX-Konzept

### Informationsarchitektur

- Dashboard: offene Aufgaben, naechste Termine, neue Mitglieder, Schnellaktionen
- Mitglieder: Suche, Filter nach Status/Sparte/Alter, Detailseite, Bearbeitungsdialog
- Sparten: Mitgliederlisten je Sparte, Ansprechpartner, Kalenderfilter
- Kalender: Monatsansicht, Wochenansicht, Listenansicht, Filter nach Sparte
- Verwaltung: Benutzer, Rollen, Import/Export, Stammdaten

### Bedienprinzipien

- Tabellarische Listen mit sofort sichtbaren Filtern statt verschachtelter Formulare
- Detailseiten mit klaren Abschnitten: Stammdaten, Sparten, Kontakte, Historie
- Inline-Aktionen fuer haeufige Aufgaben: Sparte zuordnen, Status aendern, Termin erstellen
- Barrierearme Formulare: Labels, Validierung, Tastaturbedienung, sichtbare Fehler
- Mobile nutzbar, aber Fokus auf effiziente Desktop-Verwaltung

### Beispiel-Workflows

1. Mitglied anlegen
   - Stammdaten erfassen
   - Kontaktinformationen hinzufuegen
   - eine oder mehrere Sparten auswaehlen
   - Speichern, danach Detailseite mit Historie

2. Mitglied einer weiteren Sparte zuordnen
   - Mitglied suchen
   - Tab "Sparten" oeffnen
   - Sparte, Eintrittsdatum und optionale Rolle auswaehlen
   - Zuordnung speichern

3. Spartentermin erstellen
   - Kalender oeffnen
   - Sparte filtern oder auswaehlen
   - Termin mit Ort, Zeit, Sichtbarkeit und optionaler Wiederholung erstellen

## 7. Sicherheit und Datenschutz

### Rollenmodell

- Admin: Systemkonfiguration, Benutzerverwaltung
- Vorstand/Verwaltung: Vollzugriff auf Mitgliedsdaten
- Spartenleitung: Zugriff auf Mitglieder und Termine der eigenen Sparte
- Trainer: lesender oder eingeschraenkter Zugriff auf eigene Sparte
- Kassenwart: optionaler Zugriff auf beitragsrelevante Daten

### Sicherheitsmassnahmen

- Rollenbasierte Zugriffskontrolle serverseitig, nicht nur im Frontend
- MFA optional, fuer Admins empfohlen
- Passwort-Hashing mit Argon2id oder bcrypt
- Session-Cookies mit HttpOnly, Secure und SameSite
- Eingabevalidierung im Backend
- Audit-Log fuer Aenderungen an Mitgliedsdaten, Rollen und Sparten
- Regelmaessige Backups mit Restore-Test
- Keine sensiblen Daten in Logs

### DSGVO-Massnahmen

- Datenminimierung: nur benoetigte Stammdaten erfassen
- Loesch-/Archivierungskonzept fuer ausgetretene Mitglieder
- Exportfunktion fuer Auskunftsersuchen
- Protokollierte Rollen- und Rechtevergabe
- Verschluesselung bei Transport per TLS
- Auftragsverarbeitung pruefen, falls externer Hoster genutzt wird

## 8. API-Konzept

REST ist fuer diese Plattform ausreichend und gut wartbar.

Beispiele:

- `GET /api/members?section=tennis&status=active`
- `POST /api/members`
- `GET /api/members/{id}`
- `PATCH /api/members/{id}`
- `POST /api/members/{id}/sections`
- `DELETE /api/members/{id}/sections/{sectionId}`
- `GET /api/sections`
- `GET /api/events?sectionId=...&from=...&to=...`
- `POST /api/events`
- `PATCH /api/events/{id}`

Alle mutierenden Endpunkte erzeugen Audit-Eintraege.

## 9. Docker-Deployment

Empfohlene Services:

- `proxy`: Caddy/Traefik, TLS, Routing
- `frontend`: statisch gebautes React-Frontend
- `api`: Backend-Anwendung
- `postgres`: Datenbank
- `worker`: optionale Hintergrundjobs
- `backup`: geplante PostgreSQL-Backups

Produktionsprinzipien:

- Keine Secrets im Image oder Git-Repository
- `.env` oder Secret-Manager fuer Konfiguration
- Readiness-/Healthchecks fuer API und Datenbank
- Persistente Volumes fuer PostgreSQL und Backups
- Automatisierte Migrationen kontrolliert beim Deployment ausfuehren

## 10. MVP-Scope

### Muss

- Login und Rollen
- Mitglieder anlegen, suchen, bearbeiten, deaktivieren
- Sparten Tennis, Schwimmen, Leichtathletik verwalten
- Mehrfachzuordnung Mitglied zu Sparte
- Kalender mit spartenspezifischen Terminen
- Audit-Log fuer kritische Aenderungen
- Docker Compose Deployment
- Backup- und Restore-Konzept

### Sollte

- CSV-Import und Export
- Kalenderexport als ICS
- Erinnerungen per E-Mail
- Geburtstags-/Jubilaeumsuebersicht
- Historie je Mitglied und Sparte

### Spaeter

- Beitragsverwaltung
- SEPA-Export
- Dokumentenablage
- Self-Service-Portal fuer Mitglieder
- Trainer-App oder mobile optimierte Trainingslisten

## 11. Risiken und Gegenmassnahmen

- Datenschutzrisiko durch sensible Mitgliedsdaten: rollenbasierte Zugriffe, Audit-Log, Datenminimierung
- Datenverlust: taegliche Backups, Restore-Test, dokumentierte Wiederherstellung
- Rechtefehler bei Spartenleitung: serverseitige Berechtigungspruefung je Sparte
- Kalenderkomplexitaet bei Wiederholungen: etablierte Bibliothek und standardisierte Recurrence Rules nutzen
- Ueberkomplexe Architektur: modularer Monolith statt Microservices

## 12. Umsetzungsvorschlag

Phase 1: Fundament

- Docker Compose, Backend, Frontend, PostgreSQL
- Authentifizierung, Rollenmodell, Basismigrationen

Phase 2: Stammdaten

- Mitgliederlisten, Detailseiten, Formulare
- Spartenverwaltung und Mehrfachzuordnung
- Audit-Log

Phase 3: Kalender

- Terminverwaltung
- Spartenfilter
- Wiederholungen und ICS-Export

Phase 4: Betrieb und Qualitaet

- Backup/Restore
- Monitoring/Healthchecks
- Security-Hardening
- Import/Export

## 13. Zusammenfassung

Die beste Architektur fuer diese Vereinsplattform ist ein Docker-betriebener modularer Monolith mit React/TypeScript-Frontend, TypeScript-Backend und PostgreSQL. Die wichtigste fachliche Entscheidung ist eine saubere Many-to-many-Modellierung zwischen Mitgliedern und Sparten. Der Kalender sollte spartenspezifische und vereinsweite Termine unterstuetzen und auf einer bewahrten Kalenderbibliothek aufbauen. Sicherheit, Rollenmodell, Auditierbarkeit und DSGVO-Prinzipien muessen von Anfang an Teil der Architektur sein, weil Mitgliedsdaten personenbezogen und organisatorisch sensibel sind.
