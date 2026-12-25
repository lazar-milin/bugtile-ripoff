// The practice bots: easy, medium and hard. All three judge a position the same way (evaluate). They differ
// in how many actions they look ahead and in how readily they settle for a move that is only nearly the best.
// Server only: a table asks bot() for one action when it is the bot's turn.
import {TYPES,QUEEN,actions,advance,neighbors,positionKey,xy} from './public/engine.js';

export const LEVELS=['easy','medium','hard'];
// depth: actions looked ahead. spread: how far below the best move a pick may fall; larger plays looser.
// budget: milliseconds one move may take; looking deeper stops there and what was found by then decides.
// widths: by actions still to look ahead, how many of the most promising replies are followed (0: all of them).
// roots: from the third action on, how many of the bot's own most promising moves are still looked into.
const PLANS={
  easy:{depth:2,spread:1.5,budget:120},
  medium:{depth:3,spread:.4,budget:200,widths:[0,0,8],roots:12},
  hard:{depth:5,spread:.12,budget:350,widths:[0,0,14,10,6],roots:20}
};
const WIN=1e6;
// What a bug that is free to move is worth, by the way it moves. A carrier is worth one more.
const WORTH={step:1.5,run:4,climb:2.6,jump:1.6,three:1.6,over:2.6,copy:3};
const worth=type=>WORTH[TYPES[type].moves]+(TYPES[type].carries?1:0);
// How bad it is to have this many bugs around your queen. Six is a lost game and never gets here.
// Your own bugs that are free to leave again count for less than one, so the number can fall between two steps.
const DANGER=[0,.5,2,7,16,40,40];
const danger=around=>{const whole=Math.floor(around);return DANGER[whole]+(DANGER[Math.min(6,whole+1)]-DANGER[whole])*(around-whole);};
const SLIDES=new Set(['step','run','three']);
const places=new Map();
const place=k=>{let at=places.get(k);if(!at){if(places.size>50000)places.clear();at=xy(k);places.set(k,at);}return at;};
const distance=(a,b)=>{const[q,r]=place(a),[x,y]=place(b);return Math.max(Math.abs(q-x),Math.abs(r-y),Math.abs(q+r-x-y));};

