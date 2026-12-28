# Unser Zuhause 1.2.1 – KI-Wochenplan mit Tagesauswahl

Dieses kumulative Update ist für die laufende Version 1.1 oder 1.2. Die Installation von 1.2 ist nicht erforderlich, wenn noch 1.1 verwendet wird. Die bestehende Rezeptfoto-Erkennung und ihre JSON-Korrektur bleiben erhalten. Am Supabase-Datenmodell, den bestehenden Benutzerkonten, Netlify-Einstellungen und API-Schlüsseln ist keine Änderung erforderlich.

## Sicher vorbereiten

1. Auf beiden Geräten synchronisieren und in Einstellungen bei Bedarf einen JSON-Datenexport erstellen.
2. GitHub Desktop öffnen und das bisherige Repository `unser-zuhause` auf Branch `main` auswählen. Auf **Fetch origin** klicken, falls **Pull origin** erscheint, zunächst die Änderungen abrufen. Vor dem Update sollte der Reiter Changes leer sein und es dürfen keine ausstehenden Merge-Konflikte vorhanden sein. Bereits eigene lokale Änderungen erst sichern und integrieren. Nicht von vorne beginnen und kein neues Repository erstellen.
3. Die angebotene Update-ZIP nach Downloads laden. Es werden nur die darin enthaltenen Projektdateien ergänzt oder überschrieben. Andere Dateien wie `netlify/functions/reminder.mjs`, `public/sw.js` und eure vorhandenen Git-Daten bleiben unangetastet.

## Update über das Terminal im geöffneten Repository (empfohlen auf dem Mac)

In GitHub Desktop im Menü Repository → Open in Terminal / Open in Command Line öffnen. Im Terminal zunächst `git status` ausführen; es muss sich um das richtige Projekt handeln, ohne unaufgelöste Konflikte oder ungesicherte Änderungen.

Die ZIP als Datei (nicht als bereits entpackten Ordner) in Downloads belassen und folgenden Befehl ausführen:

```bash
unzip -o "$HOME/Downloads/Unser-Zuhause-Update-1.2.1.zip" -d .
```

Falls die heruntergeladene Datei anders heißt oder an einem anderen Ort liegt, den Pfad entsprechend anpassen. `unzip` überschreibt ausschließlich Dateien aus dem Archiv und löscht keine weiteren Ordnerinhalte. Nicht ein komplettes netlify- oder server-Verzeichnis im Finder ersetzen.

Alternativ die ZIP entpacken und nur die folgenden Dateien an ihre relativen Zielpfade kopieren (mit denselben Dateinamen):

- app.tsx (ersetzen)
- week-plan.tsx (neu bei 1.1, ersetzen bei 1.2, im Hauptverzeichnis)
- styles.css (ersetzen)
- server/lib.mjs (ersetzen)
- netlify/functions/house.mjs (ersetzen)
- package.json (ersetzen)
- package-lock.json (ersetzen)
- UPDATE-1.2.1.md (Anleitung, optional im Repository)

Die ZIP enthält bewusst weder `node_modules` noch eigene Zugangsdaten, das Datenbankschema wird nicht neu ausgeführt. Die bisherigen übrigen Projektdateien müssen bleiben.

## Veröffentlichen

1. In GitHub Desktop im Reiter Changes prüfen, dass keine Datei als gelöscht (rotes Minus) aufgeführt wird, insbesondere nicht `netlify/functions/reminder.mjs`.
2. Als Summary `Version 1.2.1 – Tagesauswahl` eintragen, Commit to main und danach Push origin anklicken. Den Push über GitHub Desktop durchführen, da dort bereits die GitHub-Anmeldung eingerichtet ist.
3. Bei Netlify → Deploys prüfen, dass der neue Produktionsdeploy den Commit enthält und Published ist. Bei Bedarf App auf beiden Geräten schließen und neu öffnen oder die Produktionsadresse in einem privaten Browserfenster testen. Unter Einstellungen steht Version 1.2.1.

## Benutzung

