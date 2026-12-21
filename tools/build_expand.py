"""Ghép bài mở rộng (Task 2) thành dữ liệu web + tài liệu kho đề.

Chạy:  python -I tools/build_expand.py      (từ D:\\Practice speaking)
Đầu vào : app/data/expand_life.json, expand_work.json, expand_reflex.json
Đầu ra  : app/data/expand.json      (bài học theo khuôn lessons.json, nhóm E)
          app/data/expand_vi.json   (bản dịch theo khuôn vi.json)
          He_thong_Speaking/03_Kho_de_mo_rong.md  (catalog "Khởi tạo kho đề")
"""
import html, json, os, re, sys

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "app", "data")
PARTS = ["expand_life.json", "expand_work.json", "expand_reflex.json"]
FORMAT_VI = {
    "roleplay": "🎭 Role-play 1-1", "multiparty": "👥 Multi-party (AI 2 vai)", "pitch60": "⏱️ 60-second pitch",
    "errorspot": "🔍 Error-spotting & paraphrase", "negotiation": "🤝 Negotiation drill",
}
VAR_META = [("b1", "✅ Chuẩn", "Baseline"), ("v2", "⚡ Ma sát", "Friction"), ("v3", "🌀 Bất ngờ", "Curveball")]
BUCKET_VI = {"daily": "Đời sống", "work": "Công sở", "marker": "Từ nối / phản xạ"}
e = lambda t: html.escape(str(t or ""), quote=False)


def bold_core(it):
    p, c = e(it["phrase"]), it.get("core") or ""
    if c:
        i = it["phrase"].lower().find(c.lower())
        if i >= 0:
            raw = it["phrase"]
            return e(raw[:i]) + "<strong>" + e(raw[i:i + len(c)]) + "</strong>" + e(raw[i + len(c):])
    return p


def lex_table(items, bonus=False):
    rows = "".join(
        f"<tr><td>{bold_core(x)}<div class='xp-ipa'>{e(x['ipa'])}</div></td>"
        f"<td><span class='xp-bk xp-{e(x['bucket'])}'>{BUCKET_VI.get(x['bucket'], '')}</span><div class='xp-tone'>{e(x['type'])} · {e(x['tone'])}</div></td>"
        f"<td>{e(x['en'])}<div class='vi-text'>{e(x['vi'])}</div></td>"
        f"<td class='xp-up'><span>{e(x['upgrade']['basic'])}</span> → <b>{e(x['upgrade']['better'])}</b></td>"
        f"<td><em>{e(x['ex'])}</em><div class='vi-text'>{e(x['exVi'])}</div><div class='xp-pron'>🔊 {e(x['pron'])}</div>"
        f"{('<div class=xp-ctx>Ngữ cảnh: ' + e(x.get('context')) + '</div>') if bonus else ''}</td></tr>"
        for x in items)
    return ("<div class='xp-table-wrap'><table class='xp-table'><thead><tr><th>Cụm từ</th><th>Nhóm · sắc thái</th>"
            "<th>Nghĩa</th><th>Nâng cấp B1 → C1</th><th>Ví dụ</th></tr></thead><tbody>" + rows + "</tbody></table></div>")


