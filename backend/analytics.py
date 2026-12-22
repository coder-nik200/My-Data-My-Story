import numpy as np, pandas as pd
CORE=["Sleep","Fitness","Study","Coding","University","Other"]
SCORES={"feeling":{"Excellent":5,"Good":4,"Neutral":3,"Low":2,"Stressed":1},
 "satisfaction":{"Very Satisfied":5,"Satisfied":4,"Neutral":3,"Unsatisfied":2,"Very Unsatisfied":1},
 "energy":{"High":3,"Medium":2,"Low":1}}
WEIGHTS={"TPI":.15,"AAI":.20,"PhAI":.15,"SRI":.20,"TUI":.15,"EI":.10,"DCI":.05}

def indices(logs,start=None,end=None):
    ok=[l for l in logs if all(k in l["activities"] for k in CORE)
        and 0<sum(l["activities"][k] for k in CORE)<=1440]
    if not ok: return {"valid_days":0}
    df=pd.DataFrame([{k:l["activities"][k] for k in CORE} for l in ok],index=pd.to_datetime([l["date"] for l in ok]))
    total=df.sum(axis=1)
    expected=pd.date_range(start or df.index.min(),end or df.index.max())
    means=df.mean()
    sc=[np.mean([m[l[f]] for l in ok if l[f] in m]) if any(l[f] in m for l in ok) else np.nan for f,m in SCORES.items()]
    r={"TPI":means.Coding,"AAI":means.Study+means.University,"PhAI":means.Fitness,"SRI":means.Sleep,
       "ABI":(1440-total).mean(),"TUI":total.mean(),"EI":np.mean(sc),"DCI":100*len(df)/len(expected)}
    r["PAI"]=sum(w*r[k] for k,w in WEIGHTS.items())
    z=(df-means)/df.std().replace(0,np.nan)
    return {"valid_days":len(df),**{k:None if np.isnan(v) else round(float(v),2) for k,v in r.items()},
      "missing_dates":[str(d.date()) for d in expected.difference(df.index)],
      "outliers":[{"date":str(d.date()),"activity":c,"minutes":int(df.at[d,c])} for c in CORE for d in z.index[z[c].abs()>3]]}
