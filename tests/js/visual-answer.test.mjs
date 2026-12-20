import test from 'node:test';
import assert from 'node:assert/strict';
import { visualAnswer } from '../../assets/src/features/question-editor/visualAnswer.mjs';

test('construct visual keys from learner widget values',()=>{
for(const [type,fields,expected,config={}] of [
['number-line',{value:'0'},{target:0}],
['fill-level',{value:'12.5'},{target:12.5}],
['shade-model',{c0:'1',c2:'1'},{answer:2}],
['count-blocks',{ones:'2',hundreds:'3'},{target:302}],
['set-clock',{h:'12',m:'0'},{hour:12,minute:0}],
['make-amount',{d5:'3',d10:'2'},{target:35},{denominations:[5,10]}],
['build-chart',{a:'0',b:'3'},{values:{a:0,b:3}},{categories:[{id:'a'},{id:'b'}]}],
['inequality-line',{low:'none',high:'0',high_end:'closed'},{low:null,low_closed:false,high:0,high_closed:true}]
]){
const settings=Object.freeze({type,...config});
assert.deepEqual(visualAnswer(settings,fields),expected);
assert.equal(visualAnswer(settings,{}),null);
assert.equal(visualAnswer({...settings,template:{}},fields),null);
}
});
test('reject incomplete responses and protect formulas',()=>{
assert.equal(visualAnswer({type:'set-clock'},{h:'5'}),null);
assert.equal(visualAnswer({type:'number-line',target:'{{x}}'},{value:'4'}),null);
assert.equal(visualAnswer({type:'fill-level'},{value:''}),null);
assert.equal(visualAnswer({type:'build-chart',categories:[{id:'a'},{id:'b'}]},{a:'1'}),null);
assert.equal(visualAnswer({type:'grid-build'},{r1c1:'1'}),null);
});