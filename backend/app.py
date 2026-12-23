import io, os, datetime as dt, csv, hashlib, secrets
import pandas as pd
from fastapi import FastAPI, UploadFile, HTTPException, Depends, Response, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, ForeignKey, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column as col, relationship, Session

engine = create_engine(os.getenv("DATABASE_URL", "sqlite:///mdms.db"))
class Base(DeclarativeBase): pass
class Category(Base):
    __tablename__="categories"
    id: Mapped[int]=col(primary_key=True)
    name: Mapped[str]=col(unique=True)
class Log(Base):
    __tablename__="daily_logs"
    id: Mapped[int]=col(primary_key=True)
    date: Mapped[dt.date]=col(unique=True)
    feeling: Mapped[str|None]; satisfaction: Mapped[str|None]; energy: Mapped[str|None]
    classes: Mapped[int|None]; notes: Mapped[str|None]
    entries: Mapped[list["Entry"]]=relationship(cascade="all, delete-orphan")
class Entry(Base):
    __tablename__="entries"
    id: Mapped[int]=col(primary_key=True)
    log_id: Mapped[int]=col(ForeignKey("daily_logs.id"))
    category_id: Mapped[int]=col(ForeignKey("categories.id"))
    minutes: Mapped[int]
    category: Mapped[Category]=relationship()
class Goal(Base):
    __tablename__="goals"
    id: Mapped[int]=col(primary_key=True)
    name: Mapped[str]
    category: Mapped[str]
    target_minutes: Mapped[int]
    period: Mapped[str]
    start_date: Mapped[dt.date]
    end_date: Mapped[dt.date|None]=col(nullable=True)
    active: Mapped[bool]=col(default=True)
class ImportHistory(Base):
    __tablename__="import_history"
    id: Mapped[int]=col(primary_key=True)
    filename: Mapped[str]
    file_type: Mapped[str]
    total_rows: Mapped[int]
    imported_rows: Mapped[int]
    skipped_rows: Mapped[int]
    failed_rows: Mapped[int]
    status: Mapped[str]
    created_at: Mapped[dt.datetime]=col(default=lambda: dt.datetime.now(dt.timezone.utc))

class User(Base):
    __tablename__="users"
    id: Mapped[int]=col(primary_key=True)
    email: Mapped[str]=col(unique=True)
    password_hash: Mapped[str]
    name: Mapped[str|None]=col(nullable=True)
    created_at: Mapped[dt.datetime]=col(default=lambda: dt.datetime.now(dt.timezone.utc))

class Setting(Base):
    __tablename__="settings"
    id: Mapped[int]=col(primary_key=True)
    key: Mapped[str]=col(unique=True)
    value: Mapped[str]

TOKENS: dict[str,int]={}
Base.metadata.create_all(engine)

ACTS={"Sleep (min)":"Sleep","Fitness (min)":"Fitness","Study (min)":"Study","Coding (min)":"Coding","Class (min)":"University","Other Activities (min)":"Other"}
TEXT={"Day's Feeling":"feeling","Satisfaction Level":"satisfaction","Energy Level":"energy","Notes":"notes"}
app=FastAPI(title="My Data, My Story")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.getenv("FRONTEND_URL","http://localhost:3000")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health(): return {"status":"ok","database":"connected"}
def db():
    with Session(engine) as s: yield s

class AuthIn(BaseModel):
    email: str = Field(min_length=3,max_length=200)
    password: str = Field(min_length=6,max_length=200)
    name: str|None=None

def password_hash(password:str):
    return hashlib.pbkdf2_hmac("sha256",password.encode(),b"my-data-my-story",120000).hex()

def auth_user(authorization:str|None=None,s:Session|None=None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401,"Authentication required")
    token=authorization.removeprefix("Bearer ").strip()
    user_id=TOKENS.get(token)
    if not user_id or not s: raise HTTPException(401,"Invalid or expired session")
    user=s.get(User,user_id)
    if not user: raise HTTPException(401,"Invalid or expired session")
    return user

@app.post("/api/auth/register",status_code=201)
def register(data:AuthIn,s=Depends(db)):
    email=data.email.strip().lower()
    if s.scalar(select(User).where(User.email==email)):
        raise HTTPException(409,"Account already exists")
    user=User(email=email,password_hash=password_hash(data.password),name=data.name)
    s.add(user); s.commit(); s.refresh(user)
    token=secrets.token_urlsafe(32); TOKENS[token]=user.id
    return {"token":token,"user":{"id":user.id,"email":user.email,"name":user.name}}

