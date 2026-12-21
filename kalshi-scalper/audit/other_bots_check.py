# Other bots' published rules on the older BTC days. Run from kalshi-scalper: python audit/other_bots_check.py
import sys
sys.path.insert(0,'.')
import backtest as b
from strategy import *
W,I,fees=b.load('BTC',52,1795392000)  # windows before 2026-11-23
L=b.looks(W,I,120)
seen=set(); R={}
def bet(name,w,side,bk):
    if (name,w['close']) in seen: return
    seen.add((name,w['close'])); px=bk.ask if side==1 else bk.bid; c=(px if side==1 else ONE-px)/ONE
    R.setdefault(name,[]).append((w['close'],side,px,((w['result']=='yes')==(side==1))-c-fees.total(px,5,True)/5))
cfg=Config()
for w,t,bk,s,p in L:
    left=int(w['close'])-t; ph='early' if left>600 else 'mid' if left>300 else 'late'; m=bk.mid/ONE; fav=1 if m>=.5 else -1
    q,_=hold_signal(cfg,bk,p,s.sigma,s.moves,fees,[tuple(r) for r in w['ranges']])
    if q: bet(f'trend rule, {ph}',w,q[0],bk)
    # Krypt Trader default: favourite at 95c+, costing 98c or less, last 8 minutes
    c=(bk.ask if fav==1 else ONE-bk.bid)/ONE
    if left<=480 and max(m,1-m)>=.95 and c<=.98: bet('Krypt Trader rule',w,fav,bk)
    # Grokbot published coefficients: yes_mid, minutes_left, ret_1m
    z=-1.4661482082067465+1.5386895068624757*m+.06240924435099608*left/60-.8294242415838726*s.moves[60]
    g=1/(1+math.exp(-z))
    if .4<=bk.ask/ONE<=.65 and bk.ask-bk.bid<=200 and g-bk.ask/ONE>=.05: bet('Grokbot model, YES',w,1,bk)
    # simple-kalshi-bot: follow the 15-minute move
    if left<=840 and .1<=m<=.9: bet('simple-kalshi-bot 15-min momentum',w,1 if s.moves[900]>0 else -1,bk)
    # reedjacobp idea: favourites above 70c with 3+ minutes left
    if left>=180 and max(m,1-m)>.7 and c<=.95: bet('favourites over 70c',w,fav,bk)
    # SiddhaBasu baseline formula, 2% edge vs mid
    if abs(p-m)>=.02 and .05<m<.95: bet('SiddhaBasu formula, 2% edge',w,1 if p>m else -1,bk)
for k,v in R.items():
    n,win,a,lo,hi=b.stats(v); print(f"{k:36}{n:5} bets {win:4.0%} won {a:+6.2f}c  range {lo:+.2f} to {hi:+.2f}")
