"""PitayaGrade hosted account gateway. Run behind HTTPS on a dedicated origin."""
import hashlib, hmac, os, re, secrets, smtplib, sqlite3, ssl, time
import json, urllib.request, urllib.error
from email.message import EmailMessage
from pathlib import Path
from flask import Flask, abort, g, jsonify, redirect, render_template, request, send_from_directory, session
from werkzeug.security import generate_password_hash, check_password_hash

app = Flask(__name__, template_folder=".")
WEB = Path(__file__).resolve().parents[1] / "www"
app.config.update(SECRET_KEY=os.environ["PG_SECRET"], SESSION_COOKIE_SECURE=True,
                  SESSION_COOKIE_SAMESITE="Strict", MAX_CONTENT_LENGTH=8192,
                  DATABASE=os.environ.get("PG_DB", str(Path.home()/".pitaya-accounts.db")),
                  PERMANENT_SESSION_LIFETIME=28800)

def db():
    if "db" not in g:
        g.db = sqlite3.connect(app.config["DATABASE"], timeout=15)
        g.db.row_factory = sqlite3.Row
    return g.db

@app.teardown_appcontext
def close(_):
    if "db" in g:
        g.db.close()

@app.cli.command("init")
def init():
    db().executescript("""
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY, email TEXT UNIQUE, password TEXT, role TEXT DEFAULT 'user',
      verified INTEGER DEFAULT 0, temporary INTEGER DEFAULT 0, version INTEGER DEFAULT 0,
      code TEXT, purpose TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS events(
      id INTEGER PRIMARY KEY, actor INTEGER, role TEXT, module TEXT, action TEXT,
      description TEXT, status TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TRIGGER IF NOT EXISTS immutable BEFORE UPDATE ON events BEGIN SELECT RAISE(ABORT,'immutable'); END;
    CREATE TRIGGER IF NOT EXISTS retained BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT,'immutable'); END;
    CREATE TABLE IF NOT EXISTS received(actor INTEGER, token TEXT, PRIMARY KEY(actor,token));
    CREATE TABLE IF NOT EXISTS cloud_links(subject TEXT PRIMARY KEY, actor INTEGER UNIQUE NOT NULL REFERENCES users(id));
    CREATE TABLE IF NOT EXISTS attempts(bucket TEXT, at INTEGER);
    CREATE INDEX IF NOT EXISTS attempts_at ON attempts(at);
    """)

@app.cli.command("promote")
def promote():
    email = input("Verified administrator email: ").strip().lower()
    with db() as c:
        u = c.execute("SELECT * FROM users WHERE email=? AND verified=1 AND temporary=0",(email,)).fetchone()
        if not u:
            raise ValueError("Verify the account first")
        c.execute("UPDATE users SET role='admin',version=version+1 WHERE id=?", (u["id"],))
        event(None, "promote", "Operator promoted account #"+str(u["id"]))

def expired_invitations():
    """Remind administrators once per expired invitation without exposing credentials."""
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        rows=c.execute("SELECT * FROM users WHERE temporary=1 AND purpose='temporary' AND expires<=?",(int(time.time()),)).fetchall()
        for u in rows:
            event(u,"invite.expired",f"Invitation for account #{u['id']} expired. Reissue if needed.")
            c.execute("UPDATE users SET purpose='expired',password=NULL WHERE id=?",(u["id"],))
        return len(rows)

@app.cli.command("check-invitations")
def check_invitations():
    print(expired_invitations())

def event(u, action, description, status="success", module="Accounts"):
    db().execute("INSERT INTO events(actor,role,module,action,description,status) VALUES(?,?,?,?,?,?)",
        (u["id"] if u else 0, u["role"] if u else "operator", module, action, description, status))

