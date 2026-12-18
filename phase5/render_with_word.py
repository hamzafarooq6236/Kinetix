"""Use native Word PDF export with the packaged render_docx PNG pipeline on Windows."""
from pathlib import Path
import importlib.util
import subprocess
import sys

HERE=Path(__file__).resolve().parent
SKILL=Path('C:/Users/hp/.codex/plugins/cache/openai-primary-runtime/documents/26.1024.11018/skills/documents')
spec=importlib.util.spec_from_file_location('packaged_docx_renderer',SKILL/'render_docx.py')
renderer=importlib.util.module_from_spec(spec);spec.loader.exec_module(renderer)

def convert_with_word(input_path,user_profile,convert_tmp_dir,*args,**kwargs):
    pdf=Path(convert_tmp_dir)/(Path(input_path).stem+'.pdf')
    command=['C:/Users/hp/.cache/codex-runtimes/codex-primary-runtime/dependencies/native/powershell/pwsh.exe','-NoProfile','-File',str(HERE/'render_word.ps1'),
             '-InputDocx',str(Path(input_path).resolve()),'-PdfPath',str(pdf.resolve())]
    result=subprocess.run(command,capture_output=True,text=True,timeout=240)
    if result.returncode:raise RuntimeError(result.stdout+'\n'+result.stderr)
    if not pdf.exists():raise RuntimeError('Word did not create the requested render PDF')
    print(result.stdout.strip(),flush=True)
    return str(pdf),result.stdout

renderer.convert_to_pdf=convert_with_word
if __name__=='__main__':renderer.main()
