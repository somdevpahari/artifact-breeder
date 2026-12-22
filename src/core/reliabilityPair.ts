import type { Genome } from './genome';
import type { FitnessWeights } from './fitness';
import type { SimConfig } from './physics';
import { capture, gcd, rate } from './reliabilityCapture';
import { compareRuns } from './reliability';
import { APP_VERSION } from './exports';

export const comparisons = {
  iterations:'Double velocity iterations', time:'Halve the physics timestep',
  position:'Double position iterations', warm:'Toggle warm starting', block:'Toggle two-point block solve',
  lift:'Raise the start by 20 µm', friction:'Reduce ground friction by 5%',
} as const;
export type Choice = keyof typeof comparisons;
export interface PairRequest {genome:Genome; sim:SimConfig; weights:FitnessWeights; choice:Choice}
export function runPair(request:PairRequest) {
  const {genome,sim,weights,choice}=request;
  const settings = {...sim};
  switch(choice) {
    case 'iterations': settings.velocityIterations*=2; break;
    case 'time': settings.dt/=2; break;
    case 'position': settings.positionIterations*=2; break;
    case 'warm': settings.warmStarting=!(sim.warmStarting??true); break;
    case 'block': settings.blockSolve=!(sim.blockSolve??true); break;
    case 'lift': settings.spawnLift=(sim.spawnLift??0)+.00002; break;
    case 'friction': settings.groundFriction*=.95; break;
    default: throw Error('Unknown comparison');
  }
  const controllerHz=rate(sim.dt),options={controllerHz,sampleHz:gcd(controllerHz,120)};
  const left=capture(genome,sim,weights,options),right=capture(genome,settings,weights,options);
  const assessment=compareRuns(left,right);
  return {schema:assessment.schema,appVersion:APP_VERSION,engine:'Planck.js 1.4.2',genome,weights,choice,
    kind:choice==='lift'||choice==='friction'?'mechanical':'numerical',options,assessment,
    budget:{worlds:2,workerConcurrency:1,steps:[left.steps,right.steps]},holdouts:'INCONCLUSIVE – no independent holdouts in this pair',
    runs:[left,right],scope:'Finite sampled pair. Times in seconds from spawn. Null first crossing on a complete phase means no crossing observed.'};
}
export type PairReport=ReturnType<typeof runPair>;