def deliver(email, purpose, code):
    instructions = {
        "verify":"Enter this code under Verify email and set your password within 15 minutes.",
        "reset":"Enter this code under Reset password within 15 minutes. Ignore unrequested resets.",
        "temporary":"Sign in with this temporary password within 15 minutes, then choose a different password."
    }[purpose]
    msg = EmailMessage()
    msg["From"], msg["To"] = os.environ["PG_FROM"], email
    title = {"verify": "Verify your email", "reset": "Reset your password",
             "temporary": "Set up your account"}[purpose]
    msg["Subject"] = "PitayaGrade | " + title
    msg.set_content("PitayaGrade - "+title+"\n"+instructions+"\n"+code)
    msg.add_alternative(f"""<!doctype html><html lang="en"><head>
        <meta name="viewport" content="width=device-width, initial-scale=1"></head>
        <body style="margin:0;background:#edf2f7;color:#172540;font:16px/1.6 Arial,sans-serif">
        <div style="max-width:510px;margin:18px auto;background:white">
        <div style="background:#0b1324;padding:18px;color:white;font-size:21px">
        <img src="cid:logo" width="46" height="46" style="vertical-align:middle" alt="PitayaGrade"> PitayaGrade</div>
        <div style="padding:20px"><h1 style="font-size:24px">{title}</h1>
        <p>{instructions}</p>
        <div style="padding:14px;background:#fff1f6;color:#a51149;overflow-wrap:anywhere">
        <strong style="font-size:20px">{code}</strong></div>
        <p style="font-size:14px;color:#495875">Keep this private. If you did not request this email, ignore it.</p>
        </div></div></body></html>""", subtype="html")
    logo = WEB/"site/brand-small.png"
    if not logo.is_file():
        logo = WEB/"assets/logo.png"
    msg.get_payload()[1].add_related(logo.read_bytes(), maintype="image",subtype="png",cid="<logo>")
    port = int(os.environ.get("PG_SMTP_PORT", "465"))
    with smtplib.SMTP_SSL(os.environ["PG_SMTP"],port,context=ssl.create_default_context(cafile=os.getenv("PG_SMTP_CA") or None),timeout=8) as smtp:
        smtp.login(os.environ["PG_USER"], os.environ["PG_PASS"])
        smtp.send_message(msg)

def digest(code):
    return hashlib.sha256(code.encode()).hexdigest()

@app.before_request
def identify():
    g.user = db().execute("SELECT * FROM users WHERE id=? AND version=? AND verified=1 AND temporary=0",
        (session.get("uid"),session.get("version"))).fetchone() if "uid" in session else None
    if request.method=="POST" and (not request.is_json or request.headers.get("X-Pitaya")!="1"):
        abort(403)

@app.after_request
def private(response):
    response.headers["Cache-Control"]="private, no-store"
    response.headers["X-Frame-Options"]="DENY"
    response.headers["X-Content-Type-Options"]="nosniff"
    return response

@app.get("/site/")
@app.get("/site/<name>")
def website(name="index.html"):
    if name in ("styles.css","site.js"):
        return send_from_directory(WEB/"site",name)
    if name not in ("index.html","about.html","testing.html","contact.html"):
        abort(404)
    page=(WEB/"site"/name).read_text(encoding="utf8")
    label,link=("Open dashboard","/") if g.user else ("Create account","/register")
    secondary,url=("My account","/account") if g.user else ("Sign in","/account")
    page=re.sub(r'<a class="button primary" data-apk-link[^>]*>Download Android APK.*?</a>',
                f'<a class="button primary" href="{link}">{label} →</a>',page)
    page=re.sub(r'href="\.\./(?:reset\.html)?"[^>]*>Open (?:latest )?web app',f'href="{url}">{secondary}',page,flags=re.I)
    return page.replace('href="../reset.html"',f'href="{url}"').replace(
        'href="#download">Download APK',f'href="{link}">{label}')

@app.get("/assets/logo.png")
@app.get("/downloads/release.json")
def branding():
    return send_from_directory(WEB,request.path[1:])

@app.get("/register")
@app.get("/account")
def account():
    return render_template("account.html", user=g.user, mode="register" if request.path=="/register" else "login", sandbox=app.config.get("LOCAL_MAIL",False))

@app.get("/events")
def events():
    if not g.user or g.user["role"]!="admin":
        abort(403)
    term = "%"+request.args.get("q","")[:100]+"%"
    role = request.args.get("role","")
    rows = db().execute("""SELECT * FROM events WHERE (?='' OR role=?) AND
        (action LIKE ? OR module LIKE ? OR description LIKE ? OR CAST(actor AS TEXT) LIKE ? OR status LIKE ?)
        ORDER BY id DESC LIMIT 100""",(role,role,term,term,term,term,term))
    return jsonify([dict(r) for r in rows])

@app.get("/updates")
def updates():
    if not g.user or request.args.get("user",g.user["id"],type=int)!=g.user["id"]:
        abort(401)
    after = request.args.get("after",0,type=int)
    if after < 0:
        return jsonify([dict(db().execute("SELECT coalesce(max(id),0) as id FROM events").fetchone())])
    rows = db().execute("""SELECT id,module,description,action,status FROM events WHERE id>? AND
        (actor=? OR (?='admin' AND (action IN ('register','verify','invite','invite.expired','change')
        OR module='Scanner' OR status='failed'))) ORDER BY id LIMIT 50""",
        (after,g.user["id"],g.user["role"]))
    return jsonify([dict(r) for r in rows])

