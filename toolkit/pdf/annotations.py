"""Read PDF link rectangles only. All report-specific logic lives in TypeScript."""

import json
import sys

if sys.version_info < (3, 13):  # noqa: UP036 - CLIMATE_PYTHON can bypass uv.
    sys.exit("Python 3.13 or newer is required. Run uv sync --locked in the checkout.")

from pypdf import PdfReader

doc = PdfReader(sys.argv[1])
links = []
for page_no, page in enumerate(doc.pages, 1):
    box = page.cropbox
    if page.rotation:
        raise ValueError("Rotated pages need manual coordinate review")
    for obj in page.get("/Annots", []):
        a = obj.get_object()
        if a.get("/Subtype") != "/Link":
            continue
        action = a["/A"] if "/A" in a else {}  # noqa: SIM401 - [] resolves indirect PDF objects.
        x0, y0, x1, y1 = map(float, a["/Rect"])
        record = {
            "page": page_no,
            "x": min(x0, x1) - float(box.left),
            "y": float(box.top) - max(y0, y1),
            "right": max(x0, x1) - float(box.left),
            "bottom": float(box.top) - min(y0, y1),
        }
        if "/URI" in action:
            record["url"] = str(action["/URI"])
        else:
            record["action"] = str(action.get("/S", "/GoTo"))
            target = a.get("/Dest", action.get("/D"))
            if isinstance(target, list) and target and hasattr(target[0], "idnum"):
                record["pageTarget"] = doc.get_page_number(target[0].get_object()) + 1
            elif target is not None:
                record["target"] = str(target)
        links.append(record)
print(json.dumps(links, ensure_ascii=True))
