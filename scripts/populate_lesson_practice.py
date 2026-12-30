"""Populate empty Grade 2 shared lessons through the Admin API.

Set EDULEARN_ADMIN_PASSWORD and optionally EDULEARN_ADMIN_EMAIL.
Use --apply to save. Existing activities are always preserved.
"""
import argparse
import hashlib
import http.cookiejar
import json
import os
import re
import unicodedata
import urllib.request


def normalize(text):
    text = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    text = "".join(c for c in text if unicodedata.category(c) != "Mn")
    return re.sub(r"^(?:bai\s+)?\d+\.\s*", "", text).strip()


def activity(kind, prompt, level, **config):
    return dict(type=kind, prompt=prompt, difficulty=level,
                hint="Em hãy đọc kỹ và thử từng bước nhé.", **config)


def choice(prompt, correct, wrong, level="FOUNDATION"):
    first = hashlib.sha256(prompt.encode()).digest()[0] % 2 == 0
    options = [str(correct), str(wrong)] if first else [str(wrong), str(correct)]
    return activity("CHOICE", prompt, level, options=options, correctIndex=0 if first else 1)


def number(prompt, answer, level="STANDARD"):
    return activity("NUMBER", prompt, level, answer=answer)


def matching(prompt, pairs, level="CHALLENGE"):
    return activity("MATCHING", prompt, level,
                    pairs=[dict(left=a, right=b) for a, b in pairs])


def visual(kind, prompt, answer, start, end, level):
    return activity(kind, prompt, level, answer=answer, start=start, end=end)


def arithmetic(name, seed):
    sub = "tru" in name and "cong" not in name
    small = any(x in name for x in ["qua 10", "pham vi 20", "bang cong", "bang tru"])
    large = "1000" in name or "1 000" in name
    fixed = re.match(r"^(\d+)\s+(cong|tru)\s+voi|^(\d+)\s+cong\s+voi", name)
    if "khong nho" in name or "co nho" in name:
        carry = "khong nho" not in name
        if large:
            a, b = ((432, 158) if sub else (278, 146)) if carry else ((875, 243) if sub else (243, 125))
        else:
            a, b = ((52, 18) if sub else (38, 27)) if carry else ((76, 24) if sub else (43, 25))
    elif "so bi tru la so tron chuc" in name:
        a, b = 60, 23
    elif "tong la so tron chuc" in name:
        a, b = 27, 13
    elif fixed:
        a = int(fixed.group(1) or fixed.group(3))
        b = 2 + seed % 5
    elif small or "pham vi 20" in name or "qua 10" in name:
        a, b = 12 + seed % 5, 3 + seed % 3
        if not sub:
            a, b = 8 + seed % 2, 3 + seed % 4
    elif large:
        a, b = 420 + seed % 70, 120 + seed % 50
    else:
        a, b = 32 + seed % 25, 12 + seed % 9
    op = "−" if sub else "+"
    answer = a - b if sub else a + b
    second = answer + 1
    expression = f"{a} {op} {b - 1}" if sub else f"{a} + {b + 1}"
    if answer <= 90:
        middle = visual("NUMBER_LINE", f"Chọn kết quả {expression} trên trục số.",
                        second, max(0, second - 5), max(0, second - 5) + 10, "STANDARD")
    else:
        middle = matching("Ghép phép tính với kết quả.",
                          [(f"{a} {op} {b}", str(answer)), (expression, str(second))],
                          "STANDARD")
    return [number(f"{a} {op} {b} = ?", answer, "FOUNDATION"), middle,
            number(f"Một số {op} {b} được {answer}. Số đó là bao nhiêu?", a, "CHALLENGE")]