CLOUD = "https://eoyavrafpumtefbzcnlm.supabase.co"
PUBLISHABLE = "sb_publishable_kane19b8UoMmsIzUjxSkOA_9T1wfwoV"

def cloud_identity(token):
    req = urllib.request.Request(CLOUD + "/auth/v1/user",
        headers={"apikey":PUBLISHABLE, "Authorization":"Bearer " + token})
    try:
        with urllib.request.urlopen(req,timeout=8) as response:
            return json.load(response)
    except urllib.error.HTTPError:
        abort(401)
    except (OSError,ValueError):
        abort(503)

@app.post("/cloud-login")
def cloud_login():
    token=request.headers.get("Authorization","")
    if not re.fullmatch(r"Bearer [A-Za-z0-9_.-]{40,7000}",token):
        abort(401)
    identity=cloud_identity(token[7:])
    email=identity.get("email","").strip().lower()
    subject=identity.get("id")
    if not email or not subject or not identity.get("email_confirmed_at"):
        abort(403)
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        u=c.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
        linked=c.execute("SELECT actor FROM cloud_links WHERE subject=?",(subject,)).fetchone()
        if linked:
            if not u or u["id"]!=linked["actor"] or u["temporary"] or u["role"]!="user":
                abort(409)
        elif u:
            if not g.user or g.user["id"]!=u["id"] or u["role"]!="user" or u["temporary"] or c.execute("SELECT 1 FROM cloud_links WHERE actor=?",(u["id"],)).fetchone():
                return jsonify(message="Sign in with your existing account and connect Cloud sync in Settings."),409
            c.execute("INSERT INTO cloud_links VALUES(?,?)",(subject,u["id"]))
        else:
            uid=c.execute("INSERT INTO users(email,verified) VALUES(?,1)",(email,)).lastrowid
            c.execute("INSERT INTO cloud_links VALUES(?,?)",(subject,uid))
            u=c.execute("SELECT * FROM users WHERE id=?",(uid,)).fetchone()
            event(u,"register","Verified cloud account registered")
        session.clear()
        session.update(uid=u["id"],version=u["version"],cloud=True)
        session.permanent=True
        event(u,"login","Cloud sign-in")
        return jsonify(uid=u["id"])

