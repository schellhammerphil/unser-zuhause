# Unser Zuhause – Update auf Version 1.3
Für bestehende Installationen mit Version 1.2 oder 1.2.1. Die Version enthält auch die Auswahl einzelner Tage im KI-Wochenplan. Alle übrigen bisherigen Funktionen bleiben enthalten.

## 1. Sicherung vorbereiten

- In der App unter Einstellungen die vorhandenen Haushaltsdaten exportieren. Den Export privat aufbewahren **nicht** auf GitHub hochladen. Beide Geräte sollten synchronisiert sein, bevor das Update installiert wird.
- In GitHub Desktop das bestehende Repository `unser-zuhause` öffnen. Über Fetch origin / Pull origin die aktuelle Version herunterladen. Offene lokale Änderungen vorher prüfen und sichern. Keinen Merge-Konflikt übergehen.
- Supabase, Netlify und die vorhandenen beiden Accounts bleiben bestehen. Keine neuen Projekte und keine neuen API-Schlüssel erforderlich.

## 2. Supabase einmalig erweitern (vor dem Deployment)

1. Das Update-ZIP herunterladen. Die darin enthaltene Datei `migrations/1.3-reminders.sql` mit einem Texteditor öffnen. Alternativ die separat bereitgestellte SQL-Datei mit identischem Inhalt verwenden.
2. https://supabase.com/dashboard öffnen und **das bereits verwendete Projekt** auswählen.
3. Links SQL Editor anklicken, New query auswählen.
4. Den gesamten Inhalt der Migrationsdatei kopieren, in die neue Abfrage einfügen und Run anklicken. Erfolgreich bedeutet üblicherweise „Success. No rows returned“.
5. Optional prüfen: `select to_regclass('public.reminder_deliveries') as reminder_table;` muss die neue Tabelle ausgeben.

Die Migration erstellt nur den privaten Erinnerungsverlauf und die zugehörige atomare Reservierungsfunktion. Sie löscht keine Haushaltsdaten. Bei versehentlicher Wiederholung ist die Migration idempotent. **Nicht schema.sql erneut ausführen**, keine Tabellen löschen. Bei einem SQL-Fehler zuerst die Meldung prüfen und nicht deployen.

## 3. Dateien aktualisieren, ohne bestehende Ordner zu löschen

Das Update-ZIP ist ein Datei-Overlay. Die vollständige ZIP-Version wird nur für Neuinstallationen benötigt.

1. Das unveränderte Update-ZIP im Ordner Downloads lassen. Falls Safari automatisch entpackt, die ZIP-Datei aus dem Papierkorb zurückholen oder nach Rechtsklick auf den Download erneut laden.
2. In GitHub Desktop das bestehende Repository wählen. Repository → Open in Terminal.
3. Mit `git status` überprüfen, dass keine nicht gespeicherten Änderungen oder Merge-Konflikte vorliegen.
4. Genau diesen Befehl ausführen:

```bash
unzip -o "$HOME/Downloads/Unser-Zuhause-Update-1.3.zip" -d .
```

Der Punkt steht für das bereits geöffnete Repository. Der Befehl ersetzt ausschließlich die im Update enthaltenen Dateien. Unterordner werden ergänzt, nicht gelöscht. Falls macOS einen abweichenden Namen (z. B. „(1)“) verwendet, passe den Dateinamen an. Den Befehl keinesfalls in einem fremden Projekt ausführen.
5. Zurück zu GitHub Desktop: Im Reiter Changes die ersetzten und neuen Dateien kontrollieren. Es sollen keine unerwartet gelöschten Dateien angezeigt werden. Als Summary „Version 1.3 – Vorrat, Aufgaben, Resteverwertung“ eintragen und Commit to main wählen.
6. Push origin. Bei Netlify das **bestehende** Projekt unter Deploys öffnen und auf den neuen veröffentlichten Produktionsdeploy warten. In der Functions-Liste müssen house und reminder vorhanden sein. reminder hat den Zeitplan alle fünf Minuten. Bestehende Environment Variables unverändert behalten.
7. App auf beiden Geräten schließen und wieder öffnen. Bei altem Service-Worker zuerst ausstehende Änderungen synchronisieren und sichern. Erst wenn die Daten sicher synchronisiert sind, bei Bedarf Browsercache/App-Websitedaten aktualisieren; keine ungesicherten Offline-Daten löschen.

## 4. Neue Funktionen nutzen