def multiplication(name, seed):
    factor = 2 if "2" in name else 5 if "5" in name else 3
    n = 2 + seed % 5
    if "chia" in name:
        return [number(f"{factor * n} : {factor} = ?", n, "FOUNDATION"),
                matching("Ghép phép chia với thương.",
                         [(f"{factor * 2} : {factor}", "2"), (f"{factor * 4} : {factor}", "4")], "STANDARD"),
                number(f"Chia đều {factor * n} chiếc bánh cho {factor} bạn. Mỗi bạn được mấy chiếc?", n, "CHALLENGE")]
    return [number(f"{factor} × {n} = ?", factor * n, "FOUNDATION"),
            matching("Ghép phép nhân với tích.",
                     [(f"{factor} × 2", str(factor * 2)), (f"{factor} × 4", str(factor * 4))], "STANDARD"),
            visual("ABACUS", f"Dùng bàn tính biểu diễn {factor} × 2.", factor * 2, 0, 20, "CHALLENGE")]


def fact_set(question, right, wrong, pairs, follow, answer):
    final = (number(follow, answer, "CHALLENGE") if answer <= 1000 else
             choice(follow, str(answer), str(answer // 10), "CHALLENGE"))
    return [choice(question, right, wrong),
            matching("Ghép mỗi mục với kết quả tương ứng.", pairs, "STANDARD"),
            final]


def make_activities(lesson):
    name = normalize(lesson["name"])
    topic = normalize(lesson["topic"])
    seed = int(hashlib.sha256(name.encode()).hexdigest()[:8], 16)
    combined = name + " " + topic
    if any(x in name for x in ["ngay, gio", "ngay – gio", "ngay - gio", "ngay, thang", "ngay – thang", "ngay - thang", "xem lich"]):
        return fact_set("Một ngày có bao nhiêu giờ?", "24", "12",
                        [("Một tuần", "7 ngày"), ("Một năm", "12 tháng")],
                        "Hai tuần có bao nhiêu ngày?", 14)
    if "ki-lo-met" in name and "de-xi-met" not in name:
        return fact_set("Một ki-lô-mét bằng bao nhiêu mét?", "1000", "100",
                        [("2 km", "2000 m"), ("3 km", "3000 m")],
                        "Hai ki-lô-mét bằng bao nhiêu mét?", 2000)
    if "de-xi-met" in name and "met" in name and "ki-lo-met" not in name:
        return fact_set("Một đề-xi-mét bằng bao nhiêu xăng-ti-mét?", "10", "100",
                        [("2 dm", "20 cm"), ("3 dm", "30 cm")],
                        "5 dm bằng bao nhiêu xăng-ti-mét?", 50)
    # Specific concepts take precedence over the broader topic.
    if any(x in name for x in ["gio", "ngay", "thang", "dong ho", "lich"]) and not "gioi thieu" in name:
        return fact_set("Một giờ có bao nhiêu phút?", "60", "30",
                        [("Nửa giờ", "30 phút"), ("Hai giờ", "120 phút")],
                        "3 giờ có bao nhiêu phút?", 180)
    if any(x in name for x in ["tien viet", "tien dong"]):
        return fact_set("Hai tờ 2000 đồng có bao nhiêu đồng?", "4000", "2000",
                        [("2 tờ 1000 đồng", "2000 đồng"), ("2 tờ 5000 đồng", "10000 đồng")],
                        "Ba tờ 2000 đồng có bao nhiêu đồng?", 6000)
    if any(x in name for x in ["khoi tru", "khoi cau", "hinh tu giac", "hinh phang", "duong thang", "diem", "doan thang", "duong cong", "duong gap khuc", "thang hang", "gap, cat", "xep hinh"]):
        if any(x in name for x in ["khoi tru", "khoi cau"]):
            return fact_set("Quả bóng có dạng khối nào?", "Khối cầu", "Khối trụ",
                            [("Quả bóng", "Khối cầu"), ("Lon nước", "Khối trụ")],
                            "Hai khối cầu có bao nhiêu khối cầu?", 2)
        if any(x in name for x in ["diem", "doan thang", "duong thang", "duong cong", "thang hang", "duong gap khuc"]):
            return fact_set("Đường gấp khúc gồm 3 đoạn thẳng. Có mấy đoạn thẳng?", "3", "2",
                            [("Hình tam giác", "3 cạnh"), ("Hình tứ giác", "4 cạnh")],
                            "Hai đoạn dài 4 cm và 3 cm có tổng độ dài bao nhiêu cm?", 7)
        return fact_set("Hình tứ giác có bao nhiêu cạnh?", "4", "3",
                        [("Quả bóng", "Khối cầu"), ("Lon nước", "Khối trụ")],
                        "Hai hình tứ giác có tất cả bao nhiêu cạnh?", 8)
    if any(x in name for x in ["lit", "ki-lo-gam", "ki-lo-gam", "nang hon", "khoi luong", "nuoc", "dung tich"]):
        if "lit" in name or "nuoc" in name or "dung tich" in name:
            return fact_set("Hai chai, mỗi chai 1 lít, có bao nhiêu lít?", "2", "1",
                            [("2 chai, mỗi chai 2 lít", "4 lít"), ("3 chai, mỗi chai 2 lít", "6 lít")],
                            "Ba bình, mỗi bình 2 lít, có bao nhiêu lít?", 6)
        return fact_set("Vật nào nặng hơn?", "Bao gạo 10 kg", "Túi gạo 2 kg",
                        [("3 kg và 5 kg", "3 kg nhẹ hơn"), ("8 kg và 4 kg", "8 kg nặng hơn")],
                        "Hai túi, mỗi túi 3 kg, nặng bao nhiêu kg?", 6)
    if any(x in name for x in ["met", "do dai", "chieu cao", "do luong"]):
        return fact_set("Một mét bằng bao nhiêu xăng-ti-mét?", "100", "10",
                        [("2 mét", "200 cm"), ("3 mét", "300 cm")],
                        "4 mét bằng bao nhiêu xăng-ti-mét?", 400)
    if any(x in name for x in ["bieu do tranh", "kiem dem", "phan loai", "so lieu", "chac chan", "co the", "thong ke", "xac suat"]):
        if "chac chan" in name or "co the" in name:
            return [choice("Tung đồng xu, có thể xuất hiện mặt ngửa không?", "Có thể", "Không thể"),
                    matching("Ghép tình huống với khả năng.",
                             [("Mặt trời mọc ở phía đông", "Chắc chắn"), ("Tung đồng xu được mặt ngửa", "Có thể")], "STANDARD"),
                    choice("Lấy bóng đỏ từ túi chỉ có bóng xanh là gì?", "Không thể", "Chắc chắn", "CHALLENGE")]
        return [choice("Có 3 bút đỏ và 5 bút xanh. Loại nào nhiều hơn?", "Bút xanh", "Bút đỏ"),
                matching("Ghép số lượng với số hình khi mỗi hình là 1.",
                         [("2 quyển", "★★"), ("4 quyển", "★★★★")], "STANDARD"),
                number("Có 4 quả cam và 3 quả táo. Có tất cả bao nhiêu quả?", 7, "CHALLENGE")]
    if any(x in name for x in ["nhan", "chia", "thua so", "tich", "thuong"]):
        return multiplication(name, seed)
    if any(x in name for x in ["cong", "tru", "hieu", "so hang", "tong", "nhieu hon", "it hon", "hon, kem", "them, bot", "them bot", "giai bai toan"]):
        return arithmetic(name, seed)
    if any(x in name for x in ["so co ba", "so tron", "so den", "so tu", "so trong pham vi", "don vi, chuc", "so sanh", "viet so", "tia so", "so lien truoc", "uoc luong"]):
        if any(x in name for x in ["ba chu so", "ba chu", "1000", "1 000", "so tron", "don vi, chuc"]):
            return [choice("Chữ số hàng chục của 352 là số nào?", "5", "3"),
                    matching("Ghép hàng với giá trị trong số 352.",
                             [("Hàng trăm", "300"), ("Hàng chục", "50"), ("Hàng đơn vị", "2")], "STANDARD"),
                    number("Số gồm 4 trăm, 2 chục và 6 đơn vị là số nào?", 426, "CHALLENGE")]
        n = 20 + seed % 60
        return [choice(f"Số nào lớn hơn {n}?", str(n + 2), str(n - 2)),
                visual("ABACUS", f"Dùng bàn tính biểu diễn số {10 + seed % 9}.", 10 + seed % 9, 0, 20, "STANDARD"),
                number(f"Số liền sau của {n} là số nào?", n + 1, "CHALLENGE")]
    # Review and experiential lessons use the topic to select a relevant task.
    if any(x in combined for x in ["nhan", "chia"]):
        return multiplication(combined, seed)
    if any(x in combined for x in ["cong", "tru"]):
        return arithmetic(combined, seed)
    if any(x in combined for x in ["khoi luong", "dung tich"]):
        return fact_set("Một chai 1 lít và một chai 2 lít có tất cả bao nhiêu lít?", "3", "2",
                        [("2 kg và 5 kg", "5 kg nặng hơn"), ("1 lít và 3 lít", "3 lít nhiều hơn")],
                        "Ba chai mỗi chai 2 lít chứa bao nhiêu lít?", 6)
    if any(x in combined for x in ["hinh phang", "hinh khoi", "hinh hoc"]):
        return fact_set("Hình tam giác có bao nhiêu cạnh?", "3", "4",
                        [("Quả bóng", "Khối cầu"), ("Lon nước", "Khối trụ")],
                        "Hai tam giác có tất cả bao nhiêu cạnh?", 6)
    if any(x in name for x in ["luyen tap", "on tap", "em lam duoc", "di tau tren song"]):
        return [choice("Có 12 que tính, thêm 8 que. Có tất cả bao nhiêu que?", "20", "18"),
                matching("Ghép phép tính với kết quả.",
                         [("15 − 6", "9"), ("8 + 7", "15"), ("5 × 2", "10")], "STANDARD"),
                number("Có 20 bạn, 7 bạn ra về. Còn bao nhiêu bạn?", 13, "CHALLENGE")]
    return []


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://localhost:5173")
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    session = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    base = args.base.rstrip("/")
    def get(path):
        with session.open(base + path, timeout=30) as response:
            return json.load(response)
    def write(method, path, payload):
        csrf = get("/api/auth/csrf")
        request = urllib.request.Request(base + path, data=json.dumps(payload).encode(), method=method,
                                         headers={"Content-Type": "application/json",
                                                  csrf["headerName"]: csrf["token"]})
        with session.open(request, timeout=30) as response:
            return json.load(response)
    user = write("POST", "/api/auth/login", dict(
        email=os.environ.get("EDULEARN_ADMIN_EMAIL", "admin.demo@example.test"),
        password=os.environ["EDULEARN_ADMIN_PASSWORD"], rememberMe=False))
    if user["role"] != "ADMIN":
        raise RuntimeError("Admin account required")
    for subject in get("/api/subjects"):
        if not subject.get("shared") or not normalize(subject["name"]).startswith("toan 2"):
            continue
        added = skipped = unmapped = 0
        for topic in get(f'/api/topics?subjectId={subject["id"]}'):
            for lesson in get(f'/api/lessons?topicId={topic["id"]}'):
                if lesson.get("activities"):
                    skipped += 1
                    continue
                activities = make_activities({**lesson, "topic": topic["name"]})
                if not activities:
                    unmapped += 1
                    print("Chưa có mẫu:", lesson["name"])
                    continue
                if args.apply:
                    payload = {key: lesson.get(key) for key in
                               ["name", "description", "learningContent", "images", "topicId"]}
                    payload["activities"] = activities
                    write("PUT", f'/api/lessons/{lesson["id"]}', payload)
                added += 1
        print(subject["name"], "added" if args.apply else "planned", added,
              "existing", skipped, "unmapped", unmapped, flush=True)


if __name__ == "__main__":
    main()
