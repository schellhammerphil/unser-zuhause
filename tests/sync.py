"""Isolated API contract test. No remote project or account used."""
from playwright.sync_api import sync_playwright
import os,json,time
shared={'version':0,'data':{},'id':1}
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'),args=['--no-sandbox'])
 def device(name):
  p=b.new_page()
  p.set_default_timeout(6000)
  def route(r):
   req=r.request
   def respond(x,status=200):r.fulfill(status=status,json=x,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST,GET,PATCH,OPTIONS'})
   if req.method=='OPTIONS':return respond({})
   if '/auth/v1/token' in req.url:return respond({'access_token':'x.y.z','refresh_token':'abc','expires_in':3600,'token_type':'bearer','user':{'id':name,'aud':'authenticated','email':name+'@example.com'}})
   if '/members?' in req.url:return respond([{'id':name,'person':name}])
   if '/house?' in req.url:
    if req.method=='GET':return respond(shared)
    change=req.post_data_json
    if change['version']!=shared['version']+1:return respond([])
    shared.update(change)
    return respond([{'version':shared['version']}])
   respond({})
  p.route('https://isolated.supabase.co/**',route)
  p.route_web_socket('wss://isolated.supabase.co/**',lambda ws:None)
  p.goto('http://127.0.0.1:4184')
  p.locator('[name=email]').fill(name+'@example.com')
  p.locator('[name=pw]').fill('contracttest')
  p.get_by_text('Anmelden').click()
  p.get_by_text('Hallo '+name+'!').wait_for()
  p.get_by_text('Synchronisiert',exact=True).wait_for()
  return p
 a=device('Philipp');c=device('Leonie')
 def add(p,n):
  p.get_by_role('button',name='Einkauf',exact=True).first.click()
  p.get_by_label('Bezeichnung').fill(n)
  p.get_by_text('Speichern',exact=True).click()
  p.wait_for_timeout(400)
 a.context.set_offline(True)
 add(a,'Eier')
 assert shared['version']==0
 add(c,'Reis')
 assert shared['version']==1,shared
 a.context.set_offline(False)
 a.get_by_text('Synchronisiert',exact=True).wait_for()
 assert {x['name'] for x in shared['data'].values()}=={'Eier','Reis'},shared
 c.evaluate('window.dispatchEvent(new Event("focus"))')
 c.get_by_text('2 offen',exact=True).wait_for()
 print('Two-client sync OK')
