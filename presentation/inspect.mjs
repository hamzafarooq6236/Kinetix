import fs from 'node:fs/promises';
import {FileBlob,PresentationFile} from 'file:///C:/Users/hp/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';
const p=await PresentationFile.importPptx(await FileBlob.load('C:/Users/hp/OneDrive/Desktop/Relay_SRS_Presentation_v2.pptx'));
const info=await p.inspect({select:'$.slides[*]',include:['id','index','layout','elements.id','elements.kind','elements.text','elements.position','elements.style','notes.text']});
await fs.writeFile('C:/Users/hp/OneDrive/Desktop/srs/srs/presentation/reference/inspect.ndjson',info.ndjson);
console.log('Imported',p.slides.items.length,'slides. Masters',p.masters.items.length);
for (const n of [1,14,25]) console.log(info.records[n]);
await (await PresentationFile.exportPptx(p)).save('C:/Users/hp/OneDrive/Desktop/srs/srs/presentation/reference/import-check.pptx');
