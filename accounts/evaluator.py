"""Isolated, loopback-only evaluator. Never deploy this process on a network."""
import os, secrets, json
from datetime import datetime, timedelta, timezone
from pathlib import Path
os.environ["PG_SECRET"]=secrets.token_hex(32)
import server as s

home=Path.home()/".pitaya-review"
home.mkdir(exist_ok=True)
s.app.config.update(DATABASE=str(home/"review.sqlite"),SESSION_COOKIE_NAME="pg_review",
    SESSION_COOKIE_SECURE=False,TRUSTED_HOSTS=["127.0.0.1"],LOCAL_MAIL=True)
def preview(email,purpose,code):
    s.g.preview=code
s.deliver=preview

def setup():
    result=s.app.test_cli_runner().invoke(args=["init"])
    if result.exception: raise result.exception
    with s.app.app_context(),s.db() as c:
        for role in ["admin","user"]:
            email=role+"@example.test"
            if c.execute("SELECT id FROM users WHERE email=?",(email,)).fetchone():continue
            pw=secrets.token_urlsafe(18)
            uid=c.execute("INSERT INTO users(email,password,role,verified) VALUES(?,?,?,1)",
                          (email,s.generate_password_hash(pw),role)).lastrowid
            u=c.execute("SELECT * FROM users WHERE id=?",(uid,)).fetchone()
            s.event(u,"register","Local evaluator account created")
            with (home/"logins.txt").open("a",encoding="utf8") as out:
                out.write(email+"    "+pw+"\n")

@s.app.after_request
def fixtures(response):
    if s.request.path=="/bridge.js" and response.status_code==200 and s.g.user["email"] in {"admin@example.test","user@example.test"}:
        samples=[dict(id=91001+i,timestamp=(datetime.now(timezone.utc)-timedelta(days=i)).isoformat(),
                 grade={"label":grade,"confidence":.88,"class":grade.lower().replace(" ","-")},disease=dict(name="Healthy",isHealthy=True,confidence=.91),
                 details=dict(size="Not measured",colorUniformity="Not measured",
                              surfaceCondition="Not assessed", modelUsed="Synthetic example"),
                 thumbnail="/assets/logo.png",notes="Synthetic evaluation sample "+str(i+1)) for i,grade in enumerate(["Grade A","Grade B","Grade C","Grade A"])]
        response.set_data(response.get_data(as_text=True)+"\nif(pitayaStorage.getItem('pg_scans')===null)pitayaStorage.setItem('pg_scans',"+json.dumps(json.dumps(samples))+");")
    return response

if __name__=="__main__":
    setup()
    import threading
    def reminders():
        interval=threading.Event()
        while True:
            with s.app.app_context():
                s.expired_invitations()
            interval.wait(60)
    threading.Thread(target=reminders,daemon=True).start()
    s.app.run(host="127.0.0.1",port=5179,debug=False,use_reloader=False)

