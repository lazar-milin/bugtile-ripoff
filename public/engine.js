// Shared rules for browsers, authoritative tables, and tests.
// Tile types go by a neutral id in states, actions, reserves, and the page. Only this table says what a type is
// called, which letter and artwork it shows, and how it behaves, so renaming a type changes its entry here and
// its art files and leaves the rules and the interface code alone. moves is one of: step (one sliding step),
// run (slides any distance), climb (one step, also onto the hive), jump (over a straight line of bugs),
// three (exactly three sliding steps), over (two steps across the hive, then down), copy (moves as a neighbor).
// carries marks the bug that can carry a neighbor across itself; lit is the second frame of glowing artwork.
export const TYPES={
 id_bug_1:{name:'Queen bee',letter:'Q',art:'/art/Q.svg',count:1,color:'#d5a337',moves:'step',hint:'One sliding step. Protect her six sides.'},
 id_bug_2:{name:'Soldier ant',short:'Ant',letter:'A',art:'/art/A.svg',count:3,color:'#577bba',moves:'run',hint:'Slides any distance around the hive.'},
 id_bug_3:{name:'Beetle',letter:'B',art:'/art/B.svg',count:2,color:'#a477bd',moves:'climb',hint:'One step. Can climb and cover other bugs.'},
 id_bug_4:{name:'Grasshopper',letter:'G',art:'/art/G.svg',count:3,color:'#749f47',moves:'jump',hint:'Jumps a straight line of bugs to the first empty hex.'},
 id_bug_5:{name:'Firefly',letter:'F',art:'/art/F.svg',lit:'/art/F-lit.svg',count:2,color:'#cc7956',moves:'three',hint:'Exactly three sliding steps, without retracing.'},
 id_bug_6:{name:'Mosquito',letter:'M',art:'/art/M.svg',count:1,color:'#8897a1',moves:'copy',expansion:true,hint:'Copies a touching bug at the start of its move. On a stack it stays a beetle.'},
 id_bug_7:{name:'Ladybug',letter:'L',art:'/art/L.svg',count:1,color:'#cb5550',moves:'over',expansion:true,hint:'Exactly three steps: two over occupied hexes, then down to an empty hex.'},
 id_bug_8:{name:'Pillbug',letter:'P',art:'/art/P.svg',count:1,color:'#b3a885',moves:'step',carries:true,expansion:true,hint:'One sliding step, or carry an adjacent single bug across itself to an empty neighbor.'}
};
// The one type the rules name: the queen decides the game and has to arrive by her owner's fourth turn.
export const QUEEN='id_bug_1';
export const EXPANSIONS=Object.keys(TYPES).filter(k=>TYPES[k].expansion);
export const DIRS=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
export const key=(q,r)=>`${q},${r}`;
export const xy=k=>k.split(',').map(Number);
// Every rule asks for neighbors again and again, so each hex's list is worked out once and reused. Don't change a returned list.
const around=new Map();
export const neighbors=k=>{let list=around.get(k);if(!list){const[q,r]=xy(k);list=Object.freeze(DIRS.map(([a,b])=>key(q+a,r+b)));if(around.size>50000)around.clear();around.set(k,list);}return list;};
export const top=(s,k)=>s.board[k]?.at(-1);
export const tileCount=s=>11+(s.expansions?.length||0);
export function normalizeExpansions(value=[]){
 const names=EXPANSIONS.map(k=>TYPES[k].name);
 if(!Array.isArray(value)||value.some(k=>!EXPANSIONS.includes(k)))throw Error(`Choose ${names.slice(0,-1).join(', ')}, or ${names.at(-1)} expansions.`);
 return EXPANSIONS.filter(k=>value.includes(k));
}
export function initial(names=['Fern','Moss'],expansions=[]){
 const enabled=normalizeExpansions(expansions),reserve=Object.fromEntries(Object.entries(TYPES).map(([k,t])=>[k,t.expansion&&!enabled.includes(k)?0:t.count]));
 return {board:{},turn:0,turns:[0,0],names:names.map(n=>String(n).trim().slice(0,24)||'Player'),expansions:enabled,reserves:[{...reserve},{...reserve}],ply:0,result:null,log:[],last:null,lastPiece:null,stunnedId:null,repetitions:{}};
}
const height=(b,k)=>b[k]?.length||0;
export function connected(board){
 const keys=Object.keys(board).filter(k=>height(board,k));if(!keys.length)return true;
 const seen=new Set([keys[0]]),todo=[keys[0]];
 while(todo.length)for(const n of neighbors(todo.pop()))if(height(board,n)&&!seen.has(n)){seen.add(n);todo.push(n);}
 return seen.size===keys.length;
}
// A bug can pass from a to the hex beside it, d, unless both hexes they share stand higher than level. The two
// shared hexes are d's neighbors in the ring around a, because DIRS lists the six directions in order.
function gate(b,a,d,level=0){const ring=neighbors(a),i=ring.indexOf(d);return !(height(b,ring[(i+5)%6])>level&&height(b,ring[(i+1)%6])>level);}
const touching=(b,k)=>neighbors(k).some(n=>height(b,n));
function lifted(s,from){const b={...s.board};b[from]=s.board[from].slice(0,-1);if(!b[from].length)delete b[from];return b;}
export function placements(s){
 if(s.result!==null)return [];const keys=Object.keys(s.board);if(!keys.length)return ['0,0'];
 const candidates=new Set(keys.flatMap(neighbors).filter(k=>!height(s.board,k)));
 return [...candidates].filter(k=>{const adj=neighbors(k).map(n=>top(s,n)).filter(Boolean);if(s.turns[s.turn]===0)return true;return adj.some(p=>p.owner===s.turn)&&adj.every(p=>p.owner===s.turn);});
}
function movementFor(s,b,from,how){
 const out=new Set(),startHeight=height(b,from);
 // One sliding step: onto a free hex that keeps contact with the hive on exactly one side, so the gap is open.
 const steps=at=>{const ring=neighbors(at),out=[];for(let i=0;i<6;i++)if(!height(b,ring[i])&&!height(b,ring[(i+5)%6])!==!height(b,ring[(i+1)%6]))out.push(ring[i]);return out;};
 if(how==='jump'){
  const[q,r]=xy(from);for(const[dq,dr]of DIRS){let a=q+dq,c=r+dr;if(!height(b,key(a,c)))continue;do{a+=dq;c+=dr;}while(height(b,key(a,c)));out.add(key(a,c));}
 }else if(how==='climb'){
  for(const n of neighbors(from)){const level=Math.max(startHeight,height(b,n)),contact=level>0||neighbors(from).some(k=>neighbors(n).includes(k)&&height(b,k));if(contact&&gate(b,from,n,level)&&(height(b,n)||touching(b,n)))out.add(n);}
 }else if(how==='step')steps(from).forEach(n=>out.add(n));
 else if(how==='run'){
  const seen=new Set([from]),todo=[from];while(todo.length)for(const n of steps(todo.pop()))if(!seen.has(n)){seen.add(n);todo.push(n);out.add(n);}
 }else if(how==='three'){
  const walk=(at,path)=>{if(path.length===4){out.add(at);return;}for(const n of steps(at))if(!path.includes(n))walk(n,[...path,n]);};walk(from,[from]);
 }else if(how==='over'){
  for(const first of neighbors(from))if(height(b,first)&&gate(b,from,first,Math.max(startHeight,height(b,first)))){
   for(const second of neighbors(first))if(second!==from&&height(b,second)&&gate(b,first,second,Math.max(height(b,first),height(b,second)))){
    for(const to of neighbors(second))if(to!==from&&to!==first&&!height(b,to)&&gate(b,second,to,height(b,second)))out.add(to);
   }
  }
 }
 out.delete(from);return out;
}
// The ways a copying bug may move: as a climber while on a stack, otherwise as its uncovered neighbors do. It never copies another copier.
function copiedMoves(s,from){
 if(height(s.board,from)>1)return ['climb'];
 return [...new Set(neighbors(from).filter(k=>top(s,k)).map(k=>TYPES[top(s,k).type].moves).filter(how=>how!=='copy'))];
}
export function moves(s,from){
 const piece=top(s,from);
 if(s.result!==null||!piece||piece.owner!==s.turn||s.reserves[s.turn][QUEEN]||piece.id===s.stunnedId)return [];
 const b=lifted(s,from);if(!connected(b))return [];
 const how=TYPES[piece.type].moves,ways=how==='copy'?copiedMoves(s,from):[how],out=new Set();
 for(const way of ways)for(const to of movementFor(s,b,from,way))out.add(to);
 return [...out];
}
export function carryActions(s,via){
 const actor=top(s,via);
 if(s.result!==null||s.reserves[s.turn][QUEEN]||!actor||actor.owner!==s.turn||height(s.board,via)!==1||actor.id===s.stunnedId)return [];
 const canCarry=TYPES[actor.type].carries||TYPES[actor.type].moves==='copy'&&neighbors(via).some(n=>height(s.board,n)===1&&TYPES[top(s,n).type].carries);
 if(!canCarry)return [];
 const list=[];
 for(const from of neighbors(via)){
  const piece=top(s,from);if(height(s.board,from)!==1||piece.id===s.lastPiece||piece.id===s.stunnedId)continue;
  const b=lifted(s,from);if(!connected(b)||!gate(b,from,via,1))continue;
  for(const to of neighbors(via))if(to!==from&&!height(b,to)&&gate(b,via,to,1))list.push({type:'carry',via,from,to});
 }
 return list;
}
export function blockedMoveReason(s,from){
 const piece=top(s,from);
 if(s.result!==null||!piece||piece.owner!==s.turn||moves(s,from).length)return null;
 if(s.reserves[s.turn][QUEEN])return 'Place your queen before moving bugs already in the hive.';
 if(piece.id===s.stunnedId)return 'It was carried last turn. It cannot move, use a carry ability, or be carried this turn.';
 if(!connected(lifted(s,from)))return 'Moving it would split the hive into two groups.';
 if(TYPES[piece.type].moves==='copy'&&!copiedMoves(s,from).length)return 'It has no neighboring bug it can copy.';
 return 'It has no legal destination from this spot.';
}
export function actions(s){
 if(s.result!==null)return [];const list=[],spots=placements(s),forced=s.turns[s.turn]>=3&&s.reserves[s.turn][QUEEN];
 for(const type of Object.keys(TYPES))if(s.reserves[s.turn][type]&&(!forced||type===QUEEN))for(const to of spots)list.push({type:'place',bug:type,to});
 if(!forced)for(const from of Object.keys(s.board)){
  for(const to of moves(s,from))list.push({type:'move',from,to});
  list.push(...carryActions(s,from));
 }
 return list.length?list:[{type:'pass'}];
}
export function queen(s,owner){for(const[k,stack]of Object.entries(s.board))if(stack.some(p=>p.type===QUEEN&&p.owner===owner))return k;return null;}
export function pressure(s,owner){const k=queen(s,owner);return k?neighbors(k).filter(n=>height(s.board,n)).length:0;}
// One action applied to a position: board, reserves, turn and result, without the log and the repetition count.
// s is left as it is and the stacks the action does not touch are shared with it, which keeps looking ahead cheap.
export function advance(s,a){
 const p=s.turn,board={...s.board},turns=[...s.turns];let reserves=s.reserves,tile;
 if(a.type==='place'){
  reserves=[...reserves];reserves[p]={...reserves[p],[a.bug]:reserves[p][a.bug]-1};
  tile={owner:p,type:a.bug,id:`${p}-${a.bug}-${TYPES[a.bug].count-reserves[p][a.bug]}`};board[a.to]=[tile];
 }else if(a.type==='move'||a.type==='carry'){
  tile=board[a.from].at(-1);if(board[a.from].length>1)board[a.from]=board[a.from].slice(0,-1);else delete board[a.from];
  board[a.to]=[...(board[a.to]||[]),tile];
 }
 turns[p]++;
 const n={...s,board,reserves,turns,turn:1-p,ply:s.ply+1,last:{...a,owner:p},lastPiece:tile?.id||null,stunnedId:a.type==='carry'?tile.id:null};
 // Only a bug arriving beside a queen can close the ring around her, so only the queens next to it are checked.
 const dead=[false,false];
 if(a.to)for(const k of neighbors(a.to))if(board[k])for(const t of board[k])if(t.type===QUEEN&&neighbors(k).every(x=>board[x]))dead[t.owner]=true;
 if(dead[0]&&dead[1])n.result='draw';else if(dead[0])n.result=1;else if(dead[1])n.result=0;
 return n;
}
// A position as the repetition rule sees it. Mobility after a carry is part of it, including the one-turn stun.
export function positionKey(n){
 const lastPosition=Object.keys(n.board).find(k=>top(n,k)?.id===n.lastPiece)||null;
 return JSON.stringify([n.turn,Object.keys(n.board).sort().map(k=>[k,n.board[k].map(t=>[t.owner,t.type])]),n.reserves,n.expansions.some(k=>TYPES[k].carries)?[lastPosition,!!n.stunnedId]:null]);
}
function transition(s,a){
 const n=advance(structuredClone(s),a),p=s.turn,name=type=>TYPES[type].name.toLowerCase(),moved=a.type==='place'?a.bug:a.from&&top(s,a.from).type;
 const description=a.type==='pass'?'passes':a.type==='carry'?`uses ${name(top(s,a.via).type)} to carry ${name(moved)} → ${a.to}`:`${a.type==='place'?'places':'moves'} ${name(moved)} → ${a.to}`;
 n.log.push(`${n.names[p]} ${description}`);
 const signature=positionKey(n);
 n.repetitions[signature]=(n.repetitions[signature]||0)+1;if(n.repetitions[signature]>=3&&n.result===null)n.result='draw';return n;
}
export function apply(s,action){
 if(s.result!==null)throw Error('This game has ended. Start a new game.');
 const legal=action&&typeof action==='object'&&actions(s).find(a=>a.type===action.type&&a.bug===action.bug&&a.from===action.from&&a.to===action.to&&a.via===action.via);
 if(!legal)throw Error('That move is not legal. Choose a highlighted hex.');return transition(s,legal);
}