def to_lesson(L):
    code = L["code"]
    vs = L["variants"]
    rp = L["roleplay"]
    allx = L["lex"] + L["bonus"]
    strip = lambda ls: [{"sp": l["sp"], "role": l["role"], "text": l["text"]} for l in ls]
    modes = [{"key": k, "label": lab, "short": sh, "lines": strip(v["lines"])} for (k, lab, sh), v in zip(VAR_META, vs)]
    # Shadowing: 4 câu có chứa cụm từ đáng học (ưu tiên), lấy từ cả 3 kịch bản
    phrases = [x["phrase"].lower() for x in allx]
    pool = [(l, v) for v in vs for l in v["lines"]]
    picked = [p for p in pool if any(ph.split(" (")[0] in p[0]["text"].lower() for ph in phrases)]
    for p in pool:
        if len(picked) >= 4:
            break
        if p not in picked and len(p[0]["text"].split()) >= 7:
            picked.append(p)
    shadow = [{"mark": l["text"], "note": e(l["vi"])} for l, _ in picked[:4]]
    traps = "".join(f"<li>{e(t)}</li>" for t in L["listenTraps"])
    qs = "".join(f"<li>{e(q)}</li>" for q in L["questions"])
    ft = L["formatTask"]
    if L["format"] == "errorspot":
        ans_ft = "".join(f"<li><s>{e(i['wrong'])}</s><br>✅ {e(i['fix1'])}<br>✅ {e(i['fix2'])}<div class='vi-text'>{e(i['why'])}</div></li>" for i in ft["items"])
    else:
        ans_ft = "".join(f"<li>{e(i if isinstance(i, str) else json.dumps(i, ensure_ascii=False))}</li>" for i in ft["items"])
    variants_note = "".join(f"<li><strong>{lab} – {e(v['titleVi'])}</strong>: {e(v['setting'])}</li>" for (_, lab, _), v in zip(VAR_META, vs))
    lesson = {
        "code": code, "group": "E", "groupName": "Mở rộng · Kịch bản biến thể",
        "title": f"{L['titleVi']} ({L['titleEn']})", "file": "",
        "meta": {"Lĩnh vực": e(f"{L['area']} · {L['topic']}"), "Dạng bài": FORMAT_VI[L["format"]],
                 "Văn phong": e(L["register"]), "Trình độ": e(L["level"])},
        "notes": [f"<p>🎯 {e(L['goal'])}</p><ul class='xp-vlist'>{variants_note}</ul>"],
        "b1": {
            "intro": f"<p><strong>3 kịch bản cùng chủ đề:</strong> nghe lần lượt Chuẩn → Ma sát → Bất ngờ (chọn ở thanh phía trên video). Lần 2 bật <em>Nghe mù</em>.</p>",
            "lines": modes[0]["lines"], "questions": f"<ol>{qs}</ol>",
            "traps": f"<ul>{traps}</ul>", "link": "",
        },
        "videoModes": modes,
        "lex": [{"phrase": x["phrase"], "ipa": x["ipa"], "en": x["en"], "vi": x["vi"],
                 "tone": f"{x['tone']} · {BUCKET_VI.get(x['bucket'], '')}{' · Bonus' if x in L['bonus'] else ''}",
                 "ex": x["ex"], "upgrade": x["upgrade"], "core": x.get("core", ""), "pron": x.get("pron", ""),
                 "bonus": x in L["bonus"]} for x in allx],
        "lexInfo": ("<h4>📚 Lexical Bank — cụm chủ đề chính</h4>" + lex_table(L["lex"]) +
                    "<h4>🎁 Bonus Daily Chunks — ngữ cảnh lân cận</h4>" + lex_table(L["bonus"], True) +
                    "<p class='xp-note'>Tỷ lệ mục tiêu: ~50% đời sống · ~30% công sở · ~20% từ nối/phản xạ. Phần <strong>in đậm</strong> là cốt lõi hay đi cùng nhau. Nguồn: Tổng hợp theo chuẩn CEFR (Oxford / Cambridge / English Collocations in Use).</p>"),
        "mistakes": "",
        "b3": {"lines": [], "shadow": shadow},
        "b4": "", "b5": "",
        "answers": (f"<h3>Câu hỏi nghe hiểu</h3><ol>{qs}</ol><h3>Bẫy nghe</h3><ul>{traps}</ul>"
                    f"<h3>{FORMAT_VI[L['format']]} — gợi ý</h3><ol>{ans_ft}</ol>"),
        "statelog": "\n".join([
            "STATE_LOG:", "  Ngày: YYYY-MM-DD", f"  Mã phiên: {code} – {L['titleVi']} ({L['titleEn']})",
            "  Lỗi ngữ pháp lặp lại:", "    - [điền] [Số lần lặp: 1]",
            "  Lỗi Listening lặp lại:", "    - [điền] [Số lần lặp: 1]",
            "  USED_SCENARIOS:", f"    - {code}-[baseline|friction|curveball] ({L['format']})",
            f"  REGISTER_FOCUS: {L['register']}",
            "  LEXICAL_BANK_USED:", *[f'    - "{p}"' for p in rp.get("mustUse", [])],
            "  COLLOCATION_ERRORS:", "    - [cụm dùng sai] → [cụm đúng] [Số lần lặp: 1]",
            "  Ghi chú: [điểm làm tốt / phản xạ còn chậm]",
        ]),
        "links": "",
        "expand": {k: L[k] for k in ("area", "topic", "format", "register", "goal", "variants", "roleplay", "formatTask")},
    }
    vi = {k: [l["vi"] for l in v["lines"]] for (k, _, _), v in zip(VAR_META, vs)}
    vi.update({"b3": [], "ex": [x["exVi"] for x in allx]})
    return lesson, vi


