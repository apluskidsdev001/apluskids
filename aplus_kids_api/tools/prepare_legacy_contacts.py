"""Prepare a lossless, reviewed XLSX contact import without changing any database.

Uses only the Python standard library. Cells are data, never executable instructions.
The companion LegacyContactsDatabase.java performs backup, rehearsal and application.
"""
import argparse
import calendar
from collections import Counter
import csv
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import unicodedata
import uuid
import xml.etree.ElementTree as ET
from zipfile import ZipFile

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
REL_ID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"
MONTHS = {name.upper(): i for i, name in enumerate(calendar.month_name) if name}
MONTH_ALIASES = {name.lower(): i for i in range(1, 13) for name in (calendar.month_name[i], calendar.month_abbr[i])}
MONTH_ALIASES.update({"sept": 9})
BUILTIN_FORMATS = {14: "mm-dd-yy", 15: "d-mmm-yy", 16: "d-mmm", 17: "mmm-yy", 22: "m/d/yy h:mm"}
TODAY = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()


def canonical(value):
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def phone_number(value, kind):
    """Only normalize a single, well-formed number. Preserve all others for review."""
    text = "".join(c for c in unicodedata.normalize("NFKC", value) if unicodedata.category(c) != "Cf").strip()
    if not text:
        return None, "MISSING_PHONE"
    # Excel often stores scientific notation or a trailing .0 as a numeric cell.
    if kind in ("n", "") or re.fullmatch(r"\d+(?:\.\d+)?[eE][+-]?\d+", text):
        try:
            number = Decimal(text)
            if not number.is_finite() or number != number.to_integral_value():
                return None, "PHONE_NEEDS_REVIEW"
            text = str(int(number))
        except (InvalidOperation, ValueError):
            return None, "PHONE_NEEDS_REVIEW"
    if not re.fullmatch(r"[+\d\s().-]+", text):
        return None, "PHONE_NEEDS_REVIEW"
    digits = re.sub(r"\D", "", text)
    if digits.startswith("00"):
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("0"):
        digits = "94" + digits[1:]
    elif len(digits) == 9 and digits[0] != "0":
        digits = "94" + digits
    if re.fullmatch(r"94[1-9]\d{8}", digits):
        return "+" + digits, None
    # Other countries require an explicit international prefix in the source.
    if text.startswith(("+", "00")) and not digits.startswith("94") and re.fullmatch(r"[1-9]\d{7,14}", digits):
        return "+" + digits, None
    return None, "PHONE_NEEDS_REVIEW"


def valid_date(year, month, day):
    try:
        result = date(year, month, day)
        return result if date(1900, 1, 1) <= result <= TODAY else None
    except ValueError:
        return None


def full_date(cell, date1904=False):
    """Accept explicit full dates; a hidden year in a day/month format is not a birth year."""
    if not cell or cell.get("type") == "e":
        return None
    text = cell["value"].strip()
    fmt = re.sub(r'"[^"]*"|\[[^\]]*\]', "", cell.get("number_format", "")).lower()
    if cell.get("type", "n") == "n":
        if "y" not in fmt or "d" not in fmt or "m" not in fmt:
            return None
        try:
            serial = Decimal(text)
            if serial != serial.to_integral_value() or not 1 <= serial < 100000:
                return None
            base = datetime(1904, 1, 1) if date1904 else datetime(1899, 12, 30)
            result = (base + timedelta(days=int(serial))).date()
            return valid_date(result.year, result.month, result.day)
        except (InvalidOperation, ValueError, OverflowError):
            return None
    text = unicodedata.normalize("NFKC", text).strip().lower()
    text = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", text)
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:t00:00:00)?", text):
        return valid_date(*map(int, text[:10].split("-")))
    parts = re.findall(r"\d+|[a-z]+", text)
    if len(parts) != 3:
        return None
    parts = [str(MONTH_ALIASES.get(p, p)) for p in parts]
    if not all(p.isdigit() for p in parts):
        return None
    a, b, c = map(int, parts)
    if len(parts[0]) == 4:
        return valid_date(a, b, c)
    if len(parts[2]) == 4:
        # The workbook's text convention is day/month/year. Do not guess US dates.
        return valid_date(c, b, a)
    return None


