"""Chuyển 23 file bài học Markdown thành app/data/lessons.json cho web app.
Chạy:  python -I tools/build_data.py   (từ thư mục D:\\Practice speaking)
"""
import glob, html, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "He_thong_Speaking", "Phien_hoc")
OUT = os.path.join(ROOT, "app", "data", "lessons.json")
GROUPS = {"A": "Micro-skills", "B": "Đời sống", "C": "Công sở", "D": "Nghe → Nói"}


# ---------- Markdown tối giản -> HTML ----------
def inline(t):
    codes = []
    t = re.sub(r"`([^`]+)`", lambda m: codes.append(m.group(1)) or f"\x00{len(codes)-1}\x00", t)
    t = html.escape(t, quote=False)
    t = re.sub(r"\[([^\]]+)\]\((https?://[^)\s]+)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', t)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", r"\1", t)  # link nội bộ .md -> chữ thường
    t = re.sub(r"(?<![\"'>])(https?://[^\s<)]+)", r'<a href="\1" target="_blank" rel="noopener">\1</a>', t)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    t = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<em>\1</em>", t)
    t = re.sub(r"\x00(\d+)\x00", lambda m: "<code>" + html.escape(codes[int(m.group(1))], quote=False) + "</code>", t)
    return t


def md(text):
    lines = text.strip("\n").splitlines()
    out, i = [], 0
    while i < len(lines):
        l = lines[i]
        s = l.strip()
        if not s or s == "---":
            i += 1; continue
        if s.startswith("```"):
            j = i + 1; buf = []
            while j < len(lines) and not lines[j].strip().startswith("```"):
                buf.append(lines[j]); j += 1
            out.append("<pre>" + html.escape("\n".join(buf)) + "</pre>"); i = j + 1; continue
        m = re.match(r"(#{2,6})\s+(.*)", s)
        if m:
            lvl = min(len(m.group(1)) + 1, 6)
            out.append(f"<h{lvl}>{inline(m.group(2))}</h{lvl}>"); i += 1; continue
        if s.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{2,}:?", c) for c in cells):
                    rows.append(cells)
                i += 1
            h = "<div class='tbl'><table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in rows[0]) + "</tr></thead><tbody>"
            h += "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rows[1:])
            out.append(h + "</tbody></table></div>"); continue
        if s.startswith(">"):
            buf = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].lstrip()); i += 1
            out.append("<blockquote>" + md("\n".join(buf)) + "</blockquote>"); continue
        if re.match(r"(\d+\.|[-*])\s", s):
            base = len(l) - len(l.lstrip())
            tag = "ol" if re.match(r"\d+\.", s) else "ul"
            items = []
            while i < len(lines):
                cur = lines[i]; cs = cur.strip(); ind = len(cur) - len(cur.lstrip())
                if not cs:
                    # dòng trống: tiếp tục nếu dòng sau vẫn là mục cùng danh sách
                    if i + 1 < len(lines) and re.match(r"\s*(\d+\.|[-*])\s", lines[i + 1]) and (len(lines[i+1]) - len(lines[i+1].lstrip())) >= base:
                        i += 1; continue
                    break
                if ind == base and re.match(r"(\d+\.|[-*])\s", cs):
                    items.append([re.sub(r"^(\d+\.|[-*])\s+", "", cs)])
                elif ind > base and items:
                    items[-1].append(cur[base + 2:] if len(cur) > base + 2 else cs)
                else:
                    break
                i += 1
            li = []
            for it in items:
                first, rest = it[0], "\n".join(it[1:])
                li.append("<li>" + inline(first) + (md(rest) if rest.strip() else "") + "</li>")
            out.append(f"<{tag}>" + "".join(li) + f"</{tag}>"); continue
        buf = []
        while i < len(lines) and lines[i].strip() and not re.match(r"(#{2,6}\s|\||>|```|---$|(\d+\.|[-*])\s)", lines[i].strip()):
            buf.append(lines[i].strip()); i += 1
        out.append("<p>" + "<br>".join(inline(b) for b in buf) + "</p>")
    return "\n".join(out)


# ---------- Tách phần ----------
def sections(text, level):
    """Chia theo heading cấp `level` -> list (tiêu đề, nội dung)."""
    pat = re.compile(rf"^{'#'*level}\s+(.*)$", re.M)
    idx = [(m.start(), m.end(), m.group(1).strip()) for m in pat.finditer(text)]
    res = [("", text[: idx[0][0]] if idx else text)]
    for k, (s, e, t) in enumerate(idx):
        res.append((t, text[e: idx[k + 1][0] if k + 1 < len(idx) else len(text)]))
    return res


def find(secs, *keys):
    for t, b in secs:
        if all(k.lower() in t.lower() for k in keys):
            return b
    return ""


