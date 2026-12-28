# Unser Zuhause 1.3

Eine gemeinsame Haushaltsapp für Philipp und Leonie. Eine Website, zwei Anmeldungen, ein Haushalt. Keine Beispieldaten. Die App startet ohne externe Konfiguration im lokalen Einzelbetrieb. Einträge aus dem Einzelbetrieb und dem alten HTML-Prototyp werden nicht automatisch in den gemeinsamen Haushalt übertragen.

**Für die vollständige App das Projekt über GitHub mit Netlify verbinden.** Ein manueller Upload von index.html, dem ZIP oder nur dem Build-Ordner richtet weder den Build noch die Serverfunktionen und den Erinnerungszeitplan ein.

**Bereits installiert?** Von 1.2 oder 1.2.1 direkt nach `UPDATE-1.3.md` aktualisieren. Die bestehende Supabase-Datenbank, Netlify-Projekt, OpenAI-Schlüssel und beide Benutzerkonten bleiben erhalten. Nur die additive SQL-Migration `migrations/1.3-reminders.sql` muss einmal ausgeführt werden. Nicht das komplette Schema erneut installieren. Für eine Neuinstallation ist die Migration bereits in schema.sql enthalten.

## 1 · Projekt vorbereiten

1. ZIP entpacken. Im Projektordner müssen README.md, package.json, package-lock.json, netlify.toml, schema.sql sowie die Ordner public, server, netlify und tests nebeneinander liegen.
2. In [GitHub](https://github.com/new) ein leeres privates Repository anlegen, zum Beispiel unser-zuhause. Über „uploading an existing file“ den **Inhalt** des Ordners hochladen. Alternativ GitHub Desktop verwenden. Vor dem Commit prüfen, dass package.json direkt im Hauptverzeichnis liegt. Auch öffentliche Icons, Unterordner und die Sperrdatei package-lock.json übernehmen.
3. Keine echten Schlüssel, Passwörter, Kontodaten oder Datenexporte in Git speichern. Die Datei .env.example enthält nur Variablennamen. Sie kann beim Hochladen im Finder ausgeblendet sein und ist für Netlify optional.

## 2 · Supabase einrichten

1. Im [Dashboard](https://supabase.com/dashboard) ein **neues, leeres** Projekt anlegen, möglichst in einer EU-Region. Datenbankpasswort im Passwortmanager speichern. Es wird in der App nicht benötigt.
2. Unter Authentication die Anmeldung über E-Mail und Passwort aktivieren. Öffentliche Neuregistrierungen („Allow new users to sign up“) und anonyme Anmeldungen deaktivieren. Über Authentication → Users → Add user → Create new user je ein Konto mit persönlicher E-Mail und eigenem langen Passwort anlegen. Nur eigene, geprüfte E-Mail-Adressen als bestätigt markieren. Die UUIDs der beiden Nutzer kopieren. Spätere Passwortverwaltung über Supabase. Die App enthält keine öffentliche Registrierung.
3. SQL Editor → New query. Den vollständigen Inhalt von **schema.sql** kopieren und ausführen. Die Datei erstellt die Haushaltstabelle, Mitgliederliste, Push-Geräte, Verbrauchszähler, privaten Push-Erinnerungsverlauf, Zugriffsregeln, Versionsprüfung und Realtime-Freigabe. Die Warnung zu DROP POLICY und DROP TRIGGER betrifft die Erneuerung der eigenen Regeln. Keine vorhandene Fremdanwendung in diesem Projekt betreiben.
4. Eine zweite Abfrage öffnen, die beiden Texte in den einfachen Anführungszeichen durch die jeweiligen UUIDs ersetzen und ausführen. Keine E-Mail-Adressen einsetzen.

~~~sql
insert into public.members (id, person)
values
  ('UUID-VON-PHILIPP', 'Philipp'),
  ('UUID-VON-LEONIE', 'Leonie');

select person, id from public.members order by person;
select version from public.house;
~~~

Es müssen zwei Mitglieder und eine Haushaltszeile erscheinen. Die zweite Abfrage nur einmal ausführen. Ein erneuter Lauf des Schemas selbst löscht keine Haushaltsdaten. Eine Zuordnung korrigierst du im SQL Editor. Nur diese beiden IDs erhalten Zugriff. Beide dürfen alle Haushaltsdaten bearbeiten. devices, usage_log, reminder_deliveries und die Funktion claim_reminder sind für Browser gesperrt.

5. Unter Project Settings → API Keys und über Connect die Projekt-URL, den öffentlichen Publishable Key (alternativ anon) sowie für die Serverfunktionen einen Secret Key (alternativ service_role) ermitteln. Kein Datenbankpasswort und keinen JWT-Signaturschlüssel verwenden. Bei abweichenden Dashboard-Bezeichnungen nach dem genannten Zweck suchen.
6. In Database → Publications prüfen, dass public.house zu supabase_realtime gehört. Das Skript richtet dies ein. Die Data API für public muss aktiv bleiben. Verwende die Standardadresse mit Endung .supabase.co. Für eine eigene Supabase-Domain muss auch die connect-src-Regel in netlify.toml angepasst werden.

## 3 · KI und Websuche

Über [OpenAI Platform](https://platform.openai.com/api-keys) ein eigenes API-Projekt mit Abrechnung einrichten, ein Ausgabenwarnlimit setzen und einen Projektschlüssel für die Responses API erstellen. Ein ChatGPT-Abo dient hier nicht als Zugang. Das Modell muss Texte, Bildeingaben, JSON und das Werkzeug web_search unterstützen. Standard ist gpt-4.1-mini. Falls im Konto nicht verfügbar, OPENAI_MODEL entsprechend setzen und die Funktionen einzeln prüfen.

Die Serverfunktion verwendet store=false. Das ist keine Garantie für vollständige Löschung aller Dienstprotokolle. Vor der Übermittlung von Fotos persönliche Informationen auf Bons unkenntlich machen. Die KI erhält bei Rezeptideen und Wochenplanung die eingegebenen Wünsche, für die Wochenplanung außerdem Titel und Zutaten vorhandener Rezepte, die einzuplanenden Tage, Portionszahl und bereits verplante Gerichtnamen sowie auf Wunsch die Vorräte mit Mengen und MHD. Rezeptbilder, Ausgaben, Benutzernamen und andere Haushaltsdaten werden für die Wochenplanung nicht benötigt. Die Resteverwertung übermittelt ausgewählte Wünsche, Portionen, Zeitlimit und die geeigneten Vorratsnamen mit Mengen und Einheiten. Sie erstellt eigene Rezeptvorschläge, nicht zwingend Internetrezepte. Die freie Websuche erhält die Suchanfrage. Bei der Auswahl eines Fotos fragt die App vor dem Versand nach. Die Originalfotos von Bons, Vorräten und Rezeptseiten werden nicht im Haushalt archiviert. Ein separat hinzugefügtes Gerichtsfoto bleibt Teil des gespeicherten Rezeptes. Übernommen werden die bestätigten Ergebnisse.

Pro Mitglied sind standardmäßig 12 KI-Aufrufe je UTC-Kalendertag zugelassen, einschließlich Websuche, Wochenplan, Resteverwertung, Bon, Bild und fehlgeschlagener Versuche. Seit 1.2 benötigt die Wochenplanung je nach Anzahl vorhandener Rezepte mehrere KI-Aufrufe: bis zu 50 vorhandene Rezepte je Auswahlabfrage, dann bis zu drei offene Mahlzeiten je Websuche, bei unvollständigen Ergebnissen bis zu zwei zusätzliche Suchabfragen pro Durchlauf. Bei 14 freien Mahlzeiten ohne lokale Rezepte sind normalerweise fünf Webabfragen erforderlich. Die getrennten Seitenimporte zählen zum normalen API-Limit. Weitere Funktionsaufrufe teilen ein Limit von 180. Das ist kein Euro-Limit. Modell, Bildgröße, Recherche, Serverfunktionen, Datenverkehr und Hosting können Kosten verursachen. Vor dem Einsatz die Kontingente der Anbieter prüfen. AI_LIMIT=0 deaktiviert KI-Anfragen. Kein automatischer Wechsel zu kostenpflichtigen Alternativen.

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

Nach Änderungen einen neuen Produktionsbuild auslösen. In der Functions-Liste müssen **house** und **reminder** erscheinen. Letztere prüft im Produktionsdeployment alle fünf Minuten. Aufgaben werden zur gewählten Uhrzeit (Europe/Berlin, inklusive Sommer-/Winterzeit) sowie bei weiterhin offener Aufgabe nach 1, 7 und 30 Kalendertagen zur selben Uhrzeit gemeldet. Alte Aufgaben ohne Uhrzeit verwenden 09:00 Uhr. Ein abgeschlossener oder deaktivierter Termin erzeugt keine weiteren Erinnerungen. Bei verpassten Läufen wird nur die zuletzt erreichte Stufe nachgeholt. MHD- und Budgethinweise werden weiterhin einmal am Tag, ab 08:00 Uhr deutscher Zeit, gebündelt. Die Datenbank speichert je Push-Endpunkt und Ereignis, welche Benachrichtigung bereits zugestellt wurde; bei vorübergehenden Fehlern wird erneut versucht. Ein Versand ist typischerweise innerhalb eines Fünf-Minuten-Intervalls möglich, aber weder Zeitpunkt noch Zustellung sind garantiert. Die Zeitplanung benötigt keine laufende App und keine KI-API. Der Zeitplan löst bis zu 288 Function-Läufe pro Tag aus; Netlify-Kontingent und Abrechnung prüfen. Bei einem Tarifwechsel oder ausgeschöpften Kontingent können Erinnerungen ausfallen.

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

**Rezept fotografieren (neu in 1.1).** Im Menü Rezepte auf „Rezept fotografieren“ tippen. Mit dem Handy ein Foto aufnehmen oder bis zu vier Fotos desselben Rezeptes aus der Mediathek auswählen. Die Reihenfolge vor dem Versand prüfen. „Rezept erkennen“ sendet die komprimierten Seiten an die bestehende OpenAI-Schnittstelle (Internet erforderlich). Der Entwurf enthält die lesbaren Angaben, beispielsweise Name, Portionen, Zutaten, Zubereitung, Zeiten, Kategorie, Quellenhinweis und ausdrücklich angegebene Nährwerte. Fehlende Angaben werden nicht absichtlich ergänzt; die KI kann sich beim Lesen dennoch irren. Alle Warnungen, Zutaten, Mengen und Portionen prüfen. Erst „Speichern“ übernimmt das Rezept in den gemeinsamen Haushalt. Ein optionales Gerichtsfoto kann separat hinzugefügt werden. Die Seitenfotos selbst werden nicht gespeichert. Eine Analyse zählt als ein KI-Aufruf, die Bildanzahl und Auflösung beeinflussen jedoch die API-Kosten. Falls der Browser ein Fotoformat nicht lesen kann, dieses als JPEG umwandeln oder erneut fotografieren.

**Zutaten.** Eine Zutat pro Zeile. Beispiele sind 250 g Reis, 0,5 l Milch und 2 Stück Eier. Importe auf dieses Format prüfen, besonders Brüche und Mengenbereiche. Die App vergleicht Namen ohne Großschreibung und rechnet g/kg und ml/l um. Unlesbare Mengen gelten als ein Stück der gesamten Zeile. Schreibvarianten wie Tomate und Tomaten werden nicht gleichgesetzt. EL und g sind unterschiedliche Einheiten.

**Wochenplan.** Datum wechseln, Felder antippen, Rezept oder freien Text und Portionen wählen. Verschieben tauscht belegte Felder, Kopieren fragt vor dem Ersetzen nach. Am Desktop funktioniert auch Ziehen. **KI-Assistent (neu in 1.2):** Drei Schritte für Ernährungsform, Vorlieben (proteinreich, kohlenhydratbewusst, viel Gemüse, günstig, abwechslungsreich), Wünsche/Ausschlüsse, einzeln an- und abwählbare Wochentage mit Schnellauswahl alle Tage/Mo–Fr/Wochenende/keine Tage, Mittag-/Abendessen oder beide, Portionenzahl und Zeitlimit. Alle Tage sind zunächst ausgewählt. Mindestens ein Tag ist erforderlich; nur ausgewählte Tage gelangen in die Planung. Bereits eingeplante Gerichte bleiben standardmäßig erhalten, gekochte und nicht ausgewählte Tage oder Mahlzeiten immer. Geeignete lokale Rezepte werden zuerst verwendet. Nur offene Plätze lösen echte OpenAI-Websuche aus; Links müssen durch zurückgegebene Suchquellen belegt sein. Seiten mit zugänglichen Recipe-Daten werden direkt importiert. Wenn das nicht möglich ist, können vollständige, quellenbezogene KI-Vorschläge ausdrücklich als solche erscheinen. In der Vorschau sind Originalquellen anklickbar, einzelne Vorschläge entfernbar und verbleibende Plätze nachsuchbar. Ein Fehler löscht gefundene Vorschläge nicht. Bleiben Plätze offen, kann man weitere Treffer suchen oder bewusst einen Teilplan übernehmen. Erst Bestätigung speichert die Rezepte und Mahlzeiten; vorhandene Rezepte werden verknüpft und nicht erneut angelegt. Dabei werden Mengen über die gewünschte Portionszahl im Wochenbedarf umgerechnet. Ernährungsform, Allergene, Garzeiten, Mengen und Einschränkungen sind vor der Bestätigung eigenständig zu kontrollieren. Online und mit Modellzugriff auf web_search erforderlich. Wochenbedarf berücksichtigt verknüpfte, ungekochte Mahlzeiten und zieht Vorräte und offene Einkäufe ab. „Gekocht“ reduziert passende Bestände nach MHD, höchstens bis null. Auch ältere Bestände werden berücksichtigt. Abgelaufene Lebensmittel vorher prüfen und bei Bedarf entfernen.

**Einkauf.** Die Zuordnung zu Abteilungen basiert auf lokalen Wortregeln und kann verändert werden. Gekaufte Produkte abhaken und „Abgehakte leeren & in Vorrat“ wählen. Alle abgehakten Produkte wandern direkt in den gemeinsamen Vorrat; offene Einträge bleiben stehen. Eine Ausgabe kann optional separat erfasst werden. Die Übernahme legt je Einkauf eine eindeutige Vorratsposition an (kein doppelter Import bei gleichzeitiger Bedienung). Ältere Positionen mit MHD werden nicht überschrieben. Bei Bon-Erkennung bereits erfasste Produkte auslassen. Nur neue Bestände übernehmen, weil eine Fotoerkennung vorhandene Produkte nicht sicher von neu gekauften unterscheiden kann. Der Scanner fragt Produktdaten bei [Open Food Facts](https://world.openfoodfacts.org/) ab, Lizenz ODbL. EAN alternativ eintippen. Mengen und MHD selbst überprüfen. Bei unbekannten Produkten manuell erfassen.

**Vorrat.** Es gibt nur eine gemeinsame Ansicht; bisherige Einträge sämtlicher Lagerorte erscheinen dort unverändert mit ihren Mengen, Einheiten und MHD. Neue Einträge benötigen keine Lagerortwahl. „Resteverwertung“ öffnet den Assistenten für Ernährungsform, Vorlieben, Gerichtart (einschließlich Backen), gewünschte Zutaten, Ausschlüsse, Portionen, Zeitlimit und MHD-Priorität. Standardmäßig sollen nur geeignete vorhandene Zutaten (und Leitungswasser) genutzt werden; bei gewählter Erlaubnis sind bis zu drei zusätzliche Zutaten möglich und separat ausgewiesen. Offensichtliche Nichtlebensmittel und Einträge mit zurückliegendem MHD werden für KI-Vorschläge ausgefiltert. Das ersetzt keine manuelle Prüfung der Lebensmittelqualität. Die Schnittstelle prüft die vorgeschlagenen Zutaten und Mengen gegen den übermittelten Bestand. Ergebnisse vor allem auf Allergene, Garzeiten, Mengen und Lebensmittelsicherheit selbst prüfen. Ein Vorschlag lässt sich als editierbarer Rezeptentwurf übernehmen, später einplanen und kochen. Das Vorschlagen oder Speichern allein verbraucht keinen Vorrat.

**Putzplan.** Aufgaben Philipp, Leonie oder beiden zuweisen, Fälligkeitsdatum und Erinnerungszeit wählen, Push pro Aufgabe aktivieren oder deaktivieren. Bei wiederkehrenden Aufgaben erzeugt Abhaken den nächsten Termin mit gleicher Uhrzeit und Einstellung. Das alte Vorkommnis bleibt als erledigt sichtbar. Fälligkeit und Tag der serverseitigen Erinnerung orientieren sich an Europe/Berlin. Nach 1, 7 und 30 Tagen folgen bei weiterhin offenen Aufgaben weitere Erinnerungen. Push muss auf jedem Gerät zusätzlich aktiviert sein.

## 8 · Abnahme vor dem Alltag

| Test | Erwartung |
|---|---|
| Zwei getrennte Geräte | Jeweils der richtige Name, kein Netlify-Login |
| Auf A Reis hinzufügen | B sieht den Eintrag ohne Neuladen. Bei fehlendem Realtime zusätzlich Abgleich beim App-Fokus und alle 60 Sekunden im Vordergrund |
| A offline, B online | Verschiedene Einträge bleiben nach Wiederverbindung erhalten. Bei widersprüchlichen Änderungen desselben Eintrags erscheint eine Auswahl |
| Ausgabe 23,55 €, Philipp zahlt, Anteil 75 % | Leonie schuldet Philipp 5,89 €. Nach Ausgleich 0 €. Testbuchungen anschließend entfernen |
| Rezept 200 g Reis, Lager 100 g, zwei Portionen | Für zwei Personen fehlen 100 g. Nach Übernahme erzeugt die zweite Prüfung keinen zusätzlichen Bedarf |
| Rezept fotografieren | Zwei Seiten eines Rezeptes erfassen, Angaben prüfen und speichern. Auf dem zweiten Gerät öffnen, Portionen anpassen und Wochenbedarf übertragen |
| Websuche, Link, KI-Idee, neuer KI-Wochenplan | 7 oder 14 Mahlzeiten entsprechend Auswahl, vorhandene passende Rezepte bevorzugt, Webquellen anklickbar, Teilfehler führt nicht zum Verlust bereits gefundener Vorschläge, andere Mahlzeiten bleiben erhalten |
| Vorratsfoto, Bon und EAN | Ergebnisse prüfbar, Name und Menge korrigierbar, Ausgabe separat bestätigen |
| Zwei Personen haken Einkäufe ab und leeren gleichzeitig | Gekaufte Positionen einmalig im Vorrat, offene Einkäufe unverändert, bisherige Vorräte erhalten |
| Resteverwertung mit drei bekannten Lebensmitteln | Vorschläge aus verfügbaren Mengen, zusätzliche Zutaten nur nach Erlaubnis, Rezeptentwurf erst nach Bestätigung gespeichert |
| Push aktivieren, Aufgabe für heute mit Uhrzeit in 5–10 Minuten eintragen | Sofortige Testmeldung zur Aktivierung, dann Fälligkeitsmeldung an zuständige Person; App darf geschlossen sein. Bei weiterer Nichterledigung folgen Hinweise nach 1, 7 und 30 Tagen. Erledigt oder deaktiviert: keine weiteren Hinweise |

Falls etwas ausbleibt, Netlify Function Logs und Supabase Logs prüfen. 401 bedeutet meist fehlende Anmeldung, 403 fehlende Mitgliedschaft, 429 Verbrauchslimit oder fehlende charge-Funktion. Bei Zeitüberschreitung der Wochenplanung die Laufzeitgrenze des Hosts und das gewählte Modell prüfen. Bei leerer Seite nach Versionswechsel zuerst ausstehende Änderungen synchronisieren, exportieren und dann alle Tabs schließen und erneut öffnen. Die App exportiert JSON zur Sicherung. Ein automatisches Wiederherstellen per Oberfläche ist nicht enthalten.

## 9 · Architektur und lokale Tests

- React und TypeScript, Vite, Lucide, idb, Supabase JS und ZXing. Die Browser-App nutzt keine externen Skript-CDNs. npm sperrt die Paketstände in package-lock.json.
- Supabase Auth, Postgres mit Row Level Security und Realtime. Das Datenmodell ist für genau einen privaten Haushalt ausgelegt. Eine versionierte JSON-Zeile, Vergleich je Eintrags-ID, Versionsprüfung beim Schreiben und erneutes Lesen bei konkurrierendem Update. Die App begrenzt den gemeinsamen Datensatz auf circa 3,4 MB, die Datenbank auf 4 MB inklusive JSON-Formatierung. Eigene kleine Rezeptbilder zählen mit. Bei Wachstum Bilder entfernen oder Links nutzen. Änderungen übertragen den gesamten Haushalt. Regelmäßig exportieren. Keine Ende-zu-Ende-Verschlüsselung.
- Netlify Functions mit serverseitiger Mitgliedsprüfung. undici, ipaddr.js und parse5 für den eingeschränkten HTTPS-Import mit Adressprüfung pro Weiterleitung und Größenlimit. web-push für Benachrichtigungen. OpenAI Responses API und Open Food Facts sind externe Dienste. Die Hosting-Konten, Domain, Schlüssel, Tarifwahl und Abrechnung bleiben bei euch.
- Lokaler Start mit Node 24 und npm über npm ci und npm run dev. Ohne Variablen stehen die lokalen Abläufe zur Verfügung. Für Serverfunktionen die Produktionsumgebung oder Netlify Dev mit eigenen Variablen verwenden. Keine lokalen Produktivschlüssel ins Repository aufnehmen.
- npm test prüft Geschäftslogik, Eingabegrenzen und die SQL-Datei mit PGlite. npm run build führt den TypeScript-Check, Vite-Build und die Offline-Paketierung aus. npm audit prüft die gesperrten Abhängigkeiten.
- Browserprüfungen in einer **frischen Arbeitskopie ohne .env oder produktive Variablen**. Python 3 mit playwright und installiertem Chromium erforderlich. CHROME auf den absoluten Browserpfad setzen und bash tests/run.sh ausführen. Die Tests starten zwei lokale HTTP-Server, wählen leere Browserprofile und nutzen für den zweiten Lauf lokal abgefangene HTTP-Antworten. Die App selbst enthält keine simulierten Dienste.
- Weitere Details und Grenzen in TESTS.md. Die Testdaten gehören ausschließlich zu den Tests.
