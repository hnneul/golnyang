"""Vercel이 찾는 시작 파일. 로컬에서는 쓰지 않는다 (README대로 uvicorn server.app:app)."""
import os

os.environ.setdefault("VERCEL", "1")  # SITE_PASSWORD를 빠뜨리면 사이트를 막는 표시

from server.app import app  # noqa: E402, F401
