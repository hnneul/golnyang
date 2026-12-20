"""POST /api/login 확인: python -m server.test_login"""
import os

from fastapi.testclient import TestClient

from server.app import app

c = TestClient(app)
os.environ["DEMO_PASSWORD"] = "시험-pw"


def login(email, password):
    return c.post("/api/login", json={"email": email, "password": password})


r = login("s01@golnyang.example", "시험-pw")
assert r.status_code == 200 and r.json() == {"store_id": "s01", "name": "골냥스 베이크샵"}, r.text
assert "httponly" in r.headers["set-cookie"].lower()
assert login(" S11@Golnyang.example ", "시험-pw").json()["store_id"] == "s11"  # 대문자·빈칸은 봐준다

wrong = login("s01@golnyang.example", "틀림"), login("nobody@golnyang.example", "시험-pw"), login("s01@golnyang.example", "")
assert all(x.status_code == 401 for x in wrong)
assert len({x.text for x in wrong}) == 1, "이메일이 있는지 드러나면 안 됨"

assert c.cookies and c.post("/api/logout").status_code == 200 and not c.cookies  # 로그아웃하면 쿠키가 사라짐

os.environ["DEMO_PASSWORD"] = ""  # 설정을 빠뜨렸을 때 빈 비밀번호로 들어가지면 안 됨
assert login("s01@golnyang.example", "").status_code == 503
print("로그인 확인 완료")
