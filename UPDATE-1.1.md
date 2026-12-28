# Unser Zuhause 1.1 – Update der bereits laufenden App

Dieses Update ergänzt den Fotoimport für Rezepte und enthält die erforderliche JSON-Korrektur für die OpenAI-API. Es behält die bisherigen Datenstrukturen und Funktionen bei. Die fünf geänderten Projektdateien können ohne Neuinstallation in das vorhandene Repository übernommen werden.

## 1. Vor dem Update

Beide Geräte online bringen und ausstehende Änderungen synchronisieren. Unter Einstellungen den vorhandenen Datenexport für eine Sicherung verwenden. Das bestehende GitHub-Repository und Netlify-Projekt weiterverwenden. Weder ein neues Supabase-Projekt anlegen noch das SQL-Schema erneut ausführen. Alle Netlify-Umgebungsvariablen unverändert lassen.

## 2. Dateien übernehmen (Mac, GitHub Desktop)

1. Die kleine Update-ZIP entpacken.
2. In GitHub Desktop das bestehende Unser-Zuhause-Repository auswählen. Unter Repository → Show in Finder den lokalen Projektordner öffnen. In dessen Hauptverzeichnis siehst du bereits app.tsx, package.json und die Ordner server und netlify.
3. Die folgenden fünf Dateien aus dem entpackten Update an derselben Stelle im lokalen Projektordner ersetzen. **Nur die Dateien kopieren, keine ganzen bestehenden Ordner ersetzen.** Darauf achten, dass `house.mjs` wirklich im Ordner `netlify/functions` liegt.

| Datei im Update | Ziel relativ zum vorhandenen Repository |
|---|---|
| app.tsx | app.tsx |
| package.json | package.json |
| package-lock.json | package-lock.json |
| server/lib.mjs | server/lib.mjs |
| netlify/functions/house.mjs | netlify/functions/house.mjs |

Die Anleitung selbst muss nicht kopiert werden. Diese fünf Dateien sind für das Update ausreichend. Keine anderen Dateien löschen, insbesondere public/sw.js, public/manifest.webmanifest und netlify/functions/reminder.mjs behalten.

4. In GitHub Desktop die Änderungen prüfen. Du solltest nur die fünf oben genannten Dateien (abzüglich ggf. unveränderter Dateien) sehen. Als Summary `Version 1.1 – Rezeptfotoimport` eingeben, Commit to main bzw. den vorhandenen Branch anklicken und Push origin wählen.
5. Netlify öffnet automatisch den Build, wenn der GitHub-Branch mit deinem Projekt verbunden ist. Im Deploys-Bereich warten, bis der neue Produktionsdeploy als Published angezeigt wird. Bei Fehlern den vollständigen Build-Log prüfen. Die vorhandenen Secret-Scanning-Ausnahmen beispielsweise für den öffentlichen Modellnamen beibehalten, nicht die gesamte Prüfung deaktivieren.
6. Die App auf beiden Geräten neu öffnen. Bei einer installierten PWA zunächst alle Fenster schließen und erneut öffnen, wenn noch die alte Version angezeigt wird. Vorher auf Synchronisierung achten. Unter Einstellungen sollte Version 1.1 stehen.

## 3. Rezept fotografieren

- Links oben das Menü öffnen, Rezepte auswählen und Rezept fotografieren antippen.
- Foto aufnehmen oder vorhandene Fotos auswählen. Bis zu vier Seiten eines einzigen Rezeptes können in der richtigen Reihenfolge gemeinsam erkannt werden. Die Fotos sollen scharf, hell und ohne Spiegelungen sein.
- Rezept erkennen antippen. Dazu werden die komprimierten Bilder über die bestehende Netlify-Funktion an die vorhandene OpenAI-Schnittstelle gesendet. Eine Internetverbindung ist erforderlich. Das bestehende KI-Tageslimit gilt weiterhin.
- Erkannte Angaben im Entwurf prüfen und gegebenenfalls korrigieren. Fehlende Portionen selbst angeben. Unbestimmte Mengen vor der Einkaufslistenberechnung korrigieren. Besonders Allergene, Garzeiten und Einheiten mit dem Original vergleichen. Optional ein separates Gerichtsfoto hinzufügen.
- Speichern. Das Rezept wird über Supabase mit dem anderen Konto geteilt. Über Einplanen in die Woche übernehmen und über Wochenbedarf die Einkaufsliste ergänzen.

Die Quellfotos verbleiben nicht im gemeinsamen Haushalt. Der optionale Gerichtsfoto-Upload ist davon getrennt. Auch ohne weiteres Bild ist das fertige Rezept vollständig nutzbar. Es fallen die üblichen OpenAI-API-Kosten für die Bild- und Textanalyse an, keine zusätzliche API oder neues Abo ist für diese Funktion notwendig.

## 4. Prüfung und Rückkehr

Die Node-Tests, der Produktionsbuild und Browser-Tests wurden in einer separaten Testumgebung durchgeführt. Die KI- und Supabase-Netzwerkantworten in den Integrationstests wurden lokal kontrolliert. Der Test mit echten Rezeptfotos und physischen Geräten in eurem Live-Projekt steht aus. Vite meldet beim Build Hinweise zur Lucide-Bibliothek und zur Bundlegröße, aber keine Buildfehler.

Wenn das Update im Alltag nicht funktioniert, den Deploy-Log und Function-Log in Netlify prüfen. Die App kann über den zuvor erfolgreichen Netlify-Deploy vorübergehend zurückgesetzt oder der Update-Commit in GitHub revertiert werden. Datenbank, Daten und Anmeldungen dabei nicht löschen oder zurücksetzen.
