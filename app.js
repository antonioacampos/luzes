var estado={}, pend={}, aberto=null, mbAberto=false, mbLigada=true, mbPend=false;
var NOMES={luz_do_espelho:"Luz do espelho",luz_da_mesa:"Luz da mesa",luz_do_teto:"Luz do teto"};
var CORES=["#ffffff","#ffd9a0","#ff6b6b","#ffb066","#ffe066","#7bd88f","#6bb6ff","#c39bff"];
var CENAS=[["jantar","Jantar","luz baixa e quente"],["cinema","Cinema","só o teto"],
 ["leitura","Leitura","forte e fria"],["tudo","Tudo ligado",""],["frio","Tom frio",""],
 ["quente","Tom quente",""],["off","Apagar tudo",""]];

function el(t,c){var e=document.createElement(t); if(c) e.className=c; return e;}
function post(r,c){return fetch(r,{method:"POST",headers:{"Content-Type":"application/json"},
 body:JSON.stringify(c)}).then(function(x){return x.json()}).catch(function(){return {erro:1}});}

function txtEstado(k,d){
  if(pend[k]) return '<span class="spin"></span>aplicando';
  if(!d.on) return "apagada";
  return '<span class="dot"></span>'+(d.modo==="cor"?"ligada · cor":"ligada · branco");
}

function card(k,d){
 var c=el("div","card"+(pend[k]?" pend":""));
 var top=el("div","top");
 var ic=el("div","ic"); ic.textContent="◐";
 var t=el("div");
 var nm=el("div","nm"); nm.textContent=NOMES[k]||k;
 var st=el("div","st"); st.innerHTML=txtEstado(k,d);
 t.appendChild(nm); t.appendChild(st);
 var sw=el("button","sw"+(d.on?" on":""));
 sw.onclick=function(e){
   e.stopPropagation();
   d.on=!d.on; pend[k]=true; desenhar();
   executar(k,d.on?"on":"off",null,"on",d.on);
 };
 top.appendChild(ic); top.appendChild(t); top.appendChild(sw);
 top.onclick=function(){aberto=(aberto===k?null:k);desenhar();};
 c.appendChild(top);

 if(aberto===k||d.on){
   var corpo=el("div","corpo ab");
   corpo.appendChild(linha("Brilho",(d.brilho||80)+"%"));
   var br=document.createElement("input"); br.type="range"; br.min=1; br.max=100;
   br.value=d.brilho||80;
   var corLuz=(d.rgb&&d.rgb.length===7)?d.rgb:"#f0b429";
   function pinta(){br.style.background="linear-gradient(90deg,"+corLuz+" 0%,"+corLuz+" "+br.value+"%,#2a2d38 "+br.value+"%,#2a2d38 100%)"}
   pinta();
   br.oninput=function(){corpo.querySelector(".ln span:last-child").textContent=br.value+"%";pinta()};
   br.onchange=function(){d.brilho=+br.value;d.on=true;executar(k,"bright",+br.value,"brilho",+br.value)};
   corpo.appendChild(br);

   corpo.appendChild(linha("Tonalidade",d.temp<30?"quente":(d.temp>70?"frio":"neutro")));
   var t1=document.createElement("input"); t1.type="range"; t1.min=0; t1.max=100;
   t1.value=(d.temp===undefined?50:d.temp); t1.id="t-"+k;
   t1.oninput=function(){corpo.querySelectorAll(".ln span:last-child")[1].textContent=t1.value<30?"quente":(t1.value>70?"frio":"neutro")};
   t1.onchange=function(){d.temp=+t1.value;d.on=true;executar(k,"temp",+t1.value,"temp",+t1.value)};
   corpo.appendChild(t1);

   corpo.appendChild(linha("Cor",""));
   var g=el("div","cores");
   CORES.forEach(function(hex){
     var b=el("button", d.rgb===hex.toLowerCase()?"sel":"");
     b.style.background=hex;
     b.onclick=function(){d.rgb=hex.toLowerCase();d.on=true;aberto=k;desenhar();executar(k,"rgb",hex,"rgb",hex.toLowerCase())};
     g.appendChild(b);
   });
   corpo.appendChild(g);
   c.appendChild(corpo);
 }
 return c;
}

function linha(txt,val){
 var d=el("div","ln"), a=el("span"), b=el("span");
 a.textContent=txt; b.textContent=val||"";
 d.appendChild(a); d.appendChild(b); return d;
}

