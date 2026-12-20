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