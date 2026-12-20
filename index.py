"""Vercel이 찾는 시작 파일. 로컬에서는 쓰지 않는다 (README대로 uvicorn server.app:app)."""
from server.app import app  # noqa: F401
