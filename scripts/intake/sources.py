"""Read GovInfo BILLSTATUS metadata and official bill XML. No API key required."""
import argparse
import concurrent.futures
import datetime as dt
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile

BASE = "https://www.govinfo.gov"
ROOT = Path(__file__).resolve().parents[2]


def download(url, cache, reuse=False):
    dest = cache / url.rsplit("/", 1)[1]
    if reuse and dest.is_file():
        return dest
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=60) as response:
                data = response.read()
            tmp = dest.with_suffix(dest.suffix + ".part")
            tmp.write_bytes(data)
            tmp.replace(dest)
            return dest
        except (OSError, TimeoutError):
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def clean(node):
    return " ".join("".join(node.itertext()).split()) if node is not None else ""


def item(node):
    return {c.tag: clean(c) for c in node}


def provisions(data):
    root = ET.fromstring(data)
    for element in root.iter():
        element.tag = element.tag.rsplit("}", 1)[-1]
    result = []
    def walk(node, heading="", number="", nested=False):
        if node.tag in ("toc", "toc-entry", "table-of-contents", "metadata", "form"):
            return
        if node.tag == "section":
            num = clean(node.find("enum")) or clean(node.find("num"))
            head = clean(node.find("header")) or clean(node.find("heading"))
            if not nested:
                number, heading = num.strip(". "), head
                if head.lower() in ("short title", "table of contents"):
                    return
        if node.tag in ("text", "p", "chapeau", "continuation-text") and number:
            value = clean(node)
            if value:
                result.append([number, heading, value])
            return
        for child in node:
            walk(child, heading, number, nested or node.tag == "section")
    walk(root)
    return result


def parse_status(data, congress, chamber, number, cache, reuse):
    b = ET.fromstring(data).find("bill")
    slug = f"{congress}{chamber}{number}"
    if (b.findtext("congress"), b.findtext("type", "").lower(), b.findtext("number")) != (str(congress), chamber, number):
        raise ValueError(f"Identity mismatch for {slug}")
    bill = {key: b.findtext(key) for key in ("title", "type", "number", "congress", "introducedDate", "updateDate", "updateDateIncludingText")}
    bill["sponsors"] = [item(n) for n in b.findall("sponsors/item")]
    bill["latestAction"] = item(b.find("latestAction")) if b.find("latestAction") is not None else {}
    titles = [item(n) for n in b.findall("titles/item")]
    actions = [{**item(n), "sourceSystem": {"name": n.findtext("sourceSystem/name", "")}} for n in b.findall("actions/item")]
    # Some downloads have several same-day versions. GovInfo orders versions newest first.
    versions = sorted(b.findall("textVersions/item"), key=lambda n: n.findtext("date", ""), reverse=True)
    text = None
    for version in versions:
        for f in version.findall("formats/item"):
            url = f.findtext("url", "")
            if re.fullmatch(rf"{re.escape(BASE)}/content/pkg/(BILLS-{slug}[a-z0-9]+)/xml/\1\.xml", url):
                text = {"url": url, "version": version.findtext("type"), "date": version.findtext("date")}
                break
        if text:
            break
    paragraphs, problem = [], ""
    if text:
        try:
            raw = download(text["url"], cache, reuse).read_bytes()
            paragraphs = provisions(raw)
            text["sha256"] = hashlib.sha256(raw).hexdigest()
        except (OSError, ET.ParseError) as error:
            problem = str(error)
    return dict(bill=bill, titles=titles, actions=actions, cosponsors=[item(n) for n in b.findall("cosponsors/item")],
                summaries=[item(n) for n in b.findall("summaries/summary")+b.findall("summaries/item")],
                related=[item(n) for n in b.findall("relatedBills/item")],
                subjects=[clean(n) for n in b.findall("subjects/legislativeSubjects/item/name")],
                text=text, paragraphs=paragraphs, problem=problem)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cache", type=Path, required=True)
    ap.add_argument("--state", type=Path)
    ap.add_argument("--from-date", type=dt.date.fromisoformat)
    ap.add_argument("--to-date", type=dt.date.fromisoformat, default=dt.datetime.now(dt.timezone.utc).date())
    ap.add_argument("--congress", type=int, default=119)
    ap.add_argument("--bill", help="Refresh one official record, e.g. s6088")
    ap.add_argument("--reuse-downloads", action="store_true", help="Replay immutable local input archives")
    args = ap.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    state = json.loads(args.state.read_text()) if args.state and args.state.exists() else {}
    if state and state["congress"] != args.congress:
        raise ValueError("Choose the checkpoint for the requested Congress")
    start = args.from_date or (dt.date.fromisoformat(state["since"]) if state else args.to_date - dt.timedelta(days=29))
    if start > args.to_date:
        raise ValueError("Invalid introduction window")
    pending, inventory = [], {}
    def consider(data, chamber, num):
        date = re.search(rb"<introducedDate>([\d-]+)</introducedDate>", data)
        if not date:
            raise ValueError(f"Missing introduction date for {chamber}{num}")
        introduced = date[1].decode()
        if not args.bill and not str(start) <= introduced <= str(args.to_date):
            return
        key = f"{args.congress}-{chamber}-{num}"
        stamp = hashlib.sha256(data).hexdigest()
        inventory[key] = {"stamp": stamp, "introduced": introduced}
        if state.get("inventory", {}).get(key, {}).get("stamp") != stamp or key in state.get("retry", []):
            pending.append((key, data, chamber, num))
    if args.bill:
        match = re.fullmatch(r"(hr|s)([1-9]\d*)", args.bill)
        if not match:
            raise ValueError("Invalid HR or S identity")
        ch, num = match.groups()
        path = f"{BASE}/bulkdata/BILLSTATUS/{args.congress}/{ch}/BILLSTATUS-{args.congress}{ch}{num}.xml"
        consider(download(path, args.cache, args.reuse_downloads).read_bytes(), ch, num)
    else:
        for ch in ("hr", "s"):
            name = f"BILLSTATUS-{args.congress}-{ch}.zip"
            archive = download(f"{BASE}/bulkdata/BILLSTATUS/{args.congress}/{ch}/{name}", args.cache, args.reuse_downloads)
            members = 0
            with ZipFile(archive) as z:
                for meta in z.infolist():
                    match = re.fullmatch(rf"(?:.*/)?BILLSTATUS-{args.congress}{ch}([1-9]\d*)\.xml", meta.filename)
                    if match:
                        members += 1
                        consider(z.read(meta), ch, match[1])
            if not members:
                raise ValueError(f"Empty {ch} archive")
        missing = set(state.get("inventory", {})) - inventory.keys()
        if missing:
            raise ValueError(f"Incomplete archives: {len(missing)} earlier records are missing")
    print(json.dumps(dict(congress=args.congress, since=str(start), through=str(args.to_date), inventory=inventory)))
    def process(job):
        key, data, ch, num = job
        return {"key": key, **parse_status(data, args.congress, ch, num, args.cache, args.reuse_downloads)}
    with concurrent.futures.ThreadPoolExecutor(6) as ex:
        for row in ex.map(process, pending):
            print(json.dumps(row, ensure_ascii=False))
    print(f"{len(inventory)} introductions, {len(pending)} records screened", file=sys.stderr)


if __name__ == "__main__":
    main()
