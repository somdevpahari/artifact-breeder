import {Simulation} from '../core/physics';
import {SimulationTrace} from '../core/trace';
import type {Genome} from '../core/genome';
import type {SimConfig} from '../core/physics';
self.onmessage=(e:MessageEvent<{genome:Genome;sim:SimConfig}>)=>{
 try {const trace=new SimulationTrace(new Simulation(e.data.genome,e.data.sim),{samplePeriod:1/60,maxSamples:2000,maxEvents:4000});trace.runToEnd();self.postMessage({trace:trace.export()});}
 catch(error){self.postMessage({error:(error as Error).message});}
};
