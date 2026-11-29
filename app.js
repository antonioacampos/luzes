var estado={}, aberto=null, mbAberto=false, mbLigada=true;
var NOMES={luz_do_espelho:"Luz do espelho",luz_da_mesa:"Luz da mesa",luz_do_teto:"Luz do teto"};
var CORES=["#ffffff","#ffd9a0","#ff6b6b","#ffb066","#ffe066","#7bd88f","#6bb6ff","#c39bff"];
var CENAS=[["jantar","Jantar","luz baixa e quente"],["cinema","Cinema","só o teto"],
 ["leitura","Leitura","forte e fria"],["tudo","Tudo ligado",""],["frio","Tom frio",""],
 ["quente","Tom quente",""],["off","Apagar tudo",""]];

function el(t,c){var e=document.createElement(t); if(c) e.className=c; return e;}
function post(rota,corpo){return fetch(rota,{method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify(corpo)}).then(function(r){return r.json()});}

function linha(txt,id){var d=el("div","ln");var a=el("span");a.textContent=txt;
 var b=el("span");b.id=id;b.textContent="";d.appendChild(a);d.appendChild(b);return d;}

function card(k,d){
 var c=el("div","card");
 var top=el("div","top");
 var ic=el("div","ic"); ic.textContent="◐";
 var txt=el("div");
 var nm=el("div","nm"); nm.textContent=NOMES[k]||k;
 var st=el("div","st"); st.textContent=d.on?(d.modo==="cor"?"ligada · cor":"ligada · branco"):"apagada";
 txt.appendChild(nm); txt.appendChild(st);
 var sw=el("button","sw"+(d.on?" on":""));
 sw.onclick=function(e){e.stopPropagation();post("/api/acao",{dispositivo:k,acao:d.on?"off":"on"}).then(status);};
 top.appendChild(ic); top.appendChild(txt); top.appendChild(sw);
 top.onclick=function(){aberto=(aberto===k?null:k);desenhar();};
 c.appendChild(top);

 var corpo=el("div","corpo"+(aberto===k?" ab":""));
 if(aberto===k){
   corpo.appendChild(linha("Brilho","v-br"));
   var br=document.createElement("input"); br.type="range"; br.min=1; br.max=100;
   br.value=d.brilho||80; br.id="s-br";
   br.oninput=function(){document.getElementById("v-br").textContent=br.value+"%"};
   br.onchange=function(){post("/api/acao",{dispositivo:k,acao:"bright",valor:+br.value}).then(status)};
   document.getElementById("v-br").textContent=(d.brilho||80)+"%";
   corpo.appendChild(br);

   corpo.appendChild(linha("Tonalidade","v-t1"));
   var t1=document.createElement("input"); t1.type="range"; t1.min=0; t1.max=100;
   t1.value=(d.temp===undefined?50:d.temp); t1.id="t1";
   t1.oninput=function(){document.getElementById("v-t1").textContent=t1.value<30?"quente":(t1.value>70?"frio":"neutro")};
   t1.onchange=function(){post("/api/acao",{dispositivo:k,acao:"temp",valor:+t1.value}).then(status)};
   corpo.appendChild(t1);
   document.getElementById("v-t1")||0;

   corpo.appendChild(linha("Cor","v-c"));
   var g=el("div","cores");
   CORES.forEach(function(hex){
     var b=el("button"+(d.rgb===hex.toLowerCase()?" sel":""));
     b.style.background=hex;
     b.onclick=function(){post("/api/acao",{dispositivo:k,acao:"rgb",valor:hex}).then(status)};
     g.appendChild(b);
   });
   corpo.appendChild(g);
 }
 c.appendChild(corpo);
 return c;
}

function cardMb(){
 var c=el("div","card");
 var top=el("div","top");
 var ic=el("div","ic"); ic.textContent="▭";
 var txt=el("div");
 var nm=el("div","nm"); nm.textContent="Mi Box";
 var st=el("div","st"); st.textContent=mbLigada?"ligada":"em espera";
 txt.appendChild(nm); txt.appendChild(st);
 var pw=el("button","pw");
 pw.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v9"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>';
 pw.onclick=function(e){e.stopPropagation();
   post("/api/mibox",{acao:mbLigada?"dormir":"acordar"}).then(function(){mbLigada=!mbLigada;desenhar()});};
 var ch=el("button","chev"); ch.textContent=mbAberto?"×":"⋯";
 ch.onclick=function(e){e.stopPropagation();mbAberto=!mbAberto;desenhar()};
 top.appendChild(ic); top.appendChild(txt); top.appendChild(pw); top.appendChild(ch);
 c.appendChild(top);
 var g=el("div","mb"+(mbAberto?" ab":""));
 [["home","⌂"],["back","↩"],["ok","OK"],["up","↑"],["down","↓"],["left","←"],["right","→"],
  ["vol_up","vol+"],["vol_down","vol-"],["netflix","Netflix"],["youtube","YouTube"]].forEach(function(x){
   var b=el("button"); b.textContent=x[1];
   b.onclick=function(){post("/api/mibox",{acao:x[0]})};
   g.appendChild(b);
 });
 c.appendChild(g);
 return c;
}

function desenhar(){
 var alvo=document.getElementById("cards"); alvo.innerHTML="";
 Object.keys(estado).forEach(function(k){alvo.appendChild(card(k,estado[k]))});
 alvo.appendChild(cardMb());
 var cs=document.getElementById("cenas"); cs.innerHTML="";
 CENAS.forEach(function(c){
   var b=el("button"); b.textContent=c[1];
   if(c[2]){var s=el("small"); s.textContent=c[2]; b.appendChild(s);}
   b.onclick=function(){post("/api/cena",{nome:c[0]}).then(status)};
   cs.appendChild(b);
 });
 var v=document.getElementById("v-t1"); if(v&&v.textContent==="") v.textContent="neutro";
}

function status(){fetch("/api/status").then(function(r){return r.json()}).then(function(d){estado=d;desenhar()})}
function enviar(){
 var i=document.getElementById("txt"); var t=i.value.trim(); if(!t)return;
 i.value=""; document.getElementById("resp").textContent="pensando...";
 post("/api/chat",{texto:t}).then(function(r){
   document.getElementById("resp").textContent=(r.cena?"cena: "+r.cena:"")+(r.acoes?JSON.stringify(r.acoes):"")+(r.erro?"erro":"");
   status();
 });
}
document.getElementById("env").onclick=enviar;
document.getElementById("txt").addEventListener("keydown",function(e){if(e.key==="Enter")enviar()});
status(); setInterval(status,12000);
