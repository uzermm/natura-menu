import test from 'node:test';
import assert from 'node:assert/strict';
import {flow} from '../src/lib/finance-flow.ts';
// @ts-ignore native Node module
import {payout,tables,requests,privateOnly} from '../online/reports/model.mjs';

test('reports fail closed for broader sharing',()=>{
 const permissions=[{type:'user',role:'owner',emailAddress:'other@example.org'},{type:'user',role:'writer',emailAddress:'svc'}];
 assert.equal(privateOnly({permissions},'svc'),false);
 assert.equal(privateOnly({permissions:[...permissions,{type:'anyone'}]},'svc'),false);
 assert.equal(privateOnly({permissions,nextPageToken:'more'},'svc'),false);
});
test('reports omit personal details, voids and unknown amounts and never send formulas',()=>{
 const day='2026-12-01',r={day,method:'Nakit',amount:1200,note:'SECRET',name:'SECRET'};
 const book={expenses:[{...r,category:'Gıda'},{...r,category:'SECRET',voided:true}],lines:[{...r,kind:'Ücret'},{...r,kind:'Sayım',amount:8000}],rows:[{...r,paid:200}],payments:[]};
 const daily={rows:[],warnings:[],coverage:{cafe:{},online:{available:false}}};
 const values=tables({from:day,to:day,book,flow,events:[{date:day,customer:'SECRET'}],entries:[{day,cash:10000,card:0,opening:500,note:'SECRET'}],daily,hourly:daily,products:daily,menu:{rows:[{name:'=1+2',price:500,variants:[]}]}});
 assert.deepEqual(values[5][0].slice(9),[81,80,-1,null]);
 assert.equal(values[8][0][6],10);
 const batch=JSON.stringify(requests(values));
 assert.ok(!batch.includes('SECRET')&&!batch.includes('formulaValue'));
 assert.ok(batch.includes('"stringValue":"=1+2"'));
});

test('online estimate uses discounted sales only',()=>{
 const sale={channel:'ONLINE:1',gross:10000,discount:2000,after_discount:8000};
 assert.equal(payout(sale),49.6);
 assert.equal(payout({...sale,discount:null}),null);
 assert.equal(payout({...sale,channel:'CAFE_TABLE'}),null);
});

test('panel estimate is labelled separately when the discount breakdown is partial',()=>{
 const daily={rows:[{channel:'ONLINE:1',gross:593800,panelDiscount:162500}],warnings:[],coverage:{online:{},cafe:{}}};
 const data=tables({from:"2026-12-22",to:"2026-12-22",flow,daily,hourly:daily,products:{rows:[]},menu:{rows:[]},events:[],entries:[],book:{lines:[],rows:[],expenses:[],payments:[]}});
 assert.deepEqual(data[1][0].slice(-3),[2674.06,1625,'Panel tahmini · indirim detayı eksik']);
});
