import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,actions,apply,advance,connected,pressure,TYPES,QUEEN,EXPANSIONS} from '../public/engine.js';
import {bot,evaluate,LEVELS} from '../bot.mjs';
import {createTable,configure,startTable,moveTable,tableView,tickTable,tickTables,joinTable,botLimits} from '../table.mjs';
const [Q,A,B,G]=Object.keys(TYPES);
// Tests give every move a short time limit so the suite stays quick; the levels keep their own in play.
const quick={budget:15};
function fixture(entries,turn=0){const s=initial();s.turn=turn;s.turns=[4,4];s.reserves[0][Q]=0;s.reserves[1][Q]=0;for(const[k,type,owner=0]of entries)s.board[k]=[{type,owner,id:k}];return s;}

test('Tile types use neutral ids, and the type table alone names them',()=>{
  assert.deepEqual(Object.keys(TYPES),[1,2,3,4,5,6,7,8].map(n=>`id_bug_${n}`));
  assert.equal(QUEEN,'id_bug_1');assert.equal(TYPES[QUEEN].name,'Queen bee');
  assert.deepEqual(EXPANSIONS.map(k=>TYPES[k].name),['Mosquito','Ladybug','Pillbug']);
  for(const type of Object.values(TYPES)){assert.match(type.letter,/^[A-Z]$/);assert.match(type.art,/^\/art\/.+\.svg$/);assert(['step','run','climb','jump','three','over','copy'].includes(type.moves));}
  const s=apply(initial(),{type:'place',bug:A,to:'0,0'});
  assert.equal(s.board['0,0'][0].type,'id_bug_2');assert.equal(s.board['0,0'][0].id,'0-id_bug_2-1');assert.match(s.log[0],/places soldier ant/);
});
test('There are three bot levels and every one plays whole legal games',()=>{
  assert.deepEqual(LEVELS,['easy','medium','hard']);
  for(const level of LEVELS)for(const expansions of [[],EXPANSIONS]){
    let s=initial(undefined,expansions);
    for(let i=0;i<40&&s.result===null;i++){
      s=apply(s,bot(s,level,quick));assert(connected(s.board));
      // The game ends exactly when a queen is surrounded or a position comes up for the third time.
      const surrounded=[0,1].map(p=>pressure(s,p)===6);
      if(s.result===null)assert.deepEqual(surrounded,[false,false]);
      else if(s.result!=='draw')assert(surrounded[1-s.result]);
    }
    assert(s.ply>=20||s.result!==null,`${level} stopped early`);
  }
});
test('Every bot level takes a win that is one move away',()=>{
  const s=fixture([['0,0',Q,1],['1,0',Q],['1,-1',A],['0,-1',A],['-1,0',A],['-1,1',A],['1,1',B],['0,2',A],['0,3',G]]);
  for(const level of LEVELS)assert.equal(apply(s,bot(s,level,quick)).result,0,level);
});
test('Every bot level stops a loss that is one move away',()=>{
  // Seat 1 threatens to jump its grasshopper into the last free hex beside seat 0's queen. Placing a new bug
  // does nothing about that; stepping the beetle off the queen's side does.
  const s=fixture([['0,0',Q],['1,0',B],['1,-1',A,1],['0,-1',A,1],['-1,0',A,1],['-1,1',B,1],['-1,2',Q,1],['0,2',G,1],['0,3',G,1]]);
  const losesNext=n=>actions(n).some(a=>advance(n,a).result===1);
  assert(connected(s.board));
  assert(losesNext(advance(s,{type:'place',bug:A,to:'2,0'})),'fixture: the threat is real');
  assert(!losesNext(advance(s,{type:'move',from:'1,0',to:'2,-1'})),'fixture: the beetle step holds');
  for(const level of LEVELS)assert(!losesNext(apply(s,bot(s,level,quick))),`${level} left a win in one`);
});
test('The first bug a bot brings out is neither its queen nor an ant',()=>{
  for(const level of LEVELS)for(let i=0;i<6;i++){
    const first=bot(initial(),level,quick);assert.equal(first.type,'place');assert(first.bug!==Q&&first.bug!==A);
    const reply=bot(apply(initial(),{type:'place',bug:Q,to:'0,0'}),level,quick);assert(reply.bug!==Q&&reply.bug!==A);
  }
});
test('A bot answers at once when its time is already up, and the same draw gives the same move',()=>{
  let s=initial();for(let i=0;i<9;i++)s=apply(s,bot(s,'easy',quick));
  let time=0;
  for(const level of LEVELS){const late=bot(s,level,{now:()=>time+=1000,budget:1});assert(actions(s).some(a=>JSON.stringify(a)===JSON.stringify(late)),level);}
  const fixed={random:()=>.37,budget:60000};
  assert.deepEqual(bot(s,'easy',fixed),bot(s,'easy',fixed));
});
test('A position is worth to one player what it costs the other',()=>{
  let s=initial(undefined,EXPANSIONS);
  for(let i=0;i<24&&s.result===null;i++){s=apply(s,bot(s,'easy',quick));assert(Math.abs(evaluate(s,0)+evaluate(s,1))<1e-9);}
});
test('The host picks the bot level in the lobby and the table plays at it',()=>{
  const r=createTable('TEST','host','Fern',0);
  assert.equal(tableView(r,'host').botLevel,'medium');
  assert.throws(()=>configure(r,0,{botLevel:'impossible'}),/easy, medium, or hard/);
  assert.throws(()=>configure(r,1,{botLevel:'hard'}),/Only the host/);
  configure(r,0,{mode:'bot',botLevel:'hard'},0);assert.equal(tableView(r,'host').botLevel,'hard');
  configure(r,0,{botLevel:'easy'},0);startTable(r,0,{},0);
  assert.throws(()=>configure(r,0,{botLevel:'hard'}),/lobby/);
  moveTable(r,0,{type:'place',bug:G,to:'0,0'},r.version,100);tickTable(r,2300);
  assert.equal(r.state.ply,2);assert.match(r.state.log[1],/ · bot$/);assert.equal(r.botLevel,'easy');
  const online=createTable('NET','host','Fern',0);joinTable(online,'guest','Moss',0);
  configure(online,0,{botLevel:'hard'},0);assert.equal(online.mode,'online');
});
function botTable(code,level){const r=createTable(code,'host','Fern',0);configure(r,0,{mode:'bot',botLevel:level,undoEnabled:false},0);startTable(r,0,{},0);moveTable(r,0,{type:'place',bug:G,to:'0,0'},r.version,100);return r;}
test('Bots share one thinking allowance: an empty one makes them wait until it has filled up',()=>{
  const saved={...botLimits};
  try{
    Object.assign(botLimits,{left:0,at:1000});
    const r=botTable('WAIT','hard');
    assert.equal(tickTable(r,1000),false);assert.equal(r.state.ply,1,'no thinking time left');assert.equal(r.botAt,650);
    // 200 ms later the bots have earned 200 ms times their share, and the move spends some of it.
    assert.equal(tickTable(r,1200),true);assert.equal(r.state.ply,2);assert(botLimits.left<200*botLimits.share);
    // A move that takes longer than what was left leaves a debt, and the next bot waits for it to be repaid.
    Object.assign(botLimits,{left:-50,at:2000});
    const next=botTable('NEXT','easy');
    assert.equal(tickTable(next,2100),false);assert.equal(tickTable(next,2100+60/botLimits.share),true);
    Object.assign(botLimits,{left:0,at:0});tickTable(botTable('LONG','easy'),1e9);assert(botLimits.left<=botLimits.reserve);
  }finally{Object.assign(botLimits,saved);}
});
test('In one tick the bot that has waited longest moves first, and the others wait once its time is spent',()=>{
  const saved={...botLimits};
  try{
    Object.assign(botLimits,{tick:0,left:saved.reserve,at:null});
    const rooms=new Map([['ONE',botTable('ONE','easy')],['TWO',botTable('TWO','easy')],['THREE',botTable('THREE','easy')]]);
    rooms.get('ONE').botAt=900;rooms.get('TWO').botAt=700;rooms.get('THREE').botAt=800;
    const moved=()=>[...rooms].filter(([,r])=>r.state.ply===2).map(([code])=>code);
    tickTables(rooms,1000);assert.deepEqual(moved(),['TWO']);
    tickTables(rooms,1200);assert.deepEqual(moved(),['TWO','THREE']);
    botLimits.tick=saved.tick;tickTables(rooms,1400);assert.deepEqual(moved(),['ONE','TWO','THREE']);
  }finally{Object.assign(botLimits,saved);}
});
test('A request never makes a bot think: only the ticker moves bots',()=>{
  const r=botTable('REQ','medium');
  assert.equal(tickTable(r,5000,false),false);assert.equal(r.state.ply,1);assert.equal(r.botAt,650);
  assert.equal(tickTable(r,5000),true);assert.equal(r.state.ply,2);
});
