from analytics import indices
def day(d,**a): return {"date":d,"activities":{"Sleep":480,"Fitness":30,"Study":60,"Coding":120,"University":90,"Other":100,**a},"feeling":"Good","satisfaction":"Satisfied","energy":"High"}
def test_formulas():
    r=indices([day("2026-01-01"),day("2026-01-03",Coding=0)])
    want={"TPI":60,"AAI":150,"PhAI":30,"SRI":480,"ABI":620,"TUI":820,"EI":3.67,"DCI":66.67}
    assert all(r[k]==v for k,v in want.items())
    assert r["PAI"]==round(.15*60+.2*150+.15*30+.2*480+.15*820+.1*11/3+.05*200/3,2)
    assert r["missing_dates"]==["2026-01-02"]
def test_incomplete_and_empty():
    x=day("2026-01-01"); del x["activities"]["Sleep"]
    assert indices([x])=={"valid_days":0}