@app.post("/api/auth/login")
def login(data:AuthIn,s=Depends(db)):
    user=s.scalar(select(User).where(User.email==data.email.strip().lower()))
    if not user or user.password_hash!=password_hash(data.password):
        raise HTTPException(401,"Invalid email or password")
    token=secrets.token_urlsafe(32); TOKENS[token]=user.id
    return {"token":token,"user":{"id":user.id,"email":user.email,"name":user.name}}

@app.post("/api/auth/logout")
def logout(authorization:str|None=Header(default=None)):
    if authorization and authorization.startswith("Bearer "):
        TOKENS.pop(authorization.removeprefix("Bearer ").strip(),None)
    return {"logged_out":True}

@app.get("/api/auth/me")
def auth_me(authorization:str|None=Header(default=None),s=Depends(db)):
    user=auth_user(authorization,s)
    return {"id":user.id,"email":user.email,"name":user.name}

class LogIn(BaseModel):
    date: dt.date
    activities: dict[str,int]
    feeling: str|None=None; satisfaction: str|None=None; energy: str|None=None
    classes: int|None=Field(None,ge=0); notes: str|None=None

class GoalIn(BaseModel):
    name: str
    category: str
    target_minutes: int=Field(gt=0)
    period: str
    start_date: dt.date
    end_date: dt.date|None=None
    active: bool=True

class CategoryIn(BaseModel):
    name: str = Field(min_length=1,max_length=80)

class AuthIn(BaseModel):
    email: str = Field(min_length=3,max_length=200)
    password: str = Field(min_length=6,max_length=200)
    name: str|None=None

class SettingIn(BaseModel):
    key: str = Field(min_length=1,max_length=80)
    value: str

def password_hash(password:str):
    return hashlib.pbkdf2_hmac("sha256",password.encode(),b"my-data-my-story",120000).hex()

def auth_user(authorization:str|None=None,s:Session|None=None):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401,"Authentication required")
    token=authorization.removeprefix("Bearer ").strip()
    user_id=TOKENS.get(token)
    if not user_id or not s: raise HTTPException(401,"Invalid or expired session")
    user=s.get(User,user_id)
    if not user: raise HTTPException(401,"Invalid or expired session")
    return user

def fill(s,log,d:LogIn):
    if any(m<0 or m>1440 for m in d.activities.values()) or sum(d.activities.values())>1440:
        raise HTTPException(422,"Durations must be 0-1440 minutes per day")
    for k,v in d.model_dump(exclude={"activities"}).items(): setattr(log,k,v)
    log.entries=[]
    for n,m in d.activities.items():
        c=s.scalar(select(Category).where(Category.name==n)) or Category(name=n)
        log.entries.append(Entry(category=c,minutes=m))
def out(l):
    a={}
    for e in l.entries: a[e.category.name]=a.get(e.category.name,0)+e.minutes
    return {"id":l.id,"date":l.date,"activities":a,"total":sum(a.values()),**{k:getattr(l,k) for k in ["feeling","satisfaction","energy","classes","notes"]}}
def find(s,i):
    l=s.get(Log,i)
    if not l: raise HTTPException(404,"Not found")
    return l
def query(s,start=None,end=None):
    q=select(Log).order_by(Log.date)
    if start:q=q.where(Log.date>=start)
    if end:q=q.where(Log.date<=end)
    return [out(l) for l in s.scalars(q)]

@app.get("/api/daily-logs")
def list_logs(start:dt.date|None=None,end:dt.date|None=None,limit:int|None=None,offset:int=0,s=Depends(db)):
    logs=query(s,start,end)
    if offset: logs=logs[offset:]
    if limit is not None: logs=logs[:max(0,limit)]
    return logs
@app.get("/api/daily-logs/{i}")
def get_log(i:int,s=Depends(db)): return out(find(s,i))
@app.post("/api/daily-logs",status_code=201)
def add(d:LogIn,s=Depends(db)):
    if s.scalar(select(Log).where(Log.date==d.date)): raise HTTPException(409,"Date already logged")
    l=Log(); fill(s,l,d); s.add(l); s.commit(); return out(l)
