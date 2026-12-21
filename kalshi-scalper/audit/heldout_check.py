# Trend rule and learning strategy on 2026-11-23 to 2026-12-20. Run from kalshi-scalper after:
#   python backtest.py --days 52   and   python ai.py --days 52 --until 2026-11-23
import sys,glob,json,os,copy
sys.path.insert(0,'.')
from concurrent.futures import ProcessPoolExecutor
import backtest as b, ai
from pathlib import Path
from strategy import *
fees=Fees('quadratic',1); D='20261123'
def one(f):
    fs=sorted(glob.glob('data/history/windows-*.json')); i=fs.index(f); I={}
    for g in fs[max(0,i-1):i+2]: I.update((t,v/6000) for t,v in json.load(open(g.replace('windows','index'))))
    W=json.load(open(f)); r,pr=b.run(W,I,Config(),fees,seed=i)
    return W,{t:I[t] for w in W for k in('open','close') for t in (int(w[k])-1,) if t in I},r,pr,list(b.looks(W,I,120))
fs=[f for f in sorted(glob.glob('data/history/windows-*.json')) if f[-13:-5]>=D]
W,I,R,P,L=[],{},{},[],[]
with ProcessPoolExecutor(4) as e:
    for w,i,r,p,l in e.map(one,fs):
        W+=w; I.update(i); P+=p; L+=l
        for k,v in r.items(): R.setdefault(k,[]).extend(v)
b.check_settlement(W,I)
for k,v in R.items(): print(k,[round(x,2) for x in b.stats(v)],'paying 1c more',round(b.stats(v,.01)[2],2))
b.show_calibration(P)
# learning strategy
m=ai.Learner.load(Path('data/ai.json')); cfg=Config(); byw={}; money=1000.; times=dict.fromkeys(TIMES,0); bets=[]; low=money; peak=money; dd=0
for w,t,bk,s,p in L: byw.setdefault(w['close'],(w,[]))[1].append((t,bk,s,p))
for end in sorted(byw):
    w,ls=byw[end]; up=w['result']=='yes'; slot=min(times,key=times.get); xs=[]; ideas={}; bet=None; rg=[tuple(r) for r in w['ranges']]
    mine=[l for l in ls if time_of(end-l[0])==slot]
    for l in ls:
        t,bk,s,p=l; x=ai.features(bk,p,s); left=end-t
        if .05<bk.mid/ONE<.95: xs.append(x)
        c3=[('trend rule',hold_signal(cfg,bk,p,s.sigma,s.moves,fees,rg)[0]),('own idea',m.want(cfg,bk,x,fees,rg)[0])]
        if mine and l is mine[-1]: c3.append(('best guess',m.guess(cfg,bk,x,rg)[0]))
        for src,q in c3:
            if not q: continue
            side=q[0]; px=bk.ask if side==1 else bk.bid; c=(px if side==1 else ONE-px)/ONE; k=m.kinds_of(src,'BTC',side,c,left,x)
            pn=(up==(side==1))-c-fees.per_contract(px,True)
            if src!='best guess': ideas.setdefault(src,(k,pn))
            if bet is None and time_of(left)==slot and (src=='best guess' or not m.avoid(k)):
                n=1 if src=='best guess' else m.size(k,c,money); bet=(end,side,px,pn,n,src,slot)
    if bet: times[slot]+=1; bets.append(bet); money+=bet[3]*bet[4]; peak=max(peak,money); dd=max(dd,1-money/peak); low=min(low,money)
    m.learn_odds(xs,up)
    for k,pn in ideas.values(): m.learn_bet(k,pn)
print('\nLEARN: $1000 ->',round(money,2),'lowest',round(low,2),'worst drop',f'{dd:.0%}','bets',len(bets),times)
for lab,ix in (('idea',5),('time',6)):
    for v in sorted({x[ix] for x in bets}):
        g=[x for x in bets if x[ix]==v]; print(f'{v:12}',[round(z,2) for z in b.stats([x[:4] for x in g])],'contracts',sum(x[4] for x in g),'$',round(sum(x[3]*x[4] for x in g),2))
print('real ideas by time',{t:[round(z,2) for z in b.stats([x[:4] for x in bets if x[6]==t and x[5]!='best guess'])] for t in TIMES})
print(m.lessons())
