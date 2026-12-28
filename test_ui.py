from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
 p=b.new_page(viewport={'width':390,'height':844},locale='de-DE')
 p.set_default_timeout(3000)
 errors=[]
 p.on('pageerror',lambda e: errors.append(str(e)))
 p.on('dialog',lambda d:d.accept())
 def click(n):p.get_by_role('button',name=n,exact=True).first.click()
 def field(n,v):p.get_by_label(n,exact=True).first.fill(v)
 def page(n):
  click('Menü');p.locator('nav').get_by_role('button',name=n,exact=True).click()
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
 def save():click('Speichern');p.wait_for_timeout(120)
 p.goto(os.getenv('URL','http://localhost:4181'))
 p.wait_for_selector('h1')
 p.wait_for_timeout(450);p.screenshot(path='/tmp/ui.png')
 page('Finanzen')
 click('Ausgabe');field('Bezeichnung','Markt');field('Betrag in Euro','23.55');click('75/25');save()
 assert '5,89' in p.inner_text('body')
 click('Ausgleich buchen');save();assert 'Alles ausgeglichen' in p.inner_text('body')
 page('Vorräte');click('Vorrat');field('Bezeichnung','Reis');field('Menge','100');p.get_by_label('Einheit').select_option('g');save()
 page('Rezepte');click('Rezept');field('Bezeichnung','Reispfanne');p.locator('textarea').first.fill('200 g Reis\n2 Stück Eier');save()
 p.get_by_text('Reispfanne').first.click();click('Einplanen');save()
 page('Essensplan');click('Wochenbedarf');click('Zum Einkauf')
 page('Einkauf');assert '100 g' in p.inner_text('body'),p.inner_text('body')
 click('Abhaken');click('In Vorräte übernehmen');click('Vorräte übernehmen');click('Schließen')
 page('Aufgaben');click('Aufgabe');field('Bezeichnung','Bad putzen');p.get_by_label('Wiederholung').select_option('Wöchentlich');save();click('Abhaken')
 assert p.inner_text('body').count('Bad putzen')==2
 page('Einstellungen');click('Verteilung, Budgets & Abteilungen');click('25/75');field('Gesamt','450');save()
 click('Darstellung');p.reload();p.wait_for_selector('h1')
 assert '23,55' in p.inner_text('body')
 p.set_viewport_size({'width':1280,'height':850});page('Essensplan');assert p.locator('.food').count()==14
 click('Nächste Woche');assert 'Reispfanne' not in p.inner_text('body')
 click('Vorige Woche');p.get_by_text('Reispfanne').first.click();click('Kopieren');p.locator('.food:not(.filled)').first.click()
 assert p.inner_text('body').count('Reispfanne')==2
 p.evaluate('navigator.serviceWorker.ready.then(()=>true)')
 p.context.set_offline(True);p.reload();p.wait_for_selector('h1');page('Einkauf');click('Einkauf');field('Bezeichnung','<script>alert(1)</script>');save();p.reload();page('Einkauf');assert '<script>' in p.inner_text('body')
 assert not errors,errors
 print('UI OK')
