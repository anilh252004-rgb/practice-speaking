"""Tách 36 tình huống trong So_tay_Speaking_B1_B2.md thành bài học cho web app.

Chạy:  python -I tools/build_sotay.py           (từ thư mục D:\\Practice speaking)
Đầu ra:
  app/data/sotay_src.json  : dữ liệu thô (để soạn bản dịch câu hỏi + thẻ từ)
  app/data/sotay.json      : 36 bài theo khuôn lessons.json (mã S01..S36)
  app/data/sotay_vi.json   : bản dịch tiếng Việt theo khuôn vi.json
Nếu có app/data/sotay_extra.json ({"S01": {"qvi": [...4 câu], "lex": [...]}}) thì
ghép bản dịch câu hỏi và thẻ từ vào.
"""
import html, json, os, re, sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "So_tay_Speaking_B1_B2.md")
DATA = os.path.join(ROOT, "app", "data")
sys.path.insert(0, os.path.join(ROOT, "tools"))
from build_data import inline  # noqa: E402  (Markdown dòng -> HTML an toàn)

LINK = re.compile(r"\[([^\]]*)\]\((https?://[^)\s]+)\)")


def strip_links(t):
    return LINK.sub(lambda m: m.group(1), t)


def norm(t):
    t = t.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", t).strip()


def lessons_raw(md):
    # Mỗi bài: "# Tiêu đề" ngay sau là dòng "[**Nguồn ...**](url)"
    heads = [m for m in re.finditer(r"^# (.+)$", md, re.M)]
    out = []
    for k, m in enumerate(heads):
        end = heads[k + 1].start() if k + 1 < len(heads) else len(md)
        body = md[m.end():end]
        if not re.match(r"\s*\[\*\*", body):
            continue
        # Nhãn "B1 / HẰNG NGÀY · TUẦN 01 / BÀI 01 / 36" nằm ngay TRƯỚC tiêu đề bài
        tag = re.findall(r"\*\*(B[12]) / ([^*]+?)\*\* \*\*TUẦN (\d+) / BÀI (\d+) / 36\*\*", md[max(0, m.start() - 400):m.start()])
        out.append((m.group(1).strip(), body, tag[-1] if tag else None))
    return out


def parse_one(n, title_vi, body, tag):
    src = re.search(r"\[\*\*(.+?)\*\*\]\((https?://[^)\s]+)\)", body)
    en = re.search(r"^## \[(.+?)\]\((https?://[^)\s]+)\)", body, re.M)
    url = en.group(2) if en else (src.group(2) if src else "")
    # Mô tả: đoạn link bị tách dòng ngay sau tiêu đề tiếng Anh
    after = body[en.end():] if en else body
    desc_m = re.search(r"^\s*((?:\[[^\]]*\]\([^)]*\)\s*)+)$", after, re.M)
    desc = norm(strip_links(desc_m.group(1))) if desc_m else ""

    # Gộp phần luyện tập thành 1 chuỗi phẳng (bỏ bảng, gạch ngang)
    lines = []
    for l in body.splitlines():
        s = l.strip()
        if not s or re.match(r"^\|\s*-", s) or s.startswith("## ") or "Quét để mở bài" in s and "Mở bài gốc" in s:
            continue
        if s.startswith("|"):
            s = " ".join(c.strip() for c in s.strip("|").split("|") if c.strip())
        lines.append(s)
    flat = norm(" ".join(lines))

    level, area, week, no = (tag[0], tag[1].strip(), int(tag[2]), int(tag[3])) if tag else ("", "", 0, n)

    def between(a, b):
        m = re.search(a + r"(.*?)(?=" + b + ")", flat)
        return m.group(1).strip() if m else ""

    turns = []
    for i in (1, 2, 3):
        seg = between(rf"\*\*0{i}\*\*", rf"\*\*0{i+1}\*\*|\*\*TỰ ĐÁP\*\*")
        m = re.match(r"(.*?)\*\*(.+?)\*\*(.*)$", seg)
        if not m:
            raise ValueError(f"Bài {n}: không tách được lượt {i}: {seg[:80]}")
        q, a, vi = m.group(1).strip(), m.group(2).strip(), m.group(3).strip()
        if not q:  # dạng bảng: câu hỏi nằm ngay trước, câu trả lời in đậm sau
            raise ValueError(f"Bài {n}: lượt {i} thiếu câu hỏi")
        turns.append({"q": strip_links(q), "a": strip_links(a), "vi": strip_links(vi)})

    self_q = between(r"\*\*TỰ ĐÁP\*\* \*\*", r"\*\*")
    usage = between(r"\*\*CÁCH DÙNG\*\*", r"\*\*NÓI KHÔNG NHÌN MẪU")
    task_m = re.search(r"\*\*NÓI KHÔNG NHÌN MẪU / (\d+) GIÂY\*\*(.*?)(?=\*\*B[12] /|\[\*\*Cách học|$)", flat)
    secs, task = (int(task_m.group(1)), task_m.group(2).strip()) if task_m else (45, "")
    return {
        "code": f"S{no:02d}", "titleVi": title_vi, "titleEn": en.group(1) if en else "", "url": url,
        "source": src.group(1) if src else "", "desc": desc, "level": level, "area": area, "week": week,
        "turns": turns, "selfQ": self_q, "usage": strip_links(usage), "taskSecs": secs, "task": strip_links(task),
    }


