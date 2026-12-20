"""Claude tool use 반복문 (#9): MCP 서버의 도구 목록을 Claude에게 넘기고,
Claude가 도구를 부르면 실행해 결과를 돌려주는 일을 답이 나올 때까지 반복한다.

시험 (golnyang 폴더에서): python -m server.agent "골냥스 베이크샵 몇 시에 닫아?"
"""
import asyncio
import json
import logging
import os
import sys
from pathlib import Path

from anthropic import AsyncAnthropic
from anthropic.lib.tools.mcp import async_mcp_tool
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.stdio import StdioServerParameters, stdio_client

ROOT = Path(__file__).parent.parent
load_dotenv(ROOT / ".env")

MODEL = "claude-opus-5-5"
client = AsyncAnthropic()
MCP_SCRIPT = str(Path(__file__).parent / "mcp_server.py")
log = logging.getLogger("uvicorn.error")  # uvicorn 서버 로그에 같이 찍힘


async def ask(message: str, system: str = "", schema: dict | None = None, demo_weather: str = "",
              only: set[str] | None = None) -> dict:
    """Claude에게 묻고 {답, 부른 도구 기록}을 돌려준다.
    schema를 주면 마지막 답이 그 JSON 모양으로 온다. demo_weather(clear/rain)는 get_weather를 그 날씨로 고정한다.
    only를 주면 그 이름의 도구만 Claude에게 보인다 (추천하다가 할인을 저장하지 않도록)."""
    # 자식 프로세스에는 환경 변수가 일부만 넘어가서 DATABASE_URL 등을 직접 넘긴다.
    # PYTHONPATH: Vercel은 패키지를 따로 두므로 자식도 같은 곳에서 찾게 한다
    env = {**os.environ, "PYTHONPATH": os.pathsep.join(p for p in sys.path if p)}
    if demo_weather:
        env["DEMO_WEATHER"] = demo_weather
    server = StdioServerParameters(command=sys.executable, args=[MCP_SCRIPT], env=env)
    extra = {"system": system} if system else {}
    output_config = {"effort": "low"}
    if schema:
        output_config["format"] = {"type": "json_schema", "schema": schema}
    # ponytail: 요청마다 MCP 서버를 새로 띄움(약 1초). 느려지면 FastAPI 시작 때 한 번만 띄우기
    async with stdio_client(server) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = [t for t in (await session.list_tools()).tools if not only or t.name in only]
            # tool runner가 반복문을 대신 돈다: 도구 호출 → 실행 → 결과 전달 → 다시 Claude
            runner = client.beta.messages.tool_runner(
                model=MODEL,
                max_tokens=4096,
                output_config=output_config,
                max_iterations=10,
                **extra,
                messages=[{"role": "user", "content": message}],
                tools=[async_mcp_tool(t, session) for t in tools],
            )
            calls, last = [], None
            async for msg in runner:  # Claude의 답 하나하나 (도구 호출 포함)
                for b in msg.content:
                    if b.type == "tool_use":
                        log.info("MCP 도구 %s %s", b.name, json.dumps(b.input, ensure_ascii=False))
                        calls.append({"tool": b.name, "input": b.input})
                last = msg

    reply = "".join(b.text for b in last.content if b.type == "text")
    return {"reply": reply, "tool_calls": calls, "stop_reason": last.stop_reason}


if __name__ == "__main__":
    q = sys.argv[1] if len(sys.argv) > 1 else "골냥스 베이크샵 몇 시에 닫아?"
    print(json.dumps(asyncio.run(ask(q)), ensure_ascii=False, indent=2))
