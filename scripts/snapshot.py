"""Rebuild the public, aggregate-only snapshot from the pinned Git tree. No checkout or execution."""
import csv
from hashlib import sha256
from html import unescape
from io import StringIO
import json
from pathlib import Path
import re
import subprocess
import sys

REF = "57d3b08d2a60e0d3f1f358eaad9da61c1309f25f"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "data"
OUT.mkdir(exist_ok=True)
SOURCE = Path(sys.argv[1]).resolve()
fingerprints = {}
outputs = {}


def tree(*args):
    return subprocess.check_output(["git", "--no-optional-locks", "-C", str(SOURCE), *args])


def raw(file):
    content = tree("show", f"{REF}:docs/{file}")
    fingerprints[file] = sha256(content).hexdigest()
    return content.decode("utf-8-sig")


def decode(file, prefix):
    text = raw(file).strip()
    if not text.startswith(prefix):
        raise ValueError(f"Unexpected structure in {file}")
    return json.loads(text[len(prefix):].removesuffix(";"))


def save(name, value):
    data = json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
    file = OUT / (name + ".json")
    file.parent.mkdir(exist_ok=True)
    file.write_bytes(data)
    outputs[name] = sha256(data).hexdigest()


def editorial_fields(item):
    """Remove workflow wording in public notes without changing the underlying series."""
    for field in ("source", "note", "status_cn"):
        text = item.get(field)
        if not text:
            continue
        text = re.sub(r"用户 \d+-\d+ 要求改用这份文件。", "", text)
        text = re.sub(r"用户 \d+-\d+ 定用 ", "改用 ", text)
        text = text.replace("（用户要求补上缺口）", "").replace("（用户提供）", "")
        text = text.replace("用户提供的", "").replace("文件只到提供那天，之后没有值", "末次有效日之后保留缺值")
        text = text.replace("（P0-1 已写明）", "").replace("P0-1 已写明来源和历史长度在 P1 核实", "来源和历史覆盖仍待核实")
        text = text.replace("按 P0-1 计算", "按原定义计算").replace("P0-1", "原定义").replace("P0-2", "原审查表")
        item[field] = text


def comparison_tables(html):
    """Only the text in the three fixed comparison tables, never HTML or script."""
    section = html.split('<section id="eval"', 1)[1].split('<section id="method"', 1)[0]
    tables = re.findall(r"<table\b[^>]*>(.*?)</table>", section, re.S)
    output = []
    for table, height, width in zip(tables[:3], (4, 40, 11), (9, 5, 10), strict=True):
        rows = []
        for tr in re.findall(r"<tr\b[^>]*>(.*?)</tr>", table, re.S):
            cells = re.findall(r"<t[hd]\b[^>]*>(.*?)</t[hd]>", tr, re.S)
            rows.append([" ".join(unescape(re.sub(r"<[^>]*>", " ", cell)).split()) for cell in cells])
        if len(rows) != height or any(len(r) != width for r in rows):
            raise ValueError("Changed comparison table layout")
        output.append(rows)
    return output


def library():
    lib = decode("lib-index.js", "window.MSLibIdx=")
    blocks = {}
    for group in lib["files"]:
        if not re.fullmatch(r"(?:MS|OS)-\d{2}|_base", group):
            raise ValueError(group)
        prefix = 'window.MSLibD=window.MSLibD||{};MSLibD["' + group + '"]='
        if group == "_base":
            prefix = "window.MSLibBase="
        blocks[group] = decode("lib/" + group + ".js", prefix)
        if group != "_base":
            for item in blocks[group].values():
                editorial_fields(item)
        save("lib/" + group, blocks[group])
    meta = {}
    cal = blocks["_base"]["cal"]
    for code, row in lib["rows"].items():
        item = blocks[row["g"]][code]
        src = blocks[row["src_g"]][row["src"]]
        thin = {k: v for k, v in item.items() if k not in {"p", "b", "v", "res", "clusters"}}
        v, p = src.get("v") or [], src.get("p") or []
        last = next((i for i in reversed(range(len(v))) if v[i] is not None), None)
        thin.update(lastV=v[-1] if v else None, lastP=p[-1] if p else None,
                    lastD=cal[src["i0"] + last] if last is not None else None,
                    trail=v[-60:], pTrail=p[-60:])
        meta[code] = thin
    lib["meta"] = meta
    save("library", lib)


def events():
    files = tree("ls-tree", "-z", "--name-only", REF + ":docs/lowfreq").decode().split("\0")
    data = {"asof": json.loads(raw("lowfreq/ev3_summary.json"))["数据截止"],
            "files": [f for f in files if f and re.fullmatch(r"[^/\\]+[.](?:md|csv|png|json)", f)]}
    names = dict(monitor="监控表", performance="收益风险对照表", tracking="样本外跟踪",
                 risks="失效条件", similar="相似事件")
    for key, filename in names.items():
        data[key] = list(csv.DictReader(StringIO(raw("lowfreq/" + filename + ".csv"))))
    save("events", data)


def market():
    html = raw("index.html")
    match = re.search(r'<script\b[^>]*\bid="hover-data"[^>]*>(.*?)</script>', html, re.S)
    h = json.loads(match.group(1))
    c = decode("chart-data.js", "window.__MS=")
    o = decode("oversold-data.js", "window.MS_OVS=")
    # The legacy semantic confirmation flag is only used in the comparison panel.
    m = {k: h[k] for k in ("date", "wa", "ew", "trend", "temp", "conf", "dir")}
    m.update(c["tl"])
    m.update(erp=c["erp"], keys=c["keys"], rules=c["p"],
             lv=[int(v) for v in c["ovs"]["lv"]], ne=[int(v, 36) for v in c["ovs"]["ne"]])
    if o["dates"][-len(h["date"]):] != h["date"] or o["cfg"]["x"] != 5:
        raise ValueError("Calendar or thresholds do not match")
    save("market", m)
    save("oversold", o)
    evidence = {k: c[k] for k in ("ev", "dist", "ovt")}
    evidence["variants"] = comparison_tables(html)
    save("evidence", evidence)


if __name__ == "__main__":
    market()
    events()
    library()
    save("manifest", {"source": REF, "inputs": fingerprints, "sha256": outputs})
    print(f"Checked {len(fingerprints)} public sources. Wrote {len(outputs)} JSON files.")
