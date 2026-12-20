"""POST /api/login 확인: python -m server.test_login"""
import os

from fastapi.testclient import TestClient

from server.app import app

c = TestClient(app)
os.environ["DEMO_PASSWORD"] = "시험-pw"

pages = ["owner-map.html", "owner-mypage.html", "owner-photo.html"]
for page in pages:
    r = c.get(f"/{page}?store=s01&demo=1", follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"] == "/index.html#owner"
    assert r.headers["cache-control"] == "no-store"
assert c.get("/api/owner-session").status_code == 401
assert c.get("/api/owner/s01").status_code == 401


def login(email, password):
    return c.post("/api/login", json={"email": email, "password": password})


r = login("s01@golnyang.example", "시험-pw")
assert r.status_code == 200 and r.json() == {"store_id": "s01", "name": "골냥스 베이크샵"}, r.text
assert "httponly" in r.headers["set-cookie"].lower()
assert c.get("/api/owner-session").json() == {"store_id": "s01"}
assert c.get("/api/owner-session").headers["cache-control"] == "no-store"
for page in pages:
    r = c.get(f"/{page}?store=s01")
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    assert 'owner-session.js' in r.text
assert c.get("/api/owner/s02").status_code == 403
assert login(" S11@Golnyang.example ", "시험-pw").json()["store_id"] == "s11"  # 대문자·빈칸은 봐준다
r = c.get("/owner-mypage.html?store=s01&place=1", follow_redirects=False)
assert r.status_code == 307 and r.headers["location"] == "/owner-mypage.html?store=s11&place=1"
assert c.get("/owner-map.html", follow_redirects=False).headers["location"] == "/owner-map.html?store=s11"

wrong = login("s01@golnyang.example", "틀림"), login("nobody@golnyang.example", "시험-pw"), login("s01@golnyang.example", "")
assert all(x.status_code == 401 for x in wrong)
assert len({x.text for x in wrong}) == 1, "이메일이 있는지 드러나면 안 됨"

assert c.cookies and c.post("/api/logout").status_code == 200 and not c.cookies  # 로그아웃하면 쿠키가 사라짐
for page in pages:
    assert c.get(f"/{page}?store=s11", follow_redirects=False).status_code == 307
assert c.get("/api/owner-session").status_code == 401
assert c.get("/api/owner/s11").status_code == 401
assert c.get("/signup.html").status_code == 200
assert c.get("/customer-map.html").status_code == 200

os.environ["DEMO_PASSWORD"] = ""  # 설정을 빠뜨렸을 때 빈 비밀번호로 들어가지면 안 됨
assert login("s01@golnyang.example", "").status_code == 503
print("로그인 확인 완료")
