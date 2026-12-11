"""골냥이 손님 화면용 그림 지도 만들기 (#24)

오픈스트리트맵(OSM) 데이터로 제주대 정문 주변을 시안 스타일(무채색, 베이지 건물, 흰 길)의 SVG로 그린다.
좌표는 '제주대 정문에서 동쪽·북쪽으로 몇 m'로 바꿔 그리므로, 화면에서 위도·경도를 같은 식으로 바꾸면
가게 핀과 1km 원을 정확한 자리에 얹을 수 있다 (web/map/map-meta.json 참고).

실행: python tools/make_map.py data/map/ara.osm web/map/ara_map.svg
데이터: © OpenStreetMap contributors (ODbL) — 지도에 출처 표시 필수
"""
import json
import math
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "data/map/ara.osm")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "web/map/ara_map.svg")

# 기준점: 제주대학교 정문 (OSM 노드 값)
CENTER = (33.4592796, 126.5611458)
HALF = 1450  # 기준점에서 위·아래·좌·우로 보여 줄 거리(m)

# 색 (web/style.css 와 같은 계열)
BG = "#F7F5F1"
GREEN = "#E9E6DD"      # 공원·숲 (무채색 안에서 아주 옅게)
CAMPUS = "#F2EFEA"
BUILDING = "#E2DDD5"
BUILDING_LINE = "#CFC9C1"
ROAD_LINE = "#C9C3BB"
ROAD = "#FFFFFF"
WATER = "#E3E6E8"
INK = "#34303A"
SUB = "#6B6770"

ROAD_WIDTH = {  # (테두리 포함 굵기 m, 가운데 흰색 굵기 m) — 폰 화면에서 보이도록 실제보다 굵게
    "primary": (38, 30), "secondary": (36, 28), "secondary_link": (24, 18),
    "tertiary": (28, 21), "tertiary_link": (20, 14), "unclassified": (20, 14),
    "residential": (18, 12.5), "living_street": (16, 11), "service": (10, 6),
}


def to_m(lat, lng):
    """위도·경도 → 기준점에서 (동쪽 m, 남쪽 m). SVG는 아래로 갈수록 y가 커지므로 남쪽이 +"""
    x = (lng - CENTER[1]) * math.cos(math.radians(CENTER[0])) * 111320
    y = -(lat - CENTER[0]) * 110574
    return x, y


def path(pts, close=False):
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
    return d + (" Z" if close else "")


