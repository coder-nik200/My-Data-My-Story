import os, tempfile
import pandas as pd
os.environ["DATABASE_URL"]="sqlite:///test.db"
if os.path.exists("test.db"): os.remove("test.db")
from fastapi.testclient import TestClient
from app import app
c=TestClient(app)
def test_import_and_crud():
    fixture=tempfile.NamedTemporaryFile(suffix=".xlsx",delete=False)
    fixture.close()
    cols=["Date","Sleep (min)","Fitness (min)","Study (min)","Coding (min)","Class (min)","Classes Attended","Other Activities (min)",
          "Day's Feeling","Satisfaction Level","Energy Level","Notes"]
    rows=[]
    import datetime as dt
    for i in range(111):
        rows.append([dt.date(2026,1,1)+dt.timedelta(days=i),480,30,60,120,90,2,660,"Good","Satisfied","High","fixture"])
    df=pd.DataFrame(rows,columns=cols)
    with pd.ExcelWriter(fixture.name,engine="openpyxl") as writer:
        pd.DataFrame([[None]*8 for _ in range(4)]).to_excel(writer,sheet_name="Daily Log",header=False,index=False)
        df.to_excel(writer,sheet_name="Daily Log",startrow=4,index=False)
    f=open(fixture.name,"rb").read()
    up=lambda q="":c.post("/api/data/import"+q,files={"file":("a.xlsx",f)}).json()
    p=up(); assert p["valid"]==111 and c.get("/api/daily-logs").json()==[]
    print(p, up("?confirm=true")["valid"]); assert up("?confirm=true")["skipped_duplicates"]==111
    print(c.get("/api/dashboard/summary").json())
    d={"date":"2027-01-01","activities":{"Coding":60}}
    i=c.post("/api/daily-logs",json=d).json()["id"]
    assert c.post("/api/daily-logs",json=d).status_code==409
    d["activities"]["Coding"]=90
    assert c.put(f"/api/daily-logs/{i}",json=d).json()["total"]==90
    assert c.delete(f"/api/daily-logs/{i}").status_code==204

def test_auth_and_new_analytics_endpoints():
    registered=c.post("/api/auth/register",json={
        "email":"analyst@example.com","password":"secure123","name":"Analyst"
    })
    assert registered.status_code==201
    token=registered.json()["token"]
    me=c.get("/api/auth/me",headers={"Authorization":f"Bearer {token}"})
    assert me.status_code==200 and me.json()["email"]=="analyst@example.com"
    assert c.get("/api/analytics/consistency").status_code==200
    assert c.get("/api/analytics/insights").status_code==200
    assert c.get("/api/reports/weekly").status_code==200
    assert c.get("/api/reports/monthly").status_code==200