@app.put("/api/daily-logs/{i}")
def edit(i:int,d:LogIn,s=Depends(db)):
    l=find(s,i)
    if s.scalar(select(Log).where(Log.date==d.date,Log.id!=i)): raise HTTPException(409,"Date already logged")
    fill(s,l,d); s.commit(); return out(l)
@app.delete("/api/daily-logs/{i}",status_code=204)
def remove(i:int,s=Depends(db)): s.delete(find(s,i)); s.commit()

@app.post("/api/data/inspect")
def inspect_workbook(file:UploadFile):
    raw=file.file.read(5_000_001)
    if len(raw)>5_000_000: raise HTTPException(413,"File too large")
    try:
        excel=pd.ExcelFile(io.BytesIO(raw),engine="openpyxl")
        sheets=[]
        for name in excel.sheet_names:
            df=pd.read_excel(excel,sheet_name=name,header=None,nrows=25)
            sheets.append({"name":name,"rows":len(df),"columns":[str(c) for c in df.columns],
                           "sample":[{str(k):None if pd.isna(v) else str(v) for k,v in row.items()} for row in df.head(5).to_dict("records")]})
        return {"filename":file.filename,"sheets":sheets}
    except Exception as e:
        raise HTTPException(422,f"Cannot inspect workbook: {e}")

@app.post("/api/data/import")
def import_xlsx(file:UploadFile,confirm:bool=False,sheet:str="Daily Log",header_row:int=5,s=Depends(db)):
    raw=file.file.read(5_000_001)
    if len(raw)>5_000_000: raise HTTPException(413,"File too large")
    try:
        excel=pd.ExcelFile(io.BytesIO(raw),engine="openpyxl")
        sheets=excel.sheet_names
        chosen=sheet if sheet in sheets else ("Daily Log" if "Daily Log" in sheets else sheets[0])
        df=pd.read_excel(excel,sheet_name=chosen,header=max(0,header_row-1))
        normalized={str(c).strip().lower():c for c in df.columns}
        if "date" not in normalized:
            raise ValueError("A Date column was not found")
        df=df.rename(columns={normalized["date"]:"Date"})
        for standard,source in ACTS.items():
            if standard not in df.columns:
                matches=[c for c in df.columns if str(c).strip().lower()==source.lower() or str(c).strip().lower().startswith(source.lower())]
                if matches: df=df.rename(columns={matches[0]:standard})
        if not any(standard in df.columns for standard in ACTS):
            raise ValueError("No activity duration columns were found")
        df=df.dropna(subset=[standard for standard in ACTS if standard in df.columns],how="all")
    except Exception as e: raise HTTPException(422,f"Cannot read Daily Log: {e}")
    rows=[]; warn=[]; failed=0; skipped=0; seen=set(s.scalars(select(Log.date)))
    previous_date=None
    for i,r in df.iterrows():
        n=i+6; date=pd.to_datetime(r["Date"],errors="coerce")
        try:
            if pd.isna(date):
                if previous_date is not None:
                    date=pd.Timestamp(previous_date+dt.timedelta(days=1))
                    warn.append(f"row {n}: missing date inferred as {date.date()} from the adjacent records")
                else:
                    raise ValueError("missing or invalid date")
            else:
                date=pd.Timestamp(date)
            previous_date=date.date()
            acts={v:r[k] for k,v in ACTS.items() if pd.notna(r[k])}
            if any(x!=int(x) for x in acts.values()): raise ValueError("fractional minutes")
            cl=r.get("Classes Attended",r.get("Classes"))
            d=LogIn(date=date.date(),activities=acts,classes=None if pd.isna(cl) else int(cl),
                    **{v:None if k not in r or pd.isna(r[k]) else str(r[k]) for k,v in TEXT.items()})
            if d.date in seen: skipped+=1; continue
            l=Log(); fill(s,l,d); s.add(l); s.flush(); seen.add(d.date); rows.append(d.date)
            if (d.classes or 0)>10: warn.append(f"row {n}: {d.classes} classes attended looks wrong (kept)")
        except (ValueError,HTTPException) as e:
            failed+=1; warn.append(f"row {n}: {getattr(e,'detail',e)}")
    if confirm:
        s.add(ImportHistory(filename=file.filename or "workbook.xlsx",file_type="xlsx",
                            total_rows=len(df),imported_rows=len(rows),skipped_rows=skipped,
                            failed_rows=failed,status="completed"))
        s.commit()
    else:
        s.rollback()
    return {"committed":confirm,"valid":len(rows),"skipped_duplicates":skipped,"failed":failed,"warnings":warn}