def esc(t):
    return html.escape(t, quote=False)


def to_lesson(r, extra):
    code = r["code"]
    ex = extra.get(code, {})
    qvi = ex.get("qvi", [])
    lex = ex.get("lex", [])
    lines = []
    for t in r["turns"]:
        lines.append({"sp": "Partner", "role": "Người hỏi", "text": t["q"]})
        lines.append({"sp": "You", "role": "Bạn", "text": t["a"]})
    link = f'<p>🎧 Bài gốc: <a href="{esc(r["url"])}" target="_blank" rel="noopener">{esc(r["titleEn"])} — {esc(r["source"])}</a></p>'
    usage_html = inline(r["usage"])
    model = "".join(
        f"<li><p><strong>{esc(t['q'])}</strong></p><blockquote><p><em>{esc(t['a'])}</em></p></blockquote><p class='vi-text'>{esc(t['vi'])}</p></li>"
        for t in r["turns"])
    sec = r["taskSecs"]
    return {
        "code": code, "group": "S", "groupName": "Sổ tay 36 tình huống",
        "title": f"{r['titleVi']} ({r['titleEn']})", "file": "So_tay_Speaking_B1_B2.md",
        "meta": {
            "Nguồn bài nghe": f'<a href="{esc(r["url"])}" target="_blank" rel="noopener">{esc(r["source"])}</a>',
            "Trình độ": esc(r["level"]), "Lĩnh vực": esc(r["area"].capitalize()),
            "Vị trí trong sổ tay": f"Tuần {r['week']:02d} · Bài {int(code[1:]):02d}/36",
        },
        "notes": [f"<p>{esc(r['desc'])}</p>"] if r["desc"] else [],
        "b1": {
            "intro": "<p><strong>Cách học:</strong> Nghe hội thoại mẫu 3 lượt. Lần 2 bật <em>Nghe mù</em> và tự trả lời thay vai <strong>You</strong> trước khi nghe đáp án. Sau đó mở bài gốc của British Council/Cambridge để nghe giọng người bản xứ.</p>",
            "lines": lines,
            "questions": f"<ol><li>Người hỏi muốn biết điều gì ở mỗi lượt?</li><li>Câu trả lời của <strong>You</strong> dùng cụm nào để giữ cuộc trò chuyện tiếp diễn?</li><li>{esc(r['selfQ'])} — bạn sẽ trả lời thế nào?</li></ol>",
            "traps": f"<p><strong>Ghi chú cách dùng:</strong> {usage_html}</p>",
            "link": link,
        },
        "lex": lex,
        "lexInfo": "<p>Thẻ từ chọn từ hội thoại của sổ tay. Nguồn tham khảo nghĩa: Tổng hợp theo chuẩn CEFR.</p>",
        "mistakes": f"<p>{usage_html}</p>",
        "b3": {
            "lines": [],
            "shadow": [{"mark": t["a"], "note": esc(t["vi"])} for t in r["turns"]],
        },
        "b4": (f"<h3>Nói không nhìn mẫu · {sec} giây</h3><p>{esc(r['task'])}</p>"
               f"<p><strong>Gợi ý:</strong> Nói {'45 giây ở B1' if r['level'] == 'B1' else '90 giây ở B2'}, ghi âm lại, nghe và chọn một điểm để sửa rồi thu lần hai.</p>"),
        "b5": (f"<h4>Đến lượt bạn</h4><p>Che câu in đậm và tự đáp trước. Sau đó trả lời câu hỏi mở:</p>"
               f"<blockquote><p><strong>{esc(r['selfQ'])}</strong></p></blockquote>"
               f"<p class='vi-text'>{esc(qvi[3]) if len(qvi) > 3 else ''}</p>"
               "<p>Trả lời 2–3 câu bằng ý của bạn và giải thích vì sao. Muốn được chấm, dán câu trả lời cho Claude.</p>"),
        "answers": f"<h3>Câu trả lời mẫu</h3><ol>{model}</ol><h3>Cách dùng</h3><p>{usage_html}</p>{link}",
        "statelog": (f"STATE_LOG\nNgày: <điền ngày học>\nPhiên: {code} – {r['titleVi']} ({r['titleEn']})\n"
                     f"Cụm cần ôn: {'; '.join(x['phrase'] for x in lex) or '(xem Thẻ từ)'}\n"
                     "Lỗi tự phát hiện khi ghi âm: <điền>\nĐề xuất phiên tiếp theo: <điền>"),
        "links": link,
    }, {
        "b1": [v for t, qv in zip(r["turns"], (qvi + [""] * 3)[:3]) for v in (qv, t["vi"])],
        "b3": [],
        "ex": [x.get("exVi", "") for x in lex],
    }


