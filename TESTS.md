# Prüfbericht · Unser Zuhause 1.0

## Automatisierte Abdeckung

Die Tests unter tests/ sind reproduzierbar. Die Anleitung in README.md beschreibt Voraussetzungen und Aufruf.

- 11 Node-Tests. Cent-Rundung für 101 Schieberstellungen und Gegenbuchungen, Monatsende im Schaltjahr, Wochenwechsel, Liter und Kilogramm, Abteilung, getrennte und konkurrierende Änderungen einschließlich Löschung und verschachtelter Budgets, JSON-LD und fehlendes Recipe, blockierte URLs und lokale Adressen, verweigerte API-Aufrufe, Bildung einer signierten Push-Anfrage mit temporären Testschlüsseln.
- PostgreSQL über PGlite im Node-Test. Frisches Schema zweimal installiert, Rollen und auth.uid lokal nachgebildet. Anonyme Rolle ohne Lesezugriff, dritte Identität ohne Lese- und Schreibzugriff, Geräte und Verbrauchszähler gesperrt. Erster Nutzer speichert, zweiter liest, ungültige Version wird zurückgewiesen.
- Chromium mit Playwright. Kleine Ansicht 390 × 844 und Desktop 1280 × 850. Kostenanteil, Ausgleich, Vorrat, Rezept, Plan, Warenbedarf, Abhaken, Übernahme, Aufgabenserie, Einstellungen, dunkle Darstellung, Neuladen, getrennte Wochen, Kopieren, Offline-Neustart und Eingabe von HTML als Text.
- Zwei getrennte Browserprofile mit dem echten Supabase-Client und lokal beantworteten HTTP-Anfragen. Eine Änderung offline und eine weitere online, Zusammenführung und erneutes Lesen beim Fokuswechsel. Dieser Test prüft die Client-Logik. Die WebSocket-Verbindung zum echten Supabase-Dienst ist davon ausgenommen.
- Produktionsbuild mit TypeScript, Netlify-Funktionspakete mit zip-it-and-ship-it, Paketprüfung mit npm audit und Archivprüfung. Vite kann Hinweise zur nicht benötigten use-client-Direktive von Lucide ausgeben.

## Grenzen

Keine Veröffentlichung oder Änderung an externen Konten. Kein Live-Test von Supabase Auth, Realtime-WebSockets, API-Abrechnung, OpenAI-Bildanalyse und Websuche, beliebigen Rezept-Websites, Hardwarekamera, Open Food Facts oder Push-Zustellung und Zeitplan. Kein Test auf physischen iPhones, keine unabhängige Sicherheitszertifizierung und kein Lasttest. Ein erfolgreicher Paketcheck schließt unbekannte Fehler nicht aus.

Die Abnahmetabelle in README.md ist für das echte Produktionsprojekt gedacht. Erst nach dieser Prüfung persönliche Belege und produktive Daten eintragen.