@app.get("/api/dashboard/summary")
def summary(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    if not logs: return {"tracked_days":0}
    df=pd.DataFrame([l["activities"] for l in logs],index=pd.to_datetime([l["date"] for l in logs]))
    def streaks(n):
        cur=best=0
        for v in df.get(n,pd.Series(0,index=df.index)).asfreq("D").fillna(0):
            cur=cur+1 if v>0 else 0; best=max(best,cur)
        return {"current_at_last_record":cur,"longest":best}
    span=(df.index.max()-df.index.min()).days+1
    return {"tracked_days":len(df),"missing_days":span-len(df),"continuity_pct":round(100*len(df)/span,1),
        "total_hours":(df.sum()/60).round(1).to_dict(),"daily_avg_minutes":df.mean().round(1).to_dict(),
        "coding_streak":streaks("Coding"),"study_streak":streaks("Study")}

from analytics import indices
@app.get("/api/analytics/indices")
def get_indices(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)): return indices(query(s,start,end),start,end)

@app.get("/api/activities")
def activities(s=Depends(db)):
    colors={"Sleep":"#7c8cf8","Fitness":"#ef9d62","Study":"#f5c66a","Coding":"#69c7ad","University":"#dd72a9","Other":"#8e98b8"}
    return [{"id":c.id,"name":c.name,"color":colors.get(c.name,"#8e98b8"),"active":True} for c in s.scalars(select(Category).order_by(Category.name))]

@app.post("/api/activities",status_code=201)
def add_activity(d:CategoryIn,s=Depends(db)):
    if s.scalar(select(Category).where(Category.name==d.name.strip())):
        raise HTTPException(409,"Activity already exists")
    category=Category(name=d.name.strip()); s.add(category); s.commit(); s.refresh(category)
    return {"id":category.id,"name":category.name,"active":True}

@app.put("/api/activities/{i}")
def edit_activity(i:int,d:CategoryIn,s=Depends(db)):
    category=s.get(Category,i)
    if not category: raise HTTPException(404,"Activity not found")
    duplicate=s.scalar(select(Category).where(Category.name==d.name.strip(),Category.id!=i))
    if duplicate: raise HTTPException(409,"Activity already exists")
    category.name=d.name.strip(); s.commit()
    return {"id":category.id,"name":category.name,"active":True}

@app.delete("/api/activities/{i}",status_code=204)
def remove_activity(i:int,s=Depends(db)):
    category=s.get(Category,i)
    if not category: raise HTTPException(404,"Activity not found")
    if s.scalar(select(Entry).where(Entry.category_id==i)):
        raise HTTPException(409,"Activity has recorded entries and cannot be deleted")
    s.delete(category); s.commit()

@app.get("/api/settings")
def get_settings(s=Depends(db)):
    return {row.key:row.value for row in s.scalars(select(Setting))}

@app.put("/api/settings")
def update_settings(data:dict[str,str],s=Depends(db)):
    for key,value in data.items():
        row=s.scalar(select(Setting).where(Setting.key==key))
        if row: row.value=str(value)
        else: s.add(Setting(key=key,value=str(value)))
    s.commit()
    return get_settings(s)

