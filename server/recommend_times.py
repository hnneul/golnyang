"""할인 글을 공개할 수 있는 시각을 계산한다."""


def publication_slots(hours, day, now):
    """영업시간 안의 30분 단위 시각에서 브레이크와 지난 시각을 뺀다."""
    pause = hours.get("break")
    slots = []
    for minute in range(0, 24 * 60, 30):
        time = f"{minute // 60:02d}:{minute % 60:02d}"
        if not hours["open"] <= time < hours["close"]:
            continue
        if pause and pause["start"] <= time < pause["end"]:
            continue
        if day == now.date() and (time < now.strftime("%H:%M") or
                                  (time == now.strftime("%H:%M") and (now.second or now.microsecond))):
            continue
        slots.append(time)
    return slots


def recommendation_window(best, additional, hours):
    """추천 시각마다 2시간을 붙이고 대표 시각과 겹치는 구간을 합친다.
    시작은 항상 대표 시각이다. 더 이른 추천과 겹쳐도 당기지 않는다 (추천 이유가 대표 시각 기준이라서)."""
    def minutes(t):
        h, m = map(int, t.split(":"))
        return h * 60 + m

    def clock(m):
        return f"{m // 60:02d}:{m % 60:02d}"

    close = minutes(hours["close"])
    pause = hours.get("break")
    intervals = []
    for t in sorted(set([best, *additional])):
        start = minutes(t)
        end = min(start + 120, close)
        if pause:
            a, b = minutes(pause["start"]), minutes(pause["end"])
            if a <= start < b:
                continue
            if start < a:
                end = min(end, a)
        if start >= end:
            continue
        if intervals and start < intervals[-1][1]:
            intervals[-1][1] = max(intervals[-1][1], end)
        else:
            intervals.append([start, end])
    anchor = minutes(best)
    for start, end in intervals:
        if start <= anchor < end:
            return best, clock(end)
    return best, clock(min(anchor + 120, close))