def catalog_md(lessons):
    out = ["# Kho đề mở rộng (Content Expansion Pack · B1–B2 → C1)", "",
           "> Lệnh **`Khởi tạo kho đề`** → AI Coach xuất bảng chủ đề + 3 biến thể mẫu + 12 cụm khởi tạo dưới đây. Ở lượt bình thường, vào thẳng phiên học theo khung 5 Block.",
           "> Mỗi bài trên web (nhóm **E**) có: 3 kịch bản (Chuẩn · Ma sát · Bất ngờ), đóng vai bốc ngẫu nhiên kèm **điều kiện ẩn**, Lexical Bank có cặp nâng cấp và Bonus Daily Chunks.", "",
           "## 1. Bảng chủ đề mở rộng", "", "| Mã | Mảng | Chủ đề | Bài | Dạng bài | Văn phong |", "| --- | --- | --- | --- | --- | --- |"]
    for L in lessons:
        out.append(f"| {L['code']} | {L['area']} | {L['topic']} | {L['titleVi']} ({L['titleEn']}) | {FORMAT_VI[L['format']]} | {L['register']} |")
    out += ["", "## 2. Ma trận 3 biến thể của từng bài", ""]
    for L in lessons:
        out.append(f"### {L['code']} · {L['titleVi']}")
        for (_, lab, sh), v in zip(VAR_META, L["variants"]):
            extra = f" — *Twist:* {v['twist']}" if v.get("twist") else ""
            out.append(f"- **{lab} ({sh}) – {v['titleVi']}:** {v['setting']} *Điểm khó:* {v['tension']}{extra}")
        out.append("")
    out += ["## 3. 12 cụm khởi tạo (Starter chunks)", "", "| Cụm từ | Nhóm | Sắc thái | Nâng cấp B1 → C1 | Nghĩa |", "| --- | --- | --- | --- | --- |"]
    seen, picks = set(), []
    for bucket, n in (("daily", 6), ("work", 4), ("marker", 2)):
        for L in lessons:
            for x in L["lex"] + L["bonus"]:
                if x["bucket"] == bucket and x["phrase"] not in seen and sum(1 for p in picks if p["bucket"] == bucket) < n:
                    seen.add(x["phrase"]); picks.append(x); break
    for x in picks:
        out.append(f"| **{x['phrase']}** | {BUCKET_VI[x['bucket']]} | {x['tone']} | {x['upgrade']['basic']} → {x['upgrade']['better']} | {x['vi']} |")
    out += ["", "## 4. Dạng bài luân phiên", "",
            "- Role-play 1-1 · Multi-party (AI 2 vai trái quan điểm) · 60-second pitch · Error-spotting & paraphrase · Negotiation drill.",
            "- Mỗi bài mới đổi ít nhất 1 yếu tố (bối cảnh, số người, sắc thái, bẫy nghe) — đối chiếu `USED_SCENARIOS` trong `02_STATE_LOG.md`."]
    return "\n".join(out) + "\n"


def main():
    raw = []
    for p in PARTS:
        fp = os.path.join(DATA, p)
        if os.path.exists(fp):
            raw += json.load(open(fp, encoding="utf-8"))
        else:
            print("Thiếu", p)
    raw.sort(key=lambda L: L["code"])
    lessons, vi = [], {}
    for L in raw:
        a, b = to_lesson(L)
        lessons.append(a); vi[L["code"]] = b
    json.dump(lessons, open(os.path.join(DATA, "expand.json"), "w", encoding="utf-8"), ensure_ascii=False)
    json.dump(vi, open(os.path.join(DATA, "expand_vi.json"), "w", encoding="utf-8"), ensure_ascii=False)
    open(os.path.join(ROOT, "He_thong_Speaking", "03_Kho_de_mo_rong.md"), "w", encoding="utf-8").write(catalog_md(raw))
    print(f"{len(lessons)} bài mở rộng: {', '.join(L['code'] for L in raw)}")


if __name__ == "__main__":
    main()
