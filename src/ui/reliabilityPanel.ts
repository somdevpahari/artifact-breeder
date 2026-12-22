import type { App } from './app';
import { clear, fmt, h } from './dom';
import { comparisons, type Choice, type PairReport } from '../core/reliabilityPair';
import ReliabilityWorker from './reliabilityWorker?worker&inline';

export class ReliabilityPanel {
  private worker: Worker|null=null;
  private report: PairReport|null=null;
  private select=h('select',{'aria-label':'Reliability comparison',onchange:()=>this.reset()},
    Object.entries(comparisons).map(([value,label])=>h('option',{value},label)));
  private action=h('button',{id:'btn-reliability',onclick:()=>this.worker?this.reset():this.run()},'Compare two runs');
  private output=h('div',{'aria-live':'polite',id:'reliability-output'});
  private download=h('button',{hidden:true,onclick:()=>{
    if(this.report) this.app.exporter.open({title:'Reliability evidence',filename:'artifact-breeder-v'+this.report.appVersion+'-reliability.json',mime:'application/json',text:JSON.stringify(this.report)});
  }},'Export reliability JSON');
  readonly el=h('details',{id:'reliability-study'},h('summary',null,'Trajectory reliability'),h('div',{class:'body'},
    h('p',{class:'hint'},'Compare the selected genome in two isolated worlds. Both use the same feedback update clock.'),
    h('div',{class:'row'},this.select,this.action,this.download),this.output));
  constructor(private app:App) {}
  reset() {
    const cancelled=!!this.worker;
    this.worker?.terminate(); this.worker=null; this.report=null;
    this.select.disabled=false; this.action.textContent='Compare two runs'; this.download.hidden=true;
    this.output.textContent=cancelled?'Comparison cancelled.':'';
  }
  private run() {
    const view=this.app.current();
    if(!view){this.output.textContent='Select an organism first.';return;}
    this.reset();
    try {
      const worker=new ReliabilityWorker(); this.worker=worker;
      this.select.disabled=true; this.action.textContent='Cancel comparison'; this.output.textContent='Evaluating both worlds…';
      const finish=()=>{worker.terminate();this.worker=null;this.select.disabled=false;this.action.textContent='Compare two runs';};
      worker.onerror=()=>{if(this.worker!==worker)return;finish();this.output.textContent='Comparison failed in the worker.';};
      worker.onmessage=({data})=>{
        if(this.worker!==worker)return;
        finish();
        if(data.error){this.output.textContent='INCONCLUSIVE · '+data.error;return;}
        this.report=data.report; this.show(data.report,data.wallMs);
      };
      worker.postMessage({genome:view.genome,sim:view.sim,weights:view.weights,choice:this.select.value as Choice});
    } catch(error){this.reset();this.output.textContent='INCONCLUSIVE · '+(error as Error).message;}
  }
  private show(report:PairReport,wallMs:number) {
    const {assessment:r,runs}=report, c=r.contact;
    const time=(v:number|null)=>v===null?'No observed crossing':fmt(v,3)+' s';
    clear(this.output); this.download.hidden=false;
    this.output.append(h('p',null,runs.map(v=>v.hz+' Hz, '+v.settings.velocityIterations+'/'+v.settings.positionIterations+' sweeps').join(' → '),
      ' · '+report.kind+' · '+report.options.controllerHz+' Hz feedback · '+fmt(wallMs/1000,2)+' s elapsed'),
      h('table',{class:'kv'},h('tbody',null,...[
        ['Displacement and fitness',r.endpoint],['Final mechanical state',r.pose?.finalStateStatus??'INCONCLUSIVE'],
        ['Sampled trajectory',r.trajectory],['Loaded contacts',r.contactStatus],
        ['First persistent 1 mm body departure during settling',r.pose?time(r.pose.settling.body.persistent):'INCONCLUSIVE'],
        ['First persistent 1 mm body departure during scoring',r.pose?time(r.pose.scored.body.persistent):'INCONCLUSIVE'],
        ['First local contact difference',c?time(c.firstLocalDifference):'INCONCLUSIVE'],
      ].map(([key,value])=>h('tr',null,h('th',null,key),h('td',null,value))))));
    if(c) this.output.append(h('p',null,'Loaded episodes · '+c.matched+' pairs matched, '+c.unmatched+' individual episodes unmatched. '),
      h('meter',{'aria-label':'Share of loaded episodes with a time match',min:0,max:1,value:2*c.matched/Math.max(1,2*c.matched+c.unmatched)}));
    this.output.append(h('p',{class:'hint'},'Times are seconds since spawn. Pose sampling '+report.options.sampleHz+' Hz. Persistence requires 50 ms. One comparison estimates sensitivity only within this pair.'));
  }
}