@app.post("/action/<action>")
def action(action):
    data = request.get_json()
    if not isinstance(data,dict) or not all(isinstance(v,str) for v in data.values()):
        abort(400)
    email = data.get("email","").strip().lower()
    pw, code = data.get("password",""), data.get("code","").strip()
    now = int(time.time())
    def reply(message, status=200, go=None):
        return jsonify(message=message,go=go,preview=getattr(g,"preview",None)),status
    invalid = "Invalid or expired credentials."
    with db() as c:
        c.execute("BEGIN IMMEDIATE")
        if action=="logout":
            if g.user:
                event(g.user,"logout","Signed out")
                c.execute("UPDATE users SET version=version+1 WHERE id=?",(g.user["id"],))
            session.clear()
            return reply("Signed out",go="/site/")
        if action=="activity":
            if not g.user or data.get("user",str(g.user["id"]))!=str(g.user["id"]): abort(401)
            kind=data.get("kind")
            if kind not in ("scans","rejections"): abort(400)
            operation=data.get("operation")
            if operation:
                token=data.get("eventId","")
                record=data.get("id","")
                if operation not in ("created","updated","deleted") or not re.fullmatch(r"[a-zA-Z0-9_-]{1,120}",record) or not re.fullmatch(r"[a-f0-9-]{36}",token):
                    abort(400)
                inserted=c.execute("INSERT OR IGNORE INTO received VALUES(?,?)",(g.user["id"],token))
                if inserted.rowcount:
                    event(g.user,kind+"."+operation,f"Device reported {kind[:-1]} #{record} {operation}",module="Scanner")
            else:
                event(g.user,kind,"Device reported a change to "+kind,module="Scanner")
            return reply("Recorded")
        if action=="change":
            email=session.get("pending","")
        if action=="invite" and (not g.user or g.user["role"]!="admin"): abort(403)
        if len(email)>254 or not re.fullmatch(r"[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}",email):
            return reply("Enter a valid email address.",400)
        c.execute("DELETE FROM attempts WHERE at<?",(now-900,))
        for bucket,limit in [(request.remote_addr,60),(email,12)]:
            if c.execute("SELECT count(*) FROM attempts WHERE bucket=?",(bucket,)).fetchone()[0]>=limit:
                return reply("Too many requests. Try again later.",429)
            c.execute("INSERT INTO attempts VALUES(?,?)",(bucket,now))
        u=c.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
        if action in ("register","forgot","invite"):
            generic="If eligible, check your inbox. Credentials expire in 15 minutes."
            if action=="forgot" and (not u or not u["verified"] or not u["password"]): return reply(generic)
            if action=="register" and u and (u["verified"] or u["temporary"]): return reply(generic)
            if action=="invite" and u and (u["verified"] or not u["temporary"] or u["expires"]>now):
                return reply("Account already exists.",409)
            purpose={"register":"verify","forgot":"reset","invite":"temporary"}[action]
            token=secrets.token_urlsafe(18) if purpose=="temporary" else str(secrets.randbelow(90000000)+10000000)
            temp=purpose=="temporary"
            try:
                deliver(email,purpose,token)
            except (OSError,KeyError,smtplib.SMTPException):
                event(g.user if temp else u,"delivery.failed","Could not send "+purpose+" email","failed")
                return reply("Email delivery unavailable. Contact the operator.",503)
            c.execute("INSERT OR IGNORE INTO users(email) VALUES(?)",(email,))
            c.execute("""UPDATE users SET code=?,purpose=?,expires=?,temporary=?,
                password=CASE WHEN ? THEN ? ELSE password END WHERE email=?""",
                (None if temp else digest(token),purpose,now+900,temp,temp,
                 generate_password_hash(token) if temp else None,email))
            target=c.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
            event(g.user if temp else target,action,"Sent "+purpose+" email to account #"+str(target["id"]))
            return reply(generic)
        if action=="login":
            if not u or not u["password"] or not check_password_hash(u["password"],pw):
                if u: event(u,"login","Sign-in failed","failed")
                return reply(invalid,401)
            session.clear()
            if u["temporary"]:
                if u["expires"]<=now: return reply(invalid,401)
                session.update(pending=email,stamp=u["version"],expiry=u["expires"])
                return reply("Choose a new password.",go="change")
            if not u["verified"]: return reply(invalid,401)
            session.update(uid=u["id"],version=u["version"])
            session.permanent=True
            event(u,"login","Signed in")
            return reply("Signed in",go="/")
        if action not in ("verify","reset","change"): abort(404)
        if not u or (u["expires"] or 0)<=now:
            if u: event(u,action,"Expired or already used credential","failed")
            return reply(invalid,400)
        if action=="change":
            if not u["temporary"] or session.get("stamp")!=u["version"] or session.get("expiry")!=u["expires"]:
                return reply(invalid,400)
        elif u["purpose"]!=action or not hmac.compare_digest(u["code"] or "",digest(code)):
            event(u,action,"Invalid confirmation code","failed")
            return reply(invalid,400)
        if not 12<=len(pw)<=256 or (u["password"] and check_password_hash(u["password"],pw)):
            return reply("Choose a different password of 12–256 characters.",400)
        c.execute("""UPDATE users SET password=?,verified=1,temporary=0,code=NULL,purpose=NULL,
            expires=NULL,version=version+1 WHERE id=?""",(generate_password_hash(pw),u["id"]))
        event(u,action,"Email verified and password set" if action=="verify" else "Password changed")
        session.clear()
        return reply("Password saved. Sign in.",go="login")

@app.get("/")
@app.get("/<path:path>")
def application(path="index.html"):
    if not g.user:
        return redirect("/site/") if path=="index.html" else abort(401)
    if path=="service-worker.js" or ".." in path or "\\" in path:
        abort(404)
    if path=="index.html":
        page=(WEB/path).read_text(encoding="utf-8")
        return page.replace("<body>",'<body><script src="/bridge.js"></script>').replace(
            ">Settings</h1>",'>Settings</h1><a href="/account">Account &amp; security</a>').replace(
            '<button class="header-btn" id="notificationsBtn"', '<a class="header-btn" href="/account" aria-label="My account" style="display:grid;place-items:center;text-decoration:none"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 7 0 0 1 16 0v3"/></svg></a><button class="header-btn" id="notificationsBtn"')
    if path=="bridge.js":
        return app.response_class("const pitayaUser="+str(g.user["id"])+";\n"+
            Path(__file__).with_name("bridge.js").read_text(encoding="utf-8"),mimetype="text/javascript")
    if re.fullmatch(r"js/[a-zA-Z0-9_-]+\.js",path) and (WEB/path).is_file():
        source=(WEB/path).read_text(encoding="utf-8")
        source=source.replace("localStorage.", "pitayaStorage.").replace("WebAppInstall.init();","").replace("&& !isLocalPreview", "&& false")
        return app.response_class(source,mimetype="text/javascript")
    return send_from_directory(WEB,path)