Menü → Essensplan → gewünschte Woche → KI-Wochenplan. Drei Schritte durchführen. In Schritt 2 die gewünschten Tage antippen; standardmäßig sind alle sieben Tage gewählt. Die Schnellauswahlen Alle Tage, Mo–Fr, Wochenende und Keine Tage ändern die Auswahl. Mindestens ein Tag muss gewählt werden. Nur gewählte Tage und Mahlzeiten sind Ziele der Planung; bei drei Tagen mit Mittag- und Abendessen sind maximal sechs Mahlzeiten zu planen. Bei Bedarf bestehende ungekochte Mahlzeiten zum Ersetzen freigeben. Standardmäßig bleiben sie erhalten. Für beide Mahlzeiten einer noch leeren Woche werden bei Auswahl aller Tage 14 Gerichte geplant, für nur Mittagessen oder Abendessen sieben. Gekochte Mahlzeiten und nicht ausgewählte Tage oder Mahlzeiten bleiben unverändert.

Der Plan priorisiert geeignete gespeicherte Rezepte. Für übrige Plätze erfolgt eine echte Online-Rezeptrecherche mit überprüften Quellenlinks. Aus zugänglichen Recipe-JSON-LD-Angaben werden Rezepte direkt importiert. Wenn ein direkter Import nicht möglich ist, kann ein quellenbezogener KI-Vorschlag angezeigt werden (mit entsprechendem Hinweis). Unbekannte Mengen oder Portionen werden nicht absichtlich ergänzt; die tatsächliche Identität und Eignung von Rezepten muss dennoch geprüft werden. Keine Zusicherung von Allergenfreiheit oder bestimmten Nährwerten.

Die Vorschau zeigt Fortschritt, vorhandene/online gefundene Rezepte, Quellen und offene Plätze. Einzelne Vorschläge können entfernt und die offenen Plätze erneut gesucht werden. Erst nach Kontrolle und ausdrücklicher Bestätigung werden sie in Supabase gespeichert. Danach Wochenbedarf öffnen, um die benötigten Zutaten in die Einkaufsliste einzutragen. Bei Teilfehlern bleiben bereits gefundene Daten im geöffneten Assistenten bis zum Schließen erhalten; ein Entwurf wird nicht im gemeinsamen Haushalt gespeichert. Bei einem Konflikt mit neu geänderten Mahlzeiten wird das Speichern blockiert und um Neuplanung gebeten.

## Kosten und Fehler

Die bisherige Einstellung AI_LIMIT gilt weiterhin. Ein Plan umfasst kürzere KI-Abfragen statt einer einzigen sehr langen: bei komplett leerer Rezeptdatenbank typischerweise fünf Webabfragen für 14 Mahlzeiten, zusätzlich ggf. bis zu zwei automatische Nachsuchen pro Durchlauf. Vorhandene Rezepte werden in Gruppen von bis zu 50 abgefragt; je nach Sammlung können mehrere Auswahlabfragen anfallen. Jeder KI-Aufruf zählt separat; Websuche kann zusätzliche API-Kosten verursachen. Seitenimporte zählen zum normalen API-Limit. Nicht mehrere Versuche gleichzeitig starten. Bei erreichtem Tageslimit entweder später erneut versuchen oder das bewusst gewählte bestehende Limit prüfen. Die API-Verbindung bleibt dieselbe, verwendet das bisherige Modell und setzt echtes web_search voraus.

20 automatisierte Node-Tests, Produktionsbuild und Browser-Integrationstests für die bestehende App, Rezeptfotos und den Wochenplan mit 14 Mahlzeiten sowie drei individuell ausgewählte Tage mit Schutz der anderen Tage und Mahlzeiten wurden lokal geprüft. Die Netzwerkantworten der externen Dienste waren in den Tests kontrolliert; ein Live-Test mit eurem OpenAI-Konto, Netlify und echten Rezept-Websites ist noch erforderlich. Die App arbeitet nicht mit simulierten Vorschlägen in Produktion. Bei fehlenden Webresultaten oder unvollständigen Antworten wird kein erfundener Platzhalter gespeichert. Bei Bedarf bitte die konkrete Fehlermeldung im Dialog und Netlify Function Logs (ohne Geheimnisse) weitergeben.
