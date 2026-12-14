import contextlib
from datetime import date
import io
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile
import prepare_legacy_contacts as importer


def cell(value, kind="s", fmt="General"):
    return {"value": value, "type": kind, "number_format": fmt}


class ImportPreparationTests(unittest.TestCase):
    def test_phone_numeric_scientific_notation_and_local_prefix(self):
        self.assertEqual(("+94771234567", None), importer.phone_number("7.71234567E8", "n"))
        self.assertEqual(("+94771234567", None), importer.phone_number("077 123 4567", "s"))
        self.assertEqual(("+94771234567", None), importer.phone_number("\u202a+94 77 123 4567\u202c", "s"))

    def test_two_phones_and_fractional_numbers_are_not_concatenated(self):
        self.assertIsNone(importer.phone_number("0771234567 / 0712345678", "s")[0])
        self.assertIsNone(importer.phone_number("771234567.3", "n")[0])
        self.assertIsNone(importer.phone_number("address instead of phone", "s")[0])

    def test_partial_birthday_does_not_invent_a_year(self):
        self.assertIsNone(importer.full_date(cell("04th Jan")))
        self.assertEqual((1, 4), importer.partial_birthday(cell("04th Jan"), 1))

    def test_hidden_excel_calendar_year_is_not_a_birth_year(self):
        value = cell("44171.0", "n", "d-mmm")
        self.assertIsNone(importer.full_date(value))
        self.assertEqual((12, 6), importer.partial_birthday(value, 12))

    def test_explicit_dates_and_excel_dates_keep_their_year(self):
        self.assertEqual(date(2018, 1, 18), importer.full_date(cell("18/ 1/ 2018")))
        self.assertEqual(date(2020, 12, 6), importer.full_date(cell("44171.0", "n", "dd/mm/yyyy")))
        self.assertEqual(date(2019, 9, 7), importer.full_date(cell("07,09,2019")))

    def test_unreliable_dates_remain_for_review(self):
        self.assertIsNone(importer.full_date(cell("01.02.19")))
        self.assertIsNone(importer.full_date(cell("31.02.2020")))
        self.assertIsNone(importer.partial_birthday(cell("31st Apr"), 4))
        self.assertEqual((2, 29), importer.partial_birthday(cell("29th Feb"), 2))

    def test_1904_date_system(self):
        self.assertEqual(date(1904, 1, 2), importer.full_date(cell("1", "n", "dd/mm/yyyy"), True))

    def test_lossless_rows_deduplication_notes_formulas_and_extra_columns(self):
        namespace = importer.NS["m"]
        def text_cell(address, text):
            return f'<c r="{address}" t="inlineStr"><is><t>{text}</t></is></c>'
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            workbook = root / "contacts.xlsx"
            first = text_cell("A2", "1") + text_cell("B2", "Test Child") + text_cell("C2", "04th Jan") + text_cell("G2", "0771234567")
            repeated = text_cell("A3", "2") + text_cell("B3", " test child ") + text_cell("C3", "04th Jan") + text_cell("G3", "0771234567")
            extra = text_cell("A4", "3") + text_cell("B4", "Test Child") + text_cell("C4", "04th Jan") + text_cell("G4", "0771234567") + text_cell("K4", "Source note")
            formula = '<c r="E5" t="str"><f>untrusted source formula</f><v>not evaluated</v></c>'
            with ZipFile(workbook, "w") as archive:
                archive.writestr("xl/workbook.xml", f'<workbook xmlns="{namespace}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="JANUARY" sheetId="1" r:id="rId1"/></sheets></workbook>')
                archive.writestr("xl/_rels/workbook.xml.rels", '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
                archive.writestr("xl/styles.xml", f'<styleSheet xmlns="{namespace}"><cellXfs><xf numFmtId="0"/></cellXfs></styleSheet>')
                archive.writestr("xl/worksheets/sheet1.xml", f'<worksheet xmlns="{namespace}"><sheetData><row r="1">{text_cell("B1", "Name")}</row><row r="2">{first}</row><row r="3">{repeated}</row><row r="4">{extra}</row><row r="5">{formula}</row><row r="6">{text_cell("K6", "note only")}</row><row r="7"><c r="A7"/></row></sheetData></worksheet>')
            with contextlib.redirect_stdout(io.StringIO()):
                manifest = importer.prepare(workbook, root / "prepared")
            self.assertEqual(6, manifest["source_row_count"])
            self.assertEqual(4, manifest["contact_row_count"])
            self.assertEqual(3, manifest["unique_record_count"])
            self.assertEqual(1, manifest["duplicate_row_count"])
            import csv
            with (root / "prepared" / "rows.csv").open(encoding="utf-8", newline="") as source:
                rows = list(csv.DictReader(source))
            self.assertEqual("Source note", json.loads(rows[3]["raw_cells"])["K"]["value"])
            self.assertEqual("untrusted source formula", json.loads(rows[4]["raw_cells"])["E"]["formula"])
            self.assertEqual("NOTE", rows[5]["row_kind"])


if __name__ == "__main__":
    unittest.main()
