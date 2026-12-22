"""
Synthetic Fixture Generator for E2E Test Suite
Generates multi-thousand record CSV and XLSX files with international Unicode,
edge-case numbers, empty cells, special characters, and date strings.
"""

import os
import csv
import io
import zipfile
import xml.sax.saxutils as saxutils
from datetime import datetime, timedelta

FIXTURES_DIR = os.path.dirname(os.path.abspath(__file__))
os.makedirs(FIXTURES_DIR, exist_ok=True)

# Multilingual samples across scripts
SAMPLE_PRODUCTS = [
    # English
    {"name": "Industrial Solvent A-200", "cat": "Chemicals", "curr": "USD"},
    {"name": "Standard Ball Bearing 608-ZZ", "cat": "Hardware", "curr": "USD"},
    # Vietnamese
    {"name": "Áo sơ mi nam cao cấp Oxford", "cat": "Apparel", "curr": "VND"},
    {"name": "Cà phê Robusta Đắk Lắk nguyên chất", "cat": "Food & Beverage", "curr": "VND"},
    # Chinese Simplified & Traditional
    {"name": "超精密微型步进电机 NEMA-17", "cat": "Electronics", "curr": "CNY"},
    {"name": "工業級重型螺栓 M12x50", "cat": "Hardware", "curr": "TWD"},
    # Japanese Kanji & Kana
    {"name": "高精度レーザー変位センサ ZX2", "cat": "Electronics", "curr": "JPY"},
    {"name": "有機抹茶パウダー 京都宇治産", "cat": "Food & Beverage", "curr": "JPY"},
    # Arabic (RTL)
    {"name": "زيت محرك اصطناعي فائق الجودة 5W-40", "cat": "Automotive", "curr": "AED"},
    {"name": "عسل سدر طبيعي 500 جرام", "cat": "Food & Beverage", "curr": "SAR"},
    # German (Umlauts & Eszett)
    {"name": "Präzisions-Bohrfutter für Drehmaschine", "cat": "Machinery", "curr": "EUR"},
    {"name": "Qualitätsstahl-Schraubenschlüssel groß", "cat": "Tools", "curr": "EUR"},
    # French (Accents)
    {"name": "Résine d'étanchéité haute résistance", "cat": "Chemicals", "curr": "EUR"},
    {"name": "Pièces détachées d'origine certifiée", "cat": "Automotive", "curr": "EUR"},
    # Spanish (Tildes & Enie)
    {"name": "Válvula de presión automática 2 pulg", "cat": "Hardware", "curr": "EUR"},
    {"name": "Cañón de calor portátil eléctrico", "cat": "Tools", "curr": "USD"}
]

def calculate_gs1_check_digit(digits_12):
    """Calculates GS1 / EAN-13 check digit for 12 digits using Modulo 10."""
    total = 0
    for idx, char in enumerate(digits_12):
        n = int(char)
        if idx % 2 == 0:
            total += n * 1
        else:
            total += n * 3
    remainder = total % 10
    return str((10 - remainder) % 10)