function cardMb(){
 var c=el("div","card"+(mbPend?" pend":""));
 var top=el("div","top");
 var ic=el("div","ic"); ic.textContent="▭";
 var t=el("div");
 var nm=el("div","nm"); nm.textContent="Mi Box";
 var st=el("div","st");
 st.innerHTML=mbPend?'<span class="spin"></span>'+(mbLigada?"desligando":"ligando"):
   (mbLigada?'<span class="dot"></span>ligada':"em espera");
 t.appendChild(nm); t.appendChild(st);
 var pw=el("button","pw");
 pw.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v9"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/></svg>';
 pw.onclick=function(e){
   e.stopPropagation();
   var acao=mbLigada?"dormir":"acordar";
   mbLigada=!mbLigada; mbPend=true; desenhar();
   post("/api/mibox",{acao:acao}).then(function(r){
     mbPend=false;
     if(r&&r.erro){mbLigada=!mbLigada}
     desenhar();
   });
 };
 var ch=el("button","chev"); ch.textContent=mbAberto?"×":"⋯";
 ch.onclick=function(e){e.stopPropagation();mbAberto=!mbAberto;desenhar()};
 top.appendChild(ic); top.appendChild(t); top.appendChild(pw); top.appendChild(ch);
 c.appendChild(top);
 var g=el("div","mb"+(mbAberto?" ab":""));
 [["home","⌂"],["back","↩"],["ok","OK"],["up","↑"],["down","↓"],["left","←"],["right","→"],
  ["vol_up","vol+"],["vol_down","vol-"],["netflix","Netflix"],["youtube","YouTube"]].forEach(function(x){
   var b=el("button"); b.textContent=x[1];
   b.onclick=function(){b.style.opacity=".5";post("/api/mibox",{acao:x[0]}).then(function(r){b.style.opacity="1";toast("Mi Box: "+(r&&r.ok?"enviado":"falhou"),(r&&r.ok?"ok":"erro"))})};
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
 CENAS.forEach(function(cn){
   var b=el("button");
   var s1=el("span"); s1.textContent=cn[1];
   b.appendChild(s1);
   if(cn[2]){var s2=el("small"); s2.textContent=cn[2]; b.appendChild(s2)}
   b.onclick=function(){
     b.style.borderColor="#2f6b4a";
     Object.keys(estado).forEach(function(k){pend[k]=true}); desenhar();
     post("/api/cena",{nome:cn[0]}).then(status);
   };
   cs.appendChild(b);
 });
}


function toast(msg,tipo){
  var w=document.getElementById("toasts");
  if(!w){w=document.createElement("div");w.id="toasts";document.body.appendChild(w);}
  var t=document.createElement("div"); t.className="toast "+(tipo||"ok");
  t.innerHTML='<span class="dot"></span>'+msg; w.appendChild(t);
  setTimeout(function(){t.classList.add("fade");setTimeout(function(){t.remove()},400)},2400);
}
function checa(k,campo,esperado,tent){
  tent=tent||0;
  fetch("/api/status").then(function(r){return r.json()}).then(function(d){
    if(!d||!d[k]){if(tent<3)setTimeout(function(){checa(k,campo,esperado,tent+1)},450);return;}
    estado=d; desenhar();
    var v=d[k][campo], ok;
    if(campo==="brilho"||campo==="temp") ok=Math.abs((v||0)-esperado)<=6;
    else if(campo==="on") ok=(v===esperado);
    else if(campo==="rgb"){
      function ch(h){var x=(h||"#000000").replace("#","");return [parseInt(x.slice(0,2),16)||0,parseInt(x.slice(2,4),16)||0,parseInt(x.slice(4,6),16)||0];}
      var a=ch(v), e=ch(esperado);
      ok=Math.abs(a[0]-e[0])<=18 && Math.abs(a[1]-e[1])<=18 && Math.abs(a[2]-e[2])<=18;
    }
    else ok=(String(v||"").toLowerCase()===String(esperado).toLowerCase());
    if(ok){pend[k]=false;desenhar();toast(NOMES[k]+": confirmado","ok");}
    else if(tent<3) setTimeout(function(){checa(k,campo,esperado,tent+1)},450);
    else {pend[k]=false;desenhar();toast(NOMES[k]+": enviado, o aparelho nao confirmou","erro");}
  }).catch(function(){ if(tent<3) setTimeout(function(){checa(k,campo,esperado,tent+1)},450); });
}
function executar(k,acao,valor,campo,esperado){
  pend[k]=true; desenhar();
  post("/api/acao",{dispositivo:k,acao:acao,valor:valor}).then(function(r){
    if(r&&r.ok===false){pend[k]=false;desenhar();toast((r.erro||"falhou"),"erro");return;}
    if(campo) checa(k,campo,esperado); else {pend[k]=false;desenhar();}
  });
}

function status(){
 fetch("/api/status").then(function(r){return r.json()}).then(function(d){
   if(d&&Object.keys(d).length){estado=d;pend={};desenhar()}
 }).catch(function(){});
}

function enviar(){
 var i=document.getElementById("txt"), t=i.value.trim(); if(!t) return;
 i.value="";
 var r=document.getElementById("resp");
 r.innerHTML='<span class="spin"></span>pensando';
 post("/api/chat",{texto:t}).then(function(res){
   var tag=res.modelo?'<span style="color:#5f6d80">'+(res.modelo==="copilot"?"copilot":(res.modelo==="ollama"?"ollama":"regras"))+'</span> · ':"";
   r.innerHTML=tag+(res.resposta||"nada");
   status();
 });
}
document.getElementById("env").onclick=enviar;
document.getElementById("txt").addEventListener("keydown",function(e){if(e.key==="Enter")enviar()});
status(); setInterval(status,15000);
