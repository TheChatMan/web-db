#!/usr/bin/env python3
"""WCAG contrast check for per-state theme tokens. Fails (exit 1) if any required pair is below its threshold."""
import json,sys
def lin(c):
    c/=255; return c/12.92 if c<=0.03928 else ((c+0.055)/1.055)**2.4
def L(h):
    h=h.lstrip('#'); r,g,b=[int(h[i:i+2],16) for i in (0,2,4)]
    return 0.2126*lin(r)+0.7152*lin(g)+0.0722*lin(b)
def cr(a,b):
    la,lb=sorted([L(a),L(b)],reverse=True); return (la+0.05)/(lb+0.05)
def mix(h,k,base='#000000'):  # k = share of h
    h=h.lstrip('#'); b=base.lstrip('#')
    return '#'+''.join(f'{round(int(h[i:i+2],16)*k+int(b[i:i+2],16)*(1-k)):02X}' for i in (0,2,4))
NEUTRAL=json.load(open(__file__.replace('contrast.py','states.json')))['neutrals']
def checks(s):
    p,a=s['primary'],s['accent']; n=NEUTRAL
    dark_bg=mix(p,0.40,'#050807')
    return [
     ('cream text on primary (hero body, buttons)',n['cream'],p,4.5),
     ('accent on primary (hero headline, 24px+ bold)',a,p,4.5),
     ('ink on accent (button label, Check)',n['ink'],a,4.5),
     ('primary on cream (links, headings on page)',p,n['cream'],4.5),
     ('primary on white card',p,'#FFFFFF',4.5),
     ('muted text on cream',n['muted'],n['cream'],4.5),
     ('ink on cream (body)',n['ink'],n['cream'],4.5),
     ('accent on dark-mode bg (links, buttons)',a,dark_bg,4.5),
     ('ink on accent in dark mode (button label)',n['ink'],a,4.5),
     ('cream on dark-mode bg (body)',n['creamdark'],dark_bg,4.5),
    ]
if __name__=='__main__':
    d=json.load(open(__file__.replace('contrast.py','states.json'))); bad=0
    for k,s in d['states'].items():
        print(f"\n== {k} ({s['label']}): primary {s['primary']}  accent {s['accent']}")
        for name,f,b,t in checks(s):
            r=cr(f,b); ok=r>=t; bad+=not ok
            print(f"  {'PASS' if ok else 'FAIL'}  {r:5.2f}:1 (need {t})  {name}")
    st=d['status']
    print('\n== status colors (fixed for every state, not themeable)')
    for k,v in st.items():
        for name,f,b,t in [(k+' icon: white on fill','#FFFFFF',v['fill'],3.0),(k+' text: ink on tint',v['ink'],v['bg'],4.5),(k+' text: ink on white',v['ink'],'#FFFFFF',4.5),(k+' text: ink on dark-mode tint',v['inkdark'],v['bgdark'],4.5),(k+' icon: dark on dark-fill',d['neutrals']['darkbg'],v['filldark'],3.0)]:
            r=cr(f,b); ok=r>=t; bad+=not ok; print(f"  {'PASS' if ok else 'FAIL'}  {r:5.2f}:1 (need {t})  {name}")
    sys.exit(1 if bad else 0)