def generate_csv(filename, count):
    filepath = os.path.join(FIXTURES_DIR, filename)
    base_date = datetime(2026, 1, 1)

    fieldnames = [
        "id", "sku", "product_name", "category", "price",
        "currency", "manufacturing_date", "expiry_date",
        "lot_number", "serial_number", "barcode_gtin", "notes"
    ]

    with open(filepath, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()

        for i in range(1, count + 1):
            prod = SAMPLE_PRODUCTS[(i - 1) % len(SAMPLE_PRODUCTS)]
            mfg_date = base_date + timedelta(days=(i * 3) % 730)
            exp_date = mfg_date + timedelta(days=365 + (i % 180))

            # Generate 12-digit base and calculate 13th check digit
            gtin_base = f"4006381{i % 100000:05d}"
            check_digit = calculate_gs1_check_digit(gtin_base)
            barcode_gtin = gtin_base + check_digit

            # Price with boundary cases
            if i % 250 == 0:
                price = "0.00"
            elif i % 100 == 0:
                price = "9999.99"
            elif i % 50 == 0:
                price = "" # Empty cell
            else:
                price = f"{(15.5 + (i * 1.37) % 850):.2f}"

            notes = ""
            if i % 10 == 0:
                notes = f"Batch #{i//10} inspected & certified. 100% RoHS OK."
            elif i % 33 == 0:
                notes = 'Special note: contains "double quotes" & commas, plus <brackets>.'

            writer.writerow({
                "id": str(i),
                "sku": f"SKU-{prod['cat'][:3].upper()}-{i:06d}",
                "product_name": prod["name"],
                "category": prod["cat"],
                "price": price,
                "currency": prod["curr"],
                "manufacturing_date": mfg_date.strftime("%Y-%m-%d"),
                "expiry_date": exp_date.strftime("%Y-%m-%d"),
                "lot_number": f"LOT-2026-{((i * 7) % 999) + 1:04d}",
                "serial_number": f"SN-{i:08d}",
                "barcode_gtin": barcode_gtin,
                "notes": notes
            })

    print(f"Generated {filepath} ({count} records)")

def generate_edge_cases_csv(filename):
    filepath = os.path.join(FIXTURES_DIR, filename)
    with open(filepath, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(["case_id", "title", "content_text", "numeric_val", "date_str", "special_symbols"])
        cases = [
            ["EC-01", "Empty and Null Values", "", "", "", ""],
            ["EC-02", "Single Space", " ", "0", "2026-01-01", " "],
            ["EC-03", "Commas Inside Quotes", "Item, Standard, Type B, Grade 1", "12.50", "2026-05-15", ",,,,"],
            ["EC-04", "Quotes and Escaped Double Quotes", 'He stated: "Always verify raw Win32 spooler buffer"', "99.9", "2026-06-01", '"""'],
            ["EC-05", "Multi-line Text with LF and CRLF", "Line 1\nLine 2\r\nLine 3\nLine 4", "100", "2026-07-20", "\r\n"],
            ["EC-06", "Extreme Long Text (1000 chars)", "A" * 1000, "1000", "2026-08-01", "@#$%^&*()"],
            ["EC-07", "Zero Numeric Value", "Zero balance item", "0", "2026-09-01", "0.000"],
            ["EC-08", "Negative Float", "Temperature sensor reading", "-40.55", "2026-10-10", "-"],
            ["EC-09", "Large Integer", "Global inventory tally", "999999999999", "2026-11-11", "+"],
            ["EC-10", "Scientific Notation String", "Nanoscale particle dimension", "1.25e-6", "2026-12-01", "e-6"],
            ["EC-11", "Non-ASCII High Unicode and Emojis", "Hazard Level ⚠️ Flammable 🔥 Keep Cold ❄️", "4.0", "2026-12-15", "⚠️🔥❄️"],
            ["EC-12", "Bidirectional Arabic Text", "تحذير: مواد خطرة قابلة للاشتعال", "50.0", "2026-12-20", "RTL"],
            ["EC-13", "Trailing and Leading Whitespace", "   Trimmed Text Test   ", " 42.0 ", " 2026-12-25 ", "   "],
            ["EC-14", "XML / HTML Special Characters", "<label version=\"2.0\">&amp; 'tags' <bracket></label>", "1.0", "2026-12-30", "<>&\"'"],
            ["EC-15", "Leap Year Date", "Leap day production record", "29.0", "2024-02-29", "2024-02-29"]
        ]
        for row in cases:
            writer.writerow(row)
    print(f"Generated {filepath} ({len(cases)} edge cases)")

def col_letter(col_idx):
    """Converts 0-based column index to Excel column letters (A, B, ..., Z, AA, AB, ...)."""
    result = ""
    col_idx += 1
    while col_idx > 0:
        col_idx, remainder = divmod(col_idx - 1, 26)
        result = chr(65 + remainder) + result
    return result

def generate_xlsx(filename, count):
    """Generates an OpenXML .xlsx file with multi-thousand records without third-party dependencies."""
    filepath = os.path.join(FIXTURES_DIR, filename)

    headers = [
        "Item_ID", "SKU_Code", "Description", "Department", "Unit_Price",
        "Currency_Code", "Stock_Qty", "Reorder_Level", "Created_Date", "GS1_Barcode"
    ]

    base_date = datetime(2026, 1, 1)

    # Build worksheet XML rows
    sheet_rows = []

    # Header Row
    header_cells = []
    for c_idx, h in enumerate(headers):
        ref = f"{col_letter(c_idx)}1"
        escaped_h = saxutils.escape(h)
        header_cells.append(f'<c r="{ref}" t="inlineStr"><is><t>{escaped_h}</t></is></c>')
    sheet_rows.append(f'<row r="1">{"".join(header_cells)}</row>')

    # Data Rows
    for r_idx in range(1, count + 1):
        row_num = r_idx + 1
        prod = SAMPLE_PRODUCTS[(r_idx - 1) % len(SAMPLE_PRODUCTS)]
        date_str = (base_date + timedelta(days=r_idx)).strftime("%Y-%m-%d")
        sku = f"SKU-{prod['cat'][:3].upper()}-{r_idx:06d}"
        price = f"{(12.99 + (r_idx * 2.45) % 1200):.2f}"
        qty = str((r_idx * 17) % 500)
        reorder = "25"
        gtin_base = f"5012345{r_idx % 100000:05d}"
        barcode = gtin_base + calculate_gs1_check_digit(gtin_base)

        cells = [
            f'<c r="{col_letter(0)}{row_num}"><v>{r_idx}</v></c>',
            f'<c r="{col_letter(1)}{row_num}" t="inlineStr"><is><t>{saxutils.escape(sku)}</t></is></c>',
            f'<c r="{col_letter(2)}{row_num}" t="inlineStr"><is><t>{saxutils.escape(prod["name"])}</t></is></c>',
            f'<c r="{col_letter(3)}{row_num}" t="inlineStr"><is><t>{saxutils.escape(prod["cat"])}</t></is></c>',
            f'<c r="{col_letter(4)}{row_num}"><v>{price}</v></c>',
            f'<c r="{col_letter(5)}{row_num}" t="inlineStr"><is><t>{prod["curr"]}</t></is></c>',
            f'<c r="{col_letter(6)}{row_num}"><v>{qty}</v></c>',
            f'<c r="{col_letter(7)}{row_num}"><v>{reorder}</v></c>',
            f'<c r="{col_letter(8)}{row_num}" t="inlineStr"><is><t>{date_str}</t></is></c>',
            f'<c r="{col_letter(9)}{row_num}" t="inlineStr"><is><t>{barcode}</t></is></c>'
        ]
        sheet_rows.append(f'<row r="{row_num}">{"".join(cells)}</row>')

    sheet_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\n'
        f'<sheetData>{"".join(sheet_rows)}</sheetData>\n'
        '</worksheet>'
    )

    content_types_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\n'
        '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\n'
        '  <Default Extension="xml" ContentType="application/xml"/>\n'
        '  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>\n'
        '  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>\n'
        '  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>\n'
        '</Types>'
    )

    root_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>\n'
        '</Relationships>'
    )

    wb_rels_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\n'
        '  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>\n'
        '  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>\n'
        '</Relationships>'
    )

    workbook_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">\n'
        '  <sheets>\n'
        '    <sheet name="InventoryBatch" sheetId="1" r:id="rId1"/>\n'
        '  </sheets>\n'
        '</workbook>'
    )

    styles_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
        '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\n'
        '  <fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>\n'
        '  <fills count="1"><fill><patternFill patternType="none"/></fill></fills>\n'
        '  <borders count="1"><border/></borders>\n'
        '  <cellStyleXfs count="1"><xf/></cellStyleXfs>\n'
        '  <cellXfs count="1"><xf/></cellXfs>\n'
        '</styleSheet>'
    )

    with zipfile.ZipFile(filepath, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types_xml)
        zf.writestr("_rels/.rels", root_rels_xml)
        zf.writestr("xl/workbook.xml", workbook_xml)
        zf.writestr("xl/_rels/workbook.xml.rels", wb_rels_xml)
        zf.writestr("xl/styles.xml", styles_xml)
        zf.writestr("xl/worksheets/sheet1.xml", sheet_xml)

    print(f"Generated {filepath} ({count} rows)")

if __name__ == "__main__":
    generate_csv("synthetic_1000_records.csv", 1000)
    generate_csv("synthetic_5000_records.csv", 5000)
    generate_edge_cases_csv("edge_cases.csv")
    generate_xlsx("inventory_batch.xlsx", 2500)
    print("All synthetic datasets generated successfully.")
