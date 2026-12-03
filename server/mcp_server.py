"""골냥이 MCP 서버 (#9): Claude가 부를 도구를 모아 두는 곳.

agent.py가 이 파일을 자식 프로세스로 띄워 stdio로 연결한다. 혼자 실행할 일은 없다.
뒤에 register_deal, get_spending_pattern, get_weather 등이 여기에 추가된다.
"""
import json
from pathlib import Path

from mcp.server.mcpserver import MCPServer  # mcp 2.x에서 FastMCP가 MCPServer로 이름이 바뀜
from mcp.server.mcpserver.exceptions import ToolError  # 이걸로 내야 오류 문구가 Claude에게 전달됨

STORES = json.loads((Path(__file__).parent.parent / "data" / "stores.json").read_text(encoding="utf-8"))

mcp = MCPServer("golnyang")


@mcp.tool()
def get_store(name: str) -> dict:
    """가게 이름(일부만 써도 됨)이나 id(s01 등)로 가상 가게 정보를 찾는다.
    업종, 카드 데이터 업종, 위치, 영업시간, 홍보글 말투가 들어 있다."""
    for s in STORES:
        if name == s["id"] or name in s["name"]:
            return s
    names = ", ".join(s["name"] for s in STORES)
    raise ToolError(f"'{name}' 가게가 없습니다. 있는 가게: {names}")


if __name__ == "__main__":
    mcp.run()  # stdio
