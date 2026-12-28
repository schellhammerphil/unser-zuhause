"""Two-device contract test for the unified inventory, task time, and leftover ideas.
HTTP responses are controlled test fixtures, no real OpenAI/Supabase account or push delivery.
"""
from playwright.sync_api import sync_playwright
from datetime import date,timedelta
import os,re
now=date.today(); tomorrow=(now+timedelta(days=1)).isoformat(); old_date=(now-timedelta(days=1)).isoformat()
legacy=[{'type':'stock','id':'rice','name':'Reis','qty':200,'unit':'g','store':'Kühlschrank','date':tomorrow},{'type':'stock','id':'tomatoes','name':'Tomaten','qty':2,'unit':'Stück','store':'Gefrierschrank'},{'type':'stock','id':'flour','name':'Mehl','qty':500,'unit':'g','store':'Vorratsschrank'},{'type':'stock','id':'expired','name':'Alte Milch','qty':1,'unit':'l','store':'Kühlschrank','date':old_date}]
bought=[{'type':'shop','id':'eggs','name':'Eier','qty':4,'unit':'Stück','dept':'Kühlregal','done':True},{'type':'shop','id':'soap','name':'Spülmittel','qty':1,'unit':'Stück','dept':'Drogerie & Haushalt','done':True}]
open_item={'type':'shop','id':'banana','name':'Banane','qty':1,'unit':'Stück','dept':'Obst & Gemüse','done':False}
legacy_task={'type':'task','id':'oldtask','name':'Alte Aufgabe','date':tomorrow,'person':'Philipp','repeat':'Einmal'}
shared={'version':0,'data':{x['id']:x for x in [*legacy,*bought,open_item,legacy_task]},'id':1}; requests=[];errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    def device(name):
        context=browser.new_context(viewport={'width':390,'height':844},service_workers='block');p=context.new_page();p.set_default_timeout(12000)
        p.on('pageerror',lambda e: errors.append(str(e)));p.on('dialog',lambda d:d.dismiss())
        def route(r):
            req=r.request
            def answer(x,status=200):r.fulfill(status=status,json=x,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,GET,PATCH,OPTIONS'})
            if req.method=='OPTIONS':return answer({})
            if '/auth/v1/token' in req.url:return answer({'access_token':'x.y.z','refresh_token':'abc','expires_in':3600,'token_type':'bearer','user':{'id':name,'aud':'authenticated','email':name+'@example.com'}})
            if '/members?' in req.url:return answer([{'id':name,'person':name}])
            if '/house?' in req.url:
                if req.method=='GET':return answer(shared)
                data=req.post_data_json
                if data['version']!=shared['version']+1:return answer([])
                shared.update(data);return answer([{'version':shared['version']}])
            return answer({})
        p.route('https://isolated.supabase.co/**',route);p.route_web_socket('wss://isolated.supabase.co/**',lambda ws:None)
        def ai(r):
            req=r.request.post_data_json;requests.append(req);assert req['action']=='leftovers';q=req['input'];assert q['preferences']['kind']=='Backen';assert q['preferences']['diet']=='Vegetarisch';assert q['preferences']['persons']==2;assert q['preferences']['extras']==False;assert q['mustUse']==['flour'];assert {x['id'] for x in q['stock']}=={'rice','tomatoes','flour','purchase:eggs'};assert not any('store' in x for x in q['stock']);assert all(x['name']!='Spülmittel' for x in q['stock'])
            if len(requests)==1:return r.fulfill(status=422,json={'error':'Test: KI zeitweise nicht erreichbar.'})
            return r.fulfill(json={'items':[{'name':'Ofenfladen','servings':2,'minutes':25,'category':'Backen','ingredients':'200 g Mehl\n2 Stück Eier','instructions':'Mehl und Eier mit etwas Wasser verrühren und im Ofen backen.','used':[{'stockId':'flour','name':'Mehl','qty':200,'unit':'g'},{'stockId':'purchase:eggs','name':'Eier','qty':2,'unit':'Stück'}],'missing':[]}]})
        p.route('**/.netlify/functions/house',ai);p.goto('http://127.0.0.1:4184');p.locator('[name=email]').fill(name+'@example.com');p.locator('[name=pw]').fill('contracttest');p.get_by_text('Anmelden').click();p.get_by_text('Hallo '+name+'!').wait_for();p.get_by_text('Synchronisiert',exact=True).wait_for();return p
    def click(p,n):p.get_by_role('button',name=n,exact=True).first.click()
    def nav(p,n):click(p,'Menü');p.locator('nav').get_by_role('button',name=n,exact=True).click();assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    a=device('Philipp');b=device('Leonie');nav(a,'Vorrat')
    for x in legacy:a.get_by_text(x['name'],exact=True).wait_for()
    assert a.get_by_role('button',name='Kühlschrank',exact=True).count()==0
    nav(a,'Einkauf');click(a,'Abgehakte leeren & in Vorrat');a.get_by_text('Synchronisiert',exact=True).wait_for();assert shared['data']['banana']==open_item and 'eggs' not in shared['data'] and 'soap' not in shared['data']
    assert shared['data']['purchase:eggs']['qty']==4 and shared['data']['purchase:soap']['store']=='Vorrat';assert shared['data']['rice']==legacy[0];assert a.get_by_role('button',name='Abgehakte leeren & in Vorrat',exact=True).count()==0
    b.evaluate('window.dispatchEvent(new Event("focus"))');nav(b,'Vorrat');b.get_by_text('Eier',exact=True).wait_for();b.get_by_text('Spülmittel',exact=True).wait_for()
    nav(a,'Aufgaben');a.get_by_text(re.compile('09:00 Uhr')).first.wait_for();click(a,'Aufgabe');a.get_by_label('Bezeichnung',exact=True).fill('Müll rausbringen');a.get_by_label('Fällig am',exact=True).fill(tomorrow);a.get_by_label('Erinnerungszeit (Europe/Berlin)').fill('18:25');a.get_by_label('Zuständig').select_option('Leonie');a.get_by_label('Wiederholung').select_option('Wöchentlich');assert a.get_by_label('Push-Erinnerung für diese Aufgabe').is_checked();click(a,'Speichern');a.get_by_text('Synchronisiert',exact=True).wait_for();task=next(x for x in shared['data'].values() if x['type']=='task' and x['name']=='Müll rausbringen');assert task['remindAt']=='18:25' and task['reminderEnabled'] and task['person']=='Leonie'
    b.evaluate('window.dispatchEvent(new Event("focus"))');nav(b,'Aufgaben');row=b.locator('.row').filter(has_text='Müll rausbringen');row.get_by_text(re.compile('18:25 Uhr')).wait_for();row.get_by_role('button',name='Abhaken',exact=True).click();b.get_by_text('Synchronisiert',exact=True).wait_for();assert shared['data'][task['id']]['done'];next_tasks=[x for x in shared['data'].values() if x['type']=='task' and x['name']=='Müll rausbringen' and not x.get('done')];assert len(next_tasks)==1 and next_tasks[0]['remindAt']=='18:25' and next_tasks[0]['date']==(now+timedelta(days=8)).isoformat()
    a.evaluate('window.dispatchEvent(new Event("focus"))');nav(a,'Vorrat');before={k:v for k,v in shared['data'].items() if v['type']=='stock'};click(a,'Resteverwertung');click(a,'Backen');click(a,'Vegetarisch');click(a,'Weiter');a.get_by_role('group',name='Bevorzugte Vorratszutaten').get_by_text('Mehl',exact=True).click();assert a.get_by_text('1 ausgewählt',exact=False).count()==1;click(a,'Kochideen finden');a.get_by_role('alert').wait_for();click(a,'Neue Ideen');a.get_by_text('Ofenfladen',exact=True).wait_for();assert shared['data'].get('Ofenfladen') is None;assert before=={k:v for k,v in shared['data'].items() if v['type']=='stock'};assert a.get_by_text('Keine weiteren Lebensmittel angegeben').count()==1;click(a,'Rezept prüfen & übernehmen');a.get_by_text('KI-Rezeptidee – bitte prüfen').wait_for();a.get_by_label('Bezeichnung',exact=True).fill('Unser Ofenfladen');click(a,'Speichern');a.get_by_text('Synchronisiert',exact=True).wait_for();recipe=next(x for x in shared['data'].values() if x['type']=='recipe' and x['name']=='Unser Ofenfladen');assert recipe['sourceNote']=='KI-Resteverwertung aus Vorrat' and recipe['servings']==2;assert before=={k:v for k,v in shared['data'].items() if v['type']=='stock'};b.evaluate('window.dispatchEvent(new Event("focus"))');nav(b,'Rezepte');b.get_by_text('Unser Ofenfladen',exact=True).wait_for();assert not errors,errors
    print('Unified inventory, checked purchases, scheduled task fields, recurrence, leftovers retry and two-user recipe sync OK')
