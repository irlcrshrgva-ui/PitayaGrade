from contextlib import closing
import os, tempfile, unittest, sqlite3
from pathlib import Path
from unittest.mock import patch
os.environ["PG_SECRET"]="testing-only"
import server as s
if os.getenv("PG_TEST_WEB"):
    s.WEB=Path(os.environ["PG_TEST_WEB"])

class AccountTest(unittest.TestCase):
    def test_mail(self):
        env=dict(PG_FROM="noreply@example.org",PG_SMTP="smtp.example.org",PG_USER="user",PG_PASS="mock")
        with tempfile.TemporaryDirectory() as tmp, patch.object(s,"WEB",Path(tmp)), patch.dict(os.environ,env), patch.object(s.smtplib,"SMTP_SSL") as smtp:
            (s.WEB/"assets").mkdir()
            (s.WEB/"assets/logo.png").write_bytes(b"test image")
            for purpose in ("verify","reset","temporary"):
                s.deliver("recipient@example.org",purpose,"test-token")
                msg=smtp.return_value.__enter__.return_value.send_message.call_args.args[0]
                self.assertEqual(msg["To"],"recipient@example.org")
                self.assertIn("test-token",msg.get_body(("plain",)).get_content())
                self.assertIn("cid:logo",msg.get_body(("html",)).get_content())
                self.assertIn("image/png",[part.get_content_type() for part in msg.walk()])

    def test_cloud(self):
        with tempfile.TemporaryDirectory() as folder:
            s.app.config.update(TESTING=True,DATABASE=str(Path(folder)/"test.db"))
            self.assertEqual(s.app.test_cli_runner().invoke(args=["init"]).exit_code,0)
            a=s.app.test_client()
            headers={"X-Pitaya":"1","Authorization":"Bearer "+"x"*55}
            identity={"id":"fixture","email":"test@example.test"}
            with patch.object(s,"cloud_identity",return_value=identity):
                def login():
                    return a.post("/cloud-login",json={},headers=headers)
                self.assertEqual(login().status_code,403)
                identity["email_confirmed_at"]="2026-12-12"
                uid=login().json["uid"]
                self.assertEqual(login().json["uid"],uid)
                self.assertEqual(a.get("/events").status_code,403)
                identity["id"]="different"
                self.assertEqual(login().status_code,409)
                item=dict(id="five",kind="scans",operation="updated",eventId="f"*36,user=str(uid))
                for _ in range(2):
                    self.assertEqual(a.post("/action/activity",headers=headers,json=item).status_code,200)
                updates=a.get("/updates").json
                self.assertEqual(len([e for e in updates if e["module"]=="Scanner"]),1)
                self.assertIn("#five updated",updates[-1]["description"])

    def test_flow(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(s,"deliver") as mail:
            s.app.config.update(TESTING=True,DATABASE=str(Path(folder)/"test.db"))
            self.assertEqual(s.app.test_cli_runner().invoke(args=["init"]).exit_code,0)
            a,b=s.app.test_client(),s.app.test_client()
            email="owner@example.org"
            guest="guest@example.org"
            pw="fresh password 123"
            def post(c,action,status=200,**values):
                r=c.post("/action/"+action,json=values,headers={"X-Pitaya":"1"})
                self.assertEqual(r.status_code,status,r.data)
                return r
            self.assertEqual(a.get("/").status_code,302)
            self.assertEqual(a.get("/account").status_code,200)
            self.assertIn(b'href="/register"',a.get("/site/").data)
            self.assertIn(b'Create your account',a.get("/register").data)
            self.assertEqual(a.get("/js/app.js").status_code,401)
            post(a,"register",email=email)
            code=mail.call_args.args[2]
            post(a,"login",401,email=email,password=pw)
            post(a,"verify",400,email=email,password=pw,code="invalid")
            post(a,"verify",email=email,password=pw,code=code)
            post(a,"verify",400,email=email,password=pw,code=code)
            post(a,"login",email=email,password=pw)
            self.assertEqual(a.get("/events").status_code,403)
            self.assertIn(b'/bridge.js',a.get("/").data)
            self.assertIn(b'Account &amp; security',a.get("/").data)
            self.assertIn(b'pitayaStorage',a.get("/js/app.js").data)
            self.assertEqual(a.get("/updates?user=555").status_code,401)
            post(a,"invite",403,email=guest)
            self.assertEqual(s.app.test_cli_runner().invoke(args=["promote"],input=email+"\n").exit_code,0)
            post(a,"login",email=email,password=pw)
            self.assertEqual(a.get("/account").status_code,200)
            post(a,"invite",email=guest)
            temp=mail.call_args.args[2]
            post(b,"login",email=guest,password=temp)
            self.assertEqual(b.get("/").status_code,302)
            post(b,"change",400,password=temp)
            post(b,"change",password=pw)
            post(b,"login",401,email=guest,password=temp)
            post(b,"login",email=guest,password=pw)
            post(b,"activity",kind="scans")
            stranger=s.app.test_client()
            post(stranger,"register",email="third@example.org")
            post(stranger,"verify",email="third@example.org",code=mail.call_args.args[2],password=pw)
            post(stranger,"login",email="third@example.org",password=pw)
            for idx,operation in enumerate(("created","updated","deleted")):
                for repeat in range(2):
                    post(b,"activity",kind="rejections",operation=operation,id="sample-7",eventId=str(idx)*36)
            def changes(client):
                return [e["action"] for e in client.get("/updates").json if "#sample-7" in e["description"]]
            self.assertEqual(changes(a),["rejections.created","rejections.updated","rejections.deleted"])
            self.assertEqual(changes(a),changes(b))
            self.assertEqual(changes(stranger),[])
            self.assertEqual(len(a.get("/events?q=sample-7").json),3)
            post(a,"invite",email="expired@example.org")
            with s.app.app_context(),s.db() as c:
                c.execute("UPDATE users SET expires=1 WHERE email='expired@example.org'")
            for count in [1,0]:
                job=s.app.test_cli_runner().invoke(args=["check-invitations"])
                self.assertEqual(job.output.strip(),str(count))
            self.assertEqual(len(a.get("/events?q=invite.expired").json),1)
            self.assertTrue(any(e["action"]=="invite.expired" for e in a.get("/updates").json))
            self.assertFalse(any(e["action"]=="invite.expired" for e in b.get("/updates").json))
            self.assertTrue(a.get("/events?q=scans&role=user").json)
            self.assertFalse(a.get("/events?q=scans&role=admin").json)
            self.assertTrue(b.get("/updates").json)
            self.assertEqual(b.get("/events").status_code,403)
            post(b,"forgot",email=guest)
            code=mail.call_args.args[2]
            post(b,"reset",email=guest,code=code,password=pw+"2")
            post(b,"reset",400,email=guest,code=code,password=pw+"3")
            post(b,"login",email=guest,password=pw+"2")
            post(b,"logout")
            self.assertEqual(b.get("/updates").status_code,401)
            with closing(sqlite3.connect(s.app.config["DATABASE"])) as db, db:
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("DELETE FROM events")
            post(a,"forgot",email=email)
            with closing(sqlite3.connect(s.app.config["DATABASE"])) as db, db:
                db.execute("UPDATE users SET expires=1")
            post(a,"reset",400,email=email,code=mail.call_args.args[2],password=pw+"4")
if __name__=="__main__":
    unittest.main()