def partial_birthday(cell, sheet_month, date1904=False):
    if not cell or cell.get("type") == "e":
        return None
    full = full_date(cell, date1904)
    if full:
        return full.month, full.day
    text = unicodedata.normalize("NFKC", cell["value"]).strip().lower()
    if cell.get("type", "n") == "n":
        try:
            number = Decimal(text)
            fmt = cell.get("number_format", "").lower()
            if number == number.to_integral_value() and number > 1000 and "d" in fmt and "m" in fmt:
                base = datetime(1904, 1, 1) if date1904 else datetime(1899, 12, 30)
                result = (base + timedelta(days=int(number))).date()
                return result.month, result.day
            if number == number.to_integral_value() and sheet_month and 1 <= number <= 31:
                day = int(number)
                if day <= calendar.monthrange(2000, sheet_month)[1]:
                    return sheet_month, day
        except (InvalidOperation, ValueError, OverflowError):
            return None
        return None
    text = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", text)
    match = re.fullmatch(r"\s*(\d{1,2})\s*[-/., ]*\s*([a-z]+)\s*\.?", text)
    if match:
        day, month = int(match[1]), MONTH_ALIASES.get(match[2])
    else:
        match = re.fullmatch(r"(\d{1,2})\s*[/.,-]\s*(\d{1,2})\.?", text)
        if match:
            day, month = int(match[1]), int(match[2])
        elif re.fullmatch(r"\d{1,2}", text) and sheet_month:
            day, month = int(text), sheet_month
        else:
            return None
    if month and 1 <= month <= 12 and 1 <= day <= calendar.monthrange(2000, month)[1]:
        return month, day
    return None


