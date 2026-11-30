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

function linha(txt,val){
 var d=el("div","ln"); var a=el("span"); a.textContent=txt;
 var b=el("span"); b.textContent=val||"";
 d.appendChild(a); d.appendChild(b); return d;
}

function toast(msg,tipo){
 var w=document.getElementById("toasts");
 if(!w){w=el("div");w.id="toasts";document.body.appendChild(w)}
 var t=el("div","toast "+(tipo||"ok"));
 var d=el("span","dot"); t.appendChild(d);
 t.appendChild(document.createTextNode(msg));
 w.appendChild(t);
 setTimeout(function(){t.remove()},2400);
}
function checa(k,campo,esperado,tent){
 tent=tent||0;
 fetch("/api/status").then(function(r){return r.json()}).then(function(d){
   if(!d||!d[k]) throw new Error("sem estado");
   estado=d; desenhar();
   var v=d[k][campo], ok=false;
   if(campo==="brilho"||campo==="temp"){ok=Math.abs((+v)-(+esperado))<=6}
   else if(campo==="on"){ok=(!!v)===esperado}
   else if(campo==="rgb"){
     if(typeof v==="string"&&typeof esperado==="string"&&v.length===7&&esperado.length===7){
       ok=true;
       for(var i=1;i<7;i+=2){
         if(Math.abs(parseInt(v.substr(i,2),16)-parseInt(esperado.substr(i,2),16))>18){ok=false;break}
       }
     }
   }
   if(ok){pend[k]=false;desenhar();toast((NOMES[k]||k)+": confirmado","ok");return}
   if(tent<3){setTimeout(function(){checa(k,campo,esperado,tent+1)},500);return}
   pend[k]=false;desenhar();toast((NOMES[k]||k)+": enviado, sem confirmação","erro");
 }).catch(function(){
   if(tent<3){setTimeout(function(){checa(k,campo,esperado,tent+1)},600);return}
   pend[k]=false;desenhar();toast((NOMES[k]||k)+": sem resposta","erro");
 });
}
function executar(k,acao,valor,campo,esperado){
 pend[k]=true; desenhar();
 post("/api/acao",{dispositivo:k,acao:acao,valor:valor}).then(function(r){
   if(r&&r.erro){pend[k]=false;desenhar();toast((NOMES[k]||k)+": falhou","erro");return}
   checa(k,campo,esperado);
 });
}

function card(k,d){
 var c=el("div","tile"+(d.on?" on":"")+(aberto===k?" exp":"")+(pend[k]?" pend":""));
 var sw=el("button","sw"+(d.on?" on":""));
 sw.onclick=function(e){e.stopPropagation();d.on=!d.on;d.rgb=d.on?d.rgb:null;executar(k,d.on?"on":"off",null,"on",d.on)};
 c.appendChild(sw);
 var big=el("div","big"); big.textContent=d.on?"💡":"○";
 if(d.on&&d.rgb&&d.rgb.length===7){c.style.background="color-mix(in srgb, "+d.rgb+" 22%, #1c1d21)"}
 var nm=el("div","tnm"); nm.textContent=NOMES[k]||k;
 var st=el("div","tst"); st.innerHTML=txtEstado(k,d);
 c.appendChild(big); c.appendChild(nm); c.appendChild(st);
 var esp=el("div","espaco"); c.appendChild(esp);
 if(d.on){
   var b=el("div","barra"); var i=el("i"); i.style.width=(d.brilho||0)+"%";
   if(d.rgb&&d.rgb.length===7){i.style.background=d.rgb}
   b.appendChild(i); c.appendChild(b);
 }
 c.onclick=function(e){
   if(e.target.closest(".corpo")) return;
   aberto=(aberto===k?null:k); desenhar();
 };
 if(aberto===k){
   var corpo=el("div","corpo");
   corpo.appendChild(linha("Brilho",(d.brilho||80)+"%"));
   var br=document.createElement("input"); br.type="range"; br.min=1; br.max=100; br.value=d.brilho||80; br.id="br-"+k;
   var corLuz=(d.rgb&&d.rgb.length===7)?d.rgb:"#f0b429";
   function pinta(){br.style.background="linear-gradient(90deg,"+corLuz+" 0%,"+corLuz+" "+br.value+"%,#2a2d38 "+br.value+"%,#2a2d38 100%)"}
   pinta();
   br.oninput=function(){corpo.querySelector(".ln span:last-child").textContent=br.value+"%";pinta()};
   br.onchange=function(){d.brilho=+br.value;d.on=true;executar(k,"bright",+br.value,"brilho",+br.value)};
   corpo.appendChild(br);
   corpo.appendChild(linha("Tonalidade",d.temp<30?"quente":(d.temp>70?"frio":"neutro")));
   var t1=document.createElement("input"); t1.type="range"; t1.min=0; t1.max=100; t1.value=(d.temp===undefined?50:d.temp); t1.id="t-"+k;
   t1.oninput=function(){corpo.querySelectorAll(".ln span:last-child")[1].textContent=(t1.value<30?"quente":(t1.value>70?"frio":"neutro"))};
   t1.onchange=function(){d.temp=+t1.value;d.on=true;executar(k,"temp",+t1.value,"temp",+t1.value)};
   corpo.appendChild(t1);
   corpo.appendChild(linha("Cor",""));
   var cores=el("div","cores");
   CORES.forEach(function(hex){
     var b2=el("button", d.rgb===hex.toLowerCase()?"sel":"");
     b2.style.background=hex;
     b2.onclick=function(e){e.stopPropagation();d.rgb=hex.toLowerCase();d.on=true;aberto=k;desenhar();executar(k,"rgb",hex,"rgb",hex)};
     cores.appendChild(b2);
   });
   corpo.appendChild(cores);
   c.appendChild(corpo);
 }
 return c;
}

function cardMb(){
 var c=el("div","tile exp"+(mbPend?" pend":""));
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
 var cab=el("div","sec"); cab.textContent="luzes"; var pl=el("span","pill"); pl.textContent=Object.keys(estado).filter(function(x){return estado[x].on}).length+" de "+Object.keys(estado).length; cab.appendChild(pl); alvo.appendChild(cab); var tig=el("div","tiles");
 Object.keys(estado).forEach(function(k){tig.appendChild(card(k,estado[k]))});
 alvo.appendChild(tig);
 alvo.appendChild(cardMb());
 var cs=document.getElementById("cenas"); cs.innerHTML="";
 CENAS.forEach(function(cn){
   var b=el("button");
   var s1=el("span"); s1.textContent=cn[1];
   b.appendChild(s1);
   if(cn[2]){var s2=el("small"); s2.textContent=cn[2]; b.appendChild(s2)}
   b.onclick=function(){
     Object.keys(estado).forEach(function(k){pend[k]=true}); desenhar();
     post("/api/cena",{nome:cn[0]}).then(function(){status()});
   };
   cs.appendChild(b);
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