def main():
    md = open(SRC, encoding="utf-8").read().replace("\r\n", "\n")
    raws = [parse_one(i + 1, t, b, g) for i, (t, b, g) in enumerate(lessons_raw(md))]
    codes = [r["code"] for r in raws]
    problems = []
    if codes != [f"S{i:02d}" for i in range(1, 37)]:
        problems.append(f"mã bài: {codes}")
    for r in raws:
        for k, t in enumerate(r["turns"], 1):
            if not t["vi"] or len(t["a"].split()) < 2:
                problems.append(f"{r['code']} lượt {k}: {t}")
        if not (r["selfQ"] and r["usage"] and r["task"] and r["url"]):
            problems.append(f"{r['code']} thiếu phần: selfQ={bool(r['selfQ'])} usage={bool(r['usage'])} task={bool(r['task'])} url={bool(r['url'])}")
    json.dump(raws, open(os.path.join(DATA, "sotay_src.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    extra_p = os.path.join(DATA, "sotay_extra.json")
    extra = json.load(open(extra_p, encoding="utf-8")) if os.path.exists(extra_p) else {}
    lessons, vi = [], {}
    for r in raws:
        L, V = to_lesson(r, extra)
        lessons.append(L)
        vi[r["code"]] = V
        if extra and (len(L["lex"]) < 4 or len(extra.get(r["code"], {}).get("qvi", [])) != 4):
            problems.append(f"{r['code']}: extra thiếu (lex {len(L['lex'])}, qvi {len(extra.get(r['code'], {}).get('qvi', []))})")
    json.dump(lessons, open(os.path.join(DATA, "sotay.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(vi, open(os.path.join(DATA, "sotay_vi.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(raws)} bài sổ tay | extra: {'có' if extra else 'chưa có'}")
    print("Vấn đề:", problems or "không có")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
