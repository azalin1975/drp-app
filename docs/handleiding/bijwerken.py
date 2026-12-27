#!/usr/bin/env python3
"""Zet de nieuwste schermafbeeldingen in DRP-handleiding.docx en maakt er de pdf van.

Een afbeelding wordt herkend aan de titel van de alternatieve tekst, zoals deelnemers.png.
Nodig: LibreOffice. Gebruik: python3 docs/handleiding/bijwerken.py
"""
import re
import shutil
import struct
import subprocess
import zipfile
from pathlib import Path

folder = Path(__file__).resolve().parent
manual = folder / "DRP-handleiding.docx"
shots = folder / "schermen"

with zipfile.ZipFile(manual) as z:
    files = {name: z.read(name) for name in z.namelist() if not name.endswith("/")}
document = files["word/document.xml"].decode()
relations = files["word/_rels/document.xml.rels"].decode()
targets = {}
for tag in re.findall(r"<Relationship\b[^>]*>", relations):
    targets[re.search(r'\bId="([^"]+)"', tag)[1]] = re.search(r'\bTarget="([^"]+)"', tag)[1]
used = set()


def replace(match: re.Match) -> str:
    drawing = match[0]
    title = re.search(r'<wp:docPr\b[^>]*\btitle="([^"]+\.png)"', drawing)
    if not title:
        return drawing
    data = (shots / title[1]).read_bytes()
    target = targets[re.search(r'r:embed="([^"]+)"', drawing)[1]]
    files["word/" + target.removeprefix("/word/")] = data
    used.add(title[1])
    # De breedte blijft gelijk, de hoogte volgt de nieuwe afbeelding.
    width, height = struct.unpack(">II", data[16:24])
    cx = int(re.search(r'<wp:extent\b[^>]*\bcx="(\d+)"', drawing)[1])
    cy = round(cx * height / width)
    return re.sub(r'(<(?:wp:extent|a:ext)\b[^>]*\bcy=")\d+', rf"\g<1>{cy}", drawing)


document = re.sub(r"<w:drawing>.*?</w:drawing>", replace, document, flags=re.S)
missing = {p.name for p in shots.glob("*.png")} - used
if missing:
    raise SystemExit(f"Niet gevonden in de handleiding: {', '.join(sorted(missing))}")
files["word/document.xml"] = document.encode()
temp = manual.with_suffix(".tmp")
with zipfile.ZipFile(temp, "w", zipfile.ZIP_DEFLATED) as z:
    for name, data in files.items():
        z.writestr(name, data)
temp.replace(manual)

office = shutil.which("soffice") or shutil.which("libreoffice")
if not office:
    raise SystemExit("De afbeeldingen zijn vervangen, maar zonder LibreOffice kan de pdf niet worden gemaakt.")
subprocess.run([office, "--headless", "--convert-to", "pdf", "--outdir", folder, manual], check=True)
print(f"{len(used)} schermafbeeldingen bijgewerkt, pdf gemaakt.")