**Einkauf und Vorrat:** Käufe abhaken → „Abgehakte leeren & in Vorrat“. Offene Einkäufe bleiben erhalten. Alle gekauften Einträge wandern direkt in den einen Vorrat. Auf Wunsch lässt sich eine Ausgabe separat erfassen. Jeder Einkauf erhält seine eigene Bestandsposition, sodass bisherige MHD und Mengen erhalten und doppelte Einträge beim gleichzeitigen Leeren vermieden werden. Alle alten Lagerorte werden gemeinsam angezeigt. Es werden keine vorhandenen Vorräte gelöscht.

**Aufgaben:** Datum, Uhrzeit, zuständige Person und Push festlegen. Ältere Aufgaben ohne Uhrzeit verwenden 09:00 Uhr. Bei weiterhin offenen Aufgaben sind Erinnerung am Fälligkeitstag und nach 1, 7 und 30 Tagen jeweils zur gewählten deutschen Ortszeit vorgesehen. Erledigen oder Deaktivieren verhindert weitere Hinweise. Bei verpassten Serverläufen wird nur die zuletzt erreichte Stufe nachgeholt. Wiederholungsaufgaben übernehmen die Uhrzeit und Einstellung.

Push auf beiden Geräten in Menü → Einstellungen aktivieren. Auf dem iPhone muss die App vom Home-Bildschirm gestartet und das Mitteilungsrecht erteilt sein. Test: Aufgabe für dich selbst heute mit einer Uhrzeit in 5–10 Minuten speichern (synchronisiert), danach App schließen. Der Server prüft alle fünf Minuten; in der Regel erfolgt der Versand im nächsten Prüfintervall, zuzüglich möglicher Provider-/Geräteverzögerungen. Bei vielen gleichzeitig fälligen Ereignissen oder Dienstunterbrechung kann es länger dauern. Exakte Minuten oder Empfang sind nicht garantiert. MHD- und Budgethinweise bleiben täglich ab 08:00 Uhr Ortszeit. Alte offene Aufgaben können beim ersten Lauf bereits eine überfällige Erinnerungsstufe auslösen. Der Server-Zeitplan benötigt keine KI. Bis zu 288 Prüfungen pro Tag können Netlify-Kontingent verbrauchen; Nutzung und Tarif im Dashboard kontrollieren.

**Resteverwertung:** Menü → Vorrat → Resteverwertung. In zwei Schritten auswählen, was du kochen oder backen möchtest, Ernährungsform, Vorlieben, Zeit, Portionen, gewünschte Vorräte, Ausschlüsse, optional bald fällige Lebensmittel und ob weitere Zutaten erlaubt sind. Standardmäßig vorhandene Zutaten plus Wasser, bei ausdrücklicher Erlaubnis bis zu drei zusätzliche Zutaten. Offensichtliche Haushaltswaren und Vorräte mit zurückliegendem MHD werden nicht als geeignete Zutaten vorgeschlagen. Die tatsächliche Qualität, Allergene und sichere Zubereitung immer selbst prüfen. Die KI erstellt plausible eigene Ideen; nicht jeder Vorschlag stammt von einer Rezeptseite. Die Schnittstelle prüft verwendete Vorratspositionen und verfügbare Mengen. Wenn ein Vorschlag gefällt: als Rezeptentwurf übernehmen, prüfen und speichern. Auf Wunsch im Wochenplan verwenden. Vorschlag und Speichern ändern den Bestand nicht. Der vorhandene „Gekocht“-Ablauf kann später Mengen abziehen.

## 5. Geprüft / noch auf euren Geräten zu prüfen

26 automatisierte Node-Tests, Produktionsbuild, lokale Netlify-Function-Paketierung und Browser-Integration (inklusive zwei Nutzer) erfolgreich. Alte Wochenplan- und Fotofunktionen mitgetestet. Keine echte Nutzung eurer Konten oder kostenpflichtigen KI; keine Live-Zustellung der Pushs und kein echtes Produktionsdeployment ausgeführt. Siehe TESTS.md und README.md für Details. Nach Veröffentlichung unbedingt Einkauf, Aufgabe und eine Resteverwertung auf der echten App ausprobieren.

Bei Fehlern Netlify-Logs von house (KI) bzw. reminder (Push) und Supabase-Logs prüfen. Den vorherigen erfolgreichen Netlify-Deploy kann man bei Bedarf wieder veröffentlichen; die additive SQL-Migration kann bestehen bleiben. Bestehende Einträge bleiben in Supabase erhalten, soweit keine manuellen Löschungen durchgeführt werden.
