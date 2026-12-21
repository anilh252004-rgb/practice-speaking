"""Kiểm tra file bài mở rộng (Content Expansion Pack).

Chạy:  python -I tools/check_expand.py app/data/expand_life.json [file khác ...]
In "OK" cho từng bài hợp lệ, liệt kê lỗi nếu có; mã thoát 1 nếu còn lỗi.
"""
import json, re, sys

sys.stdout.reconfigure(encoding="utf-8")
FORMATS = {"roleplay", "multiparty", "pitch60", "errorspot", "negotiation"}
REGISTERS = {"Informal", "Neutral", "Formal"}
BUCKETS = {"daily", "work", "marker"}
VTYPES = ["baseline", "friction", "curveball"]
LEX_KEYS = ["phrase", "core", "bucket", "type", "tone", "ipa", "en", "vi", "upgrade", "ex", "exVi", "pron"]


def words(t):
    return len(re.findall(r"[A-Za-z']+", t))


def check_lex(code, where, it, errs):
    for k in LEX_KEYS:
        if k not in it or (k != "upgrade" and not str(it[k]).strip()):
            errs.append(f"{code} {where} '{it.get('phrase')}': thiếu {k}")
    if it.get("bucket") not in BUCKETS:
        errs.append(f"{code} {where} '{it.get('phrase')}': bucket sai {it.get('bucket')}")
    if it.get("tone") not in REGISTERS:
        errs.append(f"{code} {where} '{it.get('phrase')}': tone phải là Informal/Neutral/Formal")
    up = it.get("upgrade") or {}
    if not (up.get("basic") and up.get("better")):
        errs.append(f"{code} {where} '{it.get('phrase')}': upgrade cần basic + better")
    if it.get("core") and it["core"].lower() not in it.get("phrase", "").lower():
        errs.append(f"{code} {where} '{it.get('phrase')}': core phải nằm trong phrase")


def check(lesson, errs):
    c = lesson.get("code", "?")
    for k in ["code", "area", "topic", "titleVi", "titleEn", "level", "format", "register", "goal", "variants",
              "roleplay", "lex", "bonus", "formatTask", "listenTraps", "questions"]:
        if k not in lesson:
            errs.append(f"{c}: thiếu trường {k}")
    if lesson.get("format") not in FORMATS:
        errs.append(f"{c}: format sai {lesson.get('format')}")
    if lesson.get("register") not in REGISTERS:
        errs.append(f"{c}: register sai")
    vs = lesson.get("variants", [])
    if [v.get("type") for v in vs] != VTYPES:
        errs.append(f"{c}: variants phải đúng thứ tự {VTYPES}")
    for v in vs:
        ls = v.get("lines", [])
        if not 6 <= len(ls) <= 12:
            errs.append(f"{c} {v.get('type')}: cần 6-12 lượt, có {len(ls)}")
        if len({l.get('sp') for l in ls}) < 2:
            errs.append(f"{c} {v.get('type')}: cần ít nhất 2 người nói")
        for l in ls:
            if not all(str(l.get(k, "")).strip() for k in ["sp", "role", "text", "vi"]):
                errs.append(f"{c} {v.get('type')}: lượt thiếu sp/role/text/vi")
        total = sum(words(l.get("text", "")) for l in ls)
        if not 110 <= total <= 300:
            errs.append(f"{c} {v.get('type')}: hội thoại {total} từ (cần 110-300)")
        for k in ["titleVi", "setting", "tension"]:
            if not str(v.get(k, "")).strip():
                errs.append(f"{c} {v.get('type')}: thiếu {k}")
    if vs and vs[-1].get("type") == "curveball" and not str(vs[-1].get("twist", "")).strip():
        errs.append(f"{c}: curveball thiếu twist")
    rp = lesson.get("roleplay", {})
    for k in ["aiRole", "userRole", "brief", "opening", "successCriteria"]:
        if not str(rp.get(k, "")).strip():
            errs.append(f"{c}: roleplay thiếu {k}")
    hc = rp.get("hiddenConstraints", [])
    if len(hc) != 3 or not all(str(h).strip() for h in hc):
        errs.append(f"{c}: roleplay.hiddenConstraints cần đúng 3 (1 cho mỗi biến thể)")
    if lesson.get("format") == "multiparty" and len(rp.get("aiRoles", [])) != 2:
        errs.append(f"{c}: multiparty cần roleplay.aiRoles gồm 2 vai trái quan điểm")
    if lesson.get("format") == "negotiation":
        ng = rp.get("negotiation", {})
        for k in ["target", "walkaway", "concessions"]:
            if not ng.get(k):
                errs.append(f"{c}: negotiation thiếu {k}")
    lex, bonus = lesson.get("lex", []), lesson.get("bonus", [])
    if not 6 <= len(lex) <= 8:
        errs.append(f"{c}: lex cần 6-8 mục, có {len(lex)}")
    if not 4 <= len(bonus) <= 5:
        errs.append(f"{c}: bonus cần 4-5 mục, có {len(bonus)}")
    for it in lex:
        check_lex(c, "lex", it, errs)
    for it in bonus:
        check_lex(c, "bonus", it, errs)
        if not str(it.get("context", "")).strip():
            errs.append(f"{c} bonus '{it.get('phrase')}': thiếu context (ngữ cảnh lân cận)")
    allx = lex + bonus
    if allx:
        n = len(allx)
        cnt = {b: sum(1 for x in allx if x.get("bucket") == b) for b in BUCKETS}
        if not (cnt["daily"] >= round(n * 0.35) and cnt["work"] >= round(n * 0.15) and cnt["marker"] >= 2):
            errs.append(f"{c}: tỷ lệ bucket lệch {cnt} (mục tiêu ~50% daily / 30% work / 20% marker)")
        seen = set()
        for x in allx:
            p = x.get("phrase", "").lower()
            if p in seen:
                errs.append(f"{c}: trùng cụm '{p}'")
            seen.add(p)
    if len(rp.get("mustUse", [])) < 2:
        errs.append(f"{c}: roleplay.mustUse cần ít nhất 2 cụm từ lex")
    ft = lesson.get("formatTask", {})
    if not (str(ft.get("instructions", "")).strip() and ft.get("items")):
        errs.append(f"{c}: formatTask cần instructions + items")
    if lesson.get("format") == "errorspot":
        for it in ft.get("items", []):
            if not all(k in it for k in ("wrong", "fix1", "fix2", "why")):
                errs.append(f"{c}: errorspot item cần wrong/fix1/fix2/why")
    if len(lesson.get("listenTraps", [])) < 2:
        errs.append(f"{c}: cần ≥2 listenTraps")
    if len(lesson.get("questions", [])) < 3:
        errs.append(f"{c}: cần ≥3 questions")


def main(paths):
    errs, n = [], 0
    for p in paths:
        data = json.load(open(p, encoding="utf-8"))
        for lesson in data:
            before = len(errs)
            check(lesson, errs)
            n += 1
            print(("OK  " if len(errs) == before else "LỖI ") + lesson.get("code", "?"))
    print(f"\n{n} bài, {len(errs)} lỗi")
    for e in errs:
        print(" -", e)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
