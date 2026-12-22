// Exercise the instrumented process on an actual disqualification.
import assert from 'node:assert/strict';
import {panel,simulate,fixtureIDs,save,read,output,score} from './common.mjs';
import {recorder} from './residuals.mjs';
import {snapshot} from './trajectory.mjs';
const mode=process.argv[2];
assert(['stock','observed'].includes(mode));
const sim=simulate(panel.find(p=>p.id==='evolved-B2'),{maxLinearSpeed:0.0001});
const ids=fixtureIDs(sim),observer=recorder(sim,ids);
if(mode==='observed')sim.world.forensicsObserver=observer.observe;
sim.runToEnd();const result={steps:sim.steps,state:snapshot(sim,ids),evaluation:score(sim)};
assert.equal(result.evaluation.metrics.valid,false);
assert.match(sim.dqReason,/body speed/);
if(mode==='observed'){
 assert.equal(observer.rows.length,257);
 assert.deepEqual(JSON.parse(JSON.stringify(result)),read(output+'/guard-stock.json'));
}
save('guard-'+mode+'.json',result);
