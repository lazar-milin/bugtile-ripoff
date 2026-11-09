import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,moves,carryActions,apply} from '../public/engine.js';
function setup(entries){const s=initial(undefined,['M','L','P']);s.turns=[4,4];s.reserves[0].Q=s.reserves[1].Q=0;for(const [k,type,owner=0] of entries)s.board[k]=[{type,owner,id:k}];return s;}
const destinations=s=>new Set(moves(s,'0,0'));
for(const type of ['Q','A','F','G','B','L','P'])for(const owner of [0,1])test(`Mosquito copies ${type} from ${owner?'enemy':'friendly'} neighbor`,()=>{
 const s=setup([['0,0','M'],['1,0',type,owner],['2,0',type,owner]]),reference=structuredClone(s);reference.board['0,0'][0].type=type;
 assert(moves(reference,'0,0').length>0,'fixture must allow movement');assert.deepEqual(destinations(s),destinations(reference));
});
test('Mixed neighbors offer the union of abilities without duplicate moves',()=>{const s=setup([['0,0','M'],['1,0','B',1],['1,-1','Q']]);const expected=new Set();for(const type of ['B','Q']){const n=structuredClone(s);n.board['0,0'][0].type=type;for(const to of moves(n,'0,0'))expected.add(to);}assert.deepEqual(destinations(s),expected);assert.equal(moves(s,'0,0').length,expected.size);});
test('Covered species is ignored; only top of neighboring stack is copied',()=>{const s=setup([['0,0','M'],['1,0','A',1]]);s.board['1,0'].push({type:'Q',owner:1,id:'cover'});assert.deepEqual(destinations(s),new Set(['0,1','1,-1']));});
test('Mosquito cannot move before its Queen, while stunned, on opponent turn, or after game end',()=>{const base=setup([['0,0','M'],['1,0','A',1]]);for(const alter of [s=>s.reserves[0].Q=1,s=>s.stunnedId='0,0',s=>s.turn=1,s=>s.result=0]){const s=structuredClone(base);alter(s);assert.deepEqual(moves(s,'0,0'),[]);assert.deepEqual(carryActions(s,'0,0'),[]);}});
test('A bridge Mosquito cannot separate colonies',()=>{assert.deepEqual(moves(setup([['0,0','M'],['-1,0','A'],['1,0','Q',1]]),'0,0'),[]);});
test('Mosquito cannot squeeze through a closed ground gate',()=>{const s=setup([['0,0','M'],['1,-1','Q'],['0,1','Q',1],['2,-1','Q'],['2,0','Q'],['1,1','Q']]);assert(!moves(s,'0,0').includes('1,0'));});
test('Covered Mosquito has no independent actions',()=>{const s=setup([['0,0','M'],['1,0','P',1]]);s.board['0,0'].push({type:'B',owner:1,id:'cover'});assert.deepEqual(moves(s,'0,0'),[]);assert.deepEqual(carryActions(s,'0,0'),[]);});
test('Elevated Mosquito cannot borrow Pillbug carry',()=>{const s=setup([['0,0','A'],['1,0','P',1]]);s.board['0,0'].push({type:'M',owner:0,id:'mosquito'});assert.deepEqual(carryActions(s,'0,0'),[]);assert(moves(s,'0,0').includes('1,0'));});
test('Mosquito carry moves enemy and applies next-turn stun',()=>{const s=setup([['0,0','M'],['-1,0','P'],['1,0','Q',1],['0,-1','Q']]);const a=carryActions(s,'0,0').find(a=>a.from==='1,0');assert(a);const n=apply(s,a);assert.equal(n.board[a.to][0].owner,1);assert.equal(n.stunnedId,'1,0');assert.deepEqual(moves(n,a.to),[]);});
test('Mosquito cannot carry the last moved tile or a bridge',()=>{const s=setup([['0,0','M'],['-1,0','P'],['1,0','A',1],['2,0','Q',1],['0,-1','Q']]);assert(!carryActions(s,'0,0').some(a=>a.from==='1,0'));s.lastPiece='0,-1';assert(!carryActions(s,'0,0').some(a=>a.from==='0,-1'));});
