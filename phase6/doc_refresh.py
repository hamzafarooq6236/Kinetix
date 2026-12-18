"""Update every field in Word, save the report and export a PDF.

Usage: python phase6/doc_refresh.py [report.docx]
"""
import sys
from pathlib import Path

import pythoncom
from win32com.client import dynamic

HERE = Path(__file__).resolve().parent
DOCX = Path(sys.argv[1] if len(sys.argv) > 1 else HERE.parent / "output/docx/Kinetix_SDS_v1.0.docx").resolve(strict=True)
PDF = HERE / "render" / DOCX.with_suffix(".pdf").name
PDF.parent.mkdir(parents=True, exist_ok=True)

# Late binding and a new process: this PC's Word type library does not load, and open Word windows stay untouched.
word = dynamic.Dispatch(pythoncom.CoCreateInstance("Word.Application", None, pythoncom.CLSCTX_LOCAL_SERVER, pythoncom.IID_IDispatch))
document = None
try:
    word.Visible, word.DisplayAlerts, word.AutomationSecurity = False, 0, 3
    document = word.Documents.Open(str(DOCX), False, False)
    if document.ReadOnly:
        sys.exit(f"Close {DOCX.name} in Word first. It is open and cannot be updated.")
    document.Fields.Update()
    document.Repaginate()
    # Filling the lists changes the page count, so page numbers are refreshed afterwards.
    lists = [c.Item(i) for c in (document.TablesOfContents, document.TablesOfFigures) for i in range(1, c.Count + 1)]
    for item in lists:
        item.Update()
    document.Repaginate()
    for item in lists:
        item.UpdatePageNumbers()
    document.Save()
    document.ExportAsFixedFormat(str(PDF), 17)
    print(f"Word {word.Version} rendered {document.ComputeStatistics(2)} pages to {PDF}")
finally:
    if document is not None:
        document.Close(0)
    word.Quit()
