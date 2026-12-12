import { COURSES, ADVENTURE_MOVEMENT } from '../src/arcade/stitch/levels/yarnbound';
import { auditLevel } from '../src/arcade/stitch/sim/world/authoring';
const reports=COURSES.map(c=>auditLevel(c.level,ADVENTURE_MOVEMENT));
console.log(JSON.stringify(reports,null,2));
process.exitCode=reports.some(r=>r.findings.some(f=>f.severity==='error'))?1:0;
