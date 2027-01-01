import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from pypdf import PdfWriter
from pypdf.annotations import Link

SCRIPT = Path(__file__).resolve().parents[1] / "toolkit/pdf/annotations.py"


class AnnotationTests(unittest.TestCase):
    def test_links_and_rotated_page(self):
        writer = PdfWriter()
        page = writer.add_blank_page(width=200, height=300)
        destination = writer.add_blank_page(width=200, height=300)
        url = "https://example.org/report"
        writer.add_annotation(0, Link(rect=(10, 20, 30, 40), url=url))
        internal = writer.add_annotation(
            0, Link(rect=(50, 60, 70, 80), target_page_index=1)
        )
        internal["/Dest"][0] = destination.indirect_reference
        with tempfile.TemporaryDirectory() as folder:
            pdf = Path(folder) / "test links.pdf"
            command = [sys.executable, SCRIPT, pdf]
            writer.write(pdf)
            self.assertEqual(
                json.loads(subprocess.check_output(command)),
                [
                    {
                        "page": 1,
                        "x": 10,
                        "y": 260,
                        "right": 30,
                        "bottom": 280,
                        "url": url,
                    },
                    {
                        "page": 1,
                        "x": 50,
                        "y": 220,
                        "right": 70,
                        "bottom": 240,
                        "action": "/GoTo",
                        "pageTarget": 2,
                    },
                ],
            )
            page.rotate(90)
            writer.write(pdf)
            result = subprocess.run(
                command, check=False, capture_output=True, text=True
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Rotated pages need manual coordinate review", result.stderr)
