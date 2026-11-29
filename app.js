var estado={};
var PRESETS=[["#ffffff","Branco"],["#ffd9a0","Quente"],["#ff5c5c","Vermelho"],
             ["#ff9f43","Laranja"],["#ffe066","Amarelo"],["#37d67a","Verde"],
             ["#4d9fff","Azul"],["#a970ff","Roxo"]];
var CENAS=[["jantar","Jantar","baixa e quente"],["cinema","Cinema","só o teto"],
           ["leitura","Leitura","forte e branca"],["tudo","Tudo","as três"],
           ["frio","Tom frio","sem ligar"],["quente","Tom quente","sem ligar"],
           ["apagar","Apagar","todas"]];
function el(t,c){var e=document.createElement(t); if(c)e.className=c; return e;}
function hsv(h,s,v){
  var c=v*s, x=c*(1-Math.abs((h/60)%2-1)), m=v-c, r=0,g=0,b=0;
  if(h<60){r=c;g=x;} else if(h<120){r=x;g=c;} else if(h<180){g=c;b=x;}
  else if(h<240){g=x;b=c;} else if(h<300){r=x;b=c;} else {r=c;b=x;}
  return "#"+[r,g,b].map(function(n){var k=Math.round((n+m)*255);
    return ("0"+k.toString(16)).slice(-2);}).join("");
}
function hexhsv(hx){
  var r=parseInt(hx.substr(1,2),16)/255, g=parseInt(hx.substr(3,2),16)/255, b=parseInt(hx.substr(5,2),16)/255;
  var mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn, h=0;
  if(d){ if(mx===r) h=60*(((g-b)/d)%6); else if(mx===g) h=60*((b-r)/d+2); else h=60*((r-g)/d+4); }
  if(h<0) h+=360;
  return [h, mx?d/mx:0, mx];
}
function slider(rotulo, valor, min, max, extra, aoVivo, aoSoltar){
  var w=el("div","sl"+(extra?" "+extra:""));
  var r=el("div","rot"); var a=el("span"); a.textContent=rotulo;
  var b=el("span"); b.textContent=aoVivo(valor); r.appendChild(a); r.appendChild(b);
  var i=el("input"); i.type="range"; i.min=min; i.max=max; i.value=valor;
  i.oninput=function(){ b.textContent=aoVivo(parseInt(i.value,10)); };
  i.onchange=function(){ aoSoltar(parseInt(i.value,10)); };
  w.appendChild(r); w.appendChild(i); return w;
}
function card(k,d){
  var c=el("div","card"), l=el("div","linha"), box=el("div");
  var nome=el("div","nome");
  nome.textContent=k.replace("luz_do_","Luz do ").replace("luz_da_","Luz da ").replace(/_/g," ");
  var sub=el("div","sub");
  sub.textContent=(d.on? (d.modo==="cor"? "cor" : "branco "+(d.temp>60?"frio":d.temp<40?"quente":"neutro"))+" · "+d.brilho+"%"
                       : "apagada");
  box.appendChild(nome); box.appendChild(sub);
  var tg=el("button","tg"+(d.on?" on":"")); tg.appendChild(el("i"));
  tg.onclick=function(){acao(k, d.on?"off":"on", null);};
  l.appendChild(box); l.appendChild(tg); c.appendChild(l);
  if(!d.on) return c;

  var seg=el("div","seg");
  ["branco","cor"].forEach(function(m){
    var b=el("button", d.modo===m?"on":"");
    b.textContent = m==="branco"?"Branco":"Cor";
    b.onclick=function(){ acao(k,"modo",m); };
    seg.appendChild(b);
  });
  c.appendChild(seg);

  if(d.modo==="cor"){
    var atual = d.rgb || "#ffffff";
    var s=hexhsv(atual);
    c.appendChild(slider("Matiz", Math.round(s[0]), 0, 359,
      "matiz", function(v){return v+"°";},
      function(v){ acao(k,"rgb", hsv(v, Math.max(0.45, s[1]), 1)); }));
    c.appendChild(slider("Saturação", Math.round(s[1]*100), 0, 100,
      "sat", function(v){return v+"%";},
      function(v){ acao(k,"rgb", hsv(s[0], Math.max(0.05, v/100), 1)); }));
    var pr=el("div","presets");
    PRESETS.forEach(function(pp){
      var b=el("button"); b.style.background=pp[0]; b.title=pp[1];
      if(atual.toLowerCase()===pp[0]) b.className="sel";
      b.onclick=function(){ acao(k,"rgb", pp[0]); };
      pr.appendChild(b);
    });
    c.appendChild(pr);
  } else {
    c.appendChild(slider("Tonalidade", (d.temp==null?50:d.temp), 0, 100,
      "tom", function(v){ return v<35?"quente":v>65?"frio":"neutro"; },
      function(v){ acao(k,"temp", v); }));
  }

  c.appendChild(slider("Brilho", d.brilho||0, 1, 100, "",
    function(v){return v+"%";}, function(v){ acao(k,"bright", v); }));
  return c;
}

var MB=[["dormir","dormir"],["acordar","acordar"],["home","⌂"],["back","↩"],["ok","OK"],["up","↑"],["down","↓"],
        ["left","←"],["right","→"],["vol_up","vol+"],["vol_down","vol-"],["netflix","Netflix"],["youtube","YouTube"]];
function mibox(a){fetch('/api/mibox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({acao:a})});}
function cardMibox(){
 var h='<div class="card"><div class="top"><div><div class="nm">Mi Box</div>'+
       '<div class="st">controle remoto</div></div></div><div class="mb">';
 for(var i=0;i<MB.length;i++){h+='<button data-a="'+MB[i][0]+'" onclick="mibox(this.dataset.a)">'+MB[i][1]+'</button>';}
 return h+'</div></div>';
}
function desenhar(){
  var alvo=document.getElementById("cards"); alvo.innerHTML="";
  Object.keys(estado).forEach(function(k){ alvo.appendChild(card(k, estado[k])); });
  alvo.insertAdjacentHTML("beforeend", cardMibox());
}
function cenas(){
  var alvo=document.getElementById("cenas"); alvo.innerHTML="";
  var g=el("div","cenas");
  CENAS.forEach(function(c){
    var b=el("button");
    var s1=el("span"); s1.textContent=c[1];
    var s2=el("small"); s2.textContent=c[2];
    b.appendChild(s1); b.appendChild(s2);
    b.onclick=function(){ fetch("/api/cena",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({nome:c[0]})}).then(function(){ setTimeout(status,700); }); };
    g.appendChild(b);
  });
  alvo.appendChild(g);
}
async function status(){
  try{ var r=await fetch("/api/status"); estado=await r.json(); desenhar(); }catch(e){}
}
async function acao(k,a,v){
  var r=document.getElementById("resp"); r.textContent="";
  try{
    await fetch("/api/acao",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({dispositivo:k,acao:a,valor:v})});
  }catch(e){ r.textContent="erro"; }
  setTimeout(status,600);
}
async function falar(){
  var t=document.getElementById("txt"); if(!t.value) return;
  var r=document.getElementById("resp"); r.textContent="pensando...";
  try{
    var x=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({texto:t.value})});
    var d=await x.json(); r.textContent=d.resposta||"feito";
  }catch(e){ r.textContent="erro ao falar com o servidor"; }
  t.value=""; setTimeout(status,800);
}
document.getElementById("env").onclick=falar;
document.getElementById("txt").addEventListener("keydown",function(e){ if(e.key==="Enter") falar(); });
cenas(); status();