def clean_speech(t):
    return re.sub(r"\s+", " ", t.replace("*", "").replace("`", "")).strip()


def dialogue(block):
    out = []
    for l in block.splitlines():
        s = l.strip().lstrip(">").strip()
        m = re.match(r"\*\*([^*:]+?)(?:\s*\(([^)]*)\))?:\*\*\s*(.+)", s)
        if m:
            out.append({"sp": m.group(1).strip(), "role": (m.group(2) or "").strip(), "text": clean_speech(m.group(3))})
    return out


def lexical(block):
    rows = []
    for l in block.splitlines():
        s = l.strip()
        if not s.startswith("|"):
            continue
        c = [x.strip() for x in s.strip("|").split("|")]
        if len(c) != 6 or c[0].startswith("Cụm") or re.fullmatch(r":?-+:?", c[0]):
            continue
        rows.append({"phrase": c[0].replace("*", "").strip(), "ipa": c[1].strip("`").strip(),
                     "en": c[2].replace("*", ""), "vi": c[3].replace("*", ""), "tone": c[4].replace("*", ""),
                     "ex": c[5].strip().strip("*").strip()})
    return rows


def shadow(block):
    items = []
    for l in block.splitlines():
        m = re.match(r"\s*\d+\.\s+`(.+)`\s*$", l)
        if m:
            items.append({"mark": m.group(1), "note": ""}); continue
        m = re.match(r"\s+-\s+(.*)", l)
        if m and items:
            items[-1]["note"] += (" " if items[-1]["note"] else "") + inline(m.group(1))
    return items


def parse(path):
    raw = open(path, encoding="utf-8").read().replace("\r\n", "\n")
    name = os.path.basename(path)
    code = name[:3]
    title = re.search(r"^# (.+)$", raw, re.M).group(1)
    title = re.sub(r"^Phiên\s+\w+\s*[:：]\s*", "", title).strip()
    top = sections(raw, 2)
    head = top[0][1]
    meta = {}
    for l in head.splitlines():
        m = re.match(r"\s*-\s+\*\*(.+?):\*\*\s*(.+)", l)
        if m:
            meta[m.group(1).strip()] = inline(m.group(2).strip())
    notes = [md(b) for b in re.findall(r"^(>.*(?:\n>.*)*)", head, re.M)]

    b1 = sections(find(top, "Block 1"), 3)
    b2raw = find(top, "Block 2")
    b2 = sections(b2raw, 3)
    b3 = sections(find(top, "Block 3"), 3)
    ans = find(top, "Đáp án")
    state = find(top, "STATE_LOG")
    m = re.search(r"```[a-z]*\n(.*?)```", state, re.S)
    lesson = {
        "code": code, "group": code[0], "groupName": GROUPS[code[0]], "title": title, "file": name,
        "meta": meta, "notes": notes,
        "b1": {
            "intro": md(b1[0][1]),
            "lines": dialogue(find(b1, "Đoạn")),
            "questions": md(find(b1, "câu hỏi")),
            "traps": md(find(b1, "bẫy")),
            "link": md(find(b1, "Link")),
        },
        "lex": lexical(b2raw),
        "lexInfo": md(b2[0][1]),
        "mistakes": md(find(b2, "lỗi")),
        "b3": {
            "lines": dialogue(find(b3, "Hội thoại")),
            "shadow": shadow(find(b3, "Shadowing")),
        },
        "b4": md(find(top, "Block 4")),
        "b5": md(find(top, "Block 5")),
        "answers": md(ans),
        "statelog": (m.group(1).strip() if m else state.strip()),
        "links": md(find(top, "Link luyện nghe thêm")),
    }
    return lesson


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    files = sorted(glob.glob(os.path.join(SRC, "*.md")))
    data, problems = [], []
    for f in files:
        L = parse(f)
        c = L["code"]
        if not (2 <= len(L["b1"]["lines"]) <= 14): problems.append(f"{c}: b1 {len(L['b1']['lines'])} lượt")
        if len(L["lex"]) != 8: problems.append(f"{c}: lex {len(L['lex'])}")
        if not (3 <= len(L["b3"]["lines"]) <= 12): problems.append(f"{c}: b3 {len(L['b3']['lines'])} lượt")
        if len(L["b3"]["shadow"]) != 4: problems.append(f"{c}: shadow {len(L['b3']['shadow'])}")
        for k in ["b4", "b5", "answers", "statelog"]:
            if len(L[k]) < 200: problems.append(f"{c}: {k} ngắn ({len(L[k])})")
        data.append(L)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(data, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{len(data)} bài -> {OUT}")
    print("Vấn đề:", problems or "không có")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