// Hexes whose only bug holds the hive together: lifting it would split the hive, so it cannot move.
function bridges(next,n){
  const depth=new Int16Array(n).fill(-1),low=new Int16Array(n),cut=new Uint8Array(n);
  const visit=(i,parent,d)=>{
    depth[i]=low[i]=d;let branches=0;
    for(let side=0;side<6;side++){
      const j=next[i][side];if(j<0||j===parent)continue;
      if(depth[j]>=0){if(depth[j]<low[i])low[i]=depth[j];continue;}
      branches++;visit(j,i,d+1);
      if(low[j]<low[i])low[i]=low[j];
      if(parent>=0&&low[j]>=d)cut[i]=1;
    }
    if(parent<0&&branches>1)cut[i]=1;
  };
  if(n)visit(0,-1,0);
  return cut;
}
// A ground bug can slide away when a free hex beside it has exactly one of its two shared neighbors taken.
function canSlide(row){
  for(let side=0;side<6;side++)if(row[side]<0&&(row[(side+5)%6]>=0)!==(row[(side+1)%6]>=0))return true;
  return false;
}
// The worth of a position to one player: above zero is good for them. It counts the danger to each queen,
// which bugs can still move, what is left in reserve, and how close the free bugs are to the other queen.
export function evaluate(s,me){
  const board=s.board,cells=Object.keys(board),n=cells.length,index=new Map(),next=new Array(n),queens=[-1,-1];
  for(let i=0;i<n;i++)index.set(cells[i],i);
  for(let i=0;i<n;i++){
    const list=neighbors(cells[i]),row=next[i]=new Int16Array(6);
    for(let side=0;side<6;side++){const j=index.get(list[side]);row[side]=j===undefined?-1:j;}
    for(const tile of board[cells[i]])if(tile.type===QUEEN)queens[tile.owner]=i;
  }
  const cut=bridges(next,n),free=new Uint8Array(n);let score=0;
  for(let i=0;i<n;i++){
    // The top bug of a hex can leave when its queen is out, the hive holds without it, and it is not boxed in.
    const stack=board[cells[i]],tile=stack[stack.length-1];
    if(queens[tile.owner]>=0&&(stack.length>1||!cut[i]&&(!SLIDES.has(TYPES[tile.type].moves)||canSlide(next[i]))))free[i]=1;
  }
  for(let i=0;i<n;i++){
    // Bugs under another bug count for nothing: they cannot move until it leaves.
    const stack=board[cells[i]],tile=stack[stack.length-1],owner=tile.owner,sign=owner===me?1:-1;
    if(tile.type===QUEEN)continue;
    const share=queens[owner]<0?.6:free[i]?1:stack.length===1&&cut[i]?.2:.3;
    score+=sign*share*worth(tile.type);
    const target=queens[1-owner];
    if(target>=0&&free[i])score+=sign*.3*Math.max(0,3-distance(cells[i],cells[target]));
  }
  for(const owner of [0,1]){
    const sign=owner===me?1:-1,reserve=s.reserves[owner];
    for(const type in reserve)if(reserve[type]&&type!==QUEEN)score+=sign*.6*reserve[type]*worth(type);
    const at=queens[owner];
    // Holding the queen back keeps her safe only on paper: until she is out, none of her bugs can move.
    if(at<0){if(s.turns[owner]>=2)score-=sign*5;continue;}
    let around=0,taken=0;
    for(let side=0;side<6;side++){
      const j=next[at][side];if(j<0)continue;
      const stack=board[cells[j]];taken++;around+=stack[stack.length-1].owner===owner&&free[j]?.6:1;
    }
    score-=sign*danger(around);
    const stack=board[cells[at]];
    // A queen under the other player's bug cannot move, and they may now place new bugs right beside her.
    if(stack[stack.length-1].owner!==owner)score-=sign*9;
    // A queen that can still step away is hard to surround; one held in place is not.
    else if(stack.length===1&&free[at])score+=sign*(taken>=3?6:4);
  }
  return score;
}
// Every legal action with the position it leads to and that position's worth to the player who acts.
function replies(s){
  const me=s.turn,list=[];
  for(const a of actions(s)){
    const n=advance(s,a);
    list.push({a,n,v:n.result===null?evaluate(n,me):n.result==='draw'?0:n.result===me?WIN:-WIN});
  }
  return list;
}
// The best worth the player to move can reach when both sides look `depth` actions ahead. Wins that come
// sooner count for more. alpha and beta cut off lines that cannot change the choice further up.
function look(s,depth,alpha,beta,plan,clock){
  const me=s.turn;
  if(depth<=1){
    let best=-Infinity;
    for(const a of actions(s)){
      const n=advance(s,a),v=n.result===null?evaluate(n,me):n.result==='draw'?0:n.result===me?WIN+1:-WIN-1;
      if(v>best){best=v;if(best>=beta)break;}
    }
    return best;
  }
  if(clock.now()>=clock.until)throw clock;
  const list=replies(s).sort((x,y)=>y.v-x.v),width=plan.widths?.[depth]||list.length;let best=-Infinity;
  for(let i=0;i<list.length&&i<width;i++){
    const c=list[i],v=c.n.result===null?-look(c.n,depth-1,-beta,-alpha,plan,clock):c.v>0?WIN+depth:c.v<0?-WIN-depth:0;
    if(v>best){best=v;if(v>alpha)alpha=v;if(alpha>=beta)break;}
  }
  return best;
}
// One action for the player to move. random and now can be replaced in tests; budget overrides the level's time,
// and limit cuts it short when the server has less to spare. With no time at all a bot still answers, from what
// it sees one or two actions ahead.
export function bot(s,level='medium',{random=Math.random,now=Date.now,budget,limit=Infinity}={}){
  const plan=PLANS[level]||PLANS.medium,me=s.turn;let roots=replies(s);
  // Opening habit: the first bug out is not the queen, who would get hemmed in by her own colony, and not a
  // far-ranging bug, which is worth more once it can run around the hive.
  if(s.turns[me]===0){const calm=roots.filter(c=>c.a.type==='place'&&c.a.bug!==QUEEN&&TYPES[c.a.bug].moves!=='run');if(calm.length)roots=calm;}
  if(roots.length===1)return roots[0].a;
  // A position seen twice before would be a draw by repetition; seen once, it is on its way there.
  const settle=(c,v)=>{
    if(c.n.result!==null)return v;
    c.seen??=s.repetitions?.[positionKey(c.n)]||0;
    return c.seen>=2?0:c.seen?v/2:v;
  };
  let scores=roots.map(c=>settle(c,c.v));
  const margin=3*plan.spread,clock={now,until:now()+Math.min(budget??plan.budget,limit)};
  for(let depth=2;depth<=plan.depth;depth++){
    // Most promising first, so a search that runs out of time has at least looked into the best move so far.
    const order=[...roots.keys()].sort((i,j)=>scores[j]-scores[i]).slice(0,depth>2&&plan.roots||roots.length);
    const next=new Array(roots.length).fill(-Infinity);let best=-Infinity,stopped=false;
    try{
      for(const i of order){
        const c=roots[i];
        if(best>-Infinity&&clock.now()>=clock.until)throw clock;
        // Moves within the margin of the best get their true worth; the rest only need to be known as worse.
        const v=c.n.result===null?-look(c.n,depth-1,-Infinity,margin-best,plan,clock):c.v>0?WIN+depth:c.v<0?-WIN-depth:0;
        next[i]=settle(c,v);if(next[i]>best)best=next[i];
      }
    }catch(timeout){if(timeout!==clock)throw timeout;stopped=true;}
    if(best>-Infinity)scores=next;
    if(stopped||best>=WIN||best<=-WIN)break;
  }
  let best=-Infinity,first=0;
  scores.forEach((v,i)=>{if(v>best){best=v;first=i;}});
  if(best>=WIN/2||best<=-WIN/2)return roots[first].a;
  // Pick among the moves close to the best one, the better ones more often.
  const pool=[];let total=0;
  scores.forEach((v,i)=>{if(v>=best-margin){const weight=Math.exp((v-best)/plan.spread);pool.push([i,weight]);total+=weight;}});
  let pick=random()*total;
  for(const[i,weight]of pool)if((pick-=weight)<=0)return roots[i].a;
  return roots[first].a;
}
