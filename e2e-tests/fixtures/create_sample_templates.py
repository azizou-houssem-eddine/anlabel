"""
Creates canonical sample label templates and packages them into .lblz archives.
"""

import os
import json
import zipfile

TEMPLATES_DIR = os.path.join(os.path.dirname(__file__), "sample_templates")
os.makedirs(TEMPLATES_DIR, exist_ok=True)

# Minimal 1x1 PNG transparent pixel (base64 decoded or raw bytes)
PNG_1X1_BYTES = bytes([
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D,
    0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1F, 0x15, 0xC4, 0x89, 0x00, 0x00, 0x00,
    0x0A, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9C, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0D, 0x0A, 0x2D, 0xB4, 0x00, 0x00, 0x00, 0x00, 0x49,
    0x45, 0x4E, 0x44, 0xAE, 0x42, 0x60, 0x82
])

TEMPLATES = {
    "shipping_4x6_zpl": {
        "version": "2.0.0",
        "name": "Logistics 4x6 Shipping Label",
        "media": {
            "type": "gap_roll",
            "width_mm": 101.6,
            "height_mm": 152.4,
            "gap_mm": 3.0,
            "dpi": 203,
            "protocol": "zpl"
        },
        "elements": [
            {
                "id": "header_text",
                "type": "Text",
                "x_mm": 5.0,
                "y_mm": 5.0,
                "font_family": "Arial",
                "font_size_pt": 14,
                "text": "PRIORITY OVERNIGHT FREIGHT"
            },
            {
                "id": "recipient_box",
                "type": "TextBox",
                "x_mm": 5.0,
                "y_mm": 20.0,
                "width_mm": 90.0,
                "height_mm": 35.0,
                "padding_mm": 0.2,
                "font_size_pt": 10,
                "binding": "{{recipient_address}}",
                "fallback_text": "SHIP TO:\nACME Corporation\n123 Industrial Parkway\nChicago, IL 60601"
            },
            {
                "id": "sscc_barcode",
                "type": "Barcode",
                "symbology": "Code128",
                "x_mm": 10.0,
                "y_mm": 70.0,
                "height_mm": 25.0,
                "show_hri": True,
                "binding": "{{sscc_code}}",
                "fallback_text": "(00)001234560000000018"
            },
            {
                "id": "qr_tracking",
                "type": "Barcode",
                "symbology": "QRCode",
                "x_mm": 70.0,
                "y_mm": 105.0,
                "size_mm": 22.0,
                "binding": "{{tracking_url}}",
                "fallback_text": "https://track.logistics.com/ship/001234560000000018"
            }
        ]
    },
    "chemical_ghs_tspl": {
        "version": "2.0.0",
        "name": "Chemical Drum GHS Hazard Label",
        "media": {
            "type": "continuous_roll",
            "width_mm": 150.0,
            "height_mm": 100.0,
            "dpi": 300,
            "protocol": "tspl"
        },
        "elements": [
            {
                "id": "product_title",
                "type": "Text",
                "x_mm": 10.0,
                "y_mm": 8.0,
                "font_size_pt": 20,
                "text": "ACETONE TECHNICAL GRADE 99.5%"
            },
            {
                "id": "hazard_statement",
                "type": "TextBox",
                "x_mm": 10.0,
                "y_mm": 25.0,
                "width_mm": 130.0,
                "height_mm": 30.0,
                "font_size_pt": 9,
                "padding_mm": 0.5,
                "text": "DANGER: Highly flammable liquid and vapor. Causes serious eye irritation. May cause drowsiness or dizziness. Keep away from heat, hot surfaces, sparks, open flames."
            },
            {
                "id": "lot_barcode",
                "type": "Barcode",
                "symbology": "Code128",
                "x_mm": 10.0,
                "y_mm": 65.0,
                "height_mm": 18.0,
                "show_hri": True,
                "binding": "{{lot_number}}",
                "fallback_text": "LOT-2026-CHM-099"
            }
        ]
    },
    "electronics_smt_reel": {
        "version": "2.0.0",
        "name": "Electronics SMT Component Reel",
        "media": {
            "type": "gap_roll",
            "width_mm": 25.0,
            "height_mm": 10.0,
            "gap_mm": 2.0,
            "dpi": 600,
            "protocol": "zpl"
        },
        "elements": [
            {
                "id": "part_no",
                "type": "Text",
                "x_mm": 1.0,
                "y_mm": 1.0,
                "font_size_pt": 6,
                "text": "STM32F407VGT6"
            },
            {
                "id": "data_matrix_2d",
                "type": "Barcode",
                "symbology": "DataMatrix",
                "x_mm": 15.0,
                "y_mm": 1.5,
                "size_mm": 7.0,
                "binding": "{{dm_payload}}",
                "fallback_text": "[)>*06:1PSTM32F407VGT6:Q1000:1T2604A"
            }
        ]
    },
    "avery_sheet_price_tag": {
        "version": "2.0.0",
        "name": "Retail Price Tags Avery A4 (3x7)",
        "media": {
            "type": "avery_sheet",
            "sheet_preset": "Avery_L7160",
            "sheet_width_mm": 210.0,
            "sheet_height_mm": 297.0,
            "rows": 7,
            "cols": 3,
            "cell_width_mm": 63.5,
            "cell_height_mm": 38.1,
            "margin_top_mm": 15.1,
            "margin_left_mm": 7.2,
            "pitch_h_mm": 2.5,
            "pitch_v_mm": 0.0,
            "dpi": 300,
            "protocol": "escpos"
        },
        "elements": [
            {
                "id": "brand_text",
                "type": "Text",
                "x_mm": 3.0,
                "y_mm": 3.0,
                "font_size_pt": 11,
                "text": "PREMIUM APPAREL"
            },
            {
                "id": "price_text",
                "type": "Text",
                "x_mm": 3.0,
                "y_mm": 12.0,
                "font_size_pt": 18,
                "binding": "{{formatted_price}}",
                "fallback_text": "$29.99"
            },
            {
                "id": "ean_barcode",
                "type": "Barcode",
                "symbology": "EAN13",
                "x_mm": 3.0,
                "y_mm": 22.0,
                "height_mm": 12.0,
                "show_hri": True,
                "binding": "{{ean_code}}",
                "fallback_text": "4006381333931"
            }
        ]
    }
}

for name, template in TEMPLATES.items():
    # Write JSON
    json_path = os.path.join(TEMPLATES_DIR, f"{name}.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(template, f, indent=2, ensure_ascii=False)

    # Package into .lblz ZIP archive
    lblz_path = os.path.join(TEMPLATES_DIR, f"{name}.lblz")
    with zipfile.ZipFile(lblz_path, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("template.json", json.dumps(template, indent=2, ensure_ascii=False))
        zf.writestr("thumbnail.png", PNG_1X1_BYTES)
        zf.writestr("assets/logo.png", PNG_1X1_BYTES)
        manifest = {
            "archive_version": "1.0",
            "created_by": "ANLAbel Test Fixture Generator",
            "template_name": template["name"]
        }
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))

    print(f"Created template: {json_path} and {lblz_path}")

print("All sample templates packaged successfully.")
