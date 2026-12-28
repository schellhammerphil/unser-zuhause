# Unser Zuhause 1.0

Eine gemeinsame Haushaltsapp für Philipp und Leonie. Eine Website, zwei Anmeldungen, ein Haushalt. Keine Beispieldaten. Die App startet ohne externe Konfiguration im lokalen Einzelbetrieb. Einträge aus dem Einzelbetrieb und dem alten HTML-Prototyp werden nicht automatisch in den gemeinsamen Haushalt übertragen.

**Für die vollständige App das Projekt über GitHub mit Netlify verbinden.** Ein manueller Upload von index.html, dem ZIP oder nur dem Build-Ordner richtet weder den Build noch die Serverfunktionen und den täglichen Zeitplan ein.

## 1 · Projekt vorbereiten

1. ZIP entpacken. Im Projektordner müssen README.md, package.json, package-lock.json, netlify.toml, schema.sql sowie die Ordner public, server, netlify und tests nebeneinander liegen.
2. In [GitHub](https://github.com/new) ein leeres privates Repository anlegen, zum Beispiel unser-zuhause. Über „uploading an existing file“ den **Inhalt** des Ordners hochladen. Alternativ GitHub Desktop verwenden. Vor dem Commit prüfen, dass package.json direkt im Hauptverzeichnis liegt. Auch öffentliche Icons, Unterordner und die Sperrdatei package-lock.json übernehmen.
3. Keine echten Schlüssel, Passwörter, Kontodaten oder Datenexporte in Git speichern. Die Datei .env.example enthält nur Variablennamen. Sie kann beim Hochladen im Finder ausgeblendet sein und ist für Netlify optional.

## 2 · Supabase einrichten

1. Im [Dashboard](https://supabase.com/dashboard) ein **neues, leeres** Projekt anlegen, möglichst in einer EU-Region. Datenbankpasswort im Passwortmanager speichern. Es wird in der App nicht benötigt.
2. Unter Authentication die Anmeldung über E-Mail und Passwort aktivieren. Öffentliche Neuregistrierungen („Allow new users to sign up“) und anonyme Anmeldungen deaktivieren. Über Authentication → Users → Add user → Create new user je ein Konto mit persönlicher E-Mail und eigenem langen Passwort anlegen. Nur eigene, geprüfte E-Mail-Adressen als bestätigt markieren. Die UUIDs der beiden Nutzer kopieren. Spätere Passwortverwaltung über Supabase. Die App enthält keine öffentliche Registrierung.
3. SQL Editor → New query. Den vollständigen Inhalt von **schema.sql** kopieren und ausführen. Die Datei erstellt die Haushaltstabelle, Mitgliederliste, Push-Geräte, Verbrauchszähler, Zugriffsregeln, Versionsprüfung und Realtime-Freigabe. Die Warnung zu DROP POLICY und DROP TRIGGER betrifft die Erneuerung der eigenen Regeln. Keine vorhandene Fremdanwendung in diesem Projekt betreiben.
4. Eine zweite Abfrage öffnen, die beiden Texte in den einfachen Anführungszeichen durch die jeweiligen UUIDs ersetzen und ausführen. Keine E-Mail-Adressen einsetzen.

~~~sql
insert into public.members (id, person)
values
  ('UUID-VON-PHILIPP', 'Philipp'),
  ('UUID-VON-LEONIE', 'Leonie');

select person, id from public.members order by person;
select version from public.house;
~~~

Es müssen zwei Mitglieder und eine Haushaltszeile erscheinen. Die zweite Abfrage nur einmal ausführen. Ein erneuter Lauf des Schemas selbst löscht keine Haushaltsdaten. Eine Zuordnung korrigierst du im SQL Editor. Nur diese beiden IDs erhalten Zugriff. Beide dürfen alle Haushaltsdaten bearbeiten. Devices und usage_log sind für Browser gesperrt.

5. Unter Project Settings → API Keys und über Connect die Projekt-URL, den öffentlichen Publishable Key (alternativ anon) sowie für die Serverfunktionen einen Secret Key (alternativ service_role) ermitteln. Kein Datenbankpasswort und keinen JWT-Signaturschlüssel verwenden. Bei abweichenden Dashboard-Bezeichnungen nach dem genannten Zweck suchen.
6. In Database → Publications prüfen, dass public.house zu supabase_realtime gehört. Das Skript richtet dies ein. Die Data API für public muss aktiv bleiben. Verwende die Standardadresse mit Endung .supabase.co. Für eine eigene Supabase-Domain muss auch die connect-src-Regel in netlify.toml angepasst werden.

## 3 · KI und Websuche

Über [OpenAI Platform](https://platform.openai.com/api-keys) ein eigenes API-Projekt mit Abrechnung einrichten, ein Ausgabenwarnlimit setzen und einen Projektschlüssel für die Responses API erstellen. Ein ChatGPT-Abo dient hier nicht als Zugang. Das Modell muss Texte, Bildeingaben, JSON und das Werkzeug web_search unterstützen. Standard ist gpt-4.1-mini. Falls im Konto nicht verfügbar, OPENAI_MODEL entsprechend setzen und die Funktionen einzeln prüfen.

Die Serverfunktion verwendet store=false. Das ist keine Garantie für vollständige Löschung aller Dienstprotokolle. Vor der Übermittlung von Fotos persönliche Informationen auf Bons unkenntlich machen. Die KI erhält bei Rezeptideen und Wochenplanung die eingegebenen Wünsche und Vorräte mit Mengen und MHD. Die freie Websuche erhält die Suchanfrage. Bei der Auswahl eines Fotos fragt die App vor dem Versand nach. Die Originalfotos von Bons und Vorräten werden nicht im Haushalt archiviert. Übernommen werden die bestätigten Ergebnisse.

Pro Mitglied sind standardmäßig 12 KI-Aufrufe je UTC-Kalendertag zugelassen, einschließlich Websuche, Wochenplan, Bon, Bild und fehlgeschlagener Versuche. Weitere Funktionsaufrufe teilen ein Limit von 180. Das ist kein Euro-Limit. Modell, Bildgröße, Recherche, Serverfunktionen, Datenverkehr und Hosting können Kosten verursachen. Vor dem Einsatz die Kontingente der Anbieter prüfen. AI_LIMIT=0 deaktiviert KI-Anfragen. Kein automatischer Wechsel zu kostenpflichtigen Alternativen.

## 4 · Push-Schlüssel

Auf dem Mac Node.js 24 LTS installieren. Terminal im entpackten Projektordner öffnen. Folgende Befehle einmal ausführen.

~~~sh
npm ci
node --input-type=module -e "import {generateVAPIDKeys} from 'web-push'; console.log(generateVAPIDKeys())"
~~~

Beide Schlüssel sicher aufbewahren. Zum Aktualisieren der App dasselbe Paar verwenden. Nach einem Wechsel müssen beide Geräte Push deaktivieren und neu anmelden. Für VAPID_SUBJECT eine erreichbare eigene Kontaktadresse mit mailto: davor verwenden.

## 5 · Netlify konfigurieren

[Netlify](https://app.netlify.com/) → Add new project → Import an existing project → GitHub. Zugriff nur auf das neue Repository gewähren, Produktionsbranch main auswählen. Base directory leer lassen, Build command **npm run build**, Publish directory **dist**, Functions directory **netlify/functions**. Die Datei netlify.toml enthält diese Einstellungen. Node 24 für Build und Functions verwenden. Bei Bedarf AWS_LAMBDA_JS_RUNTIME auf nodejs24.x setzen, sofern in deinem Projekt unterstützt.

Unter Project configuration → Environment variables die folgenden Werte setzen. Öffentliche Variablen für Builds und, wo genannt, Functions bereitstellen. Geheimnisse ausschließlich als Servervariablen setzen, nach Möglichkeit Scope Functions. Nur vertrauenswürdige Produktionsdeployments mit echten Schlüsseln versorgen. Keine Vorschauen fremder Pull Requests mit Geheimnissen bauen.

| Variable | Wert | Verwendung |
|---|---|---|
| VITE_SUPABASE_URL | https://PROJEKTREF.supabase.co | Build und Functions |
| VITE_SUPABASE_ANON_KEY | Publishable oder anon | Build |
| SUPABASE_SERVICE_ROLE_KEY | Supabase Secret oder service_role | Nur Functions |
| OPENAI_API_KEY | OpenAI-Projektschlüssel | Nur Functions |
| OPENAI_MODEL | gpt-4.1-mini oder kompatibles Modell | Functions, optional |
| AI_LIMIT | 12 | Functions, optional |
| VITE_VAPID_PUBLIC | publicKey | Build und Functions |
| VAPID_PRIVATE | privateKey | Nur Functions |
| VAPID_SUBJECT | mailto: plus eigene Kontaktadresse | Nur Functions |

Alles mit VITE_ gelangt in den Browser. **Niemals** einen privaten Schlüssel mit diesem Präfix versehen. Bei Offenlegung sofort den betroffenen Schlüssel beim Anbieter ersetzen. Falls der Tarif keine Scopes bietet, normale Netlify-Umgebungsvariablen ohne VITE_ für die geheimen Werte benutzen. Nichts in netlify.toml eintragen.

Nach Änderungen einen neuen Produktionsbuild auslösen. In der Functions-Liste müssen **house** und **reminder** erscheinen. Letztere ist täglich für 07:00 UTC vorgesehen, also 08:00 im deutschen Winter und 09:00 im Sommer. Benachrichtigungen bündeln fällige eigene und gemeinsame Aufgaben, MHD-Hinweise und erreichte Budgets. Bleibt alles frei, kommt keine Tagesmeldung. Sie werden bei aktivierter Zustellung an beide angemeldeten Geräte geschickt, nicht bei jeder Listenänderung.

Öffnet die Produktions-URL in einem privaten Browserfenster. Ihr solltet die Anmeldeseite von Unser Zuhause sehen. Falls vorher Netlify nach einer Anmeldung fragt, die Zugriffseinstellungen des **Produktionsdeployments** prüfen. Nur die beiden Supabase-Anmeldungen sind für die App erforderlich. Die Oberfläche kann ohne vorgeschaltete Netlify-Sperre öffentlich erreichbar sein. Testet die Zugriffssperren vor Eingabe persönlicher Daten. Bei „Lokaler Betrieb“ fehlen die beiden Supabase-Buildvariablen oder der neue Build ist noch nicht aktiv.

## 6 · Auf beiden Handys installieren

- iPhone mit aktueller iOS-Version, für Web Push mindestens iOS 16.4. Produktions-URL in Safari öffnen, Teilen → Zum Home-Bildschirm → Hinzufügen. App vom Homescreen starten und dort anmelden.
- Android mit aktuellem Chrome. Menü → App installieren bzw. Zum Startbildschirm hinzufügen. Auf jedem Gerät das eigene Konto wählen.
- In der App oben links Menü → Einstellungen → Push aktivieren. Mitteilungen erlauben. Die Bestätigung muss als echte Benachrichtigung eintreffen. Bei Problemen auch Fokusmodus und Systemrechte prüfen. Unterstützte Push-Dienste sind in server/lib.mjs begrenzt. Kamera und Service Worker benötigen HTTPS oder localhost.
- Nach dem ersten Online-Start die Synchronisierung abwarten. Die App speichert die Oberfläche im Service Worker und Haushaltsdaten in IndexedDB. Bei Offline-Nutzung bleiben Änderungen lokal, bis ihr die App wieder mit Netz öffnet. Es gibt keinen garantierten Hintergrundabgleich bei geschlossener App. Eine abgelaufene Anmeldung kann eine Online-Anmeldung erfordern. Browserdaten nicht löschen, solange Änderungen ausstehen.
- Pro Konto und Browserprofil nur einen Tab verwenden. Die letzte Kopie bleibt auf dem Gerät bis zur Abmeldung. Nutzt Gerätesperren, keine gemeinsam zugänglichen Browser. Bei verlorenem Gerät Mitgliedschaft und Sitzungen sperren und den zugehörigen Eintrag in devices entfernen. Bereits lokal gespeicherte Daten lassen sich damit nicht aus der Ferne löschen.

## 7 · Alltag

**Finanzen.** Unter Einstellungen den Standardregler einstellen. Links steht immer Philipps Anteil. Bei 100 € und 60/40 trägt Philipp 60 €. Bezahlt Leonie, schuldet Philipp ihr 60 €. Der Ausgleich zeigt alle offenen Beträge unabhängig vom ausgewählten Statistikmonat. Erst nach echter Überweisung „Ausgleich buchen“. Wiederkehrende Ausgaben werden bis heute aus dem Startdatum berechnet. Bearbeiten oder Löschen betrifft die gesamte Serie. Für unabhängig veränderliche historische Beträge einzelne Buchungen verwenden. Budgets gelten monatlich, in der Jahresansicht wird das Zwölffache verglichen.

**Rezepte.** Lokale Suche über Titel und Zutaten. In der Websuche z. B. „vegetarisches Curry, maximal 30 Minuten, ohne Erdnüsse“ eingeben. Quellen öffnen oder Import wählen. Der Import liest öffentlich zugängliche HTTPS-Seiten mit Recipe-Daten in JSON-LD. Skriptgenerierte, gesperrte oder unstrukturierte Seiten können scheitern. Dann Quelle und Zutaten manuell eintragen. Das Web hat keinen vollständigen Rezeptindex. Suchergebnisse und KI-Vorschläge immer auf Eignung, Allergene, Garzeiten und tatsächliche Mengen prüfen. Externe Rezeptbilder werden beim Anzeigen vom jeweiligen Bildserver geladen. Bitte nur zulässige Inhalte und Bilder verwenden.

**Zutaten.** Eine Zutat pro Zeile. Beispiele sind 250 g Reis, 0,5 l Milch und 2 Stück Eier. Importe auf dieses Format prüfen, besonders Brüche und Mengenbereiche. Die App vergleicht Namen ohne Großschreibung und rechnet g/kg und ml/l um. Unlesbare Mengen gelten als ein Stück der gesamten Zeile. Schreibvarianten wie Tomate und Tomaten werden nicht gleichgesetzt. EL und g sind unterschiedliche Einheiten.

**Wochenplan.** Datum wechseln, Felder antippen, Rezept oder freien Text und Portionen wählen. Verschieben tauscht belegte Felder, Kopieren fragt vor dem Ersetzen nach. Am Desktop funktioniert auch Ziehen. Ein KI-Plan ersetzt nach Bestätigung alle 14 Felder und legt Rezepte an. Wochenbedarf berücksichtigt verknüpfte, ungekochte Mahlzeiten und zieht Vorräte und offene Einkäufe ab. „Gekocht“ reduziert passende Bestände nach MHD, höchstens bis null. Auch ältere Bestände werden berücksichtigt. Abgelaufene Lebensmittel vorher prüfen und bei Bedarf entfernen.

**Einkauf.** Die Zuordnung zu Abteilungen basiert auf lokalen Wortregeln und kann verändert werden. Gekaufte Produkte abhaken, gesammelt den Lagerorten zuordnen und optional die Ausgabe erfassen. Bei Bon-Erkennung bereits erfasste Produkte auslassen. Nur neue Bestände übernehmen, weil eine Fotoerkennung vorhandene Produkte nicht sicher von neu gekauften unterscheiden kann. Der Scanner fragt Produktdaten bei [Open Food Facts](https://world.openfoodfacts.org/) ab, Lizenz ODbL. EAN alternativ eintippen. Mengen und MHD selbst überprüfen. Bei unbekannten Produkten manuell erfassen.

**Putzplan.** Aufgaben Philipp, Leonie oder beiden zuweisen. Bei wiederkehrenden Aufgaben erzeugt Abhaken den nächsten Termin. Das alte Vorkommnis bleibt als erledigt sichtbar. Fälligkeit im Kalender orientiert sich am Gerät, der tägliche Serverlauf an Europe/Berlin.

## 8 · Abnahme vor dem Alltag

| Test | Erwartung |
|---|---|
| Zwei getrennte Geräte | Jeweils der richtige Name, kein Netlify-Login |
| Auf A Reis hinzufügen | B sieht den Eintrag ohne Neuladen. Bei fehlendem Realtime zusätzlich Abgleich beim App-Fokus und alle 60 Sekunden im Vordergrund |
| A offline, B online | Verschiedene Einträge bleiben nach Wiederverbindung erhalten. Bei widersprüchlichen Änderungen desselben Eintrags erscheint eine Auswahl |
| Ausgabe 23,55 €, Philipp zahlt, Anteil 75 % | Leonie schuldet Philipp 5,89 €. Nach Ausgleich 0 €. Testbuchungen anschließend entfernen |
| Rezept 200 g Reis, Lager 100 g, zwei Portionen | Für zwei Personen fehlen 100 g. Nach Übernahme erzeugt die zweite Prüfung keinen zusätzlichen Bedarf |
| Websuche, Link, KI-Idee, 14 Gerichte | Quellen anklickbar, Import und Plan vor dem Speichern prüfen |
| Vorratsfoto, Bon und EAN | Ergebnisse prüfbar, Name und Menge korrigierbar, Ausgabe separat bestätigen |
| Push aktivieren, Aufgabe für heute eintragen | Sofortige Testmeldung, anschließend täglicher Hinweis für die zuständige Person |

Falls etwas ausbleibt, Netlify Function Logs und Supabase Logs prüfen. 401 bedeutet meist fehlende Anmeldung, 403 fehlende Mitgliedschaft, 429 Verbrauchslimit oder fehlende charge-Funktion. Bei Zeitüberschreitung der Wochenplanung die Laufzeitgrenze des Hosts und das gewählte Modell prüfen. Bei leerer Seite nach Versionswechsel zuerst ausstehende Änderungen synchronisieren, exportieren und dann alle Tabs schließen und erneut öffnen. Die App exportiert JSON zur Sicherung. Ein automatisches Wiederherstellen per Oberfläche ist nicht enthalten.

## 9 · Architektur und lokale Tests

- React und TypeScript, Vite, Lucide, idb, Supabase JS und ZXing. Die Browser-App nutzt keine externen Skript-CDNs. npm sperrt die Paketstände in package-lock.json.
- Supabase Auth, Postgres mit Row Level Security und Realtime. Das Datenmodell ist für genau einen privaten Haushalt ausgelegt. Eine versionierte JSON-Zeile, Vergleich je Eintrags-ID, Versionsprüfung beim Schreiben und erneutes Lesen bei konkurrierendem Update. Die App begrenzt den gemeinsamen Datensatz auf circa 3,4 MB, die Datenbank auf 4 MB inklusive JSON-Formatierung. Eigene kleine Rezeptbilder zählen mit. Bei Wachstum Bilder entfernen oder Links nutzen. Änderungen übertragen den gesamten Haushalt. Regelmäßig exportieren. Keine Ende-zu-Ende-Verschlüsselung.
- Netlify Functions mit serverseitiger Mitgliedsprüfung. undici, ipaddr.js und parse5 für den eingeschränkten HTTPS-Import mit Adressprüfung pro Weiterleitung und Größenlimit. web-push für Benachrichtigungen. OpenAI Responses API und Open Food Facts sind externe Dienste. Die Hosting-Konten, Domain, Schlüssel, Tarifwahl und Abrechnung bleiben bei euch.
- Lokaler Start mit Node 24 und npm über npm ci und npm run dev. Ohne Variablen stehen die lokalen Abläufe zur Verfügung. Für Serverfunktionen die Produktionsumgebung oder Netlify Dev mit eigenen Variablen verwenden. Keine lokalen Produktivschlüssel ins Repository aufnehmen.
- npm test prüft Geschäftslogik, Eingabegrenzen und die SQL-Datei mit PGlite. npm run build führt den TypeScript-Check, Vite-Build und die Offline-Paketierung aus. npm audit prüft die gesperrten Abhängigkeiten.
- Browserprüfungen in einer **frischen Arbeitskopie ohne .env oder produktive Variablen**. Python 3 mit playwright und installiertem Chromium erforderlich. CHROME auf den absoluten Browserpfad setzen und bash tests/run.sh ausführen. Die Tests starten zwei lokale HTTP-Server, wählen leere Browserprofile und nutzen für den zweiten Lauf lokal abgefangene HTTP-Antworten. Die App selbst enthält keine simulierten Dienste.
- Weitere Details und Grenzen in TESTS.md. Die Testdaten gehören ausschließlich zu den Tests.