def main():
    root = ET.parse(SRC).getroot()
    nodes = {n.get("id"): to_m(float(n.get("lat")), float(n.get("lon"))) for n in root.findall("node")}

    areas_green, areas_campus, water_areas, water_lines, buildings = [], [], [], [], []
    roads = {k: [] for k in ROAD_WIDTH}
    paths_foot = []
    labels = []
    campus_latlng = []
    raw = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in root.findall("node")}

    for w in root.findall("way"):
        tags = {t.get("k"): t.get("v") for t in w.findall("tag")}
        pts = [nodes[nd.get("ref")] for nd in w.findall("nd") if nd.get("ref") in nodes]
        if len(pts) < 2:
            continue
        closed = len(pts) > 3 and pts[0] == pts[-1]
        hw = tags.get("highway")
        if "building" in tags and closed:
            buildings.append(pts)
        elif tags.get("amenity") in ("university", "school", "hospital") and closed:
            areas_campus.append(pts)
            if tags.get("name") in ("제주대학교 아라캠퍼스",):
                campus_latlng = [raw[nd.get("ref")] for nd in w.findall("nd") if nd.get("ref") in raw]
                cx = sum(p[0] for p in pts) / len(pts)
                cy = sum(p[1] for p in pts) / len(pts)
                labels.append((cx, cy + 120, "제주대학교", 46))
        elif (tags.get("leisure") in ("park", "golf_course", "pitch") or tags.get("natural") in ("wood", "scrub")
              or tags.get("landuse") in ("forest", "grass", "meadow")) and closed:
            areas_green.append(pts)
        elif tags.get("natural") == "water" and closed:
            water_areas.append(pts)
        elif tags.get("waterway") in ("stream", "river"):
            water_lines.append(pts)
        elif hw in roads:
            roads[hw].append(pts)
        elif hw in ("footway", "path", "steps", "pedestrian", "track"):
            paths_foot.append(pts)

    out = []
    v = f"{-HALF} {-HALF} {2 * HALF} {2 * HALF}"
    out.append(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{v}" width="1200" height="1200" '
               f'font-family="Pretendard, Apple SD Gothic Neo, Malgun Gothic, sans-serif">')
    out.append(f'<title>골냥이 지도 · 제주대학교 주변 · © OpenStreetMap contributors</title>')
    out.append(f'<rect x="{-HALF}" y="{-HALF}" width="{2 * HALF}" height="{2 * HALF}" fill="{BG}"/>')

    out.append(f'<g id="campus" fill="{CAMPUS}" stroke="{ROAD_LINE}" stroke-width="3" stroke-dasharray="14 10">')
    out += [f'<path d="{path(a, True)}"/>' for a in areas_campus]
    out.append("</g>")
    out.append(f'<g id="green" fill="{GREEN}" stroke="none">')
    out += [f'<path d="{path(a, True)}"/>' for a in areas_green]
    out.append("</g>")
    out.append(f'<g id="water" fill="{WATER}">' + "".join(f'<path d="{path(a, True)}"/>' for a in water_areas) + "</g>")
    out.append(f'<g id="streams" fill="none" stroke="{WATER}" stroke-width="7" stroke-linecap="round">'
               + "".join(f'<path d="{path(a)}"/>' for a in water_lines) + "</g>")

    # 길: 굵은 테두리를 먼저 다 깔고, 그 위에 흰 길을 얹어야 교차로가 자연스럽게 이어진다
    order = ["service", "living_street", "residential", "unclassified", "tertiary_link", "tertiary",
             "secondary_link", "secondary", "primary"]
    out.append(f'<g id="roads-line" fill="none" stroke="{ROAD_LINE}" stroke-linecap="round" stroke-linejoin="round">')
    for k in order:
        out += [f'<path d="{path(p)}" stroke-width="{ROAD_WIDTH[k][0]}"/>' for p in roads[k]]
    out.append("</g>")
    out.append(f'<g id="roads" fill="none" stroke="{ROAD}" stroke-linecap="round" stroke-linejoin="round">')
    for k in order:
        out += [f'<path d="{path(p)}" stroke-width="{ROAD_WIDTH[k][1]}"/>' for p in roads[k]]
    out.append("</g>")
    out.append(f'<g id="footpaths" fill="none" stroke="{ROAD_LINE}" stroke-width="2.5" stroke-dasharray="6 7" stroke-linecap="round">'
               + "".join(f'<path d="{path(p)}"/>' for p in paths_foot) + "</g>")

    out.append(f'<g id="buildings" fill="{BUILDING}" stroke="{BUILDING_LINE}" stroke-width="2" stroke-linejoin="round">')
    out += [f'<path d="{path(b, True)}"/>' for b in buildings]
    out.append("</g>")

    out.append(f'<g id="labels" fill="{SUB}" text-anchor="middle" font-weight="700">')
    for x, y, text, size in labels:
        out.append(f'<text x="{x:.0f}" y="{y:.0f}" font-size="{size}" stroke="{BG}" stroke-width="10" '
                   f'paint-order="stroke" letter-spacing="4">{text}</text>')
    out.append("</g>")

    out.append(f'<text x="{HALF - 24}" y="{HALF - 24}" text-anchor="end" font-size="34" fill="{SUB}" '
               f'stroke="{BG}" stroke-width="8" paint-order="stroke">© OpenStreetMap contributors</text>')
    out.append("</svg>")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(out), encoding="utf-8")
    meta = {
        "center": {"lat": CENTER[0], "lng": CENTER[1], "name": "제주대학교 정문"},
        "half_m": HALF,
        "viewBox": [-HALF, -HALF, 2 * HALF, 2 * HALF],
        "how_to": "x = (lng - center.lng) * cos(center.lat) * 111320, y = -(lat - center.lat) * 110574 (단위 m, SVG viewBox 좌표)",
        "attribution": "© OpenStreetMap contributors",
    }
    (OUT.parent / "map-meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    # 가게 위치 확인용 캠퍼스 경계 (data/check_stores.py가 읽음)
    campus_file = SRC.parent / "campus.json"
    campus_file.write_text(json.dumps([[round(a, 6), round(b, 6)] for a, b in campus_latlng]) + "\n", encoding="utf-8")
    print(f"{OUT}: 건물 {len(buildings)}, 길 {sum(len(v) for v in roads.values())}, 공원·숲 {len(areas_green)}")


if __name__ == "__main__":
    main()
