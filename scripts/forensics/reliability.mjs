// Classify the specified pair only. Reports expose scope and coverage independently.
export function classifyPair({valid,endpointA,endpointB,expectedSteps,comparedSteps,position,angle}){
 const finite=[endpointA,endpointB,position,angle].every(Number.isFinite);
 if(!valid||!finite||!Number.isSafeInteger(expectedSteps)||expectedSteps<=0||
    comparedSteps!==expectedSteps||position<0||angle<0)return 'INCONCLUSIVE';
 if(Math.abs(endpointA-endpointB)>Math.max(0.10,0.10*Math.abs(endpointB)))return 'NUMERICALLY_UNRESOLVED';
 if(position>0.001||angle>0.01)return 'ENDPOINT_AGREEMENT_ONLY';
 return 'TRAJECTORY_AGREEMENT_ON_TESTED_PAIR';
}
