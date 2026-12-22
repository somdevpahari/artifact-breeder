import {runPair,type PairRequest} from '../core/reliabilityPair';
self.onmessage=(event:MessageEvent<PairRequest>)=>{
  try {
    const start=performance.now();
    const report=runPair(event.data);
    self.postMessage({report,wallMs:performance.now()-start});
  } catch(error) {self.postMessage({error:(error as Error).message});}
};
