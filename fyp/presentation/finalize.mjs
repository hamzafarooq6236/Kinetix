import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {finalizePresentation} from 'file:///C:/Users/hp/.codex/plugins/cache/openai-primary-runtime/presentations/26.1024.11018/skills/presentations/container_tools/artifact_tool_utils.mjs';
const root='C:/Users/hp/OneDrive/Desktop/srs/srs';
const skill='C:/Users/hp/.codex/plugins/cache/openai-primary-runtime/presentations/26.1024.11018/skills/presentations';
const ref='C:/Users/hp/OneDrive/Desktop/Relay_SRS_Presentation_v2.pptx';
await fs.mkdir(root+'/output/pptx',{recursive:true});
const result=await finalizePresentation({
 workspaceDir:root,candidatePath:root+'/presentation/candidate-v2.pptx',finalPath:root+'/output/pptx/Kinetix_SRS_Presentation_v2.pptx',
 pythonExecutable:'C:/Users/hp/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',
 integrityValidatorPath:skill+'/container_tools/inspect_presentation_package_integrity.py',
 layoutValidatorPath:skill+'/container_tools/inspect_presentation_layout_geometry.py',
 layoutArgs:['--expected-slide-size-emu','9144000,5143500','--validate-bullet-geometry','--validate-heading-fit','--require-native-table-slide','11'],
 requiredNativeTableOwnerSlides:[11],requiredNativeChartOwnerSlides:[],
 fontPolicy:{basis:'reference',families:['Montserrat'],referencePath:ref,referenceSha256:crypto.createHash('sha256').update(await fs.readFile(ref)).digest('hex')},
 verifyArtifactToolImport:true,receiptPath:root+'/presentation/final-validation-v2.json'
});
console.log(JSON.stringify(result));
