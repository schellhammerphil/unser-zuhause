"""Isolated two-user UI and API contract, no live keys or services."""
from playwright.sync_api import sync_playwright
from datetime import date,timedelta
import os,re
start=date.today()-timedelta(days=date.today().weekday())
day=lambda n:(start+timedelta(days=n)).isoformat()
key=lambda n,s:day(n)+'-'+str(s)
local={'type':'recipe','id':'local1','name':'Bohnenreis','servings':2,'minutes':20,'ingredients':'200 g Reis\n2 Stück Eier','instructions':'Reis und Eier garen.','fav':True}
local2={'type':'recipe','id':'local2','name':'Linsensuppe','servings':2,'minutes':25,'ingredients':'200 g Linsen','instructions':'Linsen kochen.'}
cooked={'type':'meal','id':key(1,0),'date':day(1),'slot':0,'name':'Schon gekocht','cooked':True,'servings':2}
dinner={'type':'meal','id':key(0,1),'date':day(0),'slot':1,'name':'Abend bleibt','servings':2}
original={r['id']:r for r in [local,local2,cooked,dinner]}
shared={'version':0,'data':dict(original),'id':1}
requests=[]; errors=[];web_calls=0;scenario=1
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
    def device(name):
        c=browser.new_context(viewport={'width':390,'height':844},service_workers='block');p=c.new_page();p.set_default_timeout(12000)
        p.on('pageerror',lambda e: errors.append(str(e)))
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
        def week(r):
            global web_calls
            req=r.request.post_data_json;requests.append(req);a=req['action'];x=req['input']
            if a=='week_select':
                assert x['preferences']['diet']=='Vegetarisch' and 'Proteinreich' in x['preferences']['focus']
                assert x['preferences']['persons']==3
                assert x['preferences']['avoid']=='Erdnüsse'
                assert all('image' not in y for y in x['recipes'])
                if scenario==1:assert all(y['key'].endswith('-0') for y in x['slots'])
                return r.fulfill(json={'items':[{'slot':x['slots'][0]['key'],'recipeId':'local1'},{'slot':x['slots'][1]['key'],'recipeId':'local2'}]})
            if a=='week_web':
                web_calls+=1
                assert len(x['slots'])<=3 and x['preferences']['persons']==3
                if scenario==1:assert all(y['key'].endswith('-0') for y in x['slots'])
                assert any(y['name']=='Bohnenreis' for y in x['exclude'])
                # Simulate one temporary API failure after local planning. Retry should preserve both local meals.
                if web_calls==1:return r.fulfill(status=422,json={'error':'Test: Websuche vorübergehend nicht verfügbar.'})
                slots=x['slots'][:-1] if web_calls==2 else x['slots']  # Simulate partial answer on retry; auto-retry fills remainder.
                return r.fulfill(json={'items':[{'slot':s['key'],'url':'https://example.org/recipe/'+s['key']+('-neu' if scenario==3 else ''),'name':'Web '+s['key']+(' neu' if scenario==3 else ''),'servings':2,'minutes':20,'ingredients':'200 g Tomaten','instructions':'Tomaten garen.'} for s in slots]})
            if a=='import':
                if x.endswith(day(3)+'-0'): # one unsupported page exercises explicit sourced suggestion fallback
                    return r.fulfill(status=422,json={'error':'Kein strukturiertes Rezept gefunden.'})
                return r.fulfill(json={'name':'Import '+x.split('/')[-1],'servings':2,'minutes':25,'ingredients':'200 g Tomaten','instructions':'Tomaten zubereiten.','url':x})
            return r.fulfill(status=400,json={})
        p.route('**/.netlify/functions/house',week)
        p.goto('http://127.0.0.1:4184');p.locator('[name=email]').fill(name+'@example.com');p.locator('[name=pw]').fill('contracttest');p.get_by_text('Anmelden').click();p.get_by_text('Hallo '+name+'!').wait_for();p.get_by_text('Synchronisiert',exact=True).wait_for();return p
    def click(p,n):p.get_by_role('button',name=n,exact=True).click()
    def nav(p,n):click(p,'Menü');p.locator('nav').get_by_role('button',name=n,exact=True).click()
    a=device('Philipp');b=device('Leonie');nav(a,'Essensplan');click(a,'KI-Wochenplan');click(a,'Vegetarisch');click(a,'Proteinreich');a.get_by_label('Unverträglichkeiten oder Zutaten vermeiden (optional)').fill('Erdnüsse');click(a,'Weiter');click(a,'Nur Mittagessen');a.get_by_label('Portionen pro Mahlzeit').select_option('3');click(a,'30 Min.');click(a,'Weiter');a.get_by_text('6 Mahlzeiten werden geplant').wait_for();assert a.evaluate('document.documentElement.scrollWidth <= innerWidth');click(a,'Plan erstellen');a.get_by_text('2 von 6 Mahlzeiten',exact=True).wait_for();a.get_by_role('alert').wait_for();assert shared['data']==original;click(a,'Fehlende 4 Mahlzeiten suchen');a.get_by_text('6 von 6 Mahlzeiten',exact=True).wait_for();a.get_by_role('button',name='Alle 6 Mahlzeiten übernehmen',exact=True).wait_for();assert a.get_by_role('button',name='Alle 6 Mahlzeiten übernehmen',exact=True).is_disabled();assert a.get_by_role('link',name='Originalrezept').count()==4;assert shared['data']==original
    a.get_by_label('Ich habe Rezepte, Zutaten, Allergene, Portionen sowie die gewünschten Vorgaben geprüft.').check();click(a,'Alle 6 Mahlzeiten übernehmen');a.get_by_text('Synchronisiert',exact=True).wait_for();data=shared['data'];assert data[cooked['id']]==cooked and data[dinner['id']]==dinner;assert sum(x['type']=='meal' and x['slot']==0 for x in data.values())==7;assert sum(x['type']=='recipe' for x in data.values())==6;assert all(data[t]['servings']==3 for t in (key(n,0) for n in range(7) if n!=1));assert data['local1']==local;assert data['local2']==local2;assert all(x.get('url','').startswith('https://example.org/recipe/') for x in data.values() if x['type']=='recipe' and x['id'] not in ['local1','local2']);assert sum(r['action']=='week_select' for r in requests)==1
    b.evaluate('window.dispatchEvent(new Event("focus"))');nav(b,'Essensplan');b.get_by_text('Bohnenreis',exact=False).first.wait_for();click(b,'Wochenbedarf');b.get_by_text('Zum Einkauf').wait_for();click(b,'Zum Einkauf');b.get_by_text('Synchronisiert',exact=True).wait_for();nav(b,'Einkauf');b.get_by_text('Reis',exact=True).wait_for();assert not errors,errors
    scenario=2
    click(a,'Nächste Woche');click(a,'KI-Wochenplan');click(a,'Vegetarisch');click(a,'Proteinreich');a.get_by_label('Unverträglichkeiten oder Zutaten vermeiden (optional)').fill('Erdnüsse');click(a,'Weiter');a.get_by_label('Portionen pro Mahlzeit').select_option('3');click(a,'30 Min.');click(a,'Weiter');a.get_by_text('14 Mahlzeiten werden geplant').wait_for();click(a,'Plan erstellen');a.get_by_text('14 von 14 Mahlzeiten',exact=True).wait_for(timeout=20000);a.get_by_label('Ich habe Rezepte, Zutaten, Allergene, Portionen sowie die gewünschten Vorgaben geprüft.').check();click(a,'Alle 14 Mahlzeiten übernehmen');a.get_by_text('Synchronisiert',exact=True).wait_for();assert all(key(n,slot) in shared['data'] for n in range(7,14) for slot in [0,1]);assert not errors,errors
    scenario=3
    # Replace only three selected dinners in an already fully planned week.
    start_request=len(requests); before=dict(shared['data'])
    click(a,'KI-Wochenplan');click(a,'Vegetarisch');click(a,'Proteinreich');a.get_by_label('Unverträglichkeiten oder Zutaten vermeiden (optional)').fill('Erdnüsse');click(a,'Weiter')
    a.get_by_text('7 von 7',exact=True).wait_for();click(a,'Mo–Fr');a.get_by_text('5 von 7',exact=True).wait_for();click(a,'Wochenende');a.get_by_text('2 von 7',exact=True).wait_for();click(a,'Alle Tage');a.get_by_text('7 von 7',exact=True).wait_for();click(a,'Keine Tage');a.get_by_text('0 von 7',exact=True).wait_for();assert a.get_by_role('button',name='Weiter',exact=True).is_disabled()
    group=a.get_by_role('group',name='Planungstage auswählen')
    for weekday in ['Montag','Mittwoch','Freitag']:
        group.get_by_role('button',name=re.compile('^'+weekday)).click()
    a.get_by_text('3 von 7',exact=True).wait_for();click(a,'Nur Abendessen');a.get_by_label('Portionen pro Mahlzeit').select_option('3');click(a,'30 Min.');click(a,'Weiter');a.get_by_label('Bereits geplante, noch nicht gekochte Mahlzeiten ersetzen').check();a.get_by_text('3 Mahlzeiten werden geplant').wait_for();a.get_by_text(re.compile('3 ausgewählte Tage')).wait_for();click(a,'Plan erstellen');a.get_by_text('3 von 3 Mahlzeiten',exact=True).wait_for(timeout=20000)
    selected={key(n,1) for n in [7,9,11]}
    for req in requests[start_request:]:
        if req['action'] in ['week_select','week_web']:assert all(t['key'] in selected for t in req['input']['slots'])
    assert shared['data']==before
    a.get_by_label('Ich habe Rezepte, Zutaten, Allergene, Portionen sowie die gewünschten Vorgaben geprüft.').check();click(a,'Alle 3 Mahlzeiten übernehmen');a.get_by_text('Synchronisiert',exact=True).wait_for()
    after=shared['data']
    for k,v in before.items():
        if k not in selected:assert after[k]==v, k
    assert all(after[k]!=before[k] and after[k]['servings']==3 for k in selected)
    assert not errors,errors
    print('Week planner 14 meals, three selected days with protected other slots, partial failure, retries, sources, persistence, two users and shopping OK')
