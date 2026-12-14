"""Isolated gateway integration check. Only loopback SMTP, no public mail."""
import base64
import os
import secrets
import socket
import ssl
import tempfile
from pathlib import Path
from email import policy
from email.parser import BytesParser
from queue import Queue
from unittest.mock import patch

import trustme
from aiosmtpd.controller import Controller
from aiosmtpd.smtp import AuthResult

def run(folder):
    inbox = Queue()
    class Sink:
        async def handle_DATA(self, server, session, envelope):
            if not session.authenticated or not server.transport.get_extra_info("ssl_object"):
                return "530 TLS and authentication required"
            inbox.put(BytesParser(policy=policy.default).parsebytes(envelope.content))
            return "250 Accepted locally"

    password = secrets.token_urlsafe(28)
    def login(server, session, envelope, mechanism, credentials):
        assert server.transport.get_extra_info("ssl_object") is not None
        return AuthResult(success=credentials.login==b"local" and
                          secrets.compare_digest(credentials.password,password.encode()),
                          handled=False)

    ca=trustme.CA()
    tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ca.issue_cert("127.0.0.1").configure_cert(tls)
    ca.cert_pem.write_to_path(folder/"ca.pem")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1",0))
        port=sock.getsockname()[1]
    # Implicit TLS wraps the listener before SMTP. aiosmtpd tracks STARTTLS only.
    controller=Controller(Sink(),hostname="127.0.0.1",port=port,ssl_context=tls,
                          auth_require_tls=False,authenticator=login)
    controller.start()
    try:
        with patch.dict(os.environ,PG_SECRET=secrets.token_urlsafe(32),PG_DB=str(folder/"accounts.db"),
                        PG_SMTP="127.0.0.1",PG_SMTP_PORT=str(port),PG_FROM="sender@example.test",
                        PG_USER="local",PG_PASS=password,PG_SMTP_CA=str(folder/"ca.pem")):
            import server
            assert server.app.config["DATABASE"]==str(folder/"accounts.db")
            cli=server.app.test_cli_runner()
            assert cli.invoke(args=["init"]).exit_code==0
            admin=server.app.test_client()
            user=server.app.test_client()
            owner="reviewer@example.test"
            grower="grower@example.test"
            def action(client,name,status=200,**fields):
                reply=client.post("/action/"+name,json=fields,headers={"X-Pitaya":"1"})
                assert reply.status_code==status,(name,reply.status_code)
                print(name,reply.status_code)
            def receive(address,name):
                mail=inbox.get(timeout=4)
                assert str(mail["To"])==address
                html=mail.get_body(("html",)).get_content()
                code=mail.get_body(("plain",)).get_content().strip().splitlines()[-1]
                assert len(code)>=8 and code in html and "15 minutes" in html and "cid:logo" in html
                logo=next(p for p in mail.walk() if p.get_content_type()=="image/png")
                assert logo["Content-ID"]=="<logo>"
                image=base64.b64encode(logo.get_payload(decode=True)).decode()
                safe=html.replace(code,"[private]").replace("cid:logo","data:image/png;base64,"+image)
                assert code not in safe
                (output/(name+".html")).write_text(safe,encoding="utf8")
                print("Received via authenticated loopback SMTP over TLS:",mail["Subject"])
                return code
            pw=secrets.token_urlsafe(24)
            action(admin,"register",email=owner)
            verification=receive(owner,"verification")
            action(admin,"verify",email=owner,code=verification,password=pw)
            action(admin,"verify",400,email=owner,code=verification,password=pw)
            assert cli.invoke(args=["promote"],input=owner+"\n").exit_code==0
            action(admin,"login",email=owner,password=pw)
            action(admin,"invite",email=grower)
            temporary=receive(grower,"invitation")
            action(user,"login",email=grower,password=temporary)
            assert user.get("/").status_code==302
            action(user,"change",400,password=temporary)
            action(user,"change",password=pw)
            action(user,"login",401,email=grower,password=temporary)
            action(user,"login",email=grower,password=pw)
            action(user,"forgot",email=grower)
            reset=receive(grower,"recovery")
            replacement=secrets.token_urlsafe(24)
            action(user,"reset",email=grower,code=reset,password=replacement)
            action(user,"reset",400,email=grower,code=reset,password=pw)
            action(user,"login",401,email=grower,password=pw)
            action(user,"login",email=grower,password=replacement)
            if "--browser" in sys.argv:
                from threading import Thread
                from werkzeug.serving import make_server
                from playwright.sync_api import sync_playwright
                http=make_server("127.0.0.1",0,server.app,threaded=True)
                worker=Thread(target=http.serve_forever,daemon=True)
                worker.start()
                try:
                    with sync_playwright() as pl:
                        browser=pl.chromium.launch(channel="chrome")
                        page=browser.new_page(viewport={"width":430,"height":860})
                        page.set_default_timeout(10000)
                        page.route("https://**/*",lambda route:route.abort())
                        page.goto(f"http://127.0.0.1:{http.server_port}/register")
                        page.fill("input[name=email]","demo@example.test")
                        def snap(name):
                            page.screenshot(path=str(output/(name+".png")),full_page=True)
                        snap("request")
                        page.click("#submitBtn")
                        page.wait_for_selector("input[name=code]")
                        browser_code=receive("demo@example.test","browser-verification")
                        assert not page.is_visible("#preview")
                        snap("enter")
                        pw_browser=secrets.token_urlsafe(22)
                        page.fill("input[name=code]",browser_code)
                        page.fill("input[name=password]",pw_browser)
                        page.fill("input[name=confirm]",pw_browser)
                        page.click("#submitBtn")
                        page.get_by_text("Password saved. Sign in.",exact=True).wait_for()
                        assert not page.locator("input[name=code]").input_value()
                        snap("verified")
                        page.fill("input[name=email]","demo@example.test")
                        page.fill("input[name=password]",pw_browser)
                        page.click("#submitBtn")
                        page.wait_for_url(f"http://127.0.0.1:{http.server_port}/")
                        assert page.locator("#nav-scan").count()==1
                        print("PASS browser registration through loopback TLS mail and verified dashboard login")
                        browser.close()
                finally:
                    http.shutdown()
                    http.server_close()
                    worker.join(5)
            assert inbox.empty()
            print("PASS gateway only. No outbound delivery or Supabase inbox verification.")
    finally:
        controller.stop()

if __name__=="__main__":
    import sys
    output=Path(sys.argv[1])
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        run(Path(tmp))

