// Diagnostic process only. Splice observations into the locked ESM distribution in memory.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const engineURL = import.meta.resolve('planck');
const original = readFileSync(new URL(engineURL), 'utf8');
const digest = createHash('sha256').update(original).digest('hex');
if (digest !== 'ff3f9fbffea47a8b0a402fd80a34e04665bcc90b52ccaf7a71e78543366a9110') {
  throw new Error('Unexpected Planck ESM bytes. Re-audit the solver before instrumenting it.');
}
function unique(source, anchor, replacement) {
  if (source.split(anchor).length !== 2) throw new Error('Expected exactly one solver anchor: ' + anchor);
  return source.replace(anchor, replacement);
}
const start = '      for (var i = 0; i < step.velocityIterations; ++i) {';
const end = '          contact.solveVelocityConstraint(step);\n        }\n      }';
const readHook = 'const observer = this.m_world.forensicsObserver;';
let source = unique(original, start, '      ' + readHook + '\n      if (observer) observer(this, step, 0);\n' + start);
source = unique(source, end, end.replace('\n      }', '\n        if (observer) observer(this, step, i + 1);\n      }'));
// Optional, explicitly requested branch intervention. Only changes traversal of the
// velocity joint pass. No array reversal, contact reordering or change to warm starting.
const joint = 'var joint = this.m_joints[j];\n          joint.solveVelocityConstraints(step);';
source = unique(source, joint, joint.replace('this.m_joints[j]', 'this.m_joints[this.m_world.forensicsReverseJoints ? this.m_joints.length - 1 - j : j]'));
registerHooks({
  load(url, context, next) {
    if (url === engineURL) return { format: 'module', source, shortCircuit: true };
    return next(url, context);
  }
});