def prepare(source, output):
    source = source.resolve(strict=True)
    with source.open("rb") as source_file:
        checksum = hashlib.file_digest(source_file, "sha256").hexdigest()
    output.mkdir(parents=True, exist_ok=True)
    seen = set()
    phones = set()
    counts = Counter()
    issues_count = Counter()
    sheet_stats = []
    with ZipFile(source) as archive, (output / "records.csv").open("w", encoding="utf-8", newline="") as records_file, (output / "rows.csv").open("w", encoding="utf-8", newline="") as rows_file:
        shared = []
        if "xl/sharedStrings.xml" in archive.namelist():
            shared = ["".join(e.itertext()) for e in ET.fromstring(archive.read("xl/sharedStrings.xml"))]
        style_root = ET.fromstring(archive.read("xl/styles.xml"))
        formats = BUILTIN_FORMATS | {int(e.get("numFmtId")): e.get("formatCode") for e in style_root.findall("m:numFmts/m:numFmt", NS)}
        styles = [formats.get(int(e.get("numFmtId", "0")), "General") for e in style_root.findall("m:cellXfs/m:xf", NS)]
        rels = {e.get("Id"): e.get("Target") for e in ET.fromstring(archive.read("xl/_rels/workbook.xml.rels")) if e.get("TargetMode") != "External"}
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        properties = workbook.find("m:workbookPr", NS)
        date1904 = properties is not None and properties.get("date1904") in ("1", "true")
        records_writer, rows_writer = csv.writer(records_file), csv.writer(rows_file)
        records_writer.writerow(["fingerprint", "full_name", "birth_date", "birth_month", "birth_day", "recorded_age", "address", "district", "raw_phone", "phone_e164", "issues"])
        rows_writer.writerow(["sheet_name", "row_number", "row_kind", "fingerprint", "cells_sha256", "raw_cells"])
        for sheet in workbook.find("m:sheets", NS):
            name = sheet.get("name")
            sheet_month = MONTHS.get(name.strip().upper())
            is_summary = name.strip().upper() == "DISTRIC UPDATE"
            target = rels[sheet.get(REL_ID)]
            path = str(PurePosixPath(target.lstrip("/"))) if target.startswith("/") else "xl/" + target
            root = ET.fromstring(archive.read(path))
            stat = {"name": name, "source_rows": 0, "contact_rows": 0, "unique_new_records": 0, "duplicate_rows": 0}
            for row in root.findall("m:sheetData/m:row", NS):
                raw = {}
                for cell in row:
                    address = cell.get("r", "")
                    kind = cell.get("t", "n")
                    cached = cell.findtext("m:v", "", NS)
                    inline = cell.find("m:is", NS)
                    value = shared[int(cached)] if kind == "s" and cached else "".join(inline.itertext()) if inline is not None else cached
                    formula = cell.find("m:f", NS)
                    if not value.strip() and formula is None:
                        continue
                    style = int(cell.get("s", "0"))
                    raw[re.sub(r"\d", "", address)] = {"value": value, "type": kind, "number_format": styles[style] if style < len(styles) else "General"}
                    if formula is not None:
                        raw[re.sub(r"\d", "", address)]["formula"] = formula.text or ""
                if not raw:
                    continue
                row_number = int(row.get("r"))
                text = {k: v["value"].strip() for k, v in raw.items()}
                if is_summary:
                    row_kind = "SUMMARY"
                elif row_number == 1 or (canonical(text.get("B", "")) in ("name", "name:") and canonical(text.get("C", "")).startswith("birth")):
                    row_kind = "HEADER"
                elif any(text.get(k) for k in ("B", "C", "D", "E", "F", "G", "H")):
                    row_kind = "CONTACT"
                else:
                    row_kind = "NOTE"
                fingerprint = None
                if row_kind == "CONTACT":
                    # Exclude spreadsheet sequence numbers, retain all other values in the identity.
                    identity = {k: canonical(v["value"]) for k, v in sorted(raw.items()) if k != "A" and v["value"].strip()}
                    fingerprint = digest(json.dumps(identity, ensure_ascii=False, sort_keys=True))
                    counts["contact_rows"] += 1
                    stat["contact_rows"] += 1
                    if fingerprint in seen:
                        counts["duplicate_rows"] += 1
                        stat["duplicate_rows"] += 1
                    else:
                        seen.add(fingerprint)
                        stat["unique_new_records"] += 1
                        issues = []
                        phone, phone_issue = phone_number(text.get("G", ""), raw.get("G", {}).get("type", "n"))
                        if phone:
                            phones.add(phone)
                        elif phone_issue:
                            issues.append(phone_issue)
                        dob_d, dob_c = full_date(raw.get("D"), date1904), full_date(raw.get("C"), date1904)
                        birthday_c = partial_birthday(raw.get("C"), sheet_month, date1904)
                        dob = dob_d or dob_c
                        if dob_d and dob_c and dob_d != dob_c:
                            issues.append("CONFLICTING_BIRTH_DATES")
                            dob = None
                        if dob and birthday_c and (dob.month, dob.day) != birthday_c:
                            issues.append("CONFLICTING_BIRTHDAY")
                            dob = None
                        if dob and sheet_month and dob.month != sheet_month:
                            issues.append("BIRTH_MONTH_DIFFERS_FROM_SHEET")
                        birthday = (dob.month, dob.day) if dob else birthday_c
                        if not dob:
                            issues.append("UNKNOWN_BIRTH_YEAR")
                        if not birthday:
                            issues.append("BIRTHDAY_NEEDS_REVIEW")
                        if text.get("D") and not dob_d:
                            issues.append("FULL_DATE_NEEDS_REVIEW")
                        if not text.get("B"):
                            issues.append("MISSING_NAME")
                        if not text.get("H"):
                            issues.append("MISSING_DISTRICT")
                        if any(c.get("type") == "e" for c in raw.values()):
                            issues.append("SOURCE_CELL_ERROR")
                        issues_count.update(issues)
                        records_writer.writerow([fingerprint, text.get("B"), dob.isoformat() if dob else None, birthday[0] if birthday else None, birthday[1] if birthday else None, text.get("E"), text.get("F"), text.get("H"), text.get("G"), phone, json.dumps(issues)])
                raw_json = json.dumps(raw, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
                rows_writer.writerow([name, row_number, row_kind, fingerprint, digest(raw_json), raw_json])
                stat["source_rows"] += 1
                counts["source_rows"] += 1
                counts[row_kind.lower() + "_source_rows"] += 1
            sheet_stats.append(stat)
    manifest = {
        "format_version": 1,
        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, "apluskids:legacy-contacts:" + checksum)),
        "source_filename": source.name,
        "source_path": str(source),
        "source_sha256": checksum,
        "sheet_count": len(sheet_stats),
        "source_row_count": counts["source_rows"],
        "contact_row_count": counts["contact_rows"],
        "unique_record_count": len(seen),
        "duplicate_row_count": counts["duplicate_rows"],
        "unique_phone_count": len(phones),
        "issues": dict(issues_count),
        "sheets": sheet_stats,
        "notes": ["Unknown birth years remain null. Recorded ages have no assumed reference year.", "Only exact normalized source matches are consolidated; all source rows are retained.", "Unverified imported phone contacts are not login accounts or marketing consent."],
    }
    manifest["files"] = {}
    for filename in ("records.csv", "rows.csv"):
        with (output / filename).open("rb") as handle:
            manifest["files"][filename] = hashlib.file_digest(handle, "sha256").hexdigest()
    (output / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({k: v for k, v in manifest.items() if k not in ("sheets", "source_path", "files", "notes")}, indent=2))
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    prepare(args.workbook, args.output)