@app.get("/api/dashboard/trends")
def trends(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    return [{"date":l["date"],"total":l["total"],**l["activities"]} for l in logs]

@app.get("/api/dashboard/distribution")
def distribution(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    totals={}
    for l in logs:
        for k,v in l["activities"].items(): totals[k]=totals.get(k,0)+v
    return [{"name":k,"value":v} for k,v in sorted(totals.items(),key=lambda x:x[1],reverse=True)]

@app.get("/api/goals")
def list_goals(s=Depends(db)):
    result=[]
    for g in s.scalars(select(Goal).order_by(Goal.start_date)):
        logs=query(s,g.start_date,g.end_date)
        actual=sum(l["activities"].get(g.category,0) for l in logs)
        result.append({"id":g.id,"name":g.name,"category":g.category,"target_minutes":g.target_minutes,
                       "period":g.period,"start_date":g.start_date,"end_date":g.end_date,"active":g.active,
                       "actual_minutes":actual,"completion":round(100*actual/g.target_minutes,1)})
    return result

@app.post("/api/goals",status_code=201)
def add_goal(d:GoalIn,s=Depends(db)):
    g=Goal(**d.model_dump()); s.add(g); s.commit(); s.refresh(g)
    return {"id":g.id,**d.model_dump(),"actual_minutes":0,"completion":0}

@app.put("/api/goals/{i}")
def edit_goal(i:int,d:GoalIn,s=Depends(db)):
    g=s.get(Goal,i)
    if not g: raise HTTPException(404,"Not found")
    for k,v in d.model_dump().items(): setattr(g,k,v)
    s.commit(); return list_goals(s)[0] if False else d.model_dump()

@app.delete("/api/goals/{i}",status_code=204)
def remove_goal(i:int,s=Depends(db)):
    g=s.get(Goal,i)
    if not g: raise HTTPException(404,"Not found")
    s.delete(g); s.commit()

@app.get("/api/data/export")
def export_data(format:str="csv",start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    rows=[]
    categories=sorted({k for l in logs for k in l["activities"]})
    for l in logs:
        row={"Date":l["date"],"Feeling":l["feeling"] or "","Satisfaction":l["satisfaction"] or "",
             "Energy":l["energy"] or "","Classes":l["classes"] or ""}
        row.update({k:l["activities"].get(k,0) for k in categories})
        row["Notes"]=l["notes"] or ""; rows.append(row)
    df=pd.DataFrame(rows)
    if format=="xlsx":
        out=io.BytesIO(); df.to_excel(out,index=False); out.seek(0)
        return Response(content=out.read(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                        headers={"Content-Disposition":"attachment; filename=activity-data.xlsx"})
    text=df.to_csv(index=False)
    return Response(content=text,media_type="text/csv",headers={"Content-Disposition":"attachment; filename=activity-data.csv"})

@app.get("/api/data/import-history")
def import_history(s=Depends(db)):
    return [{"id":h.id,"filename":h.filename,"file_type":h.file_type,"total_rows":h.total_rows,
             "imported_rows":h.imported_rows,"skipped_rows":h.skipped_rows,"failed_rows":h.failed_rows,
             "status":h.status,"created_at":h.created_at} for h in s.scalars(select(ImportHistory).order_by(ImportHistory.created_at.desc()))]

@app.post("/api/data/import-csv")
def import_csv(file:UploadFile,confirm:bool=False,s=Depends(db)):
    raw=file.file.read(5_000_001)
    if len(raw)>5_000_000: raise HTTPException(413,"File too large")
    try:
        df=pd.read_csv(io.BytesIO(raw))
    except Exception as e:
        raise HTTPException(422,f"Cannot read CSV: {e}")
    date_col=next((c for c in df.columns if c.lower()=="date"),None)
    if not date_col: raise HTTPException(422,"CSV must contain a Date column")
    valid=0; failed=0; skipped=0; seen=set(s.scalars(select(Log.date)))
    warnings=[]
    for i,r in df.iterrows():
        try:
            date=pd.to_datetime(r[date_col],errors="coerce")
            if pd.isna(date): raise ValueError("missing or invalid date")
            acts={}
            for category in ["Sleep","Fitness","Study","Coding","University","Other"]:
                matches=[c for c in df.columns if c.lower().startswith(category.lower())]
                if matches and pd.notna(r[matches[0]]): acts[category]=int(r[matches[0]])
            d=LogIn(date=date.date(),activities=acts,
                     feeling=None if pd.isna(r.get("Feeling")) else str(r["Feeling"]),
                     satisfaction=None if pd.isna(r.get("Satisfaction")) else str(r["Satisfaction"]),
                     energy=None if pd.isna(r.get("Energy")) else str(r["Energy"]),
                     classes=None if pd.isna(r.get("Classes")) else int(r["Classes"]),
                     notes=None if pd.isna(r.get("Notes")) else str(r["Notes"]))
            if d.date in seen: skipped+=1; continue
            l=Log(); fill(s,l,d); s.add(l); s.flush(); seen.add(d.date); valid+=1
        except (ValueError,HTTPException) as e:
            failed+=1; warnings.append(f"row {i+2}: {getattr(e,'detail',e)}")
    if confirm:
        s.add(ImportHistory(filename=file.filename or "data.csv",file_type="csv",
                            total_rows=len(df),imported_rows=valid,skipped_rows=skipped,
                            failed_rows=failed,status="completed"))
        s.commit()
    else:
        s.rollback()
    return {"committed":confirm,"valid":valid,"skipped_duplicates":skipped,"failed":failed,"warnings":warnings}

@app.get("/api/data/backup")
def backup_database():
    database_url=os.getenv("DATABASE_URL","sqlite:///mdms.db")
    if not database_url.startswith("sqlite"):
        raise HTTPException(501,"Database backup is implemented for local SQLite deployments")
    path=database_url.replace("sqlite:///","",1)
    if not os.path.exists(path): raise HTTPException(404,"Database file not found")
    data=open(path,"rb").read()
    stamp=dt.datetime.now(dt.timezone.utc).strftime("%Y%m%d-%H%M%S")
    return Response(content=data,media_type="application/x-sqlite3",
                    headers={"Content-Disposition":f"attachment; filename=mdms-backup-{stamp}.db"})

@app.post("/api/data/restore")
def restore_database(file:UploadFile):
    database_url=os.getenv("DATABASE_URL","sqlite:///mdms.db")
    if not database_url.startswith("sqlite"):
        raise HTTPException(501,"Database restore is implemented for local SQLite deployments")
    raw=file.file.read(50_000_001)
    if len(raw)>50_000_000: raise HTTPException(413,"Backup file too large")
    path=database_url.replace("sqlite:///","",1)
    engine.dispose()
    with open(path,"wb") as target: target.write(raw)
    Base.metadata.create_all(engine)
    return {"restored":True,"bytes":len(raw)}

@app.get("/api/reports/summary")
def report_summary(format:str="json",start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    sm=summary(start,end,s)
    dist=distribution(start,end,s)
    payload={"title":"My Data, My Story — Personal Analytics Report","range":{"start":str(start) if start else str(logs[0]["date"]) if logs else None,
              "end":str(end) if end else str(logs[-1]["date"]) if logs else None},
             "tracked_days":len(logs),"summary":sm,"activity_distribution":dist,
             "generated_at":dt.datetime.now(dt.timezone.utc).isoformat()}
    if format!="pdf": return payload
    try:
        from reportlab.lib.pagesizes import letter
        from reportlab.pdfgen import canvas
    except ImportError:
        raise HTTPException(501,"PDF support requires reportlab")
    out=io.BytesIO(); c=canvas.Canvas(out,pagesize=letter)
    c.setTitle(payload["title"]); c.drawString(50,750,payload["title"])
    c.drawString(50,730,f"Coverage: {payload['range']['start']} to {payload['range']['end']}")
    c.drawString(50,710,f"Tracked days: {payload['tracked_days']}")
    y=680
    for item in dist:
        c.drawString(50,y,f"{item['name']}: {round(item['value']/60,1)} hours")
        y-=22
    c.save(); out.seek(0)
    return Response(content=out.read(),media_type="application/pdf",
                    headers={"Content-Disposition":"attachment; filename=personal-analytics-report.pdf"})

@app.get("/api/analytics/activity")
def activity_analytics(activity:str="Coding",start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    records=[{"date":l["date"],"minutes":l["activities"].get(activity,0),"total":l["total"]} for l in logs]
    values=[r["minutes"] for r in records]
    active=[v for v in values if v>0]
    span=(logs[-1]["date"]-logs[0]["date"]).days+1 if logs else 0
    return {
        "activity":activity,"tracked_days":len(logs),"active_days":len(active),"inactive_days":max(0,len(logs)-len(active)),
        "total_minutes":sum(values),"average_minutes":round(sum(values)/len(values),1) if values else 0,
        "active_day_average":round(sum(active)/len(active),1) if active else 0,
        "maximum_minutes":max(values) if values else 0,"minimum_active_minutes":min(active) if active else 0,
        "consistency_pct":round(100*len(active)/span,1) if span else 0,"records":records
    }

@app.get("/api/analytics/productivity")
def productivity(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    coding=[l["activities"].get("Coding",0) for l in logs]
    study=[l["activities"].get("Study",0) for l in logs]
    return {
        "coding_consistency":round(100*sum(v>0 for v in coding)/len(coding),1) if coding else 0,
        "study_consistency":round(100*sum(v>0 for v in study)/len(study),1) if study else 0,
        "average_tracked_minutes":round(sum(l["total"] for l in logs)/len(logs),1) if logs else 0,
        "coding_streak":summary(start,end,s)["coding_streak"],
        "study_streak":summary(start,end,s)["study_streak"],
        "goals":list_goals(s),
    }

@app.get("/api/analytics/historical")
def historical(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    months={}
    weekdays={name:{"minutes":0,"days":0} for name in ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]}
    names=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
    for l in logs:
        month=l["date"].strftime("%Y-%m")
        bucket=months.setdefault(month,{"month":month,"tracked_minutes":0,"days":0,"activities":{}})
        bucket["tracked_minutes"]+=l["total"]; bucket["days"]+=1
        for k,v in l["activities"].items(): bucket["activities"][k]=bucket["activities"].get(k,0)+v
        day=names[l["date"].weekday()]
        weekdays[day]["minutes"]+=l["total"]; weekdays[day]["days"]+=1
    weekday_rows=[{"day":k,"average_minutes":round(v["minutes"]/v["days"],1) if v["days"] else 0} for k,v in weekdays.items()]
    quality=indices(logs,start,end)
    return {"months":list(months.values()),"weekday_pattern":weekday_rows,"data_quality":{
        "tracked_days":len(logs),"missing_dates":quality.get("missing_dates",[]),
        "continuity_pct":summary(start,end,s).get("continuity_pct",0),"outliers":quality.get("outliers",[])
    }}

@app.get("/api/analytics/consistency")
def consistency(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    categories=sorted({name for log in logs for name in log["activities"]})
    values={}
    for name in categories:
        active=sum(1 for log in logs if log["activities"].get(name,0)>0)
        values[name]=round(100*active/len(logs),1) if logs else 0
    span=(logs[-1]["date"]-logs[0]["date"]).days+1 if logs else 0
    sm=summary(start,end,s)
    return {"tracked_days":len(logs),"span_days":span,"overall_continuity":sm.get("continuity_pct",0),
            "activity_consistency":values,"coding":sm.get("coding_streak"),"study":sm.get("study_streak")}

@app.get("/api/analytics/insights")
def insights(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    if len(logs)<7:
        return {"insights":[],"basis":{"tracked_days":len(logs),"minimum_valid_observations":7}}
    sm=summary(start,end,s)
    dist=distribution(start,end,s)
    result=[]
    if dist:
        result.append({"title":"Most tracked activity","value":dist[0]["name"],
                       "detail":f"{dist[0]['name']} accounts for {round(dist[0]['value']/60,1)} hours.",
                       "range":{"start":str(logs[0]['date']),"end":str(logs[-1]['date'])}})
    result.append({"title":"Tracking continuity","value":sm.get("continuity_pct",0),
                   "detail":f"Records cover {sm.get('continuity_pct',0)}% of the selected date span.",
                   "range":{"start":str(logs[0]['date']),"end":str(logs[-1]['date'])}})
    return {"insights":result,"basis":{"tracked_days":len(logs),"minimum_valid_observations":7}}

def report_payload(period:str,start,end,logs,s):
    sm=summary(start,end,s)
    dist=distribution(start,end,s)
    return {"period":period,"title":f"My Data, My Story — {period.title()} Report",
            "range":{"start":str(start) if start else str(logs[0]["date"]) if logs else None,
                     "end":str(end) if end else str(logs[-1]["date"]) if logs else None},
            "tracked_days":len(logs),"summary":sm,"activity_distribution":dist,
            "generated_at":dt.datetime.now(dt.timezone.utc).isoformat()}

@app.get("/api/reports/weekly")
def weekly_report(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    return report_payload("weekly",start,end,logs,s)

@app.get("/api/reports/monthly")
def monthly_report(start:dt.date|None=None,end:dt.date|None=None,s=Depends(db)):
    logs=query(s,start,end)
    return report_payload("monthly",start,end,logs,s)
