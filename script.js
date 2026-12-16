// @ts-nocheck
function mountGarcom(root){
'use strict';
var alive=true, unsubAuth=null, listeners=[], hist=[], usageCache=null;
function on(el,ev,fn,opt){el.addEventListener(ev,fn,opt);listeners.push([el,ev,fn,opt]);}
var host=root&&root.nodeType===1?root:(document.querySelector('.garcom-root')||document.body);
if(!host.querySelector('#view')){
  host.innerHTML=
    '<main id="view"></main>'+
    '<nav class="nav" aria-label="Seções"><div class="nav-in" id="nav"></div></nav>'+
    '<div class="detail" id="detail" hidden><div class="d-head" id="dHead"></div><div class="d-body" id="dBody"></div><div class="d-bar" id="dBar"></div></div>'+
    '<div class="sheet" id="sheet" hidden></div>'+
    '<div id="toast" role="status" aria-live="polite"></div>'+
    '';
}

/* ---------- utilidades ---------- */
var KEY='salao-garcom-v1', TAXA=3, TAXAFIXA=0, NMESAS=20, BORDA=800;
var SYNCKEY=KEY+'-sync', syncMeta=null, localRev=0, syncArmed=false;
var $=function(s){return document.querySelector(s)};
var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var fmt=function(c){return (c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})};
var cents=function(n){return Math.round(n*100)};
var short=function(c){return String(c/100).replace('.',',')};
var moneyStr=function(c){return (c/100).toFixed(2).replace('.',',')};
var TIPOS=[['local','Local'],['retirada','Retirada'],['delivery','Delivery']];
function tipoLab(t){var r=TIPOS.filter(function(x){return x[0]===t})[0];return r?r[1]:'Local'}
var inputMoney=function(c){return (c/100).toFixed(2).replace('.',',')};
var norm=function(s){return String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase()};
function parseMoney(s){
  /* Aceita "12,50", "1.234,56", "1.234" (milhar), "12.5" e "R$ 10". Qualquer outra coisa (sinal de menos, letras) vale 0,
     e as telas já avisam "Informe um valor maior que zero". */
  s=String(s||'').trim().replace(/^R\$\s*/i,'').replace(/\s/g,'');
  if(!s||/[^\d.,]/.test(s)) return 0;
  if(s.indexOf(',')>=0) s=s.replace(/\./g,'').replace(',','.');
  else if(/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s=s.replace(/\./g,'');
  var n=parseFloat(s);
  return isNaN(n)?0:Math.round(n*100);
}
var mins=function(t){return Math.floor((Date.now()-t)/60000)};
function dur(t){
  if(!t) return '';
  var m=Math.max(0,mins(t));
  if(m<60) return m+' min';
  return Math.floor(m/60)+' h'+(m%60?' '+String(m%60).padStart(2,'0')+' min':'');
}
/* nos avisos basta a ordem de grandeza: minutos até 1 h, depois só horas */
function durCurta(t){
  if(!t) return '';
  var m=Math.max(0,mins(t));
  return m<60? m+' min' : Math.floor(m/60)+' h';
}
var hhmm=function(t){return new Date(t).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})};
var svg=function(p){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>'};
/* Ícones: Lucide oficial (lucide-static 0.469.0, ISC), traço 2 na grade 24.
   Categorias sem desenho Lucide usam o equivalente aprovado (ex.: fries=popcorn). */
var IC={
  plus:svg('<path d="M5 12h14" /> <path d="M12 5v14" />'),
  truck:svg('<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" /> <path d="M15 18H9" /> <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" /> <circle cx="17" cy="18" r="2" /> <circle cx="7" cy="18" r="2" />'),
  bag:svg('<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /> <path d="M3 6h18" /> <path d="M16 10a4 4 0 0 1-8 0" />'),
  minus:svg('<path d="M5 12h14" />'),
  clock:svg('<circle cx="12" cy="12" r="10" /> <polyline points="12 6 12 12 16 14" />'),
  grid:svg('<rect width="7" height="7" x="3" y="3" rx="1" /> <rect width="7" height="7" x="14" y="3" rx="1" /> <rect width="7" height="7" x="14" y="14" rx="1" /> <rect width="7" height="7" x="3" y="14" rx="1" />'),
  receipt:svg('<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" /> <path d="M14 8H8" /> <path d="M16 12H8" /> <path d="M13 16H8" />'),
  check:svg('<circle cx="12" cy="12" r="10" /> <path d="m9 12 2 2 4-4" />'),
  back:svg('<path d="m15 18-6-6 6-6" />'),
  x:svg('<path d="M18 6 6 18" /> <path d="m6 6 12 12" />'),
  trash:svg('<path d="M3 6h18" /> <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /> <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /> <line x1="10" x2="10" y1="11" y2="17" /> <line x1="14" x2="14" y1="11" y2="17" />'),
  calc:svg('<rect width="16" height="20" x="4" y="2" rx="2" /> <line x1="8" x2="16" y1="6" y2="6" /> <line x1="16" x2="16" y1="14" y2="18" /> <path d="M16 10h.01" /> <path d="M12 10h.01" /> <path d="M8 10h.01" /> <path d="M12 14h.01" /> <path d="M8 14h.01" /> <path d="M12 18h.01" /> <path d="M8 18h.01" />'),
  card:svg('<rect width="20" height="14" x="2" y="5" rx="2" /> <line x1="2" x2="22" y1="10" y2="10" />'),
  backup:svg('<ellipse cx="12" cy="5" rx="9" ry="3" /> <path d="M3 12a9 3 0 0 0 5 2.69" /> <path d="M21 9.3V5" /> <path d="M3 5v14a9 3 0 0 0 6.47 2.88" /> <path d="M12 12v4h4" /> <path d="M13 20a5 5 0 0 0 9-3 4.5 4.5 0 0 0-4.5-4.5c-1.33 0-2.54.54-3.41 1.41L12 16" />'),
  pdf:svg('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /> <path d="M14 2v4a2 2 0 0 0 2 2h4" /> <path d="M10 9H8" /> <path d="M16 13H8" /> <path d="M16 17H8" />'),
  sliders:svg('<line x1="21" x2="14" y1="4" y2="4" /> <line x1="10" x2="3" y1="4" y2="4" /> <line x1="21" x2="12" y1="12" y2="12" /> <line x1="8" x2="3" y1="12" y2="12" /> <line x1="21" x2="16" y1="20" y2="20" /> <line x1="12" x2="3" y1="20" y2="20" /> <line x1="14" x2="14" y1="2" y2="6" /> <line x1="8" x2="8" y1="10" y2="14" /> <line x1="16" x2="16" y1="18" y2="22" />'),
  pen:svg('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /> <path d="m15 5 4 4" />'),
  lupa:svg('<circle cx="11" cy="11" r="8" /> <path d="m21 21-4.3-4.3" />'),
  bell:svg('<path d="M10.268 21a2 2 0 0 0 3.464 0" /> <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />'),
  swap:svg('<path d="M8 3 4 7l4 4" /> <path d="M4 7h16" /> <path d="m16 21 4-4-4-4" /> <path d="M20 17H4" />'),
  ban:svg('<circle cx="12" cy="12" r="10" /> <path d="m4.9 4.9 14.2 14.2" />')
};

/* ---------- cardápio ---------- */
/* Cardápio da Pizzaria El Shaddai conferido nas 9 páginas enviadas em 2026-12-13
   (pizza salgada/doce, X-simples/especial, adicionais, pastel, combos, batata,
   sucos e cremes). Bebidas (refri/água) e Espetinhos não estavam nas páginas:
   seguem como estavam. Ao trocar o cardápio de novo, suba CARDAPIO_VER — é ele
   que faz o aparelho já em uso receber os preços novos (atualizaCardapio). */
var CARDAPIO_VER=1;
var SAL=[['Muçarela',45,55,65],['Calabresa',45,55,65],['Portuguesa',50,60,70],['Vegetariana',45,55,65],['Frango',45,55,65],['Presunto',45,55,65],['Atum',45,55,65],['Americana',45,55,65],['4 Queijo',50,60,70],['Bacon',50,60,70],['Carne Seca',50,60,70],['El Shaddai',50,60,70],['Frango Catupiry',50,60,70],['Salame',50,60,70],['Siciliana',50,60,70],['Nordestina',50,60,70]];
var DOC=[['Banana e Canela',45,55,65],['Romeu e Julieta',45,55,65],['Coco e Leite Ninho',45,55,65],['M&M e Chocolate',45,55,65],['Abacaxi e Chocolate',50,60,70],['Morango e Brigadeiro',50,60,70],['Chocolate Meio Amargo',50,60,70],['Morango e Banana',50,60,70],['Doce de Leite e Uvas Verdes',50,60,70]];
var SAB0=[];
SAL.forEach(function(a){SAB0.push({nome:a[0],tipo:'Salgadas',preco:{P:cents(a[1]),M:cents(a[2]),G:cents(a[3])}})});
DOC.forEach(function(a){SAB0.push({nome:a[0],tipo:'Doces',preco:{P:cents(a[1]),M:cents(a[2]),G:cents(a[3])}})});
SAB0.forEach(function(s,i){s.id=i});
var TAMS={P:'4 fatias',M:'6 fatias',G:'8 fatias'};
var BORDAS=['Cheddar','Catupiry','Chocolate','Ninho'];

function f(nome,preco,det){return {nome:nome,preco:cents(preco),det:det||''}}
function fs(nome,preco){var e=f(nome,preco,'');e.sabor=true;return e}
function v(nome,vars){return {nome:nome,det:'',vars:vars.map(function(x){return {rot:x[0],preco:cents(x[1])}})}}
var CATS0=[
  {id:'pizza',nome:'Pizzas',itens:[]},
  {id:'xs',nome:'X-Simples',itens:[f('Misto simples',10),f('X-Simples',14),f('X-Salada simples',16),f('X-Frango simples',18),f('X-Nuggts',22),f('X-Bacon simples',25),f('X-Tudo Simples',29.9)]},
  {id:'xe',nome:'X-Especial',itens:[f('X Smash Burguer',26),f('X-Picles Burguer',28),f('X-Calabresa Especial',30),f('X-Carne Seca Especial',37),f('X-Tudo Mega Turbo',42),f('X-Tudo El Shaddai',45)]},
  {id:'ad',nome:'Adicionais',itens:[f('Ovo',2),f('Molho verde 50 g',3),f('Molho picante 50 g',2),f('Baconese 50 g',2),f('Carne artesanal 90 g',5)]},
  {id:'bat',nome:'Batata',itens:[
    v('Batata Simples',[['300 g',20],['500 g',30],['700 g',40]]),
    v('Batata Especial',[['300 g',31],['500 g',42],['700 g',52]]),
    v('Torre Adonai',[['P · 500 g',52],['M · 700 g',62],['G · 1000 g',76]]),
    v('Torre Nissi',[['P · 500 g',52],['M · 700 g',62],['G · 1000 g',76]]),
    v('Torre Elohim',[['P · 500 g',68],['M · 700 g',78]]),
    v('Torre Shalom',[['P · 500 g',52],['M · 700 g',62],['G · 1000 g',76]]),
    v('Torre Jireh',[['P · 500 g',68],['M · 700 g',78]]),
    v('Torre Rafah',[['P · 500 g',68],['M · 700 g',78]])]},
  {id:'pas',nome:'Pastel',itens:[f('Pastel de Presunto',21.9),f('Pastel de Frango Desfiado',23.9),f('Pastel de Carne Moída',25.9),f('Pastel de Bacon',28),f('Pastel de Carne Seca',30),f('Pastel Da Casa',32),f('Pastel doce Chocolate e Morango',18),f('Pastel doce Romeu e Julieta',18),f('Pastel doce Coco e Ninho',18)]},
  {id:'cmb',nome:'Combos',itens:[f('Pizza Broto',40,'Informe o sabor em Obs.'),f('Combo 1',39.99,'1 hambúrguer artesanal simples + batata frita 300 g + bacon + linguiça + cheddar'),f('Combo 2',49.99,'2 hambúrgueres artesanais simples + batata frita 300 g + bacon + linguiça + cheddar'),f('Combo 3',59.99,'3 hambúrgueres artesanais simples + batata frita 300 g + bacon + linguiça + cheddar'),f('2 pizzas de 4 fatias + refri 1 L',59.99)]},
  {id:'suc',nome:'Sucos',itens:[
    v('Suco de Cajá',[['300 ml',8],['1 L',24]]),v('Suco de Cajú',[['300 ml',8],['1 L',24]]),v('Suco de Goiaba',[['300 ml',8],['1 L',24]]),v('Suco de Limão',[['300 ml',8],['1 L',24]]),v('Suco de Acerola',[['300 ml',8],['1 L',24]]),
    v('Suco de Laranja',[['300 ml',9],['1 L',25]]),v('Suco de Graviola',[['300 ml',9],['1 L',25]]),v('Suco de Abacaxi',[['300 ml',9],['1 L',25]]),v('Suco de Maracujá',[['300 ml',9],['1 L',25]])]},
  {id:'cre',nome:'Cremes',itens:[f('Creme de Manga 500 ml',16),f('Creme de Abacaxi 500 ml',17),f('Creme de Goiaba 500 ml',17),f('Creme de Cupuaçu 500 ml',18),f('Creme de Graviola 500 ml',18),f('Creme de Maracujá 500 ml',19),f('Creme de Açaí 500 ml',19.9),f('Creme de Morango 500 ml',19.9)]},
  {id:'ref',nome:'Bebidas',itens:[fs('Refri lata',5),f('Refri retornável',10,'Coca-Cola'),fs('Refri 1 L',12),fs('Refri 2 L',15),f('Água',4)]},
  {id:'esp',nome:'Espetinhos',itens:[f('Espetinho simples',10,'Só a carne'),f('Espetinho com acompanhamento',15,'Carne, farofa, macaxeira, vinagrete'),f('Espetinho completo',22,'Carne, farofa, macaxeira, vinagrete, arroz')]}
];
var CATS=[], FLAT=[], SABORES=[];
function seedCats(){
  var n=0;
  var out=CATS0.map(function(c){return {id:c.id,nome:c.nome,itens:c.itens.map(function(it){
    var o={id:'p'+(n++),nome:it.nome,det:it.det||''};
    if(it.vars) o.vars=it.vars.map(function(x){return {rot:x.rot,preco:x.preco}}); else o.preco=it.preco;
    if(it.sabor) o.sabor=true;
    return o})}});
  var pz=out.filter(function(c){return c.id==='pizza'})[0];
  SAB0.forEach(function(sb){pz.itens.push({id:'p'+(n++),nome:sb.nome,det:'',tipo:sb.tipo,pz:{P:sb.preco.P,M:sb.preco.M,G:sb.preco.G}})});
  return out;
}
function catsOk(a){
  return Array.isArray(a)&&a.length>0&&a.every(function(c){
    return c&&typeof c.id==='string'&&typeof c.nome==='string'&&Array.isArray(c.itens)&&c.itens.every(function(it){
      return it&&typeof it.id==='string'&&typeof it.nome==='string'&&(typeof it.preco==='number'||(Array.isArray(it.vars)&&it.vars.length>0)||(it.pz&&typeof it.pz.P==='number'&&typeof it.pz.M==='number'&&typeof it.pz.G==='number'))
    })
  })&&a.some(function(c){return c.id==='pizza'});
}
function rebuildCatalog(){
  CATS=S.cfg.cats; FLAT=[]; SABORES=[];
  CATS.forEach(function(c){c.itens.forEach(function(it){
    if(it.pz){SABORES.push({id:SABORES.length,pid:it.id,nome:it.nome,tipo:it.tipo==='Doces'?'Doces':'Salgadas',preco:it.pz})}
    else{var e=Object.assign({},it);e.cat=c.id;e.i=FLAT.length;FLAT.push(e)}
  })});
}
/* Cardápio novo no aparelho que já tem catálogo salvo: uma vez por CARDAPIO_VER,
   os produtos do cardápio (casados por categoria + nome, sem acento/caixa) recebem
   preço/variações do seed e os que faltam entram com id novo — ids, atalhos,
   produtos próprios e categorias próprias ficam como estão. Só o det do cardápio
   sobrescreve; det próprio em produto sem det no cardápio é preservado. Bebidas e
   Espetinhos não estavam nas páginas novas: se a categoria foi apagada, não volta
   sozinha (existindo, os preços dela também são conferidos pelo seed). Depois da
   migração, editar preço em Ajustes > Produtos volta a valer — ela não roda de novo. */
function atualizaCardapio(cfg){
  if(!cfg||!Array.isArray(cfg.cats)||cfg.cardapioVer>=CARDAPIO_VER) return;
  var usados={};
  cfg.cats.forEach(function(c){c.itens.forEach(function(it){usados[it.id]=1})});
  function novoId(){var n=0;while(usados['p'+n])n++;usados['p'+n]=1;return 'p'+n}
  seedCats().forEach(function(sc){
    var cat=cfg.cats.filter(function(c){return c.id===sc.id})[0];
    if(!cat){
      if(sc.id==='ref'||sc.id==='esp') return;
      cat={id:sc.id,nome:sc.nome,itens:[]};cfg.cats.push(cat);
    }
    sc.itens.forEach(function(si){
      var it=cat.itens.filter(function(x){return norm(x.nome)===norm(si.nome)})[0];
      if(!it){
        it={id:novoId(),nome:si.nome,det:si.det||''};
        if(si.sabor) it.sabor=true;
        cat.itens.push(it);
      }
      var esgAntigo=it.esg||null, esgVarsAntigo=it.esgVars||null;
      function esgMaisAntigo(mapa){
        var ks=mapa?Object.keys(mapa):[], melhor=null;
        ks.forEach(function(k){var e=mapa[k];if(e&&typeof e.desde==='number'&&(!melhor||e.desde<melhor.desde)) melhor=e});
        return melhor;
      }
      if(si.pz){it.pz={P:si.pz.P,M:si.pz.M,G:si.pz.G};it.tipo=si.tipo;delete it.preco;delete it.vars;
        if(!esgAntigo&&esgMaisAntigo(esgVarsAntigo)) it.esg=esgMaisAntigo(esgVarsAntigo);
        delete it.esgVars}
      else if(si.vars){it.vars=si.vars.map(function(x){return {rot:x.rot,preco:x.preco}});delete it.preco;delete it.pz;delete it.tipo;
        var novoEsgVars={};
        it.vars.forEach(function(x){
          var e=null;
          if(esgVarsAntigo) Object.keys(esgVarsAntigo).forEach(function(k){if(esgNorm(k)===esgNorm(x.rot)) e=esgVarsAntigo[k]});
          if(!e&&esgAntigo) e=esgAntigo;
          if(e) novoEsgVars[norm(x.rot).replace(/\s+/g,' ').trim()]=e;
        });
        delete it.esg;
        if(Object.keys(novoEsgVars).length) it.esgVars=novoEsgVars; else delete it.esgVars}
      else{it.preco=si.preco;delete it.vars;delete it.pz;delete it.tipo;
        if(!esgAntigo&&esgMaisAntigo(esgVarsAntigo)) it.esg=esgMaisAntigo(esgVarsAntigo);
        delete it.esgVars}
      if(si.det) it.det=si.det;
    });
  });
  /* atalho fixo numa variação que saiu do cardápio (ex.: Torre Elohim G, que não
     existe mais) volta a perguntar o tamanho em vez de virar "Revisar atalho" */
  (cfg.favoritos||[]).forEach(function(fv){
    if(!fv||fv.t!=='prod'||!fv.tam) return;
    var it=null;
    cfg.cats.forEach(function(c){c.itens.forEach(function(x){if(x.id===fv.pid)it=x})});
    if(it&&it.vars&&!it.vars.some(function(x){return x.rot===fv.tam})) fv.tam='';
  });
  cfg.cardapioVer=CARDAPIO_VER;
}

/* ---------- estado ---------- */
function fresh(){
  var m=[];
  for(var i=1;i<=NMESAS;i++) m.push({n:i,status:'livre',aberta:null,prep:null,comandas:[]});
  return {v:2,seq:1,fin:[],mesas:m};
}
var DEF_SABORES=['Coca-Cola','Coca-Cola Zero','Guaraná Antarctica','Guaraná Jesus','Fanta Laranja'];
function repairCmd(c){
  if(!c||typeof c!=='object') c={};
  if(typeof c.id!=='string'||!c.id) c.id='c'+Math.random().toString(36).slice(2,8);
  if(typeof c.nome!=='string') c.nome='';
  if(c.tipo!=='retirada'&&c.tipo!=='delivery'&&c.tipo!=='local') c.tipo='local';
  if(!Array.isArray(c.itens)) c.itens=[];
  if(!Array.isArray(c.ajustes)) c.ajustes=[];
  if(!Array.isArray(c.pagamentos)) c.pagamentos=[];
  var okSt={anotado:1,preparo:1,pronto:1,mesa:1};
  var okMet={dinheiro:1,pix:1,debito:1,credito:1};
  c.itens=c.itens.filter(function(i){return i&&typeof i.nome==='string'&&typeof i.unit==='number'&&isFinite(i.unit)});
  c.itens.forEach(function(i){
    if(typeof i.id!=='string') i.id='i'+Math.random().toString(36).slice(2,8);
    if(!(i.qtd>=1)) i.qtd=1;
    if(typeof i.passado!=='boolean') i.passado=!!(okSt[i.st]&&i.st!=='anotado');
    delete i.st;
    if(!i.passado||typeof i.passadoEm!=='number'||!isFinite(i.passadoEm)) i.passadoEm=null;
    if(typeof i.criadoEm!=='number'||!isFinite(i.criadoEm)) i.criadoEm=null;
    if(typeof i.obs!=='string') i.obs='';
    if(typeof i.det!=='string') i.det='';
    if(typeof i.k!=='string') i.k=i.nome+'|'+i.det+'|'+i.unit+'|'+i.obs;
  });
  c.ajustes=c.ajustes.filter(function(a){return a&&(a.tipo==='desc'||a.tipo==='add')&&typeof a.valor==='number'});
  c.ajustes.forEach(function(a){if(typeof a.id!=='string') a.id='a'+Math.random().toString(36).slice(2,6); if(a.modo!=='pct'&&a.modo!=='rs'&&a.modo!=='val') a.modo='rs'; if(typeof a.rot!=='string') a.rot='';});
  c.pagamentos.forEach(function(p){if(p&&p.metodo==='fiado'){p.metodo='credito';p.taxa=0}});
  c.pagamentos=c.pagamentos.filter(function(p){return p&&okMet[p.metodo]&&typeof p.valor==='number'});
  c.pagamentos.forEach(function(p){
    if(typeof p.id!=='string') p.id='p'+Math.random().toString(36).slice(2,6);
    if(typeof p.taxa!=='number') p.taxa=0;
    if(typeof p.quem!=='string') p.quem='';
    if(typeof p.ts!=='number') p.ts=Date.now();
  });
  return c;
}
function repairMesa(m,i){
  if(!m||typeof m!=='object') m={};
  if(typeof m.n!=='number') m.n=(i||0)+1;
  if(['livre','aberta','servida','conta'].indexOf(m.status)<0) m.status=(m.status==='decidindo'||m.status==='preparo')?'aberta':'livre';
  if(m.aberta!=null&&typeof m.aberta!=='number') m.aberta=null;
  if(typeof m.passadoEm!=='number') m.passadoEm=null;
  if(typeof m.servida!=='number') m.servida=null;
  if(!Array.isArray(m.comandas)) m.comandas=[];
  m.comandas=m.comandas.filter(Boolean).map(repairCmd);
  if(m.status==='livre'){m.passadoEm=null;m.servida=null;m.passada=null}
  var pa=m.passada;
  m.passada=(pa&&typeof pa==='object'&&typeof pa.ts==='number'&&isFinite(pa.ts)&&pa.n>=1)?{ts:pa.ts,n:Math.round(pa.n)}:null;
  if(!m.passada&&m.status!=='livre'){
    var pn=0; m.comandas.forEach(function(c){c.itens.forEach(function(i){if(i.passado) pn+=i.qtd})});
    var pt=typeof m.passadoEm==='number'?m.passadoEm:(typeof m.prep==='number'?m.prep:m.aberta);
    if(pn>0&&typeof pt==='number') m.passada={ts:pt,n:pn};
  }
  /* v44.16: reaberta com item novo pendente guarda a hora de servida como
     corte dos avisos — não promover de volta a Servida ao recarregar */
  if(m.status==='aberta'&&m.passada&&typeof m.servida==='number'&&m.servida>=m.passada.ts&&mesaNovos(m)===0) m.status='servida';
  if(m.status==='servida'&&typeof m.servida!=='number') m.status='aberta';
  return m;
}
function normalize(o){
  if(!o.cfg||typeof o.cfg!=='object') o.cfg={};
  var t=parseFloat(o.cfg.taxa);
  o.cfg.taxa=(isNaN(t)||t<0||t>50)?3:t;
  if(!Array.isArray(o.cfg.sabores)) o.cfg.sabores=DEF_SABORES.slice();
  o.cfg.sabores=o.cfg.sabores.filter(function(x){return typeof x==='string'&&x.trim()});
  var vr=o.cfg.virada;
  o.cfg.virada=(typeof vr==='number'&&isFinite(vr)&&vr>=0&&vr<=720)?Math.round(vr):300;
  var dl=o.cfg.delivery;
  o.cfg.delivery=(typeof dl==='number'&&dl>=0&&dl<=100000)?Math.round(dl):500;
  /* v44.8: formato da taxa/delivery (% ou R$); dados antigos nascem no formato de sempre,
     o valor do outro formato nasce zerado e fica guardado ao trocar de volta. */
  o.cfg.taxaFmt=o.cfg.taxaFmt==='brl'?'brl':'pct';
  var tf=o.cfg.taxaFixa;
  o.cfg.taxaFixa=(typeof tf==='number'&&isFinite(tf)&&tf>=0&&tf<=100000)?Math.round(tf):0;
  o.cfg.deliveryFmt=o.cfg.deliveryFmt==='pct'?'pct':'brl';
  var dp=parseFloat(o.cfg.deliveryPct);
  o.cfg.deliveryPct=(isNaN(dp)||dp<0||dp>50)?0:dp;
  /* v42: taxas com liga/desliga; dados antigos nascem ligadas, valor preservado */
  o.cfg.taxaOn=o.cfg.taxaOn!==false;
  o.cfg.deliveryOn=o.cfg.deliveryOn!==false;
  /* v43: virada com liga/desliga; dados antigos nascem ligados, hora preservada */
  o.cfg.viradaOn=o.cfg.viradaOn!==false;
  var at=o.cfg.atraso;
  if(!at||typeof at!=='object') at={};
  var am=parseInt(at.min,10);
  o.cfg.atraso={ligado:at.ligado!==false, min:(isNaN(am)||am<5||am>180)?30:am};
  var lb=o.cfg.lembrete;
  if(!lb||typeof lb!=='object') lb={};
  var lm=parseInt(lb.min,10);
  o.cfg.lembrete={ligado:lb.ligado!==false, min:(isNaN(lm)||lm<1||lm>60)?5:lm};
  o.cfg.notif=o.cfg.notif===true;
  if(o.cfg.ordem!=='recentes'&&o.cfg.ordem!=='atrasos') o.cfg.ordem='antigas';
  if(!catsOk(o.cfg.cats)) o.cfg.cats=seedCats();
  if(typeof o.seq!=='number') o.seq=1000;
  if(!Array.isArray(o.cfg.atalhos)) o.cfg.atalhos=['Gelo e limão','Sem tomate','Molho separado','Sem cebola','Sem gelo','Bem passado','Ao ponto','Mal passado'];
  o.cfg.atalhos=o.cfg.atalhos.filter(function(x){return typeof x==='string'&&x.trim()}).map(function(x){return x.trim().slice(0,40)});
  /* Atalhos de produtos (v38): modo e 4 posições. cfg.atalhos continua sendo as observações rápidas. */
  if(o.cfg.topModo!=='fav') o.cfg.topModo='pop';
  var fv=Array.isArray(o.cfg.favoritos)?o.cfg.favoritos:[];
  o.cfg.favoritos=[0,1,2,3].map(function(k){
    var f=fv[k]; if(!f||typeof f!=='object') return null;
    function txt(x,n){return typeof x==='string'?x.slice(0,n):''}
    var ap=txt(f.apelido,24);
    if(f.t==='pz'){
      var ss=(Array.isArray(f.sabores)?f.sabores:[]).filter(function(x){return typeof x==='string'&&x}).slice(0,2);
      var pz={t:'pz',sabores:ss,tam:['P','M','G'].indexOf(f.tam)>=0?f.tam:'',apelido:ap}; /* sabores [] = perguntar na hora (v44.21.0) */
      var bd=bordaFav(f); if(bd!==null) pz.borda=bd; /* v44.35.0: ''=sem borda, nome=fixa, ausente=perguntar */
      return pz;
    }
    if(f.t!=='prod'||typeof f.pid!=='string'||!f.pid) return null;
    return {t:'prod',pid:f.pid,tam:txt(f.tam,60),sabor:txt(f.sabor,40),brotos:(Array.isArray(f.brotos)?f.brotos:[]).slice(0,4).map(function(x){return txt(x,40)}),apelido:ap};
  });
  if(typeof o.pedSeq!=='number'||!(o.pedSeq>=0)||o.pedSeq>999999) o.pedSeq=0;
  if(!Array.isArray(o.mesas)||!o.mesas.length) o.mesas=fresh().mesas;
  o.mesas=o.mesas.map(repairMesa);
  if(!Array.isArray(o.fin)) o.fin=[];
  o.fin=o.fin.filter(function(x){return x&&typeof x==='object'&&Array.isArray(x.comandas)});
  o.fin.forEach(function(x){
    if(typeof x.id!=='string') x.id='f'+Math.random().toString(36).slice(2,8);
    if(typeof x.n!=='number') x.n=0;
    /* sem data de fechamento válida a mesa sumiria de todos os períodos: usa a abertura ou, em último caso, agora */
    if(typeof x.fechada!=='number'||!isFinite(x.fechada)) x.fechada=(typeof x.aberta==='number'&&isFinite(x.aberta))?x.aberta:Date.now();
    x.comandas=x.comandas.filter(Boolean).map(repairCmd);
  });
  if(typeof o.notas!=='string') o.notas='';
  esgNormalizeCfg(o.cfg,Date.now());
  atualizaCardapio(o.cfg);
  o.v=2;
  return o;
}
/* ---------- Ajustes v42: valores efetivos e resumos puros ---------- */
/* Taxa vigente: desligada vale 0, mas o valor configurado fica guardado. Em % vale cfg.taxa;
   em R$ vale cfg.taxaFixa (centavos por pagamento no crédito). Um dos dois é sempre 0. */
function taxaVigente(cfg){return cfg.taxaOn===false||cfg.taxaFmt==='brl'?0:cfg.taxa}
function taxaFixaVigente(cfg){return cfg.taxaOn===false||cfg.taxaFmt!=='brl'?0:(cfg.taxaFixa||0)}
function taxaRotulo(cfg){return cfg.taxaFmt==='brl'?fmt(cfg.taxaFixa||0):pctFmt(cfg.taxa)+'%'}
/* Delivery vigente: em R$ vale cfg.delivery (centavos); em % vale cfg.deliveryPct sobre o
   subtotal dos itens no momento de virar delivery, gravado em centavos (snapshot). */
function entregaVigente(cfg){return cfg.deliveryOn===false||cfg.deliveryFmt==='pct'?0:cfg.delivery}
function entregaPctVigente(cfg){return cfg.deliveryOn===false||cfg.deliveryFmt!=='pct'?0:(cfg.deliveryPct||0)}
function entregaAtiva(cfg){return entregaVigente(cfg)>0||entregaPctVigente(cfg)>0}
function entregaRotulo(cfg){return cfg.deliveryFmt==='pct'?pctFmt(cfg.deliveryPct||0)+'%':fmt(cfg.delivery)}
function entregaValor(cfg,sub){return cfg.deliveryFmt==='pct'?Math.round(sub*entregaPctVigente(cfg)/100):entregaVigente(cfg)}
/* v43 — Virada vigente: desligada o expediente vira à meia-noite (0), mas a hora configurada fica guardada em cfg.virada. */
function viradaVigente(cfg){return cfg.viradaOn===false?0:cfg.virada}

/* ---------- esgotados (v1.3.0) ----------
   Marcar o que esgotou, por tamanho/variação (C1) e por sabor de refri (C2);
   borda nunca esgota (C3) e observação livre não barra (C4). Fica esgotado
   até desmarcar — nunca volta sozinho na virada, porque suco fica dias sem
   polpa. Cada marca guarda desde + revisarEm (3 expedientes, C7); vencido,
   o banner em Mesas pergunta, e continuar adia sem desmarcar. Desmarcar sem
   querer tem lápide até a virada: remarcar no mesmo expediente restaura a
   idade (C5). Estado mora no produto (esg / esgVars por rótulo) e no mapa
   cfg.esgSabores, então viaja em backup/nuvem; ausência = disponível. */
function esgNorm(s){return norm(s==null?'':s).replace(/[^a-z0-9]+/g,' ').trim()}
function esgChaveProd(pid){return 'p:'+pid}
function esgChaveVar(pid,rot){return 'v:'+pid+'|'+norm(rot).replace(/\s+/g,' ').trim()}
function esgChaveSabor(nome){return 's:'+norm(nome).replace(/\s+/g,' ').trim()}
function esgViradaCfg(cfg){return !cfg?300:(cfg.viradaOn===false?0:(typeof cfg.virada==='number'?cfg.virada:300))}
function esgDayStart(t,virada){
  var d=new Date(t), v=virada||0;
  d.setMinutes(d.getMinutes()-v);d.setHours(0,0,0,0);d.setMinutes(v);
  return d.getTime();
}
function esgAddDias(t,n){var d=new Date(t);d.setDate(d.getDate()+n);return d.getTime()}
function esgIdade(desde,agora,virada){
  return Math.max(0,Math.round((esgDayStart(agora,virada)-esgDayStart(desde,virada))/86400000));
}
function esgDiasTxt(desde,agora,virada){
  var n=esgIdade(desde,agora,virada);
  return n===0?'hoje':n===1?'há 1 dia':'há '+n+' dias';
}
function esgLimpa(x,agora,virada){
  if(!x||typeof x!=='object'||typeof x.desde!=='number'||!isFinite(x.desde)) return null;
  var desde=Math.min(x.desde,agora);
  var rev=(typeof x.revisarEm==='number'&&isFinite(x.revisarEm)&&x.revisarEm>=desde)
    ?x.revisarEm:esgAddDias(esgDayStart(desde,virada),3);
  return {desde:desde,revisarEm:rev};
}
function esgEstadoProd(it){
  return (it&&it.esg&&typeof it.esg.desde==='number'&&isFinite(it.esg.desde))?it.esg:null;
}
function esgEstadoVar(it,rot){
  if(!it||!it.esgVars||typeof it.esgVars!=='object') return null;
  var alvo=esgNorm(rot), ks=Object.keys(it.esgVars);
  for(var i=0;i<ks.length;i++){
    if(esgNorm(ks[i])===alvo){
      var e=it.esgVars[ks[i]];
      return (e&&typeof e.desde==='number'&&isFinite(e.desde))?e:null;
    }
  }
  return null;
}
function esgEstadoSabor(nome){
  var mapa=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.esgSabores)||null;
  if(!mapa||typeof mapa!=='object') return null;
  var alvo=esgNorm(nome), ks=Object.keys(mapa);
  for(var i=0;i<ks.length;i++){
    if(esgNorm(ks[i])===alvo||esgNorm(mapa[ks[i]]&&mapa[ks[i]].nome)===alvo){
      var e=mapa[ks[i]];
      return (e&&typeof e.desde==='number'&&isFinite(e.desde))?e:null;
    }
  }
  return null;
}
function esgVarsDisp(it){
  if(!it||!it.vars) return [];
  return it.vars.filter(function(x){return !esgEstadoVar(it,x.rot)});
}
function esgTodo(it){
  if(!it) return false;
  if(it.vars) return it.vars.length>0&&it.vars.every(function(x){return !!esgEstadoVar(it,x.rot)});
  return !!esgEstadoProd(it);
}
function esgAlgum(it){
  if(!it) return false;
  if(it.vars) return it.vars.some(function(x){return !!esgEstadoVar(it,x.rot)});
  return !!esgEstadoProd(it)||!!esgFixo(it);
}
function esgParcial(it){return !!(it&&it.vars&&esgAlgum(it)&&!esgTodo(it))}
function esgPreco(it){
  if(!it) return 0;
  if(it.vars){
    var disp=esgVarsDisp(it), lista=disp.length?disp:it.vars;
    return Math.min.apply(null,lista.map(function(x){return x.preco}));
  }
  return it.pz?it.pz.P:it.preco;
}
function esgSaboresDisp(){
  var lista=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.sabores)||[];
  return lista.filter(function(x){return !esgEstadoSabor(x)});
}
/* produto com sabor fixo no detalhe (Refri retornável, det Coca-Cola):
   o sabor esgotado bloqueia o produto junto */
function esgFixo(it){
  if(!it||it.sabor||it.vars||it.pz||!it.det) return null;
  var lista=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.sabores)||[];
  var conhecido=lista.some(function(x){return esgNorm(x)===esgNorm(it.det)});
  return conhecido?esgEstadoSabor(it.det):null;
}
/* predicado único: rótulo do que bloqueia, ou null se pode lançar.
   rot = variação pedida; sem rot, produto com um tamanho disponível lança. */
function esgBloqueio(it,cat,rot){
  if(!it) return null;
  if(it.vars){
    if(rot!=null) return esgEstadoVar(it,rot)?it.nome+' · '+rot:null;
    return esgTodo(it)?it.nome:null;
  }
  if(esgEstadoProd(it)) return it.nome;
  if(esgFixo(it)) return it.nome+' · '+it.det;
  if(produtoPedeSabor(it,cat)){
    var lista=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.sabores)||[];
    if(lista.length&&!esgSaboresDisp().length) return it.nome;
  }
  return null;
}
function esgLista(){
  var out=[];
  CATS.forEach(function(cat){
    cat.itens.forEach(function(it){
      if(it.vars){
        it.vars.forEach(function(x){
          var e=esgEstadoVar(it,x.rot);
          if(e) out.push({chave:esgChaveVar(it.id,x.rot),tipo:'var',pid:it.id,rot:x.rot,nome:it.nome,cat:cat,desde:e.desde,revisarEm:e.revisarEm,estado:e,rotulo:it.nome+' · '+x.rot});
        });
      }else{
        var e2=esgEstadoProd(it);
        if(e2) out.push({chave:esgChaveProd(it.id),tipo:'prod',pid:it.id,rot:'',nome:it.nome,cat:cat,desde:e2.desde,revisarEm:e2.revisarEm,estado:e2,rotulo:it.nome});
      }
    });
  });
  var lista=(typeof S!=='undefined'&&S&&S.cfg&&S.cfg.sabores)||[];
  lista.forEach(function(nome){
    var e=esgEstadoSabor(nome);
    if(e) out.push({chave:esgChaveSabor(nome),tipo:'sabor',pid:'',rot:'',nome:nome,cat:null,desde:e.desde,revisarEm:e.revisarEm,estado:e,rotulo:nome});
  });
  return out.sort(function(a,b){return a.desde-b.desde});
}
function esgContagem(){return esgLista().length}
function esgCatContagem(catId){
  var cat=CATS.filter(function(c){return c.id===catId})[0];
  var n=esgLista().filter(function(e){return e.cat&&e.cat.id===catId}).length;
  if(cat&&catPedeSabor(cat)) n+=esgLista().filter(function(e){return e.tipo==='sabor'}).length;
  return n;
}
function esgVencidos(agora){
  return esgLista().filter(function(e){return e.revisarEm<=agora});
}
function esgRotulosVencidos(agora){
  var venc=esgVencidos(agora), virada=esgViradaCfg(typeof S!=='undefined'&&S?S.cfg:null);
  var porPid={};
  venc.forEach(function(e){if(e.tipo==='var') porPid[e.pid]=(porPid[e.pid]||0)+1});
  var vistos={}, out=[];
  venc.forEach(function(e){
    var rotulo=e.rotulo;
    if(e.tipo==='var'){
      var dono=null;
      CATS.forEach(function(cat){cat.itens.forEach(function(it){if(it.id===e.pid) dono=it})});
      if(dono&&dono.vars&&porPid[e.pid]>=dono.vars.length){
        if(vistos[e.pid]) return;
        vistos[e.pid]=1; rotulo=e.nome;
      }
    }
    var idade=esgIdade(e.desde,agora,virada);
    out.push(rotulo+(idade===0?' desde hoje':' há '+idade+(idade===1?' dia':' dias')));
  });
  return out;
}
function esgAdiar(agora,chaves){
  var virada=esgViradaCfg(typeof S!=='undefined'&&S?S.cfg:null);
  var novo=esgAddDias(esgDayStart(agora,virada),3), n=0;
  esgLista().forEach(function(e){
    var alvo=chaves?chaves.indexOf(e.chave)>=0:e.revisarEm<=agora;
    if(alvo){e.estado.revisarEm=novo;n++}
  });
  return n;
}
function esgAlternar(chave,atual,aplicar,agora,rotulo){
  if(!S.cfg.esgLapides||typeof S.cfg.esgLapides!=='object') S.cfg.esgLapides={};
  var virada=esgViradaCfg(S.cfg);
  if(atual){
    S.cfg.esgLapides[chave]={desde:atual.desde,revisarEm:atual.revisarEm,ate:esgAddDias(esgDayStart(agora,virada),1)};
    aplicar(null);
    return {marcou:false,chave:chave,rotulo:rotulo};
  }
  var lap=S.cfg.esgLapides[chave], estado;
  if(lap&&typeof lap.desde==='number'&&isFinite(lap.desde)&&lap.ate>agora){
    estado={desde:lap.desde,revisarEm:(typeof lap.revisarEm==='number'&&isFinite(lap.revisarEm))?lap.revisarEm:esgAddDias(esgDayStart(lap.desde,virada),3)};
  }else{
    estado={desde:agora,revisarEm:esgAddDias(esgDayStart(agora,virada),3)};
  }
  delete S.cfg.esgLapides[chave];
  aplicar(estado);
  return {marcou:true,chave:chave,rotulo:rotulo};
}
function esgAlternarProd(it,agora){
  return esgAlternar(esgChaveProd(it.id),esgEstadoProd(it),function(estado){
    if(estado) it.esg=estado; else delete it.esg;
  },agora,it.nome);
}
function esgAlternarVar(it,rot,agora){
  return esgAlternar(esgChaveVar(it.id,rot),esgEstadoVar(it,rot),function(estado){
    var k=norm(rot).replace(/\s+/g,' ').trim();
    if(estado){
      if(!it.esgVars||typeof it.esgVars!=='object') it.esgVars={};
      it.esgVars[k]=estado;
    }else if(it.esgVars){
      Object.keys(it.esgVars).forEach(function(x){if(esgNorm(x)===esgNorm(rot)) delete it.esgVars[x]});
      if(!Object.keys(it.esgVars).length) delete it.esgVars;
    }
  },agora,it.nome+' · '+rot);
}
function esgAlternarSabor(nome,agora){
  var lista=S.cfg.sabores||[];
  var canon=lista.filter(function(x){return esgNorm(x)===esgNorm(nome)})[0]||nome;
  return esgAlternar(esgChaveSabor(canon),esgEstadoSabor(canon),function(estado){
    if(!S.cfg.esgSabores||typeof S.cfg.esgSabores!=='object') S.cfg.esgSabores={};
    var k=norm(canon).replace(/\s+/g,' ').trim();
    if(estado) S.cfg.esgSabores[k]={nome:canon,desde:estado.desde,revisarEm:estado.revisarEm};
    else Object.keys(S.cfg.esgSabores).forEach(function(x){if(esgNorm(x)===esgNorm(canon)) delete S.cfg.esgSabores[x]});
  },agora,canon);
}
function esgProdutoDe(pid){
  var r=null;
  CATS.forEach(function(cat){cat.itens.forEach(function(it){if(it.id===pid) r={it:it,cat:cat}})});
  return r;
}
/* marcar derruba seleção pendente do que esgotou, em todas as comandas e
   nas folhas abertas; devolve os rótulos que caíram para o aviso */
function esgPurgar(){
  var caiu=[];
  if(typeof ui==='undefined'||!ui) return caiu;
  ui.tops=null;
  function selCai(it,cat,rot){
    return it?esgBloqueio(it,cat,rot):null;
  }
  if(ui.rasc){
    Object.keys(ui.rasc).forEach(function(cid){
      var r=ui.rasc[cid]; if(!r) return;
      Object.keys(r.sel||{}).forEach(function(k){
        var pr=k.split('#'), dono=esgProdutoDe(pr[0]);
        if(!dono) return;
        var rot=pr.length>1&&dono.it.vars&&dono.it.vars[+pr[1]]?dono.it.vars[+pr[1]].rot:null;
        var bloq=pr.length>1?selCai(dono.it,dono.cat,rot):selCai(dono.it,dono.cat);
        if(bloq){delete r.sel[k];caiu.push(bloq)}
      });
      if(r.pz){
        var pzCaiu=null;
        (r.pz.sab||[]).forEach(function(id){
          var sb=SABORES[id], dono=sb?esgProdutoDe(sb.pid):null;
          if(dono&&esgEstadoProd(dono.it)) pzCaiu=dono.it.nome;
        });
        if(!pzCaiu&&r.pz.extra){
          var pr2=String(r.pz.extra).split('#'), dono2=esgProdutoDe(pr2[0]);
          if(dono2){
            var rot2=pr2.length>1&&dono2.it.vars&&dono2.it.vars[+pr2[1]]?dono2.it.vars[+pr2[1]].rot:null;
            pzCaiu=selCai(dono2.it,dono2.cat,rot2);
          }
        }
        if(pzCaiu){r.pz=null;caiu.push(pzCaiu)}
      }
    });
  }
  if(ui.obsItem){
    var dono3=esgProdutoDe(ui.obsItem.pid);
    if(dono3&&esgBloqueio(dono3.it,dono3.cat)){caiu.push(dono3.it.nome);ui.obsItem=null}
  }
  if(ui.addOpen){
    var dono4=esgProdutoDe(ui.addOpen);
    if(dono4&&esgBloqueio(dono4.it,dono4.cat)) ui.addOpen=null;
  }
  var sh=ui.sheet;
  if(sh){
    if(sh.type==='refri'&&sh.sel){
      Object.keys(sh.sel).forEach(function(x){
        if(esgEstadoSabor(x)){delete sh.sel[x];caiu.push(x)}
      });
    }
    if(sh.type==='fav'){
      if(sh.sabor&&esgEstadoSabor(sh.sabor)){caiu.push(sh.sabor);sh.sabor=''}
      if(sh.outro&&esgEstadoSabor(sh.outro)){caiu.push(sh.outro);sh.outro=''}
      var fav=(S.cfg.favoritos||[])[sh.i];
      if(fav&&fav.t==='prod'&&sh.tam){
        var dono5=esgProdutoDe(fav.pid);
        if(dono5&&dono5.it.vars&&esgEstadoVar(dono5.it,sh.tam)){caiu.push(dono5.it.nome+' · '+sh.tam);sh.tam=''}
      }
    }
    if(sh.type==='pizza'){
      var antes=(sh.sab||[]).length;
      sh.sab=(sh.sab||[]).filter(function(id){
        var sb=SABORES[id], dono=sb?esgProdutoDe(sb.pid):null;
        if(dono&&esgEstadoProd(dono.it)){caiu.push(dono.it.nome);return false}
        return true;
      });
      if(sh.extra){
        var pr3=String(sh.extra).split('#'), dono6=esgProdutoDe(pr3[0]);
        if(dono6){
          var rot3=pr3.length>1&&dono6.it.vars&&dono6.it.vars[+pr3[1]]?dono6.it.vars[+pr3[1]].rot:null;
          var bloq3=selCai(dono6.it,dono6.cat,rot3);
          if(bloq3){caiu.push(bloq3);sh.extra=null}
        }
      }
    }
    if(sh.type==='catprod'&&sh.open){
      var dono7=esgProdutoDe(sh.open);
      if(dono7&&esgTodo(dono7.it)) sh.open=null;
    }
  }
  return caiu;
}
/* item já lançado que esgotou (C8): rótulo ou null. Observação livre não
   barra (C4) — broto/combo com sabor esgotado escrito na obs não entra. */
function itemEsgotado(i){
  if(!i) return null;
  var meta=i.meta||{};
  if(Array.isArray(meta.sabores)){
    for(var a=0;a<meta.sabores.length;a++){
      var dono=null;
      CATS.forEach(function(cat){cat.itens.forEach(function(it){
        if(it.pz&&esgNorm(it.nome)===esgNorm(meta.sabores[a])) dono=it;
      })});
      if(dono&&esgEstadoProd(dono)) return dono.nome;
    }
  }
  if(meta.sabor&&esgEstadoSabor(meta.sabor)) return meta.sabor;
  if(meta.pid){
    var d0=esgProdutoDe(meta.pid);
    if(d0){
      var b0=esgBloqueio(d0.it,d0.cat,meta.variacao!=null?meta.variacao:null);
      if(b0) return b0;
    }
  }
  if(meta.base){
    var d1=null;
    CATS.forEach(function(cat){cat.itens.forEach(function(it){
      if(esgNorm(it.nome)===esgNorm(meta.base)) d1={it:it,cat:cat};
    })});
    if(d1&&esgEstadoProd(d1.it)) return d1.it.nome;
  }
  var achou=null;
  CATS.forEach(function(cat){cat.itens.forEach(function(it){
    if(esgNorm(it.nome)===esgNorm(i.nome)) achou={it:it,cat:cat};
  })});
  if(achou){
    if(achou.it.vars){
      var rot=(meta.variacao!=null?meta.variacao:i.det);
      if(rot&&esgEstadoVar(achou.it,rot)) return achou.it.nome+' · '+rot;
      if(esgTodo(achou.it)) return achou.it.nome;
      return null;
    }
    return esgBloqueio(achou.it,achou.cat);
  }
  var partes=String(i.nome||'').split(' · ');
  if(partes.length>1){
    var sabor=partes[partes.length-1], base=partes.slice(0,-1).join(' · '), d2=null;
    CATS.forEach(function(cat){cat.itens.forEach(function(it){
      if(esgNorm(it.nome)===esgNorm(base)&&produtoPedeSabor(it,cat)) d2=it;
    })});
    if(d2&&esgEstadoSabor(sabor)) return sabor;
    if(d2&&esgEstadoProd(d2)) return d2.nome;
  }
  return null;
}
function itensEsgotadosNovos(m){
  var out=[];
  (m&&m.comandas||[]).forEach(function(c){
    (c.itens||[]).forEach(function(i){
      if(i.passado) return;
      var rot=itemEsgotado(i);
      if(rot) out.push({c:c,i:i,rotulo:rot});
    });
  });
  return out;
}
function esgPill(txt){
  return '<span class="esg-pill">'+esc(txt||'Esgotado')+'</span>';
}
function esgBannerHTML(){
  var rotulos=esgRotulosVencidos(Date.now());
  if(!rotulos.length) return '';
  var mostra=rotulos.slice(0,2).join(' · ')+(rotulos.length>2?' e mais '+(rotulos.length-2):'');
  return '<section class="esg-banner" aria-label="Revisar esgotados">'+
    '<div class="esg-banner-tx"><b>'+IC.ban+'Revisar esgotados</b><span>'+esc(mostra)+'</span></div>'+
    '<div class="esg-banner-acts"><button type="button" class="btn prim" data-act="esg-revisar">Revisar</button>'+
    '<button type="button" class="btn" data-act="esg-continuam">Continuam esgotados</button></div></section>';
}
/* valida o estado de esgotados vindo de backup/nuvem/dado antigo */
function esgNormalizeCfg(cfg,agora){
  var virada=esgViradaCfg(cfg);
  var sabores=Array.isArray(cfg.sabores)?cfg.sabores:[];
  var mapa=(cfg.esgSabores&&typeof cfg.esgSabores==='object'&&!Array.isArray(cfg.esgSabores))?cfg.esgSabores:{};
  var novoMapa={};
  Object.keys(mapa).forEach(function(k){
    var e=esgLimpa(mapa[k],agora,virada); if(!e) return;
    var canon=sabores.filter(function(x){return esgNorm(x)===esgNorm(k)||esgNorm(x)===esgNorm(mapa[k].nome)})[0];
    if(!canon) return;
    novoMapa[norm(canon).replace(/\s+/g,' ').trim()]={nome:canon,desde:e.desde,revisarEm:e.revisarEm};
  });
  cfg.esgSabores=novoMapa;
  var lap=(cfg.esgLapides&&typeof cfg.esgLapides==='object'&&!Array.isArray(cfg.esgLapides))?cfg.esgLapides:{};
  var novaLap={};
  Object.keys(lap).forEach(function(k){
    var e=esgLimpa(lap[k],agora,virada);
    if(e&&typeof lap[k].ate==='number'&&isFinite(lap[k].ate)&&lap[k].ate>agora){
      novaLap[k]={desde:e.desde,revisarEm:e.revisarEm,ate:lap[k].ate};
    }
  });
  cfg.esgLapides=novaLap;
  if(Array.isArray(cfg.cats)){
    cfg.cats.forEach(function(cat){
      (cat.itens||[]).forEach(function(it){
        if(it.vars){
          var inteiro=esgLimpa(it.esg,agora,virada);
          delete it.esg;
          var vars=(it.esgVars&&typeof it.esgVars==='object'&&!Array.isArray(it.esgVars))?it.esgVars:{};
          var novoVars={};
          it.vars.forEach(function(x){
            var e=null;
            Object.keys(vars).forEach(function(k){if(esgNorm(k)===esgNorm(x.rot)) e=esgLimpa(vars[k],agora,virada)});
            if(!e&&inteiro) e=inteiro;
            if(e) novoVars[norm(x.rot).replace(/\s+/g,' ').trim()]=e;
          });
          if(Object.keys(novoVars).length) it.esgVars=novoVars; else delete it.esgVars;
        }else{
          delete it.esgVars;
          var e2=esgLimpa(it.esg,agora,virada);
          if(e2) it.esg=e2; else delete it.esg;
        }
      });
    });
  }
}
/* Estado do backup a partir do estado real — nunca inventa sincronização. */
function backupResumo(st){
  if(!st.conectado) return {pill:'Desligado',pillCls:'off',sub:'Nenhuma conta conectada.'};
  if(st.ultimoSync>0&&!st.sujo) return {pill:'Em dia',pillCls:'ok',sub:'Última sincronização '+fmtQuando(st.ultimoSync)};
  if(st.sujo) return {pill:'A sincronizar',pillCls:'warn',sub:'Alterações por enviar.'};
  return {pill:'Conectado',pillCls:'',sub:'Conta Google conectada.'};
}
/* Busca dos Ajustes: insensível a acento e maiúscula; vazia casa tudo. */
function ajMatch(q,texto){var n=norm(q||'');if(!n) return true;return norm(texto).indexOf(n)>=0}
/* Adiciona (+1) ou remove (−1) mesa; devolve '' ou a mensagem de erro. */
function mesasMudar(S,d){
  if(d===1){
    if(S.mesas.length>=99) return 'O máximo é 99 mesas.';
    S.mesas.push({n:S.mesas.length+1,status:'livre',aberta:null,prep:null,comandas:[]});
    return '';
  }
  var lm=S.mesas[S.mesas.length-1];
  if(S.mesas.length<=1) return 'É preciso manter pelo menos 1 mesa.';
  if(lm.status!=='livre'||lm.comandas.some(function(z){return z.itens.length||z.pagamentos.length||(z.nome||'').trim()})) return 'A Mesa '+lm.n+' está em uso. Finalize ou libere antes de remover.';
  S.mesas.pop();
  return '';
}
var S=null;
try{var raw=localStorage.getItem(KEY); S=raw?JSON.parse(raw):null}catch(e){S=null}
if(!S||!Array.isArray(S.mesas)||S.mesas.length<1||!Array.isArray(S.fin)) S=fresh();
S=normalize(S); TAXA=taxaVigente(S.cfg); TAXAFIXA=taxaFixaVigente(S.cfg); var VIRADA=viradaVigente(S.cfg); rebuildCatalog();
var persistOk=true;
function save(){usageCache=null;try{localStorage.setItem(KEY,JSON.stringify(S));persistOk=true}catch(e){persistOk=false}if(syncArmed)markLocalDirty();if(typeof scheduleCloudSave==='function')scheduleCloudSave()}
save();syncArmed=true;
/* Estado de sincronização guardado à parte (não entra no backup): base = versão da nuvem com a qual este aparelho concordou por último; dirty = há alteração local ainda não enviada. */
function syncMetaGet(){
  if(syncMeta)return syncMeta;
  var m=null;
  try{m=JSON.parse(localStorage.getItem(SYNCKEY)||'null')}catch(e){m=null}
  syncMeta={uid:(m&&m.uid)||null,known:!!(m&&m.known),base:(m&&Number(m.base))||0,dirty:!!(m&&m.dirty)};
  return syncMeta;
}
function syncMetaSave(){try{localStorage.setItem(SYNCKEY,JSON.stringify(syncMeta))}catch(e){}}
function markLocalDirty(){
  if(applyingCloud)return;
  localRev++;
  var m=syncMetaGet();
  if(!m.dirty){m.dirty=true;syncMetaSave()}
}
/* Mantém só as cópias locais mais recentes feitas antes de carregar a nuvem. */
function pruneLocalBackups(keep){
  var pre=KEY+'-antes-cloud-',ks=[];
  try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf(pre)===0)ks.push(k)}}catch(e){return}
  ks.sort(function(a,b){return Number(b.slice(pre.length))-Number(a.slice(pre.length))});
  ks.slice(keep).forEach(function(k){try{localStorage.removeItem(k)}catch(e){}});
}
var uid=function(){return 'i'+(S.seq++).toString(36)};

var ui={tab:'mesas',mesa:null,cid:null,dtab:'prod',sheet:null,obsOpen:null,q:'',finOpen:null,finF:'hoje',finQ:'',finMet:'',finFiltersOpen:false,finPer:null,finLim:100,pick:{},suppressClick:false,rec:null,selItem:null,cmdOpen:undefined,ajQ:''};

var ST_LABEL={livre:'Livre',aberta:'Aberta',servida:'Servida',conta:'Conta'};
var METODOS={dinheiro:'Dinheiro',pix:'Pix',debito:'Débito',credito:'Crédito'};

/* ---------- cálculos (tudo em centavos) ---------- */
function subtotal(c){return c.itens.reduce(function(s,i){return s+i.unit*i.qtd},0)}
function ajusteVal(c,a){return a.modo==='pct'? Math.round(subtotal(c)*a.valor/100) : a.valor}
function conta(c){
  var t=subtotal(c);
  c.ajustes.forEach(function(a){t+= (a.tipo==='desc'?-1:1)*ajusteVal(c,a)});
  return Math.max(0,t);
}
function taxas(c){return c.pagamentos.reduce(function(s,p){return s+p.taxa},0)}
function abatido(c){return c.pagamentos.reduce(function(s,p){return s+p.valor},0)}
function pago(c){return abatido(c)+taxas(c)}
function total(c){return conta(c)+taxas(c)}
function restante(c){return Math.max(0,conta(c)-abatido(c))}
function mesaTotal(m){return m.comandas.reduce(function(s,c){return s+total(c)},0)}

/* ---------- Conta v40: receber até zerar (regras puras sobre a comanda e o rascunho) ---------- */
function novoRec(cid){return {cid:cid,valor:null,metodo:'',taxa:true,entregue:null,outro:'',quem:'',n:0,k:0,nOpen:false,nEdit:false,sel:null,itens:false,err:''}}
/* valor null = saldo (ou a parte da vez, quando há divisão) */
function recValor(c,r){
  if(r.valor!==null) return parseMoney(r.valor);
  return r.n?Math.ceil(restante(c)/(r.n-r.k)):restante(c);
}
function recEstado(c,r){
  var v=recValor(c,r), rest=restante(c), taxa=r.metodo==='credito'&&r.taxa?(TAXAFIXA>0?TAXAFIXA:Math.round(v*TAXA/100)):0;
  var erro=v>rest?'O valor passa do restante ('+fmt(rest)+').':'';
  var botao=(v<=0||erro)?'Informe o valor':!r.metodo?'Escolha a forma':'Receber '+fmt(v+taxa);
  return {valor:v,taxa:taxa,cobrar:v+taxa,ok:v>0&&!erro&&!!r.metodo,botao:botao,erro:erro};
}
function recebe(c,r){
  var e=recEstado(c,r); if(!e.ok) return null;
  var p={id:uid(),quem:(r.quem||'').trim(),metodo:r.metodo,valor:e.valor,taxa:e.taxa,pct:(e.taxa>0?TAXA:0),taxaFixa:(e.taxa>0?TAXAFIXA:0),ts:Date.now()};
  c.pagamentos.push(p);
  if(r.valor===null&&r.n){r.k++;if(r.k>=r.n||restante(c)<=0){r.n=0;r.k=0}}
  else{r.n=0;r.k=0}
  r.valor=null;r.metodo='';r.entregue=null;r.outro='';r.quem='';r.sel=null;r.taxa=true;r.err='';r.nOpen=false;
  return p;
}
function recDivide(r,n){r.n=Math.max(2,Math.min(99,Math.round(n)||2));r.k=0;r.valor=null;r.sel=null;r.entregue=null;r.nEdit=false}
function trocoInfo(cobrar,entregue){
  if(entregue===null) return null;
  return entregue>=cobrar?{troco:entregue-cobrar}:{falta:cobrar-entregue};
}
function notasSugeridas(cobrar){return [5000,10000,20000].filter(function(x){return x>cobrar})}
/* por itens: soma o que foi tocado, sem ratear descontos nem taxas */
function itensSoma(c,sel){
  var t=c.itens.reduce(function(s,i){return s+Math.min(sel[i.id]||0,i.qtd)*i.unit},0);
  return Math.min(t,restante(c));
}
function entregaOpcoes(padrao){return [padrao,800,1000].filter(function(v,i,a){return a.indexOf(v)===i})}
function defineEntrega(c,v){
  var antes=c.ajustes, achou=false;
  var novos=antes.map(function(a){
    if(a.auto!=='delivery') return a;
    achou=true;
    return v>0?{id:a.id,tipo:'add',modo:'val',valor:v,rot:'Taxa de delivery',auto:'delivery'}:null;
  }).filter(Boolean);
  if(!achou&&v>0) novos.push({id:uid(),tipo:'add',modo:'val',valor:v,rot:'Taxa de delivery',auto:'delivery'});
  c.ajustes=novos;
  if(conta(c)<abatido(c)){c.ajustes=antes;return false}
  return true;
}
function recSaldoMudou(r,manterDiv){if(!r) return;var n=r.n,k=r.k;r.valor=null;r.n=0;r.k=0;r.sel=null;r.entregue=null;r.err='';r.nEdit=false;if(manterDiv){r.n=n;r.k=k}}
function proximaPendente(m){return m.comandas.filter(function(c){return c.itens.length&&restante(c)>0})[0]||null}
/* fecha a mesa sem tocar na interface; devolve o necessário para desfazer */
function fechaMesa(m){
  var copia=JSON.parse(JSON.stringify(m));
  var com=JSON.parse(JSON.stringify(m.comandas.filter(function(c){return c.itens.length})));
  S.fin.unshift({id:uid(),n:m.n,aberta:m.aberta,fechada:Date.now(),comandas:com});
  m.status='livre';m.aberta=null;m.prep=null;m.passadoEm=null;m.passada=null;m.servida=null;m.comandas=[];
  return {finId:S.fin[0].id,n:m.n,copia:copia};
}
function reabreMesa(f,pagoId){
  var fi=-1;
  S.fin.forEach(function(x,i){if(x.id===f.finId) fi=i});
  var m=mesaOf(f.n);
  if(fi<0||!m||m.status!=='livre') return false;
  var volta=JSON.parse(JSON.stringify(f.copia));
  if(pagoId) volta.comandas.forEach(function(c){c.pagamentos=c.pagamentos.filter(function(p){return p.id!==pagoId})});
  S.mesas[f.n-1]=volta;
  S.fin.splice(fi,1);
  return true;
}
/* ---------- painel do salão (funções puras) ---------- */
function moneyParts(c){
  var cent=Math.round(c)%100, r=Math.floor(Math.round(c)/100);
  return {r:'R$ '+String(r).replace(/\B(?=(\d{3})+(?!\d))/g,'.'), c:','+(cent<10?'0':'')+cent};
}
function moneyInt(c){
  return 'R$ '+String(Math.round(c/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
}
function dataCabecalho(d){
  return d.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}).replace('-feira','').toUpperCase();
}
function mesaTipo(m){
  for(var i=0;i<m.comandas.length;i++){ if(m.comandas[i].tipo && m.comandas[i].tipo!=='local') return m.comandas[i].tipo; }
  return 'local';
}
function mesaNovos(m){
  return m.comandas.reduce(function(s,c){return s+c.itens.reduce(function(a,i){return a+(i.passado?0:i.qtd)},0)},0);
}
function mesaQtd(m){
  return m.comandas.reduce(function(s,c){return s+c.itens.reduce(function(a,i){return a+i.qtd},0)},0);
}
/* v44.18 — estado da mesa na lista Mesas; v44.37.0 (identidade aprovada):
   bloco do número neutro grafite e estado como ponto + palavra no
   subtexto, cor só no Atraso (perigo) e na Conta (acento).
   Prioridade: Atraso > Lembrete > Conta > Servida > Aguardando > Aberta
   > Livre. late/lb vêm de atrasada()/lembrete(). */
function mesaEstadoLista(m,late,lb){
  var qtd=mesaQtd(m), novos=mesaNovos(m);
  var itens=qtd+(qtd===1?' item':' itens');
  var novosTxt=novos>0?', '+novos+(novos===1?' novo':' novos'):'';
  if(m.status==='livre') return {k:'livre',rotulo:'Livre',sub:'Livre · sem pedido'};
  if(late) return {k:'atraso',rotulo:'Atraso',sub:'Aberta · '+itens+novosTxt};
  if(lb) return {k:'lembrete',rotulo:'Aberta',sub:'Aberta · '+itens+novosTxt};
  if(m.status==='conta'){
    var t=mesaPassadoEm(m);
    var serviu=typeof m.servida==='number'&&t!=null&&m.servida>=t&&mesaTemPassado(m);
    return {k:'conta',rotulo:'Conta',sub:(serviu&&novos===0)
      ?'Conta · '+atrasoTextos(mesaTipo(m)).btn.toLowerCase()+' '+hhmm(m.servida)
      :'Conta · '+itens+novosTxt};
  }
  if(mesaServida(m)){
    var btn=atrasoTextos(mesaTipo(m)).btn;
    return {k:'servida',rotulo:btn,sub:btn+' · '+itens+' · '+hhmm(m.servida)};
  }
  if(qtd>0&&novos===0) return {k:'aguardando',rotulo:'Aberta',sub:'Aberta · '+itens+' no caixa'};
  if(qtd===0) return {k:'aberta',rotulo:'Aberta',sub:'Aberta · 0 itens'};
  return {k:'aberta',rotulo:'Aberta',sub:novos===qtd
    ?'Aberta · '+novos+(novos===1?' item novo':' itens novos')
    :'Aberta · '+itens+novosTxt};
}
function mesasAbertas(mesas,ordem,cfg,agora){
  var abertas=mesas.filter(function(m){return m.status!=='livre'});
  function porAbertura(a,b,rec){
    var x=a.aberta==null, y=b.aberta==null;
    if(x!==y) return x?1:-1;
    if(!x && a.aberta!==b.aberta) return rec?b.aberta-a.aberta:a.aberta-b.aberta;
    return a.n-b.n;
  }
  if(ordem!=='atrasos'){
    var rec=ordem==='recentes';
    return abertas.sort(function(a,b){return porAbertura(a,b,rec)});
  }
  /* v44.19.0: atrasos primeiro — possível atraso (maior tempo desde o
     Passar primeiro), depois lembrete de passar (maior tempo sem passar
     primeiro) e o resto pela abertura mais antiga. Os grupos seguem os
     avisos configurados (possivelAtraso/lembrarPassar com cfg); empate
     cai para abertura antiga e número da mesa. */
  var agoraMs=typeof agora==='number'?agora:Date.now();
  return abertas.map(function(m){
    if(possivelAtraso(m,agoraMs,cfg&&cfg.atraso)) return {m:m,g:0,t:mesaPassadoEm(m)};
    var lb=lembrarPassar(m,agoraMs,cfg&&cfg.lembrete);
    return lb?{m:m,g:1,t:lb.desde}:{m:m,g:2,t:null};
  }).sort(function(a,b){
    if(a.g!==b.g) return a.g-b.g;
    if(a.g<2 && a.t!==b.t) return a.t-b.t;
    return porAbertura(a.m,b.m,false);
  }).map(function(x){return x.m});
}
function resumoSalao(mesas){
  var ab=mesas.filter(function(m){return m.status!=='livre'});
  var aberto=ab.reduce(function(s,m){return s+mesaTotal(m)},0);
  return {abertas:ab.length, livres:mesas.length-ab.length, aberto:aberto, media:ab.length?Math.round(aberto/ab.length):0};
}
function mesaPassadoEm(m){
  var t=typeof m.passadoEm==='number'?m.passadoEm:m.prep;
  if(typeof t!=='number') t=m.aberta;
  return typeof t==='number'?t:null;
}
function mesaTemPassado(m){
  return m.comandas.some(function(c){return c.itens.some(function(i){return !!i.passado})});
}
/* estado mostrado da mesa: livre, aberta, servida ou conta */
function mesaEstado(m){
  if(m.status==='livre') return 'livre';
  if(m.status==='conta') return 'conta';
  return mesaServida(m)?'servida':'aberta';
}
/* um segmento por item da mesa: true se já foi passado ao caixa */
function mesaSegmentos(m){
  var seg=[]; m.comandas.forEach(function(c){c.itens.forEach(function(i){seg.push(!!i.passado)})}); return seg;
}
/* passa ao caixa todos os itens novos da mesa; devolve a quantidade passada */
function passarItens(m,agora){
  var n=0;
  m.comandas.forEach(function(c){c.itens.forEach(function(i){if(!i.passado){i.passado=true;i.passadoEm=agora;n+=i.qtd}})});
  if(n>0){
    m.passada={ts:agora,n:n}; m.passadoEm=agora; m.servida=null;
    if(m.status==='servida'||m.status==='conta') m.status='aberta';
  }
  return n;
}
function pedirConta(m){ if(m.status!=='livre') m.status='conta'; }
/* v44.16: item novo (não passado) lançado em mesa servida/conta volta o estado
   para Aberta na hora — senão o rodapé mostra Passar e o topo segue "Servida".
   A hora de servida NÃO é limpa: ela é o corte dos avisos (possivelAtraso e
   lembrarPassar) — limpar fazia o atraso contar desde o Passar antigo, já
   servido. Quem mostra Servida é mesaServida (status explícito ou nada novo
   pendente), então seletor/rodapé não mostram Servida com item novo.
   Chamar depois de criar/aumentar item não passado (addItem, quantidade,
   transferência, desfazer). Estado manual pelo seletor não passa por aqui. */
function reabreComNovos(m){
  if(m&&(m.status==='servida'||m.status==='conta')&&mesaNovos(m)>0){m.status='aberta';return true}
  return false;
}
/* estado escolhido pela folha da mesa: Aberta e Conta só com itens lançados; Servida só depois de passar algo ao caixa */
function estadoPermitido(m,k){
  if(!m||m.status==='livre') return false;
  if(k==='aberta'||k==='conta') return mesaQtd(m)>0;
  if(k==='servida') return mesaTemPassado(m);
  return false;
}
function aplicarEstado(m,k,agora){
  if(!estadoPermitido(m,k)) return false;
  if(k==='aberta'){ m.status='aberta'; m.servida=null; }
  else if(k==='servida'){ m.status='servida'; m.servida=agora; }
  else pedirConta(m);
  return true;
}
/* servida "de verdade" para seletor/rodapé/lista: última passada já servida
   E (status servida explícito — escolha manual dele, mesmo com item novo
   pendente — ou nenhum item novo pendente). Mesa reaberta por item novo
   (status aberta, hora guardada como corte) não mostra Servida. */
function mesaServida(m){
  var t=mesaPassadoEm(m);
  return m.status!=='livre'&&typeof m.servida==='number'&&t!=null&&m.servida>=t&&mesaTemPassado(m)
    &&(m.status==='servida'||mesaNovos(m)===0);
}
function possivelAtraso(m,agora,cfgAtraso){
  if(!cfgAtraso||!cfgAtraso.ligado) return false;
  if(m.status==='livre'||m.status==='conta') return false;
  var t=mesaPassadoEm(m);
  if(t==null||!mesaTemPassado(m)||mesaServida(m)) return false;
  /* v44.16: última passada já servida (hora guardada) não gera atraso, mesmo
     com item novo pendente reabrindo a mesa; o atraso volta no ciclo novo,
     depois de Passar sem marcar servida (passarItens limpa a hora). */
  if(typeof m.servida==='number'&&m.servida>=t) return false;
  return agora-t>=cfgAtraso.min*60000;
}
function atrasoTextos(tipo){
  if(tipo==='delivery') return {q:'J\u00e1 foi entregue?',btn:'Entregue'};
  if(tipo==='retirada') return {q:'J\u00e1 foi retirado?',btn:'Retirado'};
  return {q:'J\u00e1 foi servida?',btn:'Servida'};
}
function atrasada(m){return possivelAtraso(m,Date.now(),S.cfg.atraso)}
/* lembrete: itens novos parados sem Passar. Itens anteriores a "Servida" não contam. */
function lembrarPassar(m,agora,cfgL){
  if(!cfgL||!cfgL.ligado) return null;
  if(m.status==='livre'||m.status==='conta') return null;
  var corte=typeof m.servida==='number'?m.servida:0, n=0, desde=null;
  m.comandas.forEach(function(c){c.itens.forEach(function(i){
    if(i.passado) return;
    var t=typeof i.criadoEm==='number'?i.criadoEm:m.aberta;
    if(typeof t!=='number') return;
    if(t<=corte) return;
    n+=i.qtd; if(desde==null||t<desde) desde=t;
  })});
  if(!n||agora-desde<cfgL.min*60000) return null;
  return {n:n,desde:desde};
}
function lembrete(m){return lembrarPassar(m,Date.now(),S.cfg.lembrete)}
function mesasComAviso(){return S.mesas.filter(function(m){return atrasada(m)||lembrete(m)})}

var pctFmt=function(n){return String(n).replace('.',',')};
function taxaLabel(pags){
  var u={};
  pags.forEach(function(p){if(p.taxa>0) u[p.taxaFixa>0?'f'+p.taxaFixa:'p'+(p.pct==null?3:p.pct)]=1});
  var k=Object.keys(u);
  if(k.length!==1) return 'Taxa de serviço (crédito)';
  return k[0].charAt(0)==='f'?'Taxa de serviço ('+fmt(+k[0].slice(1))+' no crédito)':'Taxa de serviço ('+pctFmt(k[0].slice(1))+'% no crédito)';
}
function mesaOf(n){return S.mesas[n-1]}
function curMesa(){return ui.mesa?mesaOf(ui.mesa):null}
function curCmd(){
  var m=curMesa(); if(!m) return null;
  for(var i=0;i<m.comandas.length;i++) if(m.comandas[i].id===ui.cid) return m.comandas[i];
  ui.cid=m.comandas[0]?m.comandas[0].id:null;
  return m.comandas[0]||null;
}
function newCmd(){return {id:uid(),nome:'',tipo:'local',itens:[],ajustes:[],pagamentos:[]}}
function cmdLabel(m,c){return c.nome.trim()||('Comanda '+(m.comandas.indexOf(c)+1))}
function activate(m){if(m.status==='livre'){m.status='aberta';m.aberta=Date.now();m.passada=null;m.passadoEm=null;m.servida=null}}
function itemById(id){var c=curCmd();return c?c.itens.filter(function(i){return i.id===id})[0]:null}

/* ---------- render: principal ---------- */
function renderNav(){
  var tabs=[['mesas','Mesas',IC.grid],['fin','Finalizadas',IC.check],['ajustes','Ajustes',IC.sliders]];
  var nav=$('#nav');
  /* M-03: preservar os botões para a transição de cor da aba rodar de
     verdade (nó recriado já nasce no estado final e nunca anima).
     M-11: badge que aparece pela primeira vez entra com fade; só mudar
     o número não re-anima. */
  var btns=nav.querySelectorAll?nav.querySelectorAll('button[data-act="tab"]'):[];
  if(btns.length!==3){
    nav.innerHTML=tabs.map(function(t){
      var na=t[0]==='mesas'?mesasComAviso().length:0;
      var badge=na>0?'<b class="nav-dot" aria-hidden="true">'+(na>9?'9+':na)+'</b>':'';
      var lab=t[1]+(na>0?', '+na+(na===1?' aviso':' avisos'):'');
      return '<button class="'+(ui.tab===t[0]?'on':'')+'" data-act="tab" data-v="'+t[0]+'" aria-label="'+lab+'"'+(ui.tab===t[0]?' aria-current="page"':'')+'><span class="nav-ic">'+t[2]+badge+'</span><span>'+t[1]+'</span></button>';
    }).join('');
    return;
  }
  tabs.forEach(function(t,i){
    var btn=btns[i], na=t[0]==='mesas'?mesasComAviso().length:0;
    btn.classList.toggle('on',ui.tab===t[0]);
    btn.setAttribute('aria-label',t[1]+(na>0?', '+na+(na===1?' aviso':' avisos'):''));
    if(ui.tab===t[0]) btn.setAttribute('aria-current','page'); else btn.removeAttribute('aria-current');
    var ic=btn.querySelector('.nav-ic'), dot=ic?ic.querySelector('.nav-dot'):null;
    if(na>0&&ic){
      if(!dot){dot=document.createElement('b');dot.className='nav-dot nova';dot.setAttribute('aria-hidden','true');ic.appendChild(dot)}
      dot.textContent=na>9?'9+':String(na);
    }else if(dot) dot.remove();
  });
}

/* Voltar nativo do Android (v1.1.0): cada nível de navegação empilha uma
   entrada no histórico — aba, mesa aberta, conta (resumo) e folha aberta.
   O voltar desfaz um nível por vez: fecha a folha, volta da conta ao
   pedido, da mesa às Mesas e de outra aba para Mesas. */
var navKeyAtual='mesas', navPopping=false;
function navKey(){return ui.sheet?'folha':ui.mesa!==null?(ui.dtab==='res'?'conta':'mesa'):ui.tab}
function navSync(){
  var k=navKey();
  if(k===navKeyAtual)return;
  var anterior=navKeyAtual; navKeyAtual=k;
  if(navPopping)return;
  /* fechar folha/mesa/aba pela própria interface consome a entrada */
  var nivel={mesas:0,fin:1,ajustes:1,mesa:1,conta:2,folha:3};
  if((nivel[k]||0)<(nivel[anterior]||0)){navPopping=true;history.back();setTimeout(function(){navPopping=false},0);return}
  history.pushState({nav:k},'');
}
addEventListener('popstate',function(){
  if(navPopping)return;
  navPopping=true;
  if(ui.sheet)closeSheet();
  else if(ui.mesa!==null&&ui.dtab==='res'){ui.dtab='prod';renderDetail()}
  else if(ui.mesa!==null)backToMesas();
  else if(ui.tab!=='mesas'){ui.tab='mesas';renderMain();window.scrollTo(0,0)}
  navKeyAtual=navKey();
  setTimeout(function(){navPopping=false},0);
});

function renderMain(){
  var y=window.scrollY;
  try{
    var h = ui.tab==='fin'? finHTML() : ui.tab==='ajustes'? ajustesHTML() : mesasHTML();
    $('#view').innerHTML=h;
    renderNav();typeof navSync==="function"&&navSync();
    window.scrollTo(0,y);
  }catch(err){
    console.error(err);
    var v=$('#view');
    if(v) v.innerHTML='<div class="wrap"><h1 class="h1">Mesas</h1><p class="warn">Não consegui desenhar esta tela, mas os pedidos continuam salvos neste aparelho.</p></div>';
    try{renderNav()}catch(e2){}
  }
}
function tipoIndicador(m){
  var t=mesaTipo(m);
  if(t==='delivery') return '<i class="tipo-ind" aria-hidden="true">'+IC.truck+'</i>';
  if(t==='retirada') return '<i class="tipo-ind" aria-hidden="true">'+IC.bag+'</i>';
  return '';
}
/* aviso em linha única (v32): o aviso é uma linha de texto colorida e a ação, um botão redondo.
   Turquesa com seta = passar ao caixa. Vermelho com check = confirmar servida, entregue ou retirado. */
var IC_PASSAR=svg('<path d="M5 12h14" /> <path d="m12 5 7 7-7 7" />');
var IC_FEITO=svg('<path d="M20 6 9 17l-5-5" />');
function atrasoLegenda(tipo){
  if(tipo==='delivery') return 'Entrega atrasada há';
  if(tipo==='retirada') return 'Retirada atrasada há';
  return 'Sem servir há';
}
/* M-11: aviso esmaece só na primeira aparição (por mesa e contexto);
   tick de 20s e re-render não repetem. Sem pulso. */
var avisoVisto={};
function avisoChave(m,late,lb){return m.n+':'+(late?'A':'')+(lb?'L'+lb.n:'')}
function pruneAvisos(){
  var atuais={};
  S.mesas.forEach(function(m){var late=atrasada(m),lb=lembrete(m);if(late||lb) atuais[avisoChave(m,late,lb)]=1});
  Object.keys(avisoVisto).forEach(function(k){if(!atuais[k.split('|')[0]]) delete avisoVisto[k]});
}
function seedAvisos(){
  S.mesas.forEach(function(m){var late=atrasada(m),lb=lembrete(m);if(late||lb){var k=avisoChave(m,late,lb);avisoVisto[k+'|lista']=1;avisoVisto[k+'|mesa']=1}});
}
/* notificações em segundo plano (v1.3.0): mesmos avisos da mesa,
   uma vez por aviso, só com o app fora da tela; vibra dois pulsos. */
var notifVisto={};
function notifTexto(m,late,lb){
  var partes=[];
  if(lb) partes.push(lb.n+(lb.n===1?' item':' itens')+' sem passar há '+durCurta(lb.desde));
  if(late) partes.push(atrasoLegenda(mesaTipo(m)).toLowerCase()+' há '+durCurta(mesaPassadoEm(m)));
  return {titulo:'Mesa '+m.n,corpo:partes.join(' · ')};
}
function notifEnviar(m,late,lb){
  try{
    if(!('Notification' in window)||Notification.permission!=='granted') return;
    var t=notifTexto(m,late,lb);
    if(navigator.vibrate) navigator.vibrate([200,100,200]);
    var op={body:t.corpo,tag:'le-garcom-mesa-'+m.n,icon:'icons/icon-192.png',
      badge:'icons/icon-192.png',vibrate:[200,100,200],data:{mesa:m.n}};
    if(navigator.serviceWorker&&navigator.serviceWorker.ready){
      navigator.serviceWorker.ready.then(function(reg){reg.showNotification(t.titulo,op)}).catch(function(){});
    }else new Notification(t.titulo,op);
  }catch(e){}
}
function notifSeed(){
  S.mesas.forEach(function(m){var late=atrasada(m),lb=lembrete(m);
    if(late||lb) notifVisto[avisoChave(m,late,lb)]=1});
}
function notifChecar(){
  var atuais={};
  S.mesas.forEach(function(m){
    var late=atrasada(m),lb=lembrete(m);
    if(!late&&!lb) return;
    var k=avisoChave(m,late,lb);
    atuais[k]=1;
    if(notifVisto[k]) return;
    notifVisto[k]=1;
    if(S.cfg.notif&&document.hidden) notifEnviar(m,late,lb);
  });
  Object.keys(notifVisto).forEach(function(k){if(!atuais[k]) delete notifVisto[k]});
}
function avisoPartes(m,ctx){
  var lb=lembrete(m), late=atrasada(m);
  if(!lb&&!late) return null;
  var chave=avisoChave(m,late,lb)+'|'+(ctx||'lista'), nova=!avisoVisto[chave];
  avisoVisto[chave]=1;
  var tipo=mesaTipo(m), txt=atrasoTextos(tipo), cap='', btns='';
  var tempo=function(t){return '<span data-since="'+t+'" data-fmt="curta">'+durCurta(t)+'</span>'};
  if(late){
    cap+='<span class="cap-late">'+atrasoLegenda(tipo)+' '+tempo(mesaPassadoEm(m))+'</span>';
    btns+='<button type="button" class="mr-b late" data-act="mesa-servida" data-n="'+m.n+'" aria-label="Marcar mesa '+m.n+' como '+txt.btn.toLowerCase()+'" title="'+txt.btn+'">'+IC_FEITO+'</button>';
  }
  if(lb){
    cap+='<span class="cap-pass">Sem passar há '+tempo(lb.desde)+'</span>';
    btns+='<button type="button" class="mr-b pass" data-act="passar-mesa" data-n="'+m.n+'" aria-label="Passar ao caixa os itens da mesa '+m.n+'" title="Passar ao caixa">'+IC_PASSAR+'</button>';
  }
  return {cap:'<span class="mr-cap'+(nova?' aviso-nova':'')+'">'+cap+'</span>',btns:'<div class="mr-btns'+(nova?' aviso-nova':'')+'">'+btns+'</div>'};
}
function mesaRow(m){
  var names=m.comandas.map(function(c){return c.nome.trim()}).filter(Boolean).join(' · ')||'Sem nome';
  var total=fmt(mesaTotal(m)), tempo=dur(m.aberta);
  var tipo=mesaTipo(m), late=atrasada(m), lb=lembrete(m);
  var est=mesaEstadoLista(m,late,lb), av=avisoPartes(m,'lista');
  var aria='Mesa '+m.n+', '+names+', '+est.sub+(late?', possível atraso':'')+(lb?', itens aguardando passar':'')+', '+total+', aberta há '+tempo;
  /* v44.37.0: número neutro (est-* só marca o estado) e ponto + palavra no
     subtexto; sem faixa Servida/Desfazer no cartão — desfazer a servida é
     pelo seletor de estado dentro da mesa (pílula do topo > Aberta). Com
     aviso, o total desce para a segunda linha e o botão redondo ocupa a
     direita, como antes. */
  return '<div class="mesa-card'+(late?' late':'')+(ui.mesaNova===m.n?' nova':'')+'">'+
  '<div class="mr-line'+(av?' mr-act':'')+'">'+
  '<button class="mesa-row" data-act="open-mesa" data-n="'+m.n+'" aria-label="'+esc(aria)+'">'+
    '<span class="mr-num est-'+est.k+'">'+P2(m.n)+(tipo!=='local'?tipoIndicador(m):'')+'</span>'+
    '<span class="mr-body"><b class="mr-name">'+esc(names)+'</b>'+
      (av
        ?'<span class="mr-sub mr-sub-av est-'+est.k+'"><i class="est-dot" aria-hidden="true"></i><span class="mr-sub-tx">'+esc(est.sub)+' ·</span> <span class="mr-total">'+total+'</span></span>'+av.cap+'</span>'
        :'<span class="mr-sub est-'+est.k+'"><i class="est-dot" aria-hidden="true"></i><span class="mr-sub-tx">'+esc(est.sub)+'</span></span></span>'+
         '<span class="mr-right"><b class="mr-total">'+total+'</b><span class="mr-time" data-since="'+(m.aberta||'')+'">'+tempo+'</span></span>')+
  '</button>'+
  (av?av.btns:'')+
  '</div>'+
  '</div>';
}
function mesasHTML(){
  pruneAvisos(); /* M-11: aviso que saiu pode esmaecer se voltar */
  var r=resumoSalao(S.mesas), mp=moneyParts(r.aberto), total=S.mesas.length;
  var abertas=mesasAbertas(S.mesas,S.cfg.ordem,S.cfg,Date.now());
  var livres=S.mesas.filter(function(m){return m.status==='livre'}).sort(function(a,b){return a.n-b.n});
  var occ=''; for(var i=0;i<total;i++) occ+='<i'+(i<r.abertas?' class="on"':'')+'></i>';
  var h='<div class="wrap">'+
    '<div class="scr-head"><div><div class="scr-eyebrow">'+esc(dataCabecalho(new Date()))+'</div><h1 class="scr-title">Le\' Gar\u00e7om</h1></div>'+
      '<div class="scr-actions">'+
      '<button class="circle-btn prim" data-act="open-novo" aria-label="Novo pedido">'+IC.plus+'</button></div></div>'+
    (persistOk?'':'<p class="warn">Este navegador n\u00e3o est\u00e1 guardando os dados. Os pedidos somem se a p\u00e1gina for fechada.</p>')+
    '<section class="sum-card"><div class="sum-label">Em aberto agora</div>'+
      '<div class="sum-value">'+mp.r+'<small class="sum-cents">'+mp.c+'</small></div>'+
      '<div class="sum-stats"><div class="sum-stat"><b>'+P2(r.abertas)+'</b><span>abertas</span></div><div class="sum-stat"><b>'+P2(r.livres)+'</b><span>livres</span></div><div class="sum-stat"><b>'+moneyInt(r.media)+'</b><span>m\u00e9dia</span></div></div>'+
      '<div class="occ-row"><span>OCUPA\u00c7\u00c3O</span><span>'+r.abertas+' / '+total+'</span></div><div class="occ-bar" aria-hidden="true">'+occ+'</div></section>'+
    esgBannerHTML()+
    (r.abertas===0
      ? '<div class="empty-card"><b>Sal\u00e3o tranquilo</b></div>'
      : '<div class="sec-row"><h2 class="sec-label">ABERTAS</h2><button class="circle-btn" data-act="open-ordem" aria-label="Ordenar mesas abertas. Atual: '+(S.cfg.ordem==='recentes'?'mais recentes primeiro':S.cfg.ordem==='atrasos'?'atrasos primeiro':'mais antigas primeiro')+'">'+IC_ORDEM+'</button></div><div class="mesa-list">'+abertas.map(mesaRow).join('')+'</div>')+
    (livres.length?'<h2 class="sec-label">LIVRES</h2><div class="livres g4">'+livres.map(function(m){return '<button class="livre-dot est-livre" data-act="open-mesa" data-n="'+m.n+'" aria-label="Mesa '+m.n+', livre">'+m.n+'</button>'}).join('')+'</div>':'')+
  '</div>';
  ui.mesaNova=null;
  return h;
}
/* v44.9 — Avisos na mesa no mesmo padrão das taxas/virada: linha única,
   tocar na linha liga/desliga, tocar no valor abre a folha padronizada (v44.8).
   Desligado não mostra valor nem abre a folha (interruptor + linha apagada dizem); o tempo fica guardado. */
function ajAvisoRowHTML(kind){
  var a=S.cfg[kind], on=a.ligado!==false;
  var tit=kind==='lembrete'?'Passar ao caixa':'Poss\u00edvel atraso';
  var val=avisoFmt(a.min);
  var h='<button type="button" class="aj-row'+(on?'':' off')+'" data-act="'+kind+'-toggle" role="switch" aria-checked="'+on+'" aria-label="'+tit+'">'+
    '<span class="aj-ic-sm">'+(kind==='lembrete'?IC.bell:IC.clock)+'</span>'+
    '<span class="aj-tx"><b>'+tit+'</b></span>'+
    (on?'<span class="aj-val" data-act="aj-aviso-open" data-k="'+kind+'" role="button" tabindex="0" aria-label="Alterar valor: '+val+'">'+val+' \u203a</span>':'')+
    '<span class="switch'+(on?' on':'')+'" aria-hidden="true"><i></i></span></button>';
  return {chave:kind==='lembrete'?'avisos na mesa passar ao caixa lembrar servida':'avisos na mesa poss\u00edvel atraso avisar atraso', html:h};
}
function ajNotifRowHTML(){
  var on=S.cfg.notif===true;
  var h='<button type="button" class="aj-row'+(on?'':' off')+'" data-act="notif-toggle" role="switch" aria-checked="'+on+'" aria-label="Notificações">'+
    '<span class="aj-ic-sm">'+IC.bell+'</span>'+
    '<span class="aj-tx"><b>Notificações</b></span>'+
    '<span class="switch'+(on?' on':'')+'" aria-hidden="true"><i></i></span></button>';
  return {chave:'notificações notificacao vibração vibrar aviso segundo plano',html:h};
}
/* ---------- Ajustes v42: linhas diretas, busca, Backup primeiro ---------- */
function backupResumoAtual(){
  var m=syncMetaGet();
  return backupResumo({conectado:!!CU, email:CU?CU.email:'', ultimoSync:cloudLastAt||0, sujo:!!(m&&m.dirty)});
}
function paintBackupCard(){
  var p=$('#bk-pill'), s=$('#bk-sub');
  if(!p&&!s) return;
  var r=backupResumoAtual();
  if(p){p.textContent=r.pill;p.className='aj-pill '+r.pillCls}
  if(s) s.textContent=r.sub;
}
function backupCardHTML(){
  var r=backupResumoAtual();
  return '<button type="button" class="aj-card aj-bk" data-act="open-backup" aria-label="Backup. '+esc(r.sub)+'">'+
    '<span class="aj-ic">'+IC.backup+'</span>'+
    '<span class="aj-tx"><b>Backup <span class="aj-pill '+r.pillCls+'" id="bk-pill">'+r.pill+'</span></b><small id="bk-sub">'+esc(r.sub)+'</small></span>'+
    '<span class="chev">›</span></button>';
}
function ajRowHTML(o){
  return '<button type="button" class="aj-row" data-act="'+o.act+'">'+
    '<span class="aj-ic-sm">'+o.ic+'</span>'+
    '<span class="aj-tx"><b>'+o.titulo+'</b>'+(o.sub?'<small>'+o.sub+'</small>':'')+'</span>'+
    '<span class="aj-val">'+o.valor+'</span><span class="chev">›</span></button>';
}
/* v43 — linha única da taxa: o valor abre a folha; tocar na linha (fora do valor) liga/desliga.
   O valor é um span com data-act dentro do botão da linha: o clique usa closest('[data-act]'),
   então o toque no valor abre a folha sem disparar o toggle junto. Desligada, mostra só
   valor some e não abre a folha (interruptor + linha apagada dizem). */
function ajTaxaRowHTML(kind){
  var on=kind==='taxa'?S.cfg.taxaOn!==false:S.cfg.deliveryOn!==false;
  var tit=kind==='taxa'?'Taxa da maquininha':'Taxa do delivery';
  var val=kind==='taxa'?taxaRotulo(S.cfg):entregaRotulo(S.cfg);
  var open=kind==='taxa'?'aj-taxa-open':'aj-del-open';
  var h='<button type="button" class="aj-row'+(on?'':' off')+'" data-act="'+(kind==='taxa'?'taxa-toggle':'delivery-toggle')+'" role="switch" aria-checked="'+on+'" aria-label="'+tit+'">'+
    '<span class="aj-ic-sm">'+(kind==='taxa'?IC.card:IC.truck)+'</span>'+
    '<span class="aj-tx"><b>'+tit+'</b></span>'+
    (on?'<span class="aj-val" data-act="'+open+'" role="button" tabindex="0" aria-label="Alterar valor: '+val+'">'+val+' ›</span>':'')+
    '<span class="switch'+(on?' on':'')+'" aria-hidden="true"><i></i></span></button>';
  return {chave:tit+' '+val+' taxa'+(kind==='taxa'?' credito cartao':' entrega'), html:h};
}
/* v43 — Virada do expediente com liga/desliga, mesmo padrão das taxas. */
function ajViradaRowHTML(){
  var on=S.cfg.viradaOn!==false;
  var h='<button type="button" class="aj-row'+(on?'':' off')+'" data-act="virada-toggle" role="switch" aria-checked="'+on+'" aria-label="Virada do expediente">'+
    '<span class="aj-ic-sm">'+IC.clock+'</span>'+
    '<span class="aj-tx"><b>Virada do expediente</b></span>'+
    (on?'<span class="aj-val" data-act="aj-virada-open" role="button" tabindex="0" aria-label="Alterar hora da virada: '+viradaFmt(S.cfg.virada)+'">'+viradaFmt(S.cfg.virada)+' ›</span>':'')+
    '<span class="switch'+(on?' on':'')+'" aria-hidden="true"><i></i></span></button>';
  return {chave:'virada do expediente hora dia caixa', html:h};
}
/* v44.10 — Quantidade de mesas na forma A, morando na seção SALÃO (sem toggles):
   linha padrão ícone+título+valor, sem switch; tocar abre a folha padronizada. */
function ajMesasRowHTML(){
  return {chave:'quantidade de mesas salão',
    html:'<button type="button" class="aj-row" data-act="aj-mesas-open" aria-label="Quantidade de mesas: '+S.mesas.length+'">'+
    '<span class="aj-ic-sm">'+IC.grid+'</span>'+
    '<span class="aj-tx"><b>Quantidade de mesas</b></span>'+
    '<span class="aj-val">'+S.mesas.length+' ›</span></button>'};
}
function ajustesRowsHTML(){
  var q=ui.ajQ||'';
  function grupo(rot,itens){
    var vis=itens.filter(function(it){return ajMatch(q,it.chave)});
    if(q&&!vis.length) return '';
    return (rot?'<h2 class="sec-label">'+rot+'</h2>':'')+vis.map(function(it){return it.html}).join('');
  }
  var h=grupo('BACKUP',[{chave:'backup nuvem conta google sincronizar',html:backupCardHTML()}]);
  h+=grupo('SALÃO',[ajMesasRowHTML()]);
  var nEsg=esgContagem();
  h+=grupo('CARDÁPIO',[
    {chave:'produtos cardápio esgotados',html:ajRowHTML({ic:IC.receipt,titulo:'Produtos',valor:nProdutos()+' · '+CATS.length+' cat.'+(nEsg?' · '+nEsg+(nEsg===1?' esgotado':' esgotados'):''),act:'aj-prods'})},
    {chave:'esgotados indisponiveis marcar',html:ajRowHTML({ic:IC.ban,titulo:'Esgotados',valor:String(nEsg),act:'aj-esgotados'})},
    {chave:'atalhos de produtos mais pedidos personalizados',html:ajRowHTML({ic:IC.plus,titulo:'Atalhos de produtos',valor:S.cfg.topModo==='fav'?'Personalizados':'Mais pedidos',act:'aj-favs'})},
    {chave:'observações rápidas',html:ajRowHTML({ic:IC.pen,titulo:'Observações rápidas',valor:String((S.cfg.atalhos||[]).length),act:'aj-obs'})}
  ]);
  h+=grupo('CAIXA E EXPEDIENTE',[
    ajTaxaRowHTML('taxa'),
    ajViradaRowHTML(),
    ajTaxaRowHTML('delivery')
  ]);
  h+=grupo('AVISOS NA MESA',[ajAvisoRowHTML('lembrete'),ajAvisoRowHTML('atraso'),ajNotifRowHTML()]);
  if(q&&!h) return '<p class="empty">Nada nos ajustes com esse nome.</p>';
  return h;
}
function ordemHTML(){
  var o=S.cfg.ordem, opts=[['antigas','Mais antigas primeiro'],['recentes','Mais recentes primeiro'],['atrasos','Atrasos primeiro']];
  return sheetHead('Ordenar mesas abertas')+
    '<div class="s-body"><h2 class="sec-label">ORDENAR POR</h2><div class="ord-list" role="radiogroup" aria-label="Ordenar por">'+
    opts.map(function(x){var on=o===x[0];return '<button type="button" role="radio" aria-checked="'+on+'" class="ord-opt'+(on?' on':'')+'" data-act="ordem-set" data-v="'+x[0]+'"><i class="ord-ring">'+(on?IC_TICK:'')+'</i><span><b>'+x[1]+'</b></span></button>'}).join('')+'</div></div>';
}
/* ---------- Ajustes: folha de valor padronizada (v44.8; mesas na v44.10) ----------
   Uma folha só para taxa, delivery, virada, avisos e quantidade de mesas: − valor + e Aplicar;
   tocar no valor (sem sublinhado) abre a digitação manual com seletor de
   formato. Trocar o formato muda o significado (% <-> R$, min <-> h). */
function avisoFmt(min){return min>=60&&min%60===0?(min/60)+' h':min+' min'}
function ajvTitulo(campo){
  return campo==='taxa'?'Taxa da maquininha':campo==='delivery'?'Taxa do delivery':
    campo==='virada'?'Virada do expediente':campo==='mesas'?'Quantidade de mesas':
    campo==='lembrete'?'Passar ao caixa':'Possível atraso';
}
function ajvFmts(campo){
  if(campo==='taxa'||campo==='delivery') return [['pct','%'],['brl','R$']];
  if(campo==='lembrete'||campo==='atraso') return [['min','min'],['h','h']];
  if(campo==='mesas') return [['qtd','Quantidade']];
  return [['hora','Horário']];
}
function ajvLimites(campo,fmt){
  if(campo==='virada') return [0,720];
  if(campo==='lembrete') return [1,60];
  if(campo==='atraso') return [5,180];
  if(campo==='mesas') return [1,99];
  return fmt==='pct'?[0,50]:[0,100000];
}
function ajvPasso(campo,fmt){
  if(campo==='virada') return 30;
  if(campo==='lembrete') return fmt==='h'?30:1;
  if(campo==='atraso') return fmt==='h'?30:5;
  if(campo==='mesas') return 1;
  return fmt==='pct'?0.5:50;
}
function ajvClamp(campo,fmt,v){
  var l=ajvLimites(campo,fmt);
  v=Math.max(l[0],Math.min(l[1],v));
  return fmt==='pct'?Math.round(v*10)/10:Math.round(v);
}
function ajvValorFmt(campo,fm,v){
  if(fm==='pct') return pctFmt(v)+'%';
  if(fm==='brl') return fmt(v);
  if(fm==='hora') return viradaFmt(v);
  if(fm==='h') return pctFmt(Math.round(v/6)/10)+' h';
  if(fm==='qtd') return String(v);
  return v+' min';
}
function ajvRawDe(campo,fmt,v){
  if(fmt==='brl') return inputMoney(v);
  if(fmt==='hora') return viradaFmt(v);
  if(fmt==='h') return String(Math.round(v/6)/10).replace('.',',');
  return String(v).replace('.',',');
}
function ajvParse(campo,fmt,raw){
  raw=String(raw||'').trim();
  if(fmt==='hora'){
    var m=raw.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if(!m) return null;
    var tot=(+m[1])*60+(+(m[2]||0));
    return tot<=720?tot:null;
  }
  if(fmt==='brl'){return /^\d/.test(raw.replace(/^R\$\s*/i,''))?parseMoney(raw):null}
  var n=parseFloat(raw.replace(/\./g,'').replace(',','.'));
  if(isNaN(n)||n<0) return null;
  if(fmt==='h') return Math.round(n*60);
  if(fmt==='min'||fmt==='qtd') return Math.round(n);
  return n;
}
function ajvAbre(campo){
  var cfg=S.cfg, fmt, v;
  if(campo==='taxa'){fmt=cfg.taxaFmt;v=fmt==='brl'?cfg.taxaFixa:cfg.taxa}
  else if(campo==='delivery'){fmt=cfg.deliveryFmt;v=fmt==='pct'?cfg.deliveryPct:cfg.delivery}
  else if(campo==='virada'){fmt='hora';v=cfg.virada}
  else if(campo==='mesas'){fmt='qtd';v=S.mesas.length}
  else{fmt='min';v=cfg[campo].min}
  openSheet({type:'aj-valor',campo:campo,fmt:fmt,v:v,edit:false,raw:'',err:''});
}
function ajValorHTML(sh){
  var campo=sh.campo, fmts=ajvFmts(campo), h=sheetHead(ajvTitulo(campo),'close-sheet')+'<div class="s-body">';
  if(sh.edit){
    h+='<div class="ajv-edit"><input class="input ajv-in" id="ajvRaw" data-bind="sh.raw" inputmode="decimal" value="'+esc(sh.raw)+'" aria-label="'+ajvTitulo(campo)+'" autocomplete="off">'+
      (fmts.length>1?'<div class="seg ajv-seg" role="group" aria-label="Formato">'+fmts.map(function(f){
        return '<button type="button" data-act="ajv-fmt" data-f="'+f[0]+'" aria-pressed="'+(sh.fmt===f[0])+'" class="'+(sh.fmt===f[0]?'on':'')+'">'+f[1]+'</button>';
      }).join('')+'</div>':'')+'</div>';
  }else{
    h+='<div class="ajv-step"><button type="button" data-act="ajv-step" data-d="-1" aria-label="Diminuir">\u2212</button>'+
      '<button type="button" class="ajv-val" data-act="ajv-edit" aria-label="Digitar valor: '+ajvValorFmt(campo,sh.fmt,sh.v)+'">'+ajvValorFmt(campo,sh.fmt,sh.v)+'</button>'+
      '<button type="button" data-act="ajv-step" data-d="1" aria-label="Aumentar">+</button></div>';
  }
  if(sh.err) h+='<p class="err" role="alert">'+esc(sh.err)+'</p>';
  return h+'</div><div class="s-foot"><button class="btn prim wide" data-act="ajv-aplicar">Aplicar</button></div>';
}
function ajvAplica(sh){
  var campo=sh.campo, v=sh.v;
  if(sh.edit){
    v=ajvParse(campo,sh.fmt,sh.raw);
    if(v===null){sh.err=sh.fmt==='hora'?'Hora inválida. A virada vai até 12:00.':'Informe um valor válido.';renderSheet();return}
    v=ajvClamp(campo,sh.fmt,v);
  }
  var cfg=S.cfg;
  if(campo==='taxa'){
    cfg.taxaFmt=sh.fmt;
    if(sh.fmt==='brl') cfg.taxaFixa=v; else cfg.taxa=v;
    TAXA=taxaVigente(cfg); TAXAFIXA=taxaFixaVigente(cfg);
    save();closeSheet();renderMain();toast('Taxa da maquininha: '+taxaRotulo(cfg),'info');
  }else if(campo==='delivery'){
    cfg.deliveryFmt=sh.fmt;
    if(sh.fmt==='pct') cfg.deliveryPct=v; else cfg.delivery=v;
    save();closeSheet();renderMain();toast('Taxa do delivery: '+entregaRotulo(cfg),'info');
  }else if(campo==='mesas'){
    /* Reduzir é atômico: confere antes se todas as mesas que sairiam estão
       livres (mesma regra de mesasMudar); se alguma está em uso, nada muda
       e o erro fica na folha — sem remoção parcial silenciosa. */
    if(v<S.mesas.length){
      for(var i=S.mesas.length-1;i>=v;i--){
        var m=S.mesas[i];
        if(m.status!=='livre'||m.comandas.some(function(z){return z.itens.length||z.pagamentos.length||(z.nome||'').trim()})){
          sh.err='A Mesa '+m.n+' está em uso. Finalize ou libere antes de remover.';
          renderSheet();return;
        }
      }
    }
    while(S.mesas.length<v) mesasMudar(S,1);
    while(S.mesas.length>v) mesasMudar(S,-1);
    save();closeSheet();renderMain();toast('Quantidade de mesas: '+S.mesas.length,'info');
  }else if(campo==='virada'){
    cfg.virada=v; VIRADA=viradaVigente(cfg); lastDay=dayStart(Date.now());
    save();closeSheet();renderMain();toast('Virada do expediente: '+viradaFmt(v),'info');
  }else{
    cfg[campo].min=v;
    save();closeSheet();renderMain();toast(ajvTitulo(campo)+': '+avisoFmt(v),'info');
  }
}
function ajustesHTML(){
  return '<div class="wrap"><div class="scr-head"><div><div class="scr-eyebrow">Seu salão</div><h1 class="scr-title">Ajustes</h1></div></div>'+
    '<div class="cf-search">'+IC.lupa+'<label class="sr-only" for="ajQ">Buscar nos ajustes</label><input id="ajQ" type="search" data-bind="ajq" placeholder="Buscar nos ajustes" autocomplete="off" value="'+esc(ui.ajQ||'')+'"></div>'+
    '<div id="ajBody">'+ajustesRowsHTML()+'</div>'+
    (persistOk?'':'<p class="warn">Este navegador não está guardando os dados. Os pedidos somem se a página for fechada.</p>')+
  '</div>';
}
var FIN_LAB={ontem:'Ontem',hoje:'Hoje',semana:'Semana',mes:'Mês',periodo:'Período'};
var FIN_VAZIO={ontem:'ontem',hoje:'hoje',semana:'nesta semana',mes:'neste mês',periodo:'neste período'};
/* v44.34.0: teto de cartões desenhados de uma vez na Finalizadas (período
   longo/busca global podem ter anos de histórico); "Mostrar mais" soma
   outro lote. Contagens e totais sempre são da lista inteira. */
var FIN_LOTE=100;
function finList(f,per){
  var R=finRange(f,null,per);
  return S.fin.filter(function(x){return x.fechada>=R.ini&&x.fechada<R.fim}).sort(function(a,b){return b.fechada-a.fechada});
}
function finCard(x){
  var open=ui.finOpen===x.id;
  var abre=open&&ui.finAnim===x.id; if(abre) ui.finAnim=null; /* M-09: uma vez */
  var names=x.comandas.map(function(c){return c.nome.trim()}).filter(Boolean).join(' · ')||'Sem nome';
  var t=x.comandas.reduce(function(s,c){return s+total(c)},0);
  var body='';
  if(open){
    body=x.comandas.map(function(c,ci){
      return '<div class="cmd-line"><div class="row2"><b>'+esc(c.nome.trim()||('Comanda '+(ci+1)))+(c.tipo&&c.tipo!=='local'?' · '+tipoLab(c.tipo):'')+'</b><b>'+fmt(total(c))+'</b></div>'+
        c.itens.map(function(i){return '<div class="line"><span>'+i.qtd+'× '+esc(i.nome)+(i.det?' · '+esc(i.det):'')+(i.obs?' · Obs: '+esc(i.obs):'')+'</span><span>'+fmt(i.unit*i.qtd)+'</span></div>'}).join('')+
        c.ajustes.map(function(a){return '<div class="line"><span>'+(a.tipo==='desc'?'Desconto':'Adicional')+(a.rot?' · '+esc(a.rot):'')+'</span><span>'+(a.tipo==='desc'?'−':'+')+fmt(ajusteVal(c,a))+'</span></div>'}).join('')+
        c.pagamentos.map(function(p){return '<div class="line" style="color:var(--c-conta)"><span>'+esc(p.quem||'Pagamento')+' · '+METODOS[p.metodo]+(p.taxa?' (taxa '+fmt(p.taxa)+')':'')+'</span><span>'+fmt(p.valor+p.taxa)+'</span></div>'}).join('')+
      '</div>';
    }).join('');
  }
  return '<button class="card tap" data-act="fin-toggle" data-id="'+x.id+'">'+
    '<div class="row2"><span class="m-num">Mesa '+x.n+'</span><b class="big-n">'+fmt(t)+'</b></div>'+
    '<div class="row2 dim" style="margin-top:4px"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(names)+'</span><span style="flex:none">'+hhmm(x.fechada)+(x.aberta?' · '+Math.max(1,Math.round((x.fechada-x.aberta)/60000))+' min':'')+'</span></div>'+(open?'<div class="fin-body'+(abre?' abre':'')+'">'+body+'</div>':'')+'</button>'+
    (open?'<button class="btn prim wide pdf-btn" data-act="fin-pdf" data-id="'+x.id+'">'+IC.pdf+' Gerar PDF do resumo</button>':'');
}
/* a comanda é a unidade do filtro de pagamento: ela conta quando tem
   pagamento no método filtrado (sem filtro, toda comanda conta) */
function finComandaMet(c,met){
  return !met||(c.pagamentos||[]).some(function(p){return p.metodo===met});
}
function finMatch(x){
  var met=ui.finMet||'';
  var q=norm(ui.finQ||'').trim();
  /* busca por nome + filtro: nome e método têm de estar na MESMA comanda —
     mesa mista (Renata no dinheiro + Paulo no pix) não entra na busca
     "renata" com filtro Pix só porque o Paulo pagou no pix */
  if(q&&x.comandas.some(function(c){return finCasaNome(c,q)}))
    return x.comandas.some(function(c){return finCasaNome(c,q)&&finComandaMet(c,met)});
  if(met&&!x.comandas.some(function(c){return finComandaMet(c,met)})) return false;
  if(!q) return true;
  var names=x.comandas.map(function(c){return c.nome||''}).join(' ');
  var pays=x.comandas.map(function(c){return (c.pagamentos||[]).map(function(p){return METODOS[p.metodo]||''}).join(' ')}).join(' ');
  var blob=norm(String(x.n)+' '+names+' '+pays+' '+hhmm(x.fechada));
  return blob.indexOf(q)>=0;
}
/* v44.34.0 busca por cliente: "pedido" = mesa finalizada com comanda cujo
   nome casa com a busca (sem acento) E, com filtro de pagamento ativo,
   essa mesma comanda tem pagamento no método filtrado; o valor do cliente
   soma SÓ essas comandas (mesa mista: a do outro cliente — ou a dele em
   outro método — fica fora do total, mas o cartão continua mostrando a
   mesa inteira ao expandir). Sem nome casando (busca por
   mesa/horário/pagamento), devolve null: busca comum, sem cartão de
   cliente inventado. Sem filtro, idêntico ao comportamento sem método. */
function finCasaNome(c,q){
  var n=(c.nome||'').trim();
  return !!q&&!!n&&norm(n).indexOf(q)>=0;
}
function finCliente(list,q,now,met){
  if(!q) return null;
  if(met===undefined) met=ui.finMet||'';
  var pedidos=0,totalCli=0,desde=null,conta={},ordem=[];
  list.forEach(function(x){
    var casam=x.comandas.filter(function(c){return finCasaNome(c,q)&&finComandaMet(c,met)});
    if(!casam.length) return;
    pedidos++;
    casam.forEach(function(c){
      totalCli+=total(c);
      var n=c.nome.trim();
      if(!conta[n]){conta[n]=0;ordem.push(n)}
      conta[n]++;
    });
    if(desde===null||x.fechada<desde) desde=x.fechada;
  });
  if(!pedidos) return null;
  /* nome exibido: o mais frequente; empate fica com o mais recente
     (a lista vem da mais nova para a mais antiga) */
  var nome=ordem[0];
  ordem.forEach(function(n){if(conta[n]>conta[nome]) nome=n});
  var d=opDate(desde), hoje=opDate(now||Date.now());
  var desdeTxt=MESES_NOME[d.getMonth()].toLowerCase()+(d.getFullYear()!==hoje.getFullYear()?' de '+d.getFullYear():'');
  return {q:q,met:met,nome:nome,pedidos:pedidos,total:totalCli,
    ticket:Math.round(totalCli/pedidos),desde:desde,desdeTxt:desdeTxt};
}
/* Agrupa a lista (já da mais nova p/ mais antiga) por mês ou dia do
   expediente. Com cliente, n/total do grupo são os pedidos/valor DELE
   (comandas nome+método); sem cliente, mesas e o total das comandas no
   método filtrado (sem filtro, a mesa inteira, como sempre) — dinheiro
   de outro método não vaza no cabeçalho do grupo. */
function finGrupos(list,modo,cliente,now,met){
  if(met===undefined) met=cliente?cliente.met:(ui.finMet||'');
  var anoAtual=opDate(now||Date.now()).getFullYear(), grupos=[], porChave={};
  list.forEach(function(x){
    var d=opDate(x.fechada), chave, rotulo;
    if(modo==='mes'){
      chave=d.getFullYear()+'-'+d.getMonth();
      rotulo=MESES_NOME[d.getMonth()].toUpperCase()+(d.getFullYear()!==anoAtual?' '+d.getFullYear():'');
    }else{
      chave=pdfDayKey(x.fechada);
      rotulo=pdfDiaCurto(x.fechada);
    }
    var g=porChave[chave];
    if(!g){g={chave:chave,rotulo:rotulo,n:0,total:0,mesas:0,totalMesas:0,itens:[]};porChave[chave]=g;grupos.push(g)}
    g.itens.push(x);
    var noMetodo=x.comandas.filter(function(c){return finComandaMet(c,met)})
      .reduce(function(s,c){return s+total(c)},0);
    g.mesas++; g.totalMesas+=noMetodo;
    if(cliente){
      var casam=x.comandas.filter(function(c){return finCasaNome(c,cliente.q)&&finComandaMet(c,met)});
      if(casam.length){g.n++;g.total+=casam.reduce(function(s,c){return s+total(c)},0)}
    }else{
      g.n++;g.total+=noMetodo;
    }
  });
  return grupos;
}
/* PDF do cliente: só os pedidos encontrados e, dentro de cada mesa, só as
   comandas dele no método filtrado — assim mesas/total/ticket do PDF
   batem com o cartão, sem dinheiro de outro método. */
function finClientePdf(list,q,met){
  if(met===undefined) met=ui.finMet||'';
  var cliente=finCliente(list,q,null,met);
  if(!cliente) return null;
  var lista=[];
  list.forEach(function(x){
    var casam=x.comandas.filter(function(c){return finCasaNome(c,q)&&finComandaMet(c,met)});
    if(casam.length) lista.push(Object.assign({},x,{comandas:casam}));
  });
  return {cliente:cliente,lista:lista};
}
/* PDF do período sob filtro de pagamento: fatia as comandas no método
   (mesa sem nenhuma sai), sem tocar no histórico. Sem filtro, a lista
   inteira, como sempre. */
function finListaMetodo(list,met){
  if(!met) return list;
  var out=[];
  list.forEach(function(x){
    var casam=x.comandas.filter(function(c){return finComandaMet(c,met)});
    if(casam.length) out.push(Object.assign({},x,{comandas:casam}));
  });
  return out;
}
function finClienteInfo(cliente){
  var slug=norm(cliente.nome).replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')||'cliente';
  return {titulo:'Pedidos do cliente',periodo:cliente.nome,slug:'cliente-'+slug,
    bigSize:cliente.nome.length>24?14:20};
}
function expediente(list){
  var o={mesas:list.length,vendido:0,recebido:0,taxa:0,desc:0,itens:{},by:{}};
  Object.keys(METODOS).forEach(function(k){o.by[k]=0});
  list.forEach(function(x){
    x.comandas.forEach(function(c){
      o.vendido+=total(c);
      o.taxa+=taxas(c);
      (c.ajustes||[]).forEach(function(a){if(a.tipo==='desc') o.desc+=ajusteVal(c,a)});
      (c.pagamentos||[]).forEach(function(p){
        var v=(p.valor||0)+(p.taxa||0);
        o.by[p.metodo]=(o.by[p.metodo]||0)+v;
        o.recebido+=v;
      });
      (c.itens||[]).forEach(function(i){
        var it=o.itens[i.nome]||(o.itens[i.nome]={q:0,v:0});
        it.q+=i.qtd||0; it.v+=(i.unit||0)*(i.qtd||0);
      });
    });
  });
  o.top=Object.keys(o.itens).map(function(k){return {n:k,q:o.itens[k].q,v:o.itens[k].v}}).sort(function(a,b){return b.q-a.q||b.v-a.v}).slice(0,5);
  return o;
}
function finCardsHTML(){
  var f=ui.finF||'hoje', q=norm((ui.finQ||'').trim());
  var buscando=!!q, global=buscando&&f!=='periodo';
  /* v44.34.0: nas abas de sempre, digitar procura em TODO o histórico;
     na aba Período, a busca fica dentro do período escolhido */
  var base=global?S.fin.slice().sort(function(a,b){return b.fechada-a.fechada}):finList(f,ui.finPer);
  var list=base.filter(finMatch);
  var cliente=buscando?finCliente(list,q,null,ui.finMet||''):null;
  var h='';
  if(global) h+='<div class="fin-global">Buscando em todo o histórico</div>';
  if(cliente&&global){
    h+='<div class="fin-cli"><div class="row2"><b class="fin-cli-nome">'+esc(cliente.nome)+'</b><b class="fin-cli-tot">'+fmt(cliente.total)+'</b></div>'+
      '<div class="fin-cli-sub"><span>'+cliente.pedidos+(cliente.pedidos===1?' pedido':' pedidos')+' · desde '+esc(cliente.desdeTxt)+'</span><span>ticket médio '+fmt(cliente.ticket)+'</span></div></div>';
  }else if(cliente){
    h+='<div class="fin-faixa"><b>'+esc(cliente.nome)+' · '+cliente.pedidos+(cliente.pedidos===1?' pedido':' pedidos')+' no período</b><b class="fin-cli-tot">'+fmt(cliente.total)+'</b></div>';
  }
  if(!list.length){
    var vazio;
    if(ui.finQ||ui.finMet) vazio='Nenhuma mesa com esse filtro.';
    else if(!S.fin.length) vazio='As mesas fechadas aparecem aqui com todos os pagamentos.';
    else if(f==='periodo') vazio='Nenhuma mesa finalizada neste período.';
    else vazio='Nenhuma mesa finalizada '+FIN_VAZIO[f]+'. As de outros dias continuam guardadas.';
    return h+'<p class="empty">'+vazio+'</p>';
  }
  /* agrupamento: busca global por mês; Período por mês quando cruza meses
     (senão por dia, como Semana/Mês); abas de sempre sem busca, como antes */
  var modo=null;
  if(global) modo='mes';
  else if(f==='periodo'){
    var per=ui.finPer||finPerPadrao();
    modo=per.de.slice(0,7)!==per.ate.slice(0,7)?'mes':'dia';
  }
  else if(f==='semana'||f==='mes') modo='dia';
  var lim=ui.finLim||FIN_LOTE, mostrados=0;
  var desenha=function(x){
    if(mostrados>=lim) return;
    mostrados++; h+=finCard(x);
  };
  if(modo){
    finGrupos(list,modo,cliente,null,ui.finMet||'').forEach(function(g){
      if(mostrados>=lim) return;
      /* grupo só com mesa que casou por número/horário (sem pedido do
         cliente) mostra mesas, não "0 pedidos" */
      var doCliente=cliente&&g.n>0;
      var rot=doCliente?g.n+(g.n===1?' pedido':' pedidos'):g.mesas+(g.mesas===1?' mesa':' mesas');
      /* por dia (Semana/Mês sem busca e Período dentro de um mês) o
         cabeçalho é o .day-h de sempre: data em negrito à esquerda,
         contagem à direita; por mês, o desenho novo aprovado */
      if(modo==='dia')
        h+='<div class="day-h"><b>'+esc(g.rotulo)+'</b><span>'+rot+' · '+fmt(doCliente?g.total:g.totalMesas)+'</span></div>';
      else
        h+='<div class="fin-grupo-h">'+esc(g.rotulo)+' · '+rot+' · '+fmt(doCliente?g.total:g.totalMesas)+'</div>';
      g.itens.forEach(desenha);
    });
  }else list.forEach(desenha);
  if(list.length>mostrados)
    h+='<button type="button" class="btn ghost wide fin-mais" data-act="fin-mais">Mostrar mais · faltam '+(list.length-mostrados)+'</button>';
  if(cliente&&global)
    h+='<button type="button" class="btn prim wide fin-pdf-cli" data-act="fin-pdf-cli">'+IC.pdf+' Gerar PDF do '+esc(cliente.nome.split(' ')[0])+'</button>';
  return h;
}
/* barra do período livre: só De – Até · Trocar (v44.35.1, opção A
   aprovada); os atalhos vivem dentro da folha De–Até */
function finPerBarHTML(){
  var per=ui.finPer||finPerPadrao();
  return '<button type="button" class="fin-per-bar" data-act="fin-per-open" aria-label="Trocar período"><b>'+finDataBR(per.de)+' – '+finDataBR(per.ate)+'</b><span>Trocar</span></button>';
}
function finHTML(){
  var f=ui.finF||'hoje', info=finInfo(f,null,ui.finPer), list=finList(f,ui.finPer), exp=expediente(list);
  var h='<div class="wrap"><h1 class="h1">Mesas finalizadas</h1>'+
    '<div class="seg fin-seg" role="group" aria-label="Período">'+['ontem','hoje','semana','mes','periodo'].map(function(k){return '<button class="'+(f===k?'on':'')+'" data-act="fin-f" data-v="'+k+'" aria-pressed="'+(f===k)+'">'+FIN_LAB[k]+'</button>'}).join('')+'</div>'+
    (f==='periodo'?finPerBarHTML():'')+
    '<div class="card"><div class="h3">'+(f==='hoje'?'Resumo do expediente':f==='periodo'?'Resumo · '+esc(info.curto):'Resumo · '+FIN_LAB[f])+'</div>'+
    '<div class="stats3"><div class="stat3"><b>'+exp.mesas+'</b><span>Mesas</span></div><div class="stat3"><b class="compact">'+fmt(exp.vendido)+'</b><span>Vendido</span></div><div class="stat3"><b class="compact">'+fmt(exp.recebido)+'</b><span>Recebido</span></div></div>'+
    '<div class="pm">'+Object.keys(METODOS).map(function(k){return '<div><span>'+METODOS[k]+'</span><b>'+fmt(exp.by[k]||0)+'</b></div>'}).join('')+'</div>'+
    '<details class="fin-more"><summary>Mais vendidos, descontos e taxas</summary>'+
    (exp.desc?'<div class="tl"><span>Descontos</span><b>−'+fmt(exp.desc)+'</b></div>':'')+
    (exp.taxa?'<div class="tl"><span>Taxas no crédito</span><b>'+fmt(exp.taxa)+'</b></div>':'')+
    '<div class="per-note">'+esc(info.txt)+'</div>'+
    (exp.top.length?'<div class="sec">Mais vendidos</div>'+exp.top.map(function(it){return '<div class="line"><span>'+it.q+'× '+esc(it.n)+'</span><span>'+fmt(it.v)+'</span></div>'}).join(''):'')+
    '</details>'+
    '<button class="btn sm wide" style="margin-top:12px" data-act="fin-pdf-per"'+(list.length?'':' disabled')+'>'+IC.pdf+' Gerar PDF · '+FIN_LAB[f]+'</button></div>'+
    '<div class="fin-search-row"><div class="cf-search">'+IC.lupa+'<input id="finQ" type="search" data-bind="finq" placeholder="Buscar mesa, nome ou horário" autocomplete="off" value="'+esc(ui.finQ||'')+'"></div><button class="flt-btn" data-act="fin-filter-open" aria-label="Abrir filtros" title="Filtros">'+svg('<path d="M3 6h18" /> <path d="M7 12h10" /> <path d="M10 18h4" />')+'</button></div>'+
    '<div id="finList">'+finCardsHTML()+'</div>'+
    (S.fin.length?'<button class="btn ghost sm danger wide" data-act="fin-clear">Apagar todo o histórico</button>':'')+
    (ui.finFiltersOpen?filterPanelHTML('Filtros','FORMA DE PAGAMENTO','fin-filter-outside','fin-filter-inside','fin-filter-close',[['','Todas'],['debito','Débito'],['dinheiro','Dinheiro'],['credito','Crédito'],['pix','Pix']],ui.finMet||'','fin-met','m'):'')+
  '</div>';
  return h;
}

/* folha do período livre: atalhos no topo preenchem De/Até; Aplicar valida */
function finPerHTML(s){
  var a30=finAtalho('30d'), amp=finAtalho('mespassado');
  var igual=function(a){return s.de===a.de&&s.ate===a.ate};
  var chip=function(v,lab,on){return '<button type="button" class="chip'+(on?' on':'')+'" data-act="fin-per-atalho" data-v="'+v+'" aria-pressed="'+!!on+'">'+lab+'</button>'};
  return sheetHead('Período')+'<div class="s-body">'+
    '<div class="chips">'+chip('30d','Últimos 30 dias',igual(a30))+chip('mespassado','Mês passado',igual(amp))+'</div>'+
    '<label class="field"><span>De</span><input id="finDe" type="date" data-bind="sh.de" value="'+esc(s.de||'')+'"></label>'+
    '<label class="field"><span>Até</span><input id="finAte" type="date" data-bind="sh.ate" value="'+esc(s.ate||'')+'"></label>'+
    (s.err?'<p class="err">'+esc(s.err)+'</p>':'')+
    '<button type="button" class="btn prim wide" data-act="fin-per-ok">Aplicar</button></div>';
}

/* ---------- render: tela da mesa ---------- */
function lock(){document.documentElement.classList.toggle('lock',ui.mesa!==null||!!ui.sheet)}
function placeTrack(instant){
  var tr=$('#swipeTrack'); if(!tr) return;
  /* M-01: toque desliza 180ms ease-out (CSS); render e reduced-motion
     posicionam instantâneo, sem animar a partir de um estado velho */
  var seco=instant||semMov();
  if(seco) tr.classList.add('noanim');
  tr.classList.remove('drag');
  tr.style.transform=ui.dtab==='res'?'translateX(-50%)':'translateX(0%)';
  if(seco){ void tr.offsetWidth; tr.classList.remove('noanim'); }
}
function syncTabs(){
  document.querySelectorAll('#dHead .tabs button').forEach(function(btn){
    btn.classList.toggle('on', btn.getAttribute('data-v')===(ui.dtab==='res'?'res':'prod'));
  });
  placeTrack(false);
  var bar=$('#dBar'); if(bar) bar.innerHTML=barHTML();
}

function renderDetail(){
  var d=$('#detail');
  if(ui.mesa===null){d.hidden=true;lock();typeof navSync==="function"&&navSync();return}
  d.hidden=false;
  renderHead();
  var b=$('#dBody');
  var prod=b.querySelector('[data-pane="prod"]');
  var res=b.querySelector('[data-pane="res"]');
  var sp=prod?prod.scrollTop:0, sr=res?res.scrollTop:0;
  if(!prod||!res){
    b.innerHTML='<div class="swipe" id="swipe"><div class="swipe-track" id="swipeTrack"><div class="swipe-pane" data-pane="prod"></div><div class="swipe-pane" data-pane="res"></div></div></div>';
    prod=b.querySelector('[data-pane="prod"]');
    res=b.querySelector('[data-pane="res"]');
  }
  prod.innerHTML=bodyProd();
  res.innerHTML=bodyResumo();
  prod.scrollTop=sp; res.scrollTop=sr;
  placeTrack(true);
  $('#dBar').innerHTML=barHTML();
  lock();typeof navSync==="function"&&navSync();
}
var MORE=svg('<circle cx="12" cy="12" r="1" /> <circle cx="12" cy="5" r="1" /> <circle cx="12" cy="19" r="1" />');
function mesaTemItens(m){return m.comandas.some(function(x){return x.itens.length})}
var IC_EXCLUIR_ITEM=svg('<path d="M11 12H3" /> <path d="M16 6H3" /> <path d="M16 18H3" /> <path d="m19 10-4 4" /> <path d="m15 10 4 4" />');
var IC_SAIR=svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /> <polyline points="16 17 21 12 16 7" /> <line x1="21" x2="9" y1="12" y2="12" />');
/* comanda escolhida no menu: a marcada nas fichas ou, na falta dela, a atual */
function menuCmd(m,s){
  return m.comandas.filter(function(c){return c.id===s.cid})[0]||curCmd();
}
function menuHTML(s){
  var m=curMesa(); if(!m) return '';
  var opt=function(act,ic,txt,cls){return '<button type="button" class="menu-opt'+(cls?' '+cls:'')+'" data-act="'+act+'">'+ic+'<span>'+txt+'</span></button>'};
  var grupo=function(titulo,ops){return ops?'<section class="mm-sec"><h4>'+titulo+'</h4><div class="mm-group">'+ops+'</div></section>':''};
  var multi=m.comandas.length>1, sel=multi?menuCmd(m,s):null;
  var temPassado=multi?sel.itens.some(function(i){return !!i.passado}):mesaTemPassado(m);
  var excluir=temPassado?opt('del-passado-open',IC_EXCLUIR_ITEM,'Excluir item passado'):'';
  var nova=opt('cmd-nova',IC.plus,'Nova comanda');
  var transferir=mesaTemItens(m)?opt('transfer-open',IC.swap,'Transferir mesa'):'';
  var corpo;
  if(multi){
    corpo='<div class="mm-chips" role="group" aria-label="Comanda">'+m.comandas.map(function(c){var on=c.id===sel.id;return '<button type="button" aria-pressed="'+on+'" class="mm-chip'+(on?' on':'')+'" data-act="menu-cmd" data-id="'+c.id+'">'+esc(cmdLabel(m,c))+'</button>'}).join('')+'</div>'+
      grupo('Comanda de '+esc(cmdLabel(m,sel))+' · '+fmt(total(sel)),opt('cmd-nome',PENCIL,'Renomear comanda')+excluir)+
      grupo('Mesa inteira',nova+transferir);
  }else{
    corpo=grupo('Comanda',nova+opt('cmd-nome',PENCIL,'Nome da comanda'))+
      grupo('Mesa e pedido',transferir+excluir);
  }
  return sheetHead('Mesa '+m.n)+'<div class="s-body menu-opts">'+corpo+
    '<div class="mm-group mm-danger">'+opt('free-mesa',IC_SAIR,'Liberar mesa','danger')+'</div></div>';
}
function tipoSheetHTML(){
  var c=curCmd(), cur=(c&&c.tipo)||'local';
  var ds={local:[IC_LOCAL,''],retirada:[IC.bag,''],delivery:[IC.truck,entregaAtiva(S.cfg)?'Adiciona a taxa de entrega · '+entregaRotulo(S.cfg):'Entrega (taxa zerada nos ajustes)']};
  return sheetHead('Tipo do pedido')+'<div class="s-body"><h2 class="sec-label">TIPO</h2><div class="ord-list" role="radiogroup" aria-label="Tipo do pedido">'+
    TIPOS.map(function(t){var on=cur===t[0];return '<button type="button" role="radio" aria-checked="'+on+'" class="ord-opt'+(on?' on':'')+'" data-act="tipo-set" data-t="'+t[0]+'"><i class="ord-ring">'+(on?IC_TICK:'')+'</i><span><b>'+t[1]+'</b>'+(ds[t[0]][1]?'<small>'+ds[t[0]][1]+'</small>':'')+'</span></button>'}).join('')+'</div></div>';
}
function cmdNomeHTML(s){
  var nova=s.mode==='nova';
  return sheetHead(nova?'Nova comanda':'Nome da comanda')+'<div class="s-body">'+
    '<label class="field"><span>'+(nova?'Comanda atual':'Nome')+'</span><input id="cmdAtual" data-bind="sh.atual" value="'+esc(s.atual||'')+'" placeholder="Ex.: Vinícius" autocomplete="off" maxlength="40"></label>'+
    (nova?'<label class="field"><span>Nova comanda</span><input id="cmdNovo" data-bind="sh.nome" value="'+esc(s.nome||'')+'" placeholder="Ex.: Kelven" autocomplete="off" maxlength="40"></label>':'')+
    '<button type="button" class="btn prim wide" data-act="cmd-ok">'+(nova?'Criar comanda':'Salvar')+'</button></div>';
}
function delPassadoHTML(s){
  var m=curMesa(); if(!m) return '';
  var lis=[];
  m.comandas.filter(function(c){return !s.cid||c.id===s.cid}).forEach(function(c){c.itens.forEach(function(i){if(i.passado) lis.push({c:c,i:i})})});
  return sheetHead('Excluir item passado')+'<div class="s-body"><p class="per-note">Estes itens já foram passados ao caixa. Excluir não avisa o caixa.</p><div class="ord-list">'+
    (lis.length?lis.map(function(x){return '<button type="button" class="ord-opt" data-act="del-passado" data-id="'+x.i.id+'"><span><b>'+(x.i.qtd>1?x.i.qtd+'× ':'')+esc(x.i.nome)+'</b><small>'+esc(cmdLabel(m,x.c))+' · '+fmt(x.i.unit*x.i.qtd)+'</small></span></button>'}).join(''):'<p class="per-note">Nenhum item passado.</p>')+'</div></div>';
}
function estadoLabelDe(m){
  var k=mesaEstado(m);
  return (k==='servida')?atrasoTextos(mesaTipo(m)).btn:(k==='livre'?'Sem pedido':ST_LABEL[k]);
}
/* pílula de estado: só vira botão quando há itens (antes disso o estado é fixo) */
function estadoHTML(m){
  var k=mesaEstado(m), lab=estadoLabelDe(m);
  var inner='<i class="est-dot" aria-hidden="true"></i><span class="d-estado">'+esc(lab)+'</span>';
  if(mesaQtd(m)>0) return '<button type="button" class="d-pill est-'+k+'" data-act="estado-open" aria-haspopup="dialog" aria-label="Estado da mesa: '+esc(lab)+'. Toque para alterar">'+inner+IC_CHEV+'</button>';
  return '<span class="d-pill dis est-'+k+'">'+inner+'</span>';
}
function estadoSheetHTML(){
  var m=curMesa(); if(!m) return '';
  var cur=mesaEstado(m), tipo=mesaTipo(m), tx=atrasoTextos(tipo);
  var ops=[
    ['aberta','Aberta','','Lance itens primeiro'],
    ['servida',tx.btn,'','Passe itens ao caixa primeiro'],
    ['conta','Conta','','Lance itens primeiro']
  ];
  return sheetHead('Estado da mesa')+'<div class="s-body"><h2 class="sec-label">ESTADO</h2><div class="ord-list" role="radiogroup" aria-label="Estado da mesa">'+ops.map(function(o){
    var ok=estadoPermitido(m,o[0]), on=cur===o[0];
    return '<button type="button" role="radio" aria-checked="'+on+'" class="ord-opt est-opt est-'+o[0]+(on?' on':'')+'"'+(ok?'':' disabled')+' data-act="estado-set" data-v="'+o[0]+'"><i class="est-dot" aria-hidden="true"></i><span><b>'+o[1]+'</b>'+(ok?'':'<small>'+o[3]+'</small>')+'</span><i class="ord-ring">'+(on?IC_TICK:'')+'</i></button>';
  }).join('')+'</div></div>';
}
var IC_LOCAL=svg('<path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" /> <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /> <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" /> <path d="M2 7h20" /> <path d="M22 7v3a2 2 0 0 1-2 2a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 16 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 12 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 8 12a2.7 2.7 0 0 1-1.59-.63.7.7 0 0 0-.82 0A2.7 2.7 0 0 1 4 12a2 2 0 0 1-2-2V7" />');
var IC_CHEV=svg('<path d="m6 9 6 6 6-6" />');
var IC_CHEV_UP=svg('<path d="m18 15-6-6-6 6" />');
function durHM(t){return dur(t)||'0 min'}
function renderHead(){
  var m=curMesa(); if(!m) return;
  var act=document.activeElement;
  if(act&&act.id==='cmdInline') return; /* não derruba o campo enquanto o nome está sendo digitado */
  var c=curCmd(), tipo=(c&&c.tipo)||'local';
  var multi=m.comandas.length>1;
  if(ui.dtab==='res'){
    var quem=multi?m.comandas.length+' comandas':((c&&c.nome.trim())||(tipo!=='local'?tipoLab(tipo):''));
    $('#dHead').innerHTML='<div class="wrap"><div class="d-top"><div class="d-back-col"><button class="icon-btn" data-act="dtab" data-v="prod" aria-label="Voltar ao pedido">'+IC.back+'</button></div>'+
      '<div class="d-title"><h2 class="d-num">Conta</h2><span class="ct-sub">Mesa '+m.n+(quem?' · '+esc(quem):'')+'</span></div>'+
      '<button class="icon-btn d-xfer" type="button" data-act="mesa-menu" aria-label="Mais opções da mesa" title="Mais opções">'+MORE+'</button></div></div>';
    return;
  }
  var tipoIc=tipo==='delivery'?IC.truck:tipo==='retirada'?IC.bag:IC_LOCAL;
  var cli=multi
    ?'<button type="button" class="d-cli d-cli-multi" data-act="cmd-nome" aria-label="'+m.comandas.length+' comandas. Toque para editar o nome da comanda atual">'+PENCIL+'<span>'+m.comandas.length+' comandas</span></button>'
    :'<div class="d-cli"><label class="sr-only" for="cmdInline">Nome do cliente</label>'+PENCIL+'<input id="cmdInline" type="text" data-bind="cli" value="'+esc(c?c.nome:'')+'" placeholder="Nome do cliente" maxlength="40" autocomplete="off" enterkeyhint="done"></div>';
  $('#dHead').innerHTML='<div class="wrap">'+
    '<div class="d-top">'+
      '<div class="d-back-col"><button class="icon-btn" data-act="back" aria-label="Voltar para as mesas">'+IC.back+'</button></div>'+
      '<div class="d-title"><span class="d-num">Mesa '+m.n+(tipo!=='local'?'<i class="tipo-ind" aria-hidden="true">'+tipoIc+'</i>':'')+'</span></div>'+
      '<button type="button" class="icon-btn" data-act="tipo-open" aria-label="Tipo do pedido: '+tipoLab(tipo)+'" title="Tipo do pedido: '+tipoLab(tipo)+'">'+tipoIc+'</button>'+
      '<button class="icon-btn d-xfer" type="button" data-act="mesa-menu" aria-label="Mais opções da mesa" title="Mais opções">'+MORE+'</button>'+
    '</div>'+
    '<div class="d-row2">'+cli+estadoHTML(m)+'</div>'+
  '</div>';
}
function obsChips(cur){
  var list=S.cfg.atalhos||[];
  if(!list.length) return '';
  return '<div class="chips obs-chips">'+list.map(function(a,i){
    var on=cur&&cur.toLowerCase().indexOf(String(a).toLowerCase())>=0;
    return '<button type="button" class="chip'+(on?' on':'')+'" data-act="obs-chip" data-i="'+i+'">'+esc(a)+'</button>';
  }).join('')+'</div>';
}
function moneyHTML(c){var p=moneyParts(c);return p.r+'<small>'+p.c+'</small>'}
function cmdAberta(m){
  if(ui.cmdOpen===null) return null;
  if(ui.cmdOpen&&m.comandas.some(function(x){return x.id===ui.cmdOpen})) return ui.cmdOpen;
  var c=curCmd(); return c?c.id:null;
}
function avisoMesaHTML(m){
  /* v44.13: sem a barra "● Entregue · hora / Desfazer" no detalhe — o status já
     aparece no seletor do topo. A barra continua no cartão da lista Mesas. */
  var av=avisoPartes(m,'mesa');
  return av?'<div class="dn-aviso"><div class="mr-act">'+av.cap+av.btns+'</div></div>':'';
}
function itemHTML(i,n,sel){
  var esgItem=!i.passado?itemEsgotado(i):null;
  var h='<article class="it2'+(sel?' sel':'')+(i.passado?' done':'')+(ui.novoItem===i.id?' novo':'')+'" data-id="'+i.id+'">'+
    '<button type="button" class="it2-row" data-act="sel-item" data-id="'+i.id+'" aria-expanded="'+(sel?'true':'false')+'" aria-label="'+esc(i.nome)+(i.qtd>1?', '+i.qtd+' unidades':'')+(i.passado?', passado ao caixa':', novo')+(esgItem?', esgotado':'')+'">'+
      '<span class="it2-num" aria-hidden="true">'+P2(n)+'</span>'+
      '<span class="it2-mk'+(i.passado?' on':'')+'" aria-hidden="true">'+(i.passado?IC_TICK:'')+'</span>'+
      '<span class="it2-tx"><b>'+(i.qtd>1?'<em class="it-qty">'+i.qtd+'×</em> ':'')+esc(i.nome)+'</b>'+(i.det?'<small>'+esc(i.det)+'</small>':'')+(esgItem?'<span class="esg-pill it2-esg">Esgotado</span>':'')+(i.obs?'<span class="it2-obs">'+PENCIL+esc(i.obs)+'</span>':'')+'</span>'+
      '<span class="it2-pr">'+moneyHTML(i.unit*i.qtd)+'</span></button>';
  if(sel){
    h+='<div class="it2-ctl">'+
      (i.passado
        ?'<span class="it2-when">Passado '+(i.passadoEm?'às '+hhmm(i.passadoEm):'ao caixa')+'</span>'
        :'<div class="it2-step"><button type="button" data-act="'+(i.qtd>1?'dec':'rm-item')+'" data-id="'+i.id+'" aria-label="'+(i.qtd>1?'Diminuir quantidade':'Remover item')+'">'+(i.qtd>1?IC.minus:IC.trash)+'</button><input class="qty it2-qty" inputmode="numeric" data-chg="qty" data-id="'+i.id+'" value="'+i.qtd+'" aria-label="Quantidade" autocomplete="off"><button type="button" data-act="inc" data-id="'+i.id+'" aria-label="Aumentar quantidade">'+IC.plus+'</button></div>')+
      '<button type="button" class="it2-obsbtn" data-act="obs" data-id="'+i.id+'">'+PENCIL+(i.obs?'Editar observação':'Observação')+'</button></div>'+
      (ui.obsOpen===i.id?'<div class="obs-ed">'+obsChips(i.obs)+'<textarea id="obsTxt" rows="2" placeholder="Ex.: sem cebola, bem passado">'+esc(i.obs)+'</textarea><button class="btn prim sm" data-act="obs-ok" data-id="'+i.id+'">Concluir</button></div>':'');
  }
  return h+'</article>';
}
/* Mesa aberta (v44): mais pedidos/atalhos em faixa horizontal, sempre na comanda única (vazia ou com itens) */
function mesaTopHTML(){var h=topHTML('mesaTop',true);return h?'<div class="mesa-top">'+h+'</div>':''}
function cmdItensHTML(m,c,multi){
  var h='<div class="it2-list">';
  if(!multi&&!c.itens.length) h+=mesaTopHTML()+'<button type="button" class="add-top" data-act="open-add">'+IC.plus+'Adicionar item</button>';
  else{
    if(!multi) h+=mesaTopHTML();
    if(!c.itens.length) h+='<p class="empty">Nenhum item ainda.</p>';
    if(!multi) h+='<button type="button" class="add-top" data-act="open-add">'+IC.plus+'Adicionar item</button>';
  }
  c.itens.forEach(function(i,n){h+=itemHTML(i,n+1,i.id===ui.selItem)});
  if(ui.novoItem&&c.itens.some(function(i){return i.id===ui.novoItem})) ui.novoItem=null;
  var dl=c.ajustes.filter(function(a){return a.auto==='delivery'})[0];
  if(dl) h+='<div class="it2-fee"><span class="it2-feeic" aria-hidden="true">'+IC.truck+'</span><div><b>Taxa de entrega</b></div><span class="it2-pr">'+moneyHTML(ajusteVal(c,dl))+'</span></div>';
  if(multi) h+='<button type="button" class="it2-add" data-act="open-add">'+IC.plus+'Adicionar em '+esc(cmdLabel(m,c))+'</button>';
  h+='</div>';
  return h;
}
function bodyProd(){
  var m=curMesa(), c=curCmd();
  if(!c) return '<div class="wrap pad"><p class="empty">Sem comanda.</p></div>';
    var h='<div class="wrap pad pd">';
  h+=avisoMesaHTML(m);
  var multi=m.comandas.length>1, qtdMesa=mesaQtd(m);
  h+='<div class="sec-row sec-row-pd"><div class="sec-label sec2">'+((!multi&&!c.itens.length)?'ADICIONAR':'PEDIDO')+'</div><span class="sec-count">'+qtdMesa+(qtdMesa===1?' item':' itens')+'</span></div>';
  if(!multi) h+=cmdItensHTML(m,c,false);
  else{
    var open=cmdAberta(m);
    h+=m.comandas.map(function(x){
      var ab=x.id===open, q=x.itens.reduce(function(a,i){return a+i.qtd},0), nv=x.itens.reduce(function(a,i){return a+(i.passado?0:i.qtd)},0);
      var nome=cmdLabel(m,x);
      return '<section class="cmd2'+(ab?' open':'')+'"><button type="button" class="cmd2-h" data-act="cmd-toggle" data-id="'+x.id+'" aria-expanded="'+(ab?'true':'false')+'">'+
        '<span class="cmd2-av" aria-hidden="true">'+esc(nome.charAt(0).toUpperCase())+'</span>'+
        '<span class="cmd2-t"><b>'+esc(nome)+'</b><small>'+q+(q===1?' item':' itens')+(nv?' · '+nv+(nv===1?' novo':' novos'):'')+'</small></span>'+
        '<span class="cmd2-p">'+moneyHTML(total(x))+'</span>'+(ab?IC_CHEV_UP:IC_CHEV)+'</button>'+
        (ab?cmdItensHTML(m,x,true):'')+'</section>';
    }).join('')+'<button type="button" class="cmd-new" data-act="cmd-nova">'+IC.plus+'Nova comanda</button>';
  }
  var rmCmd=multi&&temPagto(c)===false;
  if(multi&&c.itens.length===0&&!c.nome.trim()) h+='<div class="danger-zone"><button class="btn ghost sm danger" data-act="rm-cmd">Excluir esta comanda</button></div>';
  h+='</div>';
  return h;
}
/* Regra: depois que a comanda recebeu algum pagamento, itens não podem ser removidos nem ter a quantidade reduzida.
   Para alterar, remova o pagamento antes. */
var MSG_TRAVA='Comanda com pagamento: remova o pagamento para tirar itens.';
function temPagto(c){return !!(c&&c.pagamentos&&c.pagamentos.length)}
function mesaTemPagto(m){return !!(m&&m.comandas.some(temPagto))}
/* true quando o já pago passa da conta (ex.: desconto aplicado depois do pagamento) */
function pagoExcede(c){return abatido(c)>conta(c)}
function recebidoDe(c){return (c.pagamentos||[]).reduce(function(s,p){return s+(p.valor||0)+(p.taxa||0)},0)}
/* ---------- Conta v40: tela ---------- */
function recChave(m,c){return m.n+':'+c.id+':'+m.aberta+':'+subtotal(c)}
function recAtual(){
  var m=curMesa(), c=curCmd(); if(!m||!c) return null;
  var k=recChave(m,c);
  if(!ui.rec||ui.rec.cid!==k) ui.rec=novoRec(k);
  return ui.rec;
}
function recEntregue(r,cobrar){
  if(r.entregue===null) return null;
  if(r.entregue==='exato') return cobrar;
  if(r.entregue==='outro') return r.outro.trim()?parseMoney(r.outro):null;
  return +r.entregue;
}
function trocoTexto(c,r){
  var e=recEstado(c,r), t=e.valor>0?trocoInfo(e.cobrar,recEntregue(r,e.cobrar)):null;
  if(!t) return '';
  return t.falta!==undefined?'Faltam '+fmt(t.falta):'Troco '+fmt(t.troco);
}
function ctChip(act,v,txt,on,extra){return '<button type="button" class="ct-chip'+(on?' on':'')+'" aria-pressed="'+(!!on)+'" data-act="'+act+'" data-v="'+v+'"'+(extra||'')+'>'+txt+'</button>'}
function recExtraHTML(c,r){
  var e=recEstado(c,r);
  if(r.metodo==='credito'){
    if(TAXA<=0&&TAXAFIXA<=0) return '';
    return '<button type="button" class="toggle'+(r.taxa?' on':'')+'" role="switch" aria-checked="'+(!!r.taxa)+'" data-act="rec-taxa"><span>Aplicar taxa de '+(TAXAFIXA>0?fmt(TAXAFIXA):pctFmt(TAXA)+'%')+(e.taxa?' · +'+fmt(e.taxa):'')+'</span><i></i></button>';
  }
  if(r.metodo!=='dinheiro') return '';
  var ops=[['exato','Exato']].concat(notasSugeridas(e.cobrar).map(function(x){return [String(x),'R$ '+x/100]}),[['outro','Outro']]);
  return '<div class="ct-box"><small>Entregue</small><div class="ct-row">'+ops.map(function(o){return ctChip('rec-nota',o[0],o[1],r.entregue===o[0])}).join('')+'</div>'+
    (r.entregue==='outro'?'<div class="money"><span>R$</span><input id="recOutro" inputmode="decimal" data-bind="rec.outro" value="'+esc(r.outro)+'" aria-label="Valor entregue" autocomplete="off"></div>':'')+
    '</div>';
}
var FORMA_IC={pix:'<rect width="5" height="5" x="3" y="3" rx="1" /> <rect width="5" height="5" x="16" y="3" rx="1" /> <rect width="5" height="5" x="3" y="16" rx="1" /> <path d="M21 16h-3a2 2 0 0 0-2 2v3" /> <path d="M21 21v.01" /> <path d="M12 7v3a2 2 0 0 1-2 2H7" /> <path d="M3 12h.01" /> <path d="M12 3h.01" /> <path d="M12 16v.01" /> <path d="M16 12h1" /> <path d="M21 12v.01" /> <path d="M12 21v-1" />',dinheiro:'<rect width="20" height="12" x="2" y="6" rx="2" /> <circle cx="12" cy="12" r="2" /> <path d="M6 12h.01M18 12h.01" />',debito:'<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" /> <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />',credito:'<rect width="20" height="14" x="2" y="5" rx="2" /> <line x1="2" x2="22" y1="10" y2="10" />'};
function formaIc(k){return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+FORMA_IC[k]+'</svg>'}
function recFormHTML(c,r){
  var e=recEstado(c,r), rest=restante(c);
  var h='<label class="sec-label" for="recValor">Receber agora</label>'+
    (r.n?'<p class="ct-parte" id="recParte">Parte '+(r.k+1)+' de '+r.n+'</p>':'')+
    '<div class="money ct-valor"><span>R$</span><input id="recValor" inputmode="decimal" data-bind="rec.valor" value="'+esc(r.valor===null?inputMoney(e.valor):r.valor)+'" autocomplete="off"></div>'+
    '<p class="err" id="recErr" role="alert">'+e.erro+'</p>'+
    '<div class="ct-atalhos">'+ctChip('rec-atalho','tudo','Tudo',!r.n&&!r.sel&&r.valor===null)+ctChip('rec-atalho','2','÷2',r.n===2&&!r.nOpen)+ctChip('rec-atalho','3','÷3',r.n===3&&!r.nOpen)+ctChip('rec-atalho','n','÷N',r.nOpen)+ctChip('rec-atalho','itens','Por itens',!!r.sel)+'</div>';
  if(r.nOpen) h+='<div class="ct-passo"><button type="button" data-act="rec-n" data-d="-1" aria-label="Menos uma parte">'+IC.minus+'</button>'+(r.nEdit?'<input class="qty ct-n-in" id="recN" inputmode="numeric" data-chg="rec-n" value="'+r.n+'" aria-label="Número de partes" autocomplete="off">':'<button type="button" class="ct-n-val" data-act="rec-n-edit" aria-label="Digitar número de partes: '+r.n+'">'+r.n+' partes</button>')+'<button type="button" data-act="rec-n" data-d="1" aria-label="Mais uma parte">'+IC.plus+'</button></div><p class="ct-parte-val">'+fmt(recValor(c,r))+' por parte</p>';
  if(r.sel) h+='<div class="ct-itens">'+c.itens.map(function(i){var q=r.sel[i.id]||0;return '<button type="button" class="ct-it'+(q?' on':'')+'" aria-pressed="'+(q>0)+'" data-act="rec-item" data-id="'+i.id+'"><span>'+(q?'<em>'+q+' de '+i.qtd+'</em> ':(i.qtd>1?i.qtd+'× ':''))+esc(i.nome)+(i.det?' <small>'+esc(i.det)+'</small>':'')+'</span><b>'+fmt(i.unit)+'</b></button>'}).join('')+'</div>';
  h+='<div class="ct-quem" id="recQuem"'+(e.valor>0&&e.valor<rest?'':' hidden')+'><label class="field"><span>Quem pagou (opcional)</span><input data-bind="rec.quem" value="'+esc(r.quem)+'" autocomplete="off"></label></div>'+
    '<div class="sec-label">Forma</div><div class="ct-formas" role="group" aria-label="Forma de pagamento">'+['pix','dinheiro','debito','credito'].map(function(k){return '<button type="button" class="ct-forma'+(r.metodo===k?' on':'')+'" aria-pressed="'+(r.metodo===k)+'" data-act="rec-m" data-m="'+k+'">'+formaIc(k)+'<span>'+METODOS[k]+'</span></button>'}).join('')+'</div>'+
    '<div id="recExtra">'+recExtraHTML(c,r)+'</div>';
  return h;
}
function entregaHTML(c,r){
  var a=c.ajustes.filter(function(x){return x.auto==='delivery'})[0], atual=a?a.valor:0, padrao=entregaValor(S.cfg,subtotal(c)), ops=entregaOpcoes(padrao), fora=ops.indexOf(atual)<0;
  return '<div class="sec-label">Taxa de entrega</div><div class="ct-row">'+ops.map(function(v){return ctChip('ent-set',v,v>0?(v===padrao&&S.cfg.deliveryFmt==='pct'?entregaRotulo(S.cfg)+' · '+fmt(v):fmt(v)):'Sem taxa',atual===v)}).join('')+ctChip('ent-set','outro',fora?'Outro · '+fmt(atual):'Outro',fora)+'</div>'+
    (r.entOutro?'<div class="ct-ent"><div class="money"><span>R$</span><input id="recEnt" inputmode="decimal" data-bind="rec.ent" value="'+esc(r.ent||'')+'" aria-label="Valor total da entrega" autocomplete="off"></div><button type="button" class="btn prim" data-act="ent-ok">Aplicar</button></div>':'');
}
function bodyResumo(){
  var m=curMesa(), c=curCmd();
  if(!c) return '<div class="wrap pad"><p class="empty">Sem comanda.</p></div>';
  var r=recAtual(), rest=restante(c), tx=taxas(c), tipo=c.tipo||'local', nv=mesaNovos(m);
  var h='<div class="wrap pad ct">';
  if(m.comandas.length>1) h+='<div class="ct-cmds" role="group" aria-label="Comanda">'+m.comandas.map(function(x){var on=x.id===c.id;return '<button type="button" class="ct-chip'+(on?' on':'')+'" aria-pressed="'+on+'" data-act="rec-cmd" data-id="'+x.id+'">'+esc(cmdLabel(m,x))+' · '+(x.itens.length&&!restante(x)?'quitada':fmt(restante(x)))+'</button>'}).join('')+'</div>';
  if(r.aviso) h+='<p class="ct-aviso" role="status">'+r.aviso+'</p>';
  h+='<section class="ct-card"><span class="ct-tab">'+(tipo==='local'?'MESA '+m.n:tipoLab(tipo).toUpperCase())+'</span><small>'+(temPagto(c)?'Falta receber':'Total a receber')+'</small><div class="ct-total">'+moneyHTML(rest)+'</div>'+
    '<div class="ct-l"><span>Subtotal</span><b>'+fmt(subtotal(c))+'</b></div>'+
    c.ajustes.map(function(a){var ent=a.auto==='delivery';return '<div class="ct-l"><span>'+(ent?'Entrega':(a.tipo==='desc'?'Desconto':'Adicional')+(a.rot?' · '+esc(a.rot):'')+(a.modo==='pct'?' ('+String(a.valor).replace('.',',')+'%)':''))+'</span><b>'+(a.tipo==='desc'?'−':'+')+fmt(ajusteVal(c,a))+'</b>'+(ent?'':'<button type="button" class="ct-x" data-act="rm-adj" data-id="'+a.id+'" aria-label="Remover ajuste">'+IC.x+'</button>')+'</div>'}).join('')+
    (tx?'<div class="ct-l"><span>'+taxaLabel(c.pagamentos)+'</span><b>+'+fmt(tx)+'</b></div>':'')+
    (temPagto(c)?'<div class="ct-l"><span>Já recebido</span><b>'+fmt(recebidoDe(c))+'</b></div>':'')+
    (c.itens.length?'<button type="button" class="ct-ver" data-act="rec-ver" aria-expanded="'+(!!r.itens)+'">'+(r.itens?'Ocultar itens':'Ver '+c.itens.length+(c.itens.length===1?' item':' itens'))+'</button>':'')+
    (r.itens?c.itens.map(function(i){return '<div class="ct-l ct-li"><span>'+i.qtd+'× '+esc(i.nome)+(i.det?' · '+esc(i.det):'')+'</span><b>'+fmt(i.unit*i.qtd)+'</b></div>'}).join(''):'')+
    '</section>';
  if(nv) h+='<p class="ct-alerta">'+nv+(nv===1?' item não passado ao caixa':' itens não passados ao caixa')+'</p>';
  h+=c.pagamentos.map(function(p){return '<div class="ct-pay"><div><b>✓ '+METODOS[p.metodo]+' · '+fmt(p.valor+p.taxa)+'</b><small>'+(p.quem?esc(p.quem)+' · ':'')+hhmm(p.ts)+(p.taxa?' · taxa '+fmt(p.taxa):'')+'</small></div><button type="button" data-act="rm-pay" data-id="'+p.id+'">Remover</button></div>'}).join('');
  if(tipo==='delivery') h+=entregaHTML(c,r);
  if(rest>0) h+=recFormHTML(c,r);
  h+='<div class="ct-tools"><button type="button" class="ct-chip" data-act="open-calc">'+IC.calc+' Calculadora</button><button type="button" class="ct-chip" data-act="open-ajuste"'+(c.itens.length?'':' disabled')+'>Desconto / Adicional</button></div>';
  return h+'</div>';
}
function finishState(m){
  var com=m.comandas.filter(function(c){return c.itens.length});
  if(!com.length) return {ok:false,warn:false,msg:'Adicione itens para poder finalizar.'};
  var pend=[];
  com.forEach(function(c){var r=restante(c);if(r>0) pend.push('Falta receber '+fmt(r)+' em '+cmdLabel(m,c)+'.')});
  if(pend.length) return {ok:false,warn:true,pending:true,msg:pend.join(' ')+' Receba o saldo para finalizar.'};
  return {ok:true,warn:false,pending:false,msg:''};
}
function barHTML(){
  var m=curMesa(), c=curCmd(); if(!m||!c)return '';
  if(ui.dtab==='prod'){
    var nv=mesaNovos(m), emConta=m.status==='conta', semItens=mesaQtd(m)===0, seta=svg('<path d="M5 12h14" /> <path d="m12 5 7 7-7 7" />');
    /* rodapé em 3 passos (v44.14): Passar (NN) → Servida/Entregue/Retirado
       (marca servida já alterando o estado, mesmo caminho do seletor do topo)
       → Conta. Em Conta segue "Ver conta"; mesa vazia, "Conta" desativado. */
    var btn=nv>0?'<button type="button" class="pass-btn" data-act="passar">Passar ('+P2(nv)+')'+seta+'</button>'
      :emConta?'<button type="button" class="pass-btn" data-act="dtab" data-v="res">Ver conta'+seta+'</button>'
      :semItens?'<button type="button" class="pass-btn" data-act="pedir-conta" disabled>Conta'+seta+'</button>'
      :mesaServida(m)?'<button type="button" class="pass-btn" data-act="pedir-conta">Conta'+seta+'</button>'
      :'<button type="button" class="pass-btn" data-act="estado-set" data-v="servida">'+atrasoTextos(mesaTipo(m)).btn+seta+'</button>';
    var seg=mesaSegmentos(m), feitos=seg.filter(Boolean).length;
    /* rodapé de tamanho fixo (v44.6): mesma caixa com ou sem itens; sem itens,
       a barra vai vazia (trilho sem segmentos) e sem texto */
    var barra=semItens?'<div class="bar-d-seg" aria-hidden="true"><i></i></div>'
      :'<div class="bar-d-seg" role="img" aria-label="'+feitos+' de '+seg.length+' itens passados ao caixa">'+seg.map(function(f){return '<i'+(f?' class="on"':'')+'></i>'}).join('')+'</div>';
    /* total alto: valor reduz por faixa para caber ao lado do botão (v44.6) */
    var tot=mesaTotal(m), vCls=tot>=1000000?' v-xs':tot>=100000?' v-sm':tot>=10000?' v-md':'';
    return '<div class="bar-d"><div class="bar-d-main"><div><div class="bar-d-l">TOTAL · '+durHM(m.aberta)+'</div><div class="bar-d-v'+vCls+'">'+moneyHTML(tot)+'</div></div>'+btn+'</div>'+barra+'</div>';
  }
  var rest=restante(c), prox=proximaPendente(m), act='rec-go', rot, dis=false, id='';
  if(rest>0){var e=recEstado(c,recAtual());rot=e.botao;dis=!e.ok}
  else if(prox){act='rec-cmd';id=' data-id="'+prox.id+'"';rot='Receber de '+esc(cmdLabel(m,prox))}
  else if(finishState(m).ok) rot='Finalizar mesa';
  else{rot='Adicione itens para receber';dis=true}
  var tc=rest>0&&recAtual().metodo==='dinheiro'?trocoTexto(c,recAtual()):'';
  return '<div class="wrap">'+(tc?'<b class="ct-troco'+(tc.indexOf('Faltam')===0?' falta':'')+'" id="recTroco" role="status">'+tc+'</b>':'')+'<button type="button" class="pass-btn ct-go" data-act="'+act+'"'+id+(dis?' disabled':'')+'>'+rot+'</button></div>';
}

var PENCIL=svg('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /> <path d="m15 5 4 4" />');
function remember(label,fn){hist.push({label:label,fn:fn});if(hist.length>15)hist.shift()}
function undoLast(){
  var h=hist.pop();
  if(!h){toast('Nada para desfazer','info');return}
  try{h.fn();toast('Desfeito: '+h.label,'info')}catch(e){toast('Não foi possível desfazer','erro')}
}
function restoreItem(mid,cid,id,key,prev){
  var mm=mesaOf(mid); if(!mm) return;
  var cc=mm.comandas.filter(function(x){return x.id===cid})[0]; if(!cc) return;
  var ii=cc.itens.filter(function(x){return x.id===id})[0]; if(!ii) return;
  var aumentou=key==='qtd'&&!ii.passado&&prev>ii.qtd;
  ii[key]=prev; if(aumentou) reabreComNovos(mm); save();
  if(ui.mesa===mid) renderDetail(); else renderMain();
}
function qPick(k){var n=parseInt(ui.pick[k],10);return n>=1?Math.min(n,99):1}
function popMaps(){
  if(usageCache) return usageCache;
  var items={}, flav={};
  function addN(map,k,q){if(!k)return;k=norm(k);map[k]=(map[k]||0)+(q||1)}
  function walk(c){(c.itens||[]).forEach(function(i){
    var q=i.qtd||1; addN(items,i.nome,q);
    var meta=i.meta||{};
    if(meta.base&&meta.base!==i.nome) addN(items,meta.base,q);
    if(meta.sabores&&meta.sabores.length) meta.sabores.forEach(function(s){addN(flav,s,q)});
    else{
      var src=String(i.det||'')+' '+String(i.nome||'');
      var mm=src.match(/(?:½|1\/2)\s+(.+?)\s+\+\s+(?:½|1\/2)\s+([^+]+)/);
      if(mm){addN(flav,mm[1],q);addN(flav,mm[2],q)}
      else{var one=String(i.nome).match(/^Pizza\s+[PMG]\s+[·\-]\s+(.+)$/);if(one)addN(flav,one[1],q)}
    }
  })}
  (S.fin||[]).forEach(function(x){(x.comandas||[]).forEach(walk)});
  (S.mesas||[]).forEach(function(m){(m.comandas||[]).forEach(walk)});
  usageCache={items:items,flav:flav};
  return usageCache;
}
function itemPop(nome){return popMaps().items[norm(nome)]||0}
function flavPop(nome){return popMaps().flav[norm(nome)]||0}
function byPopName(arr,nameFn,scoreFn){
  return arr.slice().sort(function(a,b){
    var d=scoreFn(b)-scoreFn(a);
    if(d) return d;
    return nameFn(a).localeCompare(nameFn(b),'pt-BR');
  });
}
/* ---------- folhas ---------- */
/* Cabeçalho padrão de telas secundárias (v44.17.0, desenho do Ordenar):
   ( < ) Título centralizado ( x ), sempre os dois botões. backAct = passo
   anterior quando existe; omitido, voltar fecha a folha. sub = linha menor
   sob o título (folhas grandes); closeAct só quando fechar tem ação própria. */
function sheetHead(title,backAct,sub,closeAct,extra){
  return '<div class="s-head hd'+(extra?' hd-extra':'')+'">'+
    '<button type="button" class="hd-btn hd-back" data-act="'+(backAct||'close-sheet')+'" aria-label="Voltar">'+IC.back+'</button>'+
    '<div class="hd-tt"><h3>'+title+'</h3>'+(sub?'<small>'+sub+'</small>':'')+'</div>'+
    (extra||'')+
    '<button type="button" class="hd-btn hd-close" data-act="'+(closeAct||'close-sheet')+'" aria-label="Fechar">'+IC.x+'</button></div>';
}
function esgHdBtn(cat){
  var n=esgCatContagem(cat.id);
  return '<button type="button" class="hd-btn esg-hd'+(n?' on':'')+'" data-act="esg-cat" data-c="'+cat.id+'" aria-label="Marcar esgotados em '+esc(cat.nome)+(n?', '+n+(n===1?' esgotado':' esgotados'):'')+'">'+IC.ban+(n?'<span class="esg-hd-n" aria-hidden="true">'+n+'</span>':'')+'</button>';
}
/* Painel de filtro/ordenação no mesmo desenho das folhas: flutuante, voltar
   e fechar (os dois fecham o painel), seção em caixa alta e opções em
   pílula ord-opt com \u2713 no acento. outside/inside seguram o clique fora/dentro. */
function filterPanelHTML(title,sec,outsideAct,insideAct,closeAct,opts,cur,pickAct,pickAttr){
  return '<div class="flt-overlay" data-act="'+outsideAct+'"><div class="panel float flt-panel" data-act="'+insideAct+'" role="dialog" aria-modal="true" aria-label="'+esc(title)+'">'+
    sheetHead(esc(title),closeAct,null,closeAct)+
    '<div class="s-body"><h2 class="sec-label">'+sec+'</h2><div class="ord-list" role="group" aria-label="'+esc(title)+'">'+
    opts.map(function(o){var on=cur===o[0];return '<button type="button" class="ord-opt'+(on?' on':'')+'" data-act="'+pickAct+'" data-'+pickAttr+'="'+o[0]+'" aria-pressed="'+on+'"><i class="ord-ring">'+(on?IC_TICK:'')+'</i><span><b>'+o[1]+'</b></span></button>'}).join('')+
    '</div></div></div></div>';
}
/* v44.30.0 movimento: nada surge do nada. Entra ease-out.
   A entrada é aplicada no nó recém-criado (inline) só na abertura/troca de
   folha — refresh interno (renderSheet sem modo) não repete animação.
   prefers-reduced-motion: tudo instantâneo, como antes.
   v44.31.0 (auditoria M-01…M-16): abertura 200ms/20px separada da troca
   de passo (M-02; v44.31.1: 110ms, opacity .35 + 4px); Esc fecha
   instantâneo (M-13); item removido sai como fantasma sem prender toque
   (M-14); micro/seleção animam de verdade no nó recriado (M-03/M-15).
   v44.32.0: voltar e fechar instantâneos, resposta imediata como na
   v44.29.0 (pedido dele: "só as ações de voltar e fechar") — closeSheet,
   backToMesas e o painel de filtro somem no mesmo frame, sem fantasma
   nem timer; a volta de passo (modo 'volta' do renderSheet/openSheet)
   não anima. O avanço de passo e todo o resto do movimento ficam. */
function semMov(){return !!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)}
function animaFolha(raiz,passo){
  if(!raiz||semMov()) return;
  var sc=raiz.classList&&raiz.classList.contains('flt-overlay')?raiz:raiz.querySelector('.scrim'), pn=raiz.querySelector('.panel');
  if(passo){ if(pn) pn.style.animation='passo-in 110ms var(--ease-out)'; return; }
  if(sc) sc.style.animation='scrim-in var(--dur-folha) var(--ease-out)';
  if(pn) pn.style.animation='folha-in var(--dur-folha) var(--ease-out)';
}
/* M-14: item removido desvanece como fantasma na posição que ocupava;
   o estado já removeu e a lista de baixo responde ao toque na hora. */
function saiItem(el,rect){
  if(!el||semMov()) return;
  /* rect vem medido ANTES do render que remove o item: depois do
     renderDetail o nó está desligado e getBoundingClientRect zera */
  var r=rect||el.getBoundingClientRect(), ghost=el.cloneNode(true);
  ghost.classList.add('saindo');
  ghost.removeAttribute('data-id');
  ghost.setAttribute('aria-hidden','true');
  if('inert' in ghost) ghost.inert=true;
  ghost.style.position='fixed';
  ghost.style.left=r.left+'px';ghost.style.top=r.top+'px';ghost.style.width=r.width+'px';
  ghost.style.margin='0';ghost.style.zIndex='var(--z-overlay)';
  document.body.appendChild(ghost);
  setTimeout(function(){ghost.remove()},120);
}
/* M-03/M-15: o render recria o nó já no estado final e a transição nunca
   roda. Flip: volta ao estado anterior sem transição, força reflow e
   reaplica o estado novo — a transição roda no nó novo, sem atrasar
   ação nem estado (que já mudaram antes do render). */
function animaMicro(el,estavaOn,cls){
  if(!el||semMov()) return;
  cls=cls||'on';
  if(el.classList.contains(cls)===!!estavaOn) return;
  el.classList.add('sem-trans');
  el.classList.toggle(cls,!!estavaOn);
  void el.offsetWidth;
  el.classList.remove('sem-trans');
  el.classList.toggle(cls,!estavaOn);
}
function seletorDe(el){
  var escAttr=function(v){return String(v).split('\\').join('\\\\').split('"').join('\\"')};
  var sel='[data-act="'+escAttr(el.dataset.act)+'"]';
  Object.keys(el.dataset).forEach(function(k){
    if(k==='act') return;
    var attr='data-'+k.replace(/[A-Z]/g,function(c){return '-'+c.toLowerCase()});
    sel+='['+attr+'="'+escAttr(el.dataset[k])+'"]';
  });
  return sel;
}
/* M-15: seleção (seg/chip/aba/sabor) com transição de cor de 120ms sem
   preservar nós: captura quem estava selecionado no grupo antes do
   clique e, no frame seguinte (antes da pintura), faz o flip dos dois. */
function animaSelecao(t){
  if(!t||semMov()||!t.matches) return;
  if(!t.matches('.seg button,.chip,.pz-tabs button,.tabs button,.sab-card,.pz-card,.ct-chip,.mm-chip,.sab-ch')) return;
  var info=function(el){
    var cls=el.classList.contains('pz-card')?'selected':'on';
    return {sel:seletorDe(el),aria:el.classList.contains('sab-ch'),cls:cls,
      estava:el.classList.contains('sab-ch')?el.getAttribute('aria-pressed')==='true':el.classList.contains(cls)};
  };
  var meu=info(t), prev=null, pai=t.parentElement;
  if(pai){
    var cand=pai.querySelectorAll('.on,.selected,[aria-pressed="true"]');
    for(var i=0;i<cand.length;i++) if(cand[i]!==t){prev=info(cand[i]);break}
  }
  var aplica=function(inf){
    if(!inf) return;
    var el=document.querySelector(inf.sel); if(!el) return;
    if(inf.aria){
      if((el.getAttribute('aria-pressed')==='true')===inf.estava) return;
      el.classList.add('sem-trans');
      el.setAttribute('aria-pressed',String(inf.estava));
      void el.offsetWidth;
      el.classList.remove('sem-trans');
      el.setAttribute('aria-pressed',String(!inf.estava));
    }else animaMicro(el,inf.estava,inf.cls);
  };
  if(window.requestAnimationFrame) requestAnimationFrame(function(){aplica(meu);aplica(prev)});
}
function animaTela(el){
  if(!el||semMov()) return;
  el.classList.remove('tela-entra');void el.offsetWidth;el.classList.add('tela-entra');
  clearTimeout(el._telaT);el._telaT=setTimeout(function(){el.classList.remove('tela-entra')},190);
}
/* volta=true: retorno de passo (‹, conclusão que volta à lista) —
   instantâneo, sem passo-in (v44.32.0). Sem volta: folha já aberta =
   avanço de passo animado (M-02); nenhuma aberta = abertura 200ms. */
function openSheet(s,volta){
  var passo=!!ui.sheet;
  ui.sheet=s;renderSheet(volta?'volta':passo?'passo':'abrir');typeof navSync==="function"&&navSync();
}
/* v44.32.0: fechar é instantâneo em toda ação (×, scrim, ‹ de folha de
   um passo, salvar/adicionar/escolher/concluir/cancelar/confirmar, Esc)
   — some no mesmo frame, como na v44.29.0. */
function closeSheet(){ui.sheet=null;var el=$('#sheet');if(el){el.hidden=true;el.innerHTML=''}lock();typeof navSync==="function"&&navSync()}
function renderSheet(modo){
  var el=$('#sheet');
  if(!ui.sheet){closeSheet();return}
  var pb=el.querySelector('.s-body'), y=pb?pb.scrollTop:0;
  var pc=el.querySelector('.esg-chips'), cx=pc?pc.scrollLeft:0;
  el.hidden=false;
  el.innerHTML='<div class="scrim"'+(ui.sheet.type==='fim'?'':' data-act="close-sheet"')+'></div><div class="panel float'+(ui.sheet.full?' full':'')+'" role="dialog" aria-modal="true">'+sheetHTML(ui.sheet)+'</div>';
  if(modo==='abrir'||modo==='passo') animaFolha(el,modo==='passo'); /* 'volta' instantâneo */
  var nb=el.querySelector('.s-body');
  if(nb&&!modo) nb.scrollTop=y;
  var nc=el.querySelector('.esg-chips');
  if(nc){
    nc.scrollLeft=cx;
    var on=nc.querySelector('.chip.on');
    if(on){
      if(on.offsetLeft<nc.scrollLeft) nc.scrollLeft=on.offsetLeft-8;
      else if(on.offsetLeft+on.offsetWidth>nc.scrollLeft+nc.clientWidth)
        nc.scrollLeft=on.offsetLeft+on.offsetWidth-nc.clientWidth+8;
    }
  }
  if(ui.sheet.type==='backup')cloudRender();
  if(modo&&(ui.sheet.type==='ajuste'||ui.sheet.type==='confirm')){
    setTimeout(function(){
      var a=document.activeElement;
      if(a&&a.closest&&a.closest('#sheet')&&a.blur) a.blur();
    },50);
  }
  lock();
}
/* Folha "+": escolhe o tipo do pedido e uma mesa livre */
function novoHTML(sh){
  var livres=S.mesas.filter(function(m){return m.status==='livre'});
  return sheetHead('Novo pedido')+'<div class="s-body">'+
    '<div class="seg" role="group" aria-label="Tipo do pedido">'+TIPOS.map(function(t){var on=sh.tipo===t[0];return '<button type="button" class="'+(on?'on':'')+'" data-act="novo-tipo" data-t="'+t[0]+'" aria-pressed="'+on+'">'+t[1]+'</button>'}).join('')+'</div>'+
    '<h2 class="sec-label">Escolha a mesa</h2>'+
    (livres.length?'<div class="livres g4">'+livres.map(function(m){return '<button type="button" class="livre-dot" data-act="novo-mesa" data-n="'+m.n+'" aria-label="Mesa '+m.n+'">'+m.n+'</button>'}).join('')+'</div>':'<p class="per-note">Sem mesas livres.</p>')+
    '</div>';
}
function sheetHTML(s){
  switch(s.type){
    case 'add': return addHTML();
    case 'pizza': return pizzaHTML(s);
    case 'catprod': return catprodHTML(s);
    case 'ajuste': return ajusteHTML();
    case 'fim': return fimHTML(s);
    case 'calc': return calcHTML(s);
    case 'confirm': return confirmHTML(s);
    case 'backup': return backupHTML(s);
    case 'refri': return refriHTML(s);
    case 'config': return configHTML(s);
    case 'transfer': return transferHTML(s);
    case 'mesamenu': return menuHTML(s);
    case 'tipo': return tipoSheetHTML();
    case 'estado': return estadoSheetHTML();
    case 'cmdnome': return cmdNomeHTML(s);
    case 'delpassado': return delPassadoHTML(s);
    case 'novo': return novoHTML(s);
    case 'ordem': return ordemHTML();
    case 'aj-valor': return ajValorHTML(s);
    case 'fav': return favPainelHTML(s);
    case 'syncconflict': return syncConflictHTML(s);
    case 'finper': return finPerHTML(s);
    case 'esgotados': return esgotadosHTML(s);
    case 'passar-esg': return passarEsgHTML(s);
  }
  return '';
}

/* adicionar item */
var CAT_ICONS=[
  ['pizza','Pizza','<path d="m12 14-1 1" /> <path d="m13.75 18.25-1.25 1.42" /> <path d="M17.775 5.654a15.68 15.68 0 0 0-12.121 12.12" /> <path d="M18.8 9.3a1 1 0 0 0 2.1 7.7" /> <path d="M21.964 20.732a1 1 0 0 1-1.232 1.232l-18-5a1 1 0 0 1-.695-1.232A19.68 19.68 0 0 1 15.732 2.037a1 1 0 0 1 1.232.695z" />'],
  ['burger','Hambúrguer','<path d="m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777" /> <path d="M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25" /> <path d="M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9" /> <path d="m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2" /> <rect width="20" height="4" x="2" y="11" rx="1" />'],
  ['sandwich','Sanduíche','<path d="m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777" /> <path d="M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25" /> <path d="M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9" /> <path d="m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2" /> <rect width="20" height="4" x="2" y="11" rx="1" />'],
  ['hotdog','Cachorro-quente','<path d="m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777" /> <path d="M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25" /> <path d="M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9" /> <path d="m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2" /> <rect width="20" height="4" x="2" y="11" rx="1" />'],
  ['fries','Batata frita','<path d="M18 8a2 2 0 0 0 0-4 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0-4 0 2 2 0 0 0 0 4" /> <path d="M10 22 9 8" /> <path d="m14 22 1-14" /> <path d="M20 8c.5 0 .9.4.8 1l-2.6 12c-.1.5-.7 1-1.2 1H7c-.6 0-1.1-.4-1.2-1L3.2 9c-.1-.6.3-1 .8-1Z" />'],
  ['pastel','Pastel','<path d="m4.6 13.11 5.79-3.21c1.89-1.05 4.79 1.78 3.71 3.71l-3.22 5.81C8.8 23.16.79 15.23 4.6 13.11Z" /> <path d="m10.5 9.5-1-2.29C9.2 6.48 8.8 6 8 6H4.5C2.79 6 2 6.5 2 8.5a7.71 7.71 0 0 0 2 4.83" /> <path d="M8 6c0-1.55.24-4-2-4-2 0-2.5 2.17-2.5 4" /> <path d="m14.5 13.5 2.29 1c.73.3 1.21.7 1.21 1.5v3.5c0 1.71-.5 2.5-2.5 2.5a7.71 7.71 0 0 1-4.83-2" /> <path d="M18 16c1.55 0 4-.24 4 2 0 2-2.17 2.5-4 2.5" />'],
  ['bag','Combo','<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" /> <path d="M3 6h18" /> <path d="M16 10a4 4 0 0 1-8 0" />'],
  ['juice','Suco','<path d="M21.66 17.67a1.08 1.08 0 0 1-.04 1.6A12 12 0 0 1 4.73 2.38a1.1 1.1 0 0 1 1.61-.04z" /> <path d="M19.65 15.66A8 8 0 0 1 8.35 4.34" /> <path d="m14 10-5.5 5.5" /> <path d="M14 17.85V10H6.15" />'],
  ['can','Refrigerante','<path d="m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8" /> <path d="M5 8h14" /> <path d="M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0" /> <path d="m12 8 1-6h2" />'],
  ['beer','Cerveja','<path d="M17 11h1a3 3 0 0 1 0 6h-1" /> <path d="M9 12v6" /> <path d="M13 12v6" /> <path d="M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z" /> <path d="M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8" />'],
  ['water','Água','<path d="M5.116 4.104A1 1 0 0 1 6.11 3h11.78a1 1 0 0 1 .994 1.105L17.19 20.21A2 2 0 0 1 15.2 22H8.8a2 2 0 0 1-2-1.79z" /> <path d="M6 12a5 5 0 0 1 6 0 5 5 0 0 0 6 0" />'],
  ['coffee','Café','<path d="M10 2v2" /> <path d="M14 2v2" /> <path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1" /> <path d="M6 2v2" />'],
  ['icecream','Sorvete / Creme','<path d="m7 11 4.08 10.35a1 1 0 0 0 1.84 0L17 11" /> <path d="M17 7A5 5 0 0 0 7 7" /> <path d="M17 7a2 2 0 0 1 0 4H7a2 2 0 0 1 0-4" />'],
  ['cake','Bolo','<path d="M20 21v-8a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8" /> <path d="M4 16s.5-1 2-1 2.5 2 4 2 2.5-2 4-2 2.5 2 4 2 2-1 2-1" /> <path d="M2 21h20" /> <path d="M7 8v3" /> <path d="M12 8v3" /> <path d="M17 8v3" /> <path d="M7 4h.01" /> <path d="M12 4h.01" /> <path d="M17 4h.01" />'],
  ['skewer','Espetinho','<path d="m16 2-2.3 2.3a3 3 0 0 0 0 4.2l1.8 1.8a3 3 0 0 0 4.2 0L22 8" /> <path d="M15 15 3.3 3.3a4.2 4.2 0 0 0 0 6l7.3 7.3c.7.7 2 .7 2.8 0L15 15Zm0 0 7 7" /> <path d="m2.1 21.8 6.4-6.3" /> <path d="m19 5-7 7" />'],
  ['steak','Carne','<circle cx="12.5" cy="8.5" r="2.5" /> <path d="M12.5 2a6.5 6.5 0 0 0-6.22 4.6c-1.1 3.13-.78 3.9-3.18 6.08A3 3 0 0 0 5 18c4 0 8.4-1.8 11.4-4.3A6.5 6.5 0 0 0 12.5 2Z" /> <path d="m18.5 6 2.19 4.5a6.48 6.48 0 0 1 .31 2 6.49 6.49 0 0 1-2.6 5.2C15.4 20.2 11 22 7 22a3 3 0 0 1-2.68-1.66L2.4 16.5" />'],
  ['chicken','Frango','<path d="M15.4 15.63a7.875 6 135 1 1 6.23-6.23 4.5 3.43 135 0 0-6.23 6.23" /> <path d="m8.29 12.71-2.6 2.6a2.5 2.5 0 1 0-1.65 4.65A2.5 2.5 0 1 0 8.7 18.3l2.59-2.59" />'],
  ['fish','Peixe','<path d="M6.5 12c.94-3.46 4.94-6 8.5-6 3.56 0 6.06 2.54 7 6-.94 3.47-3.44 6-7 6s-7.56-2.53-8.5-6Z" /> <path d="M18 12v.5" /> <path d="M16 17.93a9.77 9.77 0 0 1 0-11.86" /> <path d="M7 10.67C7 8 5.58 5.97 2.73 5.5c-1 1.5-1 5 .23 6.5-1.24 1.5-1.24 5-.23 6.5C5.58 18.03 7 16 7 13.33" /> <path d="M10.46 7.26C10.2 5.88 9.17 4.24 8 3h5.8a2 2 0 0 1 1.98 1.67l.23 1.4" /> <path d="m16.01 17.93-.23 1.4A2 2 0 0 1 13.8 21H9.5a5.96 5.96 0 0 0 1.49-3.98" />'],
  ['leaf','Saudável','<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" /> <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />'],
  ['egg','Ovo','<path d="M12 22c6.23-.05 7.87-5.57 7.5-10-.36-4.34-3.95-9.96-7.5-10-3.55.04-7.14 5.66-7.5 10-.37 4.43 1.27 9.95 7.5 10z" />'],
  ['cheese','Queijo','<circle cx="9" cy="7" r="2" /> <path d="M7.2 7.9 3 11v9c0 .6.4 1 1 1h16c.6 0 1-.4 1-1v-9c0-2-3-6-7-8l-3.6 2.6" /> <path d="M16 13H3" /> <path d="M16 17H3" />'],
  ['bowl','Caldos / Sopas','<path d="M12 21a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z" /> <path d="M7 21h10" /> <path d="M19.5 12 22 6" /> <path d="M16.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.73 1.62" /> <path d="M11.25 3c.27.1.8.53.74 1.36-.05.83-.93 1.2-.98 2.02-.06.78.33 1.24.72 1.62" /> <path d="M6.25 3c.27.1.8.53.75 1.36-.06.83-.93 1.2-1 2.02-.05.78.34 1.24.74 1.62" />'],
  ['utensils','Pratos','<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" /> <path d="M7 2v20" /> <path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />'],
  ['wine','Vinho','<path d="M8 22h8" /> <path d="M7 10h10" /> <path d="M12 15v7" /> <path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z" />'],
  ['cocktail','Drinks','<path d="M8 22h8" /> <path d="M12 11v11" /> <path d="m19 3-7 8-7-8Z" />'],
  ['cupcake','Doces','<path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" /> <path d="M8.5 8.5v.01" /> <path d="M16 15.5v.01" /> <path d="M12 12v.01" /> <path d="M11 17v.01" /> <path d="M7 14v.01" />'],
  ['donut','Donut','<path d="M20.5 10a2.5 2.5 0 0 1-2.4-3H18a2.95 2.95 0 0 1-2.6-4.4 10 10 0 1 0 6.3 7.1c-.3.2-.8.3-1.2.3" /> <circle cx="12" cy="12" r="3" />'],
  ['bread','Pães','<path d="M2 22 16 8" /> <path d="M3.47 12.53 5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z" /> <path d="M7.47 8.53 9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z" /> <path d="M11.47 4.53 13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94Z" /> <path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4Z" /> <path d="M11.47 17.47 13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z" /> <path d="M15.47 13.47 17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z" /> <path d="M19.47 9.47 21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0Z" />'],
  ['plus','Adicionais','<circle cx="12" cy="12" r="10" /> <path d="M8 12h8" /> <path d="M12 8v8" />'],
  ['star','Destaques','<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z" />'],
  ['tag','Promoções','<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /> <circle cx="7.5" cy="7.5" r=".5" fill="currentColor" />'],
  ['dots','Outros','<circle cx="12" cy="12" r="1" /> <circle cx="19" cy="12" r="1" /> <circle cx="5" cy="12" r="1" />']
];
var CAT_IC_BY={};CAT_ICONS.forEach(function(x){CAT_IC_BY[x[0]]=x});
var DEF_IC={pizza:'pizza',xs:'burger',xe:'sandwich',ad:'plus',bat:'fries',pas:'pastel',cmb:'bag',suc:'juice',cre:'icecream',ref:'can',esp:'skewer',other:'dots',list:'utensils'};
function catIcKey(c){
  if(typeof c==='string') return CAT_IC_BY[c]?c:(DEF_IC[c]||'tag');
  if(c&&CAT_IC_BY[c.ic]) return c.ic;
  return (c&&DEF_IC[c.id])||'tag';
}
function catSvg(key){return '<svg class="cic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+CAT_IC_BY[key][2]+'</svg>'}
function catIcon(c){return catSvg(catIcKey(c))}
function icPickerHTML(sel){
  return '<div class="ic-grid" role="group" aria-label="Ícones">'+CAT_ICONS.map(function(i){return '<button type="button" class="ic-opt'+(i[0]===sel?' on':'')+'" data-act="cf-ic-pick" data-i="'+i[0]+'" aria-label="'+i[1]+'" title="'+i[1]+'">'+catSvg(i[0])+'</button>'}).join('')+'</div>';
}
/* Seleções ainda não adicionadas (v34): ficam guardadas por comanda, só na memória,
   para que Voltar ou Fechar não apaguem o que o garçom marcou. */
function rascunho(){
  var c=curCmd(), k=c?c.id:'';
  if(!ui.rasc) ui.rasc={};
  return ui.rasc[k]||(ui.rasc[k]={sel:{},pz:null});
}
function pendentes(){
  var r=rascunho(), out=[];
  CATS.forEach(function(cat){
    if(cat.id==='pizza'){
      var p=r.pz&&pzState(r.pz);
      if(p) out.push({cat:cat,pz:r.pz,q:pzQtd(r.pz),tot:p.unit*pzQtd(r.pz)});
      return;
    }
    Object.keys(r.sel).forEach(function(k){
      var pr=k.split('#'), it=cpItem(cat,pr[0]); if(!it) return;
      var vi=pr.length>1?+pr[1]:-1;
      if(vi>=0&&!(it.vars&&it.vars[vi])) return;
      if(esgBloqueio(it,cat,vi>=0?it.vars[vi].rot:null)) return; /* esgotado não conclui */
      out.push({cat:cat,k:k,it:it,vi:vi,q:r.sel[k],tot:(vi>=0?it.vars[vi].preco:it.preco)*r.sel[k]});
    });
  });
  return out;
}
function addPizza(sh){
  var p=pzState(sh); if(!p) return;
  var meta=p.extra?{grupo:'Pizza',variacao:p.det,pid:p.extra.k.split('#')[0]}:{grupo:'Pizza',tam:sh.tam,sabores:p.ss.map(function(s){return s.nome}),saboresPids:p.ss.map(function(s){return s.pid}),borda:sh.borda||''};
  addItem(p.nome,p.det,p.unit,pzQtd(sh),(sh.obs||'').trim(),meta);
}
function addPendentes(lista){
  var r=rascunho();
  /* limpa antes de adicionar, para a tela já refletir o que sobrou */
  lista.forEach(function(x){if(x.pz) r.pz=null; else delete r.sel[x.k]});
  return function(){
    lista.forEach(function(x){
      if(x.pz) addPizza(x.pz);
      else if(x.vi>=0){var vv=x.it.vars[x.vi];addItem(x.it.nome,vv.rot,vv.preco,x.q,'',{grupo:x.cat.nome,variacao:vv.rot,pid:x.it.id})}
      else addItem(x.it.nome,x.it.det,x.it.preco,x.q,'',{grupo:x.cat.nome,pid:x.it.id});
    });
    var n=lista.reduce(function(s,x){return s+x.q},0);
    if(lista.length>1) toast('Adicionados '+n+' itens','ok');
  };
}
/* Broto/combo (v44.27.0): sem campos de sabor — o item expandido ganha
   só o campo Observação (opcional), mesmo padrão do Montar pizza, e a
   observação define os sabores no lançamento. Adicionar nunca exige. */
/* Pedir sabor (v44.27.1): só faz sentido em Bebidas (refrigerante e afins),
   onde a folha de sabores é a lista de refrigerantes. Fora de Bebidas o
   toggle some do Editar produto e um sabor:true já guardado fica preservado
   mas inerte (não pede nada ao adicionar; volta a valer se o produto voltar
   para Bebidas). Categoria nova/renomeada de bebidas também entra pelo nome. */
function catPedeSabor(cat){return !!cat&&(cat.id==='ref'||/bebida|refrigerante|refri/.test(norm(cat.nome||'')))}
function produtoPedeSabor(it,cat){return !!(it&&it.sabor&&catPedeSabor(cat))}
function nSabores(it){
  if(!it||it.vars||it.pz) return 0;
  var dono=achaProduto(it.id); if(produtoPedeSabor(it,dono&&dono.cat)) return 0;
  var m=norm(it.nome).match(/(\d+)\s*(pizzas? de 4 fatias|brotos?)/);
  if(m) return Math.max(1,Math.min(4,+m[1]));
  return /broto/.test(norm(it.nome))||/sabor em obs/.test(norm(it.det||''))?1:0;
}
function detVisivel(det){return /sabor em obs/.test(norm(det||''))?'':(det||'')}
function achaProduto(pid){
  var r=null;
  CATS.forEach(function(cat){cat.itens.forEach(function(it){if(it.id===pid) r={it:it,cat:cat}})});
  return r;
}
function obsAberto(pid){return !!(ui.obsItem&&ui.obsItem.pid===pid)}
function obsCampoHTML(valor,bind){
  return '<label class="field"><span>Observação (opcional)</span><input data-bind="'+bind+'" value="'+esc(valor||'')+'" autocomplete="off" placeholder="Ex.: sem cebola, bem assada"></label>';
}
function obsItemHTML(it){
  return '<div class="obs-exp">'+obsCampoHTML(ui.obsItem.obs,'obs-item')+
    '<button type="button" class="btn prim obs-go" data-act="obs-add" data-p="'+it.id+'">Adicionar · '+fmt(it.preco)+'</button></div>';
}
function obsBtn(it){var ab=obsAberto(it.id);return '<button type="button" class="bq-btn" data-act="obs-abre" data-p="'+it.id+'" aria-expanded="'+ab+'">'+(ab?'Recolher':'Observação')+'</button>'}
function maisBtn(attrs,rotulo){return '<button type="button" class="bq-plus" '+attrs+' aria-label="Adicionar '+esc(rotulo)+'">'+IC.plus+'</button>'}
function bqRow(nome,sub,ctl,extra){return '<div class="bq-row"><div class="bq-main"><b>'+esc(nome)+'</b><small>'+sub+'</small></div>'+ctl+(extra||'')+'</div>'}
/* cartão da faixa horizontal da mesa (v44): nome no topo, preço embaixo à esquerda, ação embaixo à direita; sem linha de categoria */
function railCard(nome,det,preco,ctl,extra){return '<div class="bq-row rail-card"><div class="bq-main"><b>'+esc(nome)+'</b>'+(det?'<small>'+esc(det)+'</small>':'')+'</div><div class="rail-foot"><span class="rail-preco">'+preco+'</span>'+ctl+'</div>'+(extra||'')+'</div>'}
/* Busca em todo o cardápio (v35): produtos de todas as categorias e sabores de pizza */
var BQ_MAX=30;
function buscaAchados(q){
  var termos=norm(q).split(/\s+/).filter(Boolean), out=[];
  function bate(t){return termos.every(function(w){return t.indexOf(w)>=0})}
  function por(nome,resto,o){var n=norm(nome);if(bate(n+' '+norm(resto))){
    o.nome=nome;o.peso=bate(n)?0:1;
    if(o.sab){var dono=esgProdutoDe(o.sab.pid);o.esg=!!(dono&&esgEstadoProd(dono.it))}
    else if(o.extra){var dono2=esgProdutoDe(o.extra.k.split('#')[0]);o.esg=!!(dono2&&esgBloqueio(dono2.it,dono2.cat,o.extra.rot||null))}
    else o.esg=!!esgBloqueio(o.it,o.cat);
    out.push(o)}}
  CATS.forEach(function(cat){
    cat.itens.forEach(function(it){
      if(cat.id==='pizza'){
        if(it.pz){var sb=SABORES.filter(function(s){return s.pid===it.id})[0];if(sb)por(it.nome,'pizza sabor '+sb.tipo,{sab:sb,pop:flavPop(it.nome)})}
        else pzExtras().filter(function(e){return e.k.split('#')[0]===it.id}).forEach(function(e){por(it.nome,[e.rot,e.det,cat.nome].join(' '),{extra:e,cat:cat,pop:itemPop(it.nome)})});
        return;
      }
      por(it.nome,[it.det,cat.nome].join(' '),{it:it,cat:cat,pop:itemPop(it.nome)});
    });
  });
  return out.sort(function(a,b){return (a.esg?1:0)-(b.esg?1:0)||a.peso-b.peso||b.pop-a.pop||a.nome.localeCompare(b.nome,'pt-BR')});
}
function bqItem(a,faixa){
    if(a.esg){
      var nomeEsg=a.nome+(a.extra&&a.extra.rot?' · '+a.extra.rot:'');
      var subEsg=a.sab?'Pizza '+(a.sab.tipo==='Doces'?'doce':'salgada'):esc(a.cat.nome);
      if(faixa) return '<button type="button" class="bq-row rail-card esg-row" data-act="esg-toast" data-rotulo="'+esc(nomeEsg)+'" aria-label="'+esc(nomeEsg)+', esgotado"><span class="bq-main"><b>'+esc(nomeEsg)+'</b></span><span class="rail-foot">'+esgPill()+'</span></button>';
      return '<button type="button" class="bq-row esg-row" data-act="esg-toast" data-rotulo="'+esc(nomeEsg)+'" aria-label="'+esc(nomeEsg)+', esgotado"><span class="bq-main"><b>'+esc(nomeEsg)+'</b><small>'+subEsg+'</small></span>'+esgPill()+'</button>';
    }
    if(a.sab){
      var pz=rascunho().pz, ss=pz&&pz.tipo!=='Outras'?pz.sab:[];
      var rot=ss.indexOf(a.sab.id)>=0?'Ver':ss.length===1?'Meio a meio':'Montar';
      var btn='<button type="button" class="bq-btn" data-act="bq-pz" data-sid="'+a.sab.id+'" aria-label="'+rot+': pizza '+esc(a.nome)+'">'+rot+'</button>';
      if(faixa) return railCard(a.nome,'','<small>a partir de</small>'+fmt(a.sab.preco.P),btn);
      return bqRow(a.nome,'Pizza '+(a.sab.tipo==='Doces'?'doce':'salgada')+' · a partir de '+fmt(a.sab.preco.P),btn);
    }
    if(a.extra){
      var base=achaProduto(a.extra.k.split('#')[0]);
      var nomeE=a.nome+(a.extra.rot?' · '+a.extra.rot:'');
      if(base&&nSabores(base.it)){
        if(faixa) return railCard(nomeE,detVisivel(a.extra.det||''),fmt(a.extra.preco),obsBtn(base.it),obsAberto(base.it.id)?obsItemHTML(base.it):'');
        return bqRow(a.nome,esc(a.cat.nome)+' · '+fmt(a.extra.preco),obsBtn(base.it),obsAberto(base.it.id)?obsItemHTML(base.it):'');
      }
      var btnE='<button type="button" class="bq-btn" data-act="bq-extra" data-k="'+a.extra.k+'">Abrir</button>';
      if(faixa) return railCard(nomeE,detVisivel(a.extra.det||''),fmt(a.extra.preco),btnE);
      return bqRow(nomeE,esc(a.cat.nome)+' · '+fmt(a.extra.preco),btnE);
    }
    var it=a.it;
    if(it.vars){
      var ab=ui.addOpen===it.id;
      var btnV='<button type="button" class="bq-btn" data-act="bq-open" data-p="'+it.id+'" aria-expanded="'+ab+'">'+(ab?'Recolher':'Tamanho')+'</button>';
      var vars=ab?'<span class="cp-vars">'+it.vars.map(function(x,vi){var fora=!!esgEstadoVar(it,x.rot);return '<span class="cp-var'+(fora?' esg':'')+'"><span>'+esc(x.rot)+' <b>'+fmt(x.preco)+'</b></span>'+(fora?esgPill():maisBtn('data-act="agora" data-p="'+it.id+'" data-vi="'+vi+'"',it.nome+' '+x.rot))+'</span>'}).join('')+'</span>':'';
      if(faixa) return railCard(it.nome,detVisivel(it.det),'<small>a partir de</small>'+fmt(esgPreco(it)),btnV,vars);
      return bqRow(it.nome,esc(a.cat.nome)+' · '+cpPrice(it),btnV,vars);
    }
    if(produtoPedeSabor(it,a.cat)){
      var fe=FLAT.filter(function(x){return x.id===it.id})[0];
      var btnS='<button type="button" class="bq-btn" data-act="bq-sabor" data-i="'+(fe?fe.i:-1)+'">Sabor</button>';
      if(faixa) return railCard(it.nome,detVisivel(it.det),fmt(it.preco),btnS);
      return bqRow(it.nome,esc(a.cat.nome)+' · '+fmt(it.preco),btnS);
    }
    if(nSabores(it)){
      if(faixa) return railCard(it.nome,detVisivel(it.det),fmt(it.preco),obsBtn(it),obsAberto(it.id)?obsItemHTML(it):'');
      return bqRow(it.nome,esc(a.cat.nome)+' · '+fmt(it.preco),obsBtn(it),obsAberto(it.id)?obsItemHTML(it):'');
    }
    var dv=detVisivel(it.det);
    if(faixa) return railCard(it.nome,dv,fmt(it.preco),maisBtn('data-act="agora" data-p="'+it.id+'"',it.nome));
    return bqRow(it.nome,esc(a.cat.nome)+(dv?' · '+esc(dv):'')+' · '+fmt(it.preco),maisBtn('data-act="agora" data-p="'+it.id+'"',it.nome));
}
function buscaHTML(q){
  var todos=buscaAchados(q);
  if(!todos.length) return '<div class="bq-vazio"><p class="empty" role="status">Nenhum produto com “'+esc(q.trim())+'”.</p><button type="button" class="btn" data-act="bq-limpar">Limpar busca</button></div>';
  var h='<h4 class="bq-h" role="status">'+todos.length+(todos.length===1?' resultado':' resultados')+' em todo o cardápio</h4><div class="bq-list">';
  h+=todos.slice(0,BQ_MAX).map(bqItem).join('')+'</div>';
  if(todos.length>BQ_MAX) h+='<p class="dim bq-mais">Mostrando os primeiros '+BQ_MAX+'.</p>';
  return h;
}
/* Mais pedidos (v36): os produtos ou sabores que mais saíram neste aparelho. Na folha, grade 2x2; na mesa, faixa horizontal (v44). A ordem fica parada enquanto a tela está aberta. */
var TOP_MAX=4;
function bqId(a){return a.sab?'s:'+a.sab.pid:a.extra?'e:'+a.extra.k:'p:'+a.it.id}
function topHTML(id,faixa){
  if(S.cfg.topModo==='fav') return favGradeHTML(id||'bqTop',faixa);
  var todos=buscaAchados('').filter(function(a){return !a.esg});
  var ordenados=todos.filter(function(a){return a.pop>0}).sort(function(a,b){return b.pop-a.pop||a.nome.localeCompare(b.nome,'pt-BR')});
  if(!ui.tops) ui.tops=ordenados.slice(0,TOP_MAX).map(bqId);
  var lista=ui.tops.map(function(id){return todos.filter(function(a){return bqId(a)===id})[0]}).filter(Boolean);
  if(lista.length<TOP_MAX&&ui.tops.length&&lista.length<ui.tops.length){
    ordenados.forEach(function(a){
      if(lista.length<TOP_MAX&&lista.indexOf(a)<0) lista.push(a);
    });
    ui.tops=lista.map(bqId);
  }
  if(faixa&&!lista.length) return ''; /* sem mais pedidos, sem título órfão na mesa */
  return '<section class="bq-top" id="'+(id||'bqTop')+'"><h4 class="bq-h">'+(faixa?'Mais pedidos / Atalhos':'Mais pedidos')+'</h4>'+(lista.length?'<div class="bq-list'+(faixa?' top-rail':'')+'">'+lista.map(function(a){return bqItem(a,faixa)}).join('')+'</div>':'')+'</section>';
}
/* Atalhos de produtos (v38): cada opção do atalho é fixa ou perguntada no toque.
   favInfo: null = posição vazia (ou produto excluído); revisar = algo salvo saiu do cardápio.
   Borda do atalho de pizza (v44.35.0), mesma tripla das folhas de lançamento
   (null = não respondida/perguntar, '' = sem borda, nome = fixa): no dado
   salvo, Perguntar é o campo AUSENTE — atalho antigo e backup antigo abrem
   idênticos e perguntam como sempre; '' e nome gravam o campo. Nome fora de
   BORDAS (backup estranho) cai em Perguntar, sem virar "Revisar atalho"
   (revisar é para item que saiu do cardápio, e a lista de bordas é fixa). */
function bordaFav(f){
  var b=f?f.borda:null;
  if(b==='') return '';
  return BORDAS.indexOf(b)>=0?b:null;
}
function favInfo(f){
  if(!f) return null;
  var r={nome:f.apelido||'',ask:[],preco:0,aPartir:false,revisar:false};
  if(f.t==='pz'){
    if(!f.sabores.length){ /* perguntar o sabor no toque (v44.21.0): abre o montar pizza */
      if(!r.nome) r.nome='Pizza';
      r.ss=[];r.perguntarSabor=true;r.ask.push('sabores');r.aPartir=true;
      var dispPz=SABORES.filter(function(x){var dono=esgProdutoDe(x.pid);return !(dono&&esgEstadoProd(dono.it))});
      if(SABORES.length&&!dispPz.length) r.esg='Sabores de pizza esgotados';
      r.preco=(dispPz.length?Math.min.apply(null,dispPz.map(function(x){return x.preco[f.tam||'P']})):0)+(bordaFav(f)?BORDA:0); /* borda fixa entra no "a partir de" */
      return r;
    }
    var ss=f.sabores.map(function(pid){return SABORES.filter(function(x){return x.pid===pid})[0]});
    var ok=ss.filter(Boolean);
    if(!r.nome) r.nome=ok.length===2?'½ '+ok[0].nome+' + ½ '+ok[1].nome:ok.length?ok[0].nome:'Pizza';
    r.ss=ok;
    if(ok.length!==ss.length){r.revisar=true;return r}
    var sabFora=ok.filter(function(x){var dono=esgProdutoDe(x.pid);return dono&&esgEstadoProd(dono.it)})[0];
    if(sabFora) r.esg=sabFora.nome+' esgotado';
    if(!f.tam) r.ask.push('tam');
    /* três caminhos do atalho completo (desenho aprovado): Sem borda ('')
       lança direto sem perguntar — com tamanho fixo, ask fica vazio e o
       favClick lança no toque; borda fixa abre a folha pré-marcada, para
       trocar só naquele lançamento; Perguntar (null) abre pedindo a borda.
       Sem borda faltando outra coisa (tamanho/sabor): a folha/Montar abre
       pelo outro motivo, com Sem borda pré-marcada. */
    var bd=bordaFav(f);
    if(bd!=='') r.ask.push('borda');
    r.aPartir=!f.tam||bd===null; /* sem tamanho ou perguntando a borda, o preço pode subir */
    r.preco=Math.max.apply(null,ok.map(function(x){return x.preco[f.tam||'P']}))+(bd?BORDA:0);
    return r;
  }
  var p=achaProduto(f.pid); if(!p) return null;
  var it=p.it; r.it=it; r.cat=p.cat;
  var auto=it.nome;
  if(it.pz){r.revisar=true}
  else if(it.vars){
    if(f.tam){
      var v=it.vars.filter(function(x){return x.rot===f.tam})[0];
      if(v){r.preco=v.preco;auto+=' · '+v.rot;if(esgEstadoVar(it,v.rot)) r.esg=it.nome+' · '+v.rot+' esgotado'}else r.revisar=true;
    }else{r.ask.push('tam');r.aPartir=true;r.preco=esgPreco(it);if(esgTodo(it)) r.esg=it.nome+' esgotado'}
  }else{
    r.preco=it.preco;
    if(produtoPedeSabor(it,p.cat)){
      if(!f.sabor){r.ask.push('sabor');var bloqS=esgBloqueio(it,p.cat);if(bloqS) r.esg=bloqS+' esgotado'}
      else{auto+=' · '+f.sabor;if(S.cfg.sabores.indexOf(f.sabor)<0) r.revisar=true;
        else if(esgEstadoProd(it)) r.esg=it.nome+' esgotado';
        else if(esgEstadoSabor(f.sabor)) r.esg=f.sabor+' esgotado'}
    }else{
      r.brotos=nSabores(it);
      if(r.brotos) r.ask.push('broto'); /* painel só com a observação, sem exigir */
      var bloqP=esgBloqueio(it,p.cat);if(bloqP) r.esg=bloqP+' esgotado';
    }
  }
  if(!r.nome) r.nome=auto;
  return r;
}
/* monta o lançamento; null enquanto faltar resposta. borda: null = não respondida, '' = sem borda */
function favItem(info,f,r){
  if(!info||info.revisar||info.esg) return null;
  if(f.t==='pz'){
    if(!info.ss.length) return null;
    var tam=r.tam||f.tam, bd=typeof r.borda==='string'?r.borda:bordaFav(f);
    if(!tam||typeof bd!=='string') return null;
    var p=pzState({tam:tam,sab:info.ss.map(function(x){return x.id}),borda:bd});
    if(!p) return null;
    return {nome:p.nome,det:p.det,unit:p.unit,obs:'',meta:{grupo:'Pizza',tam:tam,sabores:info.ss.map(function(x){return x.nome}),saboresPids:info.ss.map(function(x){return x.pid}),borda:bd}};
  }
  var it=info.it;
  if(it.vars){
    var rot=f.tam||r.tam, v=it.vars.filter(function(x){return x.rot===rot})[0];
    if(!v||esgEstadoVar(it,v.rot)) return null;
    return {nome:it.nome,det:v.rot,unit:v.preco,obs:'',meta:{grupo:info.cat.nome,variacao:v.rot,pid:it.id}};
  }
  if(produtoPedeSabor(it,info.cat)){
    var sb=String(f.sabor||r.sabor||'').trim().slice(0,40);
    if(!sb||esgEstadoProd(it)||esgEstadoSabor(sb)) return null;
    return {nome:it.nome+' · '+sb,det:'',unit:it.preco,obs:'',meta:{grupo:'Bebidas',base:it.nome,sabor:sb,pid:it.id}};
  }
  if(esgBloqueio(it,info.cat)) return null;
  var vs=(f.brotos||[]).map(function(x){return String(x||'').trim().slice(0,40)}).filter(Boolean);
  var obs=String(r.obs||'').trim()||(!vs.length?'':vs.length===1?'Sabor: '+vs[0]:'Sabores: '+vs.slice(0,-1).join(', ')+' e '+vs[vs.length-1]);
  var meta={grupo:info.cat.nome,pid:it.id}; if(vs.length) meta.saboresBroto=vs;
  return {nome:it.nome,det:detVisivel(it.det),unit:it.preco,obs:obs,meta:meta};
}
function favGradeHTML(id,faixa){
  var h=S.cfg.favoritos.map(function(f,k){
    var i=favInfo(f);
    if(!i) return '<button type="button" class="fav-card fav-vazio" data-act="fav-config" data-i="'+k+'">'+IC.plus+'<span>Adicionar atalho</span></button>';
    if(i.revisar) return '<button type="button" class="fav-card fav-rev" data-act="fav-config" data-i="'+k+'"><span class="fav-nome">'+esc(i.nome)+'</span><span class="fav-sub">Revisar atalho</span></button>';
    var psub=i.perguntarSabor?'<span class="fav-sub">Perguntar sabor</span>':'';
    if(i.esg){
      if(faixa) return '<button type="button" class="fav-card esg-card" data-act="fav-tap" data-i="'+k+'" aria-label="'+esc(i.nome)+', esgotado"><span class="fav-nome">'+esc(i.nome)+'</span><span class="rail-foot">'+esgPill()+'<span class="rail-preco">'+fmt(i.preco)+'</span></span></button>';
      return '<button type="button" class="fav-card esg-card" data-act="fav-tap" data-i="'+k+'" aria-label="'+esc(i.nome)+', esgotado"><span class="fav-top"><span class="fav-nome">'+esc(i.nome)+'</span>'+esgPill()+'</span><span class="fav-sub"><b>'+(i.aPartir?'a partir de ':'')+fmt(i.preco)+'</b></span></button>';
    }
    if(faixa) return '<button type="button" class="fav-card" data-act="fav-tap" data-i="'+k+'"><span class="fav-nome">'+esc(i.nome)+'</span>'+psub+'<span class="rail-foot"><span class="rail-preco">'+(i.aPartir?'<small>a partir de</small>':'')+fmt(i.preco)+'</span><span class="rail-mais" aria-hidden="true">'+IC.plus+'</span></span></button>';
    return '<button type="button" class="fav-card" data-act="fav-tap" data-i="'+k+'"><span class="fav-top"><span class="fav-nome">'+esc(i.nome)+'</span><span class="fav-mais" aria-hidden="true">'+IC.plus+'</span></span>'+psub+'<span class="fav-sub"><b>'+(i.aPartir?'a partir de ':'')+fmt(i.preco)+'</b></span></button>';
  }).join('');
  return '<section class="bq-top" id="'+id+'"><h4 class="bq-h">'+(faixa?'Mais pedidos / Atalhos':'Atalhos')+'</h4><div class="'+(faixa?'fav-rail':'fav-grid')+'">'+h+'</div></section>';
}
/* painel com tudo o que o atalho pergunta; nada vem marcado */
function favResp(sh){return {tam:sh.tam,borda:sh.borda,sabor:sh.sabor||sh.outro,obs:sh.obs}}
/* o que ainda falta responder, na ordem do painel; '' = pronto para lançar */
function favRespondeu(k,info,f,r){
  if(k==='tam') return !!r.tam;
  if(k==='borda') return typeof r.borda==='string';
  if(k==='sabor'||k==='sabores') return !!String(r.sabor||'').trim();
  return true; /* broto/combo: observação opcional, nunca falta */
}
function favFalta(info,f,r){
  if(info.esg) return 'Esgotado';
  if(info.it&&info.it.vars&&r.tam&&esgEstadoVar(info.it,r.tam)) return 'Esgotado';
  if(r.sabor&&esgEstadoSabor(r.sabor)) return 'Sabor esgotado';
  var txt={tam:'Escolha o tamanho',borda:'Escolha a borda',sabor:'Escolha o sabor',sabores:'Escolha o sabor',broto:''};
  for(var i=0;i<info.ask.length;i++) if(!favRespondeu(info.ask[i],info,f,r)) return txt[info.ask[i]];
  return '';
}
/* rodapé padrão (v44.25.0): stepper ou contagem em pílula à esquerda +
   ação em pílula à direita, no design do rodapé do atalho. Um componente
   só para atalho, montar pizza, categoria, pendentes e produto simples. */
function rdStepper(act,attrs,qtd,aria,inputAttrs,menosOff){
  return '<div class="rd-step"><button type="button" data-act="'+act+'" '+attrs+' data-d="-1" aria-label="Diminuir quantidade"'+(menosOff?' disabled':'')+'>−</button><input class="qty rd-qty" inputmode="numeric" '+inputAttrs+' value="'+qtd+'" aria-label="'+aria+'" autocomplete="off"><button type="button" data-act="'+act+'" '+attrs+' data-d="1" aria-label="Aumentar quantidade">+</button></div>';
}
function rdContagem(n){
  return '<span class="rd-count" aria-label="'+n+(n===1?' item selecionado':' itens selecionados')+'">'+n+(n===1?' item':' itens')+'</span>';
}
function rdBotao(act,label,off){
  /* v44.28.1: rótulo longo (>=20 caracteres, ex.: total grande) desce um
     degrau de fonte (.rd-longo) para nunca cortar na pílula em 360px */
  return '<button type="button" class="btn prim rd-add'+(String(label).length>=20?' rd-longo':'')+'"'+(act?' data-act="'+act+'"':'')+(off?' disabled':'')+'>'+label+'</button>';
}
function rdRodape(esq,btn){return '<div class="rd-rodape">'+esq+btn+'</div>'}
function favFootHTML(sh){
  var f=S.cfg.favoritos[sh.i], i=favInfo(f), r=favResp(sh), falta=favFalta(i,f,r), x=falta?null:favItem(i,f,r);
  return rdRodape(rdStepper('fav-qtd','',sh.qtd,'Quantidade','data-chg="fav-qty"',sh.qtd<=1),
    rdBotao('fav-add',x?'Adicionar · '+fmt(x.unit*sh.qtd):falta,!x));
}
function opcao(act,attrs,on,html){return '<button type="button" class="sab-ch" data-act="'+act+'" '+attrs+' aria-pressed="'+!!on+'">'+html+'</button>'}
function favSecao(k,rotulo,ok){return '<h4 class="fav-h'+(ok?' ok':'')+'" data-sec="'+k+'">'+rotulo+'<span aria-label="escolhido"> ✓</span></h4>'}
function favPainelHTML(sh){
  var f=S.cfg.favoritos[sh.i], i=favInfo(f);
  if(!i||i.revisar) return sheetHead('Atalho')+'<div class="s-body"><p class="empty">Este atalho precisa ser revisado nas Configurações.</p></div>';
  var r=favResp(sh), h='';
  if(f.t==='pz'){
    /* atalho de pizza já montada no desenho do Montar pizza (v44.24.0) e
       na ordem do desenho aprovado (v44.35.0): título numa linha só,
       sabores em cards selecionados só de leitura (com ranking), tamanho
       em grade de 3 cards, borda em grade. Sem tamanho fixo no cadastro,
       abre sem tamanho: exige escolher; borda definida vem pré-marcada
       (sh.borda), Perguntar abre sem nada marcado. */
    var tam=sh.tam||f.tam||'';
    var rank={};
    SABORES.slice().sort(function(a,b){return flavPop(b.nome)-flavPop(a.nome)||a.nome.localeCompare(b.nome,'pt-BR')})
      .filter(function(x){return flavPop(x.nome)>0}).slice(0,3)
      .forEach(function(x,k){rank[x.id]=k+1});
    h+='<h4 class="at-h">Sabores</h4><div class="pz-grid">'+i.ss.map(function(x){
      var dono=esgProdutoDe(x.pid), fora=!!(dono&&esgEstadoProd(dono.it));
      return '<div class="pz-card selected fav-sab-card'+(rank[x.id]&&!fora?' ranked':'')+(fora?' esg-card':'')+'" aria-label="'+esc(x.nome)+(fora?', esgotado':' (sabor do atalho)')+'">'+
        (rank[x.id]&&!fora?rankHTML(rank[x.id]):'')+
        '<span class="pz-card-name">'+esc(x.nome)+'</span>'+(fora?esgPill():'<span class="pz-card-price">'+fmt(x.preco[tam||'G'])+'</span>')+
        '<span class="sab-check" aria-hidden="true">✓</span></div>';
    }).join('')+'</div>';
    h+='<h4 class="at-h">Tamanho</h4>'+tamCards('fav-set','data-k="tam" data-v',tam,false);
    h+='<h4 class="at-h">Borda</h4><div class="sab-cards borda-cards">'+
      sabCard('fav-set','data-k="borda" data-v=""',sh.borda==='','Sem borda','',true)+
      BORDAS.map(function(b){return sabCard('fav-set','data-k="borda" data-v="'+b+'"',sh.borda===b,b,'+'+fmt(BORDA))}).join('')+'</div>';
    return sheetHead(esc(i.nome),sh.volta==='add'?'fav-back':null)+
      '<div class="s-body fav-painel">'+h+'</div><div class="s-foot" id="favFoot">'+favFootHTML(sh)+'</div>';
  }
  var head=sheetHead(esc(i.nome),sh.volta==='add'?'fav-back':null,esc(i.cat.nome));
  if(i.ask.indexOf('tam')>=0){
    var ops=i.it.vars.map(function(x){return [x.rot,x.rot,'',x.preco]});
    h+=favSecao('tam','Tamanho',!!sh.tam)+'<div class="fav-tams n'+Math.min(3,ops.length)+'">'+ops.map(function(o){var fora=!!esgEstadoVar(i.it,o[0]);return fora?'<button type="button" class="sab-ch esg-card" data-act="esg-toast" data-rotulo="'+esc(i.it.nome+' · '+o[0])+'" aria-label="'+esc(o[1])+', esgotado"><strong>'+esc(o[1])+'</strong>'+esgPill()+'</button>':opcao('fav-set','data-k="tam" data-v="'+esc(o[0])+'"',sh.tam===o[0],'<strong>'+esc(o[1])+'</strong>'+(o[2]?'<small>'+o[2]+'</small>':'')+'<b>'+fmt(o[3])+'</b>')}).join('')+'</div>';
  }
  if(i.ask.indexOf('sabor')>=0){
    /* v44.38.0: sabor do atalho na grade de cards (padrão tamanho/borda),
       só nesta folha — categoria Bebidas segue em linhas. Outro sabor é
       o card que fecha a grade e abre o campo de digitar. */
    var outroOn=!!String(sh.outro||'').trim();
    h+=favSecao('sabor','Sabor',favRespondeu('sabor',i,f,r))+'<div class="sab-cards fav-sab-grade">'+
      S.cfg.sabores.map(function(x){return esgEstadoSabor(x)?'<button type="button" class="sab-card esg-card" data-act="esg-toast" data-rotulo="'+esc(x)+'" aria-label="'+esc(x)+', esgotado"><span class="sab-card-nome">'+esc(x)+'</span>'+esgPill()+'</button>':sabCard('fav-set','data-k="sabor" data-v="'+esc(x)+'"',sh.sabor===x,esc(x),'')}).join('')+
      sabCard('fav-outro','',outroOn||sh.outroOpen,'Outro sabor','Digitar')+'</div>'+
      ((sh.outroOpen||outroOn)?'<label class="field"><span>Outro sabor</span><input id="favOutro" data-bind="fp.outro" value="'+esc(sh.outro)+'" maxlength="40" autocomplete="off" placeholder="Ex.: Sprite"></label>':'');
  }
  if(i.ask.indexOf('broto')>=0) h+=obsCampoHTML(sh.obs,'fp.obs');
  return head+'<div class="s-body fav-painel">'+h+'</div><div class="s-foot" id="favFoot">'+favFootHTML(sh)+'</div>';
}
function favMarcas(sh){
  var f=S.cfg.favoritos[sh.i], i=favInfo(f), r=favResp(sh);
  document.querySelectorAll('#sheet .fav-h').forEach(function(el){el.classList.toggle('ok',favRespondeu(el.dataset.sec,i,f,r))});
}
function favLanca(f,x,qtd,volta){
  var i=favInfo(f), rot=i.nome;
  if(volta==='add'){ui.sheet={type:'add'};renderSheet()} else closeSheet();
  addComDesfazer(rot,function(){addItem(x.nome,x.det,x.unit,qtd,x.obs,x.meta)});
  if(volta!=='add') renderDetail();
}
/* Folha de Produtos/Atalhos/Observações (linhas diretas de Ajustes; full só vindo da mesa). */
function abreConfig(extra){openSheet(Object.assign({type:'config',err:'',novoSab:'',novoAt:'',c:'all',sort:'padrao'},extra||{}))}

/* Configurações dos atalhos */
function favRascunho(f){
  var d={t:'',pid:'',tam:'',borda:null,sabor:'',brotos:['','','',''],sabores:[],apelido:'',q:''};
  if(!f) return d;
  d.t=f.t;d.apelido=f.apelido;
  if(f.t==='pz'){d.sabores=f.sabores.filter(function(p){return SABORES.some(function(x){return x.pid===p})});d.tam=f.tam;d.borda=bordaFav(f);return d}
  var p=achaProduto(f.pid); if(!p||p.it.pz){d.t='';return d}
  d.pid=f.pid;
  if(p.it.vars&&p.it.vars.some(function(x){return x.rot===f.tam})) d.tam=f.tam;
  if(S.cfg.sabores.indexOf(f.sabor)>=0) d.sabor=f.sabor;
  f.brotos.forEach(function(x,k){d.brotos[k]=x});
  return d;
}
function favAbre(sh,k){
  sh.fi=k;sh.fd=favRascunho(S.cfg.favoritos[k]);sh.fq2='';
  sh.view=sh.fd.t?'favedit':'favpick';sh.err='';
}
function cfFavs(){
  var m=S.cfg.topModo;
  return cfHead('Atalhos de produtos','cf-back')+'<div class="s-body">'+
    '<div class="seg" role="group" aria-label="O que mostrar">'+[['pop','Mais pedidos'],['fav','Personalizados']].map(function(o){return '<button type="button" class="'+(m===o[0]?'on':'')+'" aria-pressed="'+(m===o[0])+'" data-act="cf-modo" data-v="'+o[0]+'">'+o[1]+'</button>'}).join('')+'</div>'+
    '<div class="fav-grid">'+S.cfg.favoritos.map(function(f,k){
      var i=favInfo(f);
      return i?'<button type="button" class="fav-card'+(i.revisar?' fav-rev':'')+(i.esg?' esg-card':'')+'" data-act="cf-fav" data-i="'+k+'"><span class="fav-nome">'+esc(i.nome)+'</span>'+(i.revisar?'<span class="fav-sub">Revisar atalho</span>':i.esg?esgPill():i.perguntarSabor?'<span class="fav-sub">Perguntar sabor</span>':'')+'</button>'
        :'<button type="button" class="fav-card fav-vazio" data-act="cf-fav" data-i="'+k+'">'+IC.plus+'<span>Adicionar atalho</span></button>';
    }).join('')+'</div></div>';
}
function favPickListHTML(sh){
  var q=norm(sh.fq2||''), h='';
  if(!q||'pizza montada'.indexOf(q)>=0) h+='<button type="button" class="cf-prod" data-act="cf-fav-pz"><div><b>Pizza montada</b></div></button>';
  CATS.forEach(function(cat){cat.itens.forEach(function(it){
    if(it.pz||norm(it.nome+' '+cat.nome).indexOf(q)<0) return;
    h+='<button type="button" class="cf-prod" data-act="cf-fav-prod" data-p="'+it.id+'"><div><b>'+esc(it.nome)+'</b><small>'+esc(cat.nome)+' · '+cpPrice(it)+'</small></div></button>';
  })});
  return h||'<p class="empty">Nenhum produto encontrado.</p>';
}
function cfFavPick(sh){
  return cfHead('Escolher produto','cf-back')+'<div class="s-sub">'+searchRow('<input id="favQ" type="search" data-bind="sh.fq2" placeholder="Buscar produto" autocomplete="off" value="'+esc(sh.fq2||'')+'">',false)+'</div><div class="s-body"><div id="favPick">'+favPickListHTML(sh)+'</div></div>';
}
/* card de sabor da folha de atalho (v44.20.0): grade 2 colunas, selecionado
   com borda do acento/fundo de seleção e ✓ em círculo; "Perguntar na hora" é o card largo */
function sabCard(act,attrs,on,nome,sub,largo){
  return '<button type="button" class="sab-card'+(largo?' largo':'')+(on?' on':'')+'" data-act="'+act+'" '+attrs+' aria-pressed="'+!!on+'"><span class="sab-card-nome">'+nome+'</span>'+(sub?'<span class="sab-card-sub">'+sub+'</span>':'')+(on?'<span class="sab-check" aria-hidden="true">✓</span>':'')+'</button>';
}
/* grade de tamanho da pizza (v44.35.0, desenho aprovado): mesmos cards de
   sabor — cadastro 2x2 com Perguntar, lançamento 3 cards P/M/G sem
   Perguntar (lá o tamanho é escolhido na hora e continua exigido).
   attr é o atributo que carrega o valor em cada folha. */
function tamCards(act,attr,atual,perguntar){
  var h=perguntar?sabCard(act,attr+'=""',!atual,'Perguntar','Escolhe ao lançar'):'';
  h+=['P','M','G'].map(function(t){return sabCard(act,attr+'="'+t+'"',atual===t,t,TAMS[t])}).join('');
  return '<div class="sab-cards tam-cards'+(perguntar?'':' tres')+'" role="group" aria-label="Tamanho">'+h+'</div>';
}
function pzPrecoCurto(c){return c%100===0?String(c/100):fmt(c)}
function favSabListHTML(sh){
  var d=sh.fd, q=norm(sh.fq2||'');
  var h=(!q||'perguntar na hora'.indexOf(q)>=0)?sabCard('cf-fav-sab-perguntar','',!d.sabores.length,'Perguntar na hora','Escolhe ao lançar',true):'';
  return h+SABORES.filter(function(x){return d.sabores.indexOf(x.pid)>=0||!q||norm(x.nome).indexOf(q)>=0})
    .sort(function(a,b){return (d.sabores.indexOf(b.pid)>=0)-(d.sabores.indexOf(a.pid)>=0)})
    .map(function(x){return sabCard('cf-fav-sab','data-p="'+x.pid+'"',d.sabores.indexOf(x.pid)>=0,esc(x.nome),'P '+pzPrecoCurto(x.preco.P)+' · M '+pzPrecoCurto(x.preco.M)+' · G '+pzPrecoCurto(x.preco.G))}).join('');
}
function cfFavEdit(sh){
  var d=sh.fd, h='', p=d.t==='prod'?achaProduto(d.pid):null;
  function escolhas(k,lista){return '<div class="sab-chs">'+[['','Perguntar']].concat(lista).map(function(o){return opcao('cf-fav-set','data-k="'+k+'" data-v="'+esc(o[0])+'"',d[k]===o[0],esc(o[1]))}).join('')+'</div>'}
  h+='<h4 class="at-h">Produto</h4><button type="button" class="cf-link" data-act="cf-fav-trocar"><span><b>'+esc(d.t==='pz'?'Pizza montada':p?p.it.nome:'')+'</b></span><span class="cf-trocar">Trocar ›</span></button>';
  if(d.t==='pz'){
    h+='<h4 class="at-h">Sabores · até 2</h4><input class="input" id="favSabQ" type="search" data-bind="sh.fq2" placeholder="Filtrar sabores" autocomplete="off" value="'+esc(sh.fq2||'')+'"><div class="sab-cards fav-sabs" id="favSabs">'+favSabListHTML(sh)+'</div>'+
      '<h4 class="at-h">Tamanho</h4>'+tamCards('cf-fav-set','data-k="tam" data-v',d.tam,true)+
      /* BORDA no cadastro (v44.35.0): Perguntar viaja como data-v="perguntar"
         porque '' já é Sem borda; o handler volta para null no rascunho */
      '<h4 class="at-h">Borda</h4><div class="sab-cards">'+
      sabCard('cf-fav-set','data-k="borda" data-v="perguntar"',d.borda==null,'Perguntar','Escolhe ao lançar')+
      sabCard('cf-fav-set','data-k="borda" data-v=""',d.borda==='','Sem borda','Não pergunta')+
      BORDAS.map(function(b){return sabCard('cf-fav-set','data-k="borda" data-v="'+b+'"',d.borda===b,b,'+'+fmt(BORDA))}).join('')+'</div>';
  }else if(p){
    if(p.it.vars) h+='<h4 class="at-h">Tamanho</h4>'+escolhas('tam',p.it.vars.map(function(x){return [x.rot,x.rot]}));
    else if(produtoPedeSabor(p.it,p.cat)) h+='<h4 class="at-h">Sabor</h4><div class="sab-cards">'+
      sabCard('cf-fav-set','data-k="sabor" data-v=""',!d.sabor,'Perguntar na hora','Escolhe ao lançar',true)+
      S.cfg.sabores.map(function(x){return sabCard('cf-fav-set','data-k="sabor" data-v="'+esc(x)+'"',d.sabor===x,esc(x),fmt(p.it.preco))}).join('')+'</div>';
    /* broto/combo: sem campo de sabor no cadastro (v44.27.0); sabor fixo
       antigo em d.brotos é preservado no salvar e vira observação inicial */
  }
  h+='<label class="field fav-ap"><span>Apelido (opcional)</span><input data-bind="fd.apelido" value="'+esc(d.apelido)+'" maxlength="24" autocomplete="off" placeholder="Ex.: Seca/Cala"></label>';
  if(S.cfg.favoritos[sh.fi]) h+='<button type="button" class="btn wide" data-act="cf-fav-del">Remover atalho</button>';
  return cfHead('Atalho '+(sh.fi+1),'cf-back')+'<div class="s-body">'+h+'</div><div class="s-foot"><button type="button" class="btn prim wide" id="favSalvar" data-act="cf-fav-save">Salvar atalho</button></div>';
}
function favClick(a,d,sh){
  var f, i, x;
  if(a==='fav-config'){abreConfig({view:'favs',full:true});if(S.cfg.favoritos[+d.i]){favAbre(ui.sheet,+d.i);renderSheet('passo')}return true}
  if(a==='fav-tap'){
    f=S.cfg.favoritos[+d.i]; i=favInfo(f); if(!i||i.revisar) return true;
    if(i.esg){toast(i.esg,'erro');return true}
    var volta=sh&&sh.type==='add'?'add':'mesa';
    if(i.perguntarSabor){openSheet({type:'pizza',tam:f.tam||'',sab:[],borda:bordaFav(f)||'',qtd:1,f:'',obs:'',tipo:'Salgadas',volta:volta==='add'?'':'mesa'});return true} /* borda definida pré-marcada no Montar; Perguntar abre em Sem borda, como hoje */
    if(!i.ask.length){x=favItem(i,f,{});if(!x){toast(i.nome+' esgotado','erro');return true}if(volta==='add') favLanca(f,x,1,'add');else addComDesfazer(i.nome,function(){addItem(x.nome,x.det,x.unit,1,x.obs,x.meta)});return true}
    var vs0=(f.brotos||[]).map(function(x){return String(x||'').trim()}).filter(Boolean);
    openSheet({type:'fav',i:+d.i,tam:f.t==='pz'?(f.tam||''):'',borda:f.t==='pz'?bordaFav(f):null,sabor:'',outro:'',obs:!vs0.length?'':vs0.length===1?'Sabor: '+vs0[0]:'Sabores: '+vs0.slice(0,-1).join(', ')+' e '+vs0[vs0.length-1],qtd:1,volta:volta});return true;
  }
  if(!sh||sh.type!=='fav') return false;
  if(a==='fav-set'){
    var ff=S.cfg.favoritos[sh.i], ii=favInfo(ff);
    if(d.k==='sabor'&&esgEstadoSabor(d.v)){toast(d.v+' esgotado','erro');return true}
    if(d.k==='tam'&&ii&&ii.it&&ii.it.vars&&esgEstadoVar(ii.it,d.v)){toast(ii.it.nome+' · '+d.v+' esgotado','erro');return true}
    sh[d.k]=d.v;if(d.k==='sabor'){sh.outro='';sh.outroOpen=false}renderSheet();return true}
  if(a==='fav-outro'){sh.outroOpen=true;renderSheet();var fo=$('#favOutro');if(fo)fo.focus();return true}
  if(a==='fav-qtd'){sh.qtd=Math.max(1,Math.min(99,sh.qtd+(+d.d)));renderSheet();return true}
  if(a==='fav-back'){openSheet({type:'add'},true);return true} /* volta */
  if(a==='fav-add'){f=S.cfg.favoritos[sh.i];var ii2=favInfo(f);x=favItem(ii2,f,favResp(sh));if(x) favLanca(f,x,sh.qtd,sh.volta);else toast(favFalta(ii2,f,favResp(sh))||'Esgotado','erro');return true}
  return false;
}
function gradeHTML(){
  var pend=pendentes();
  return '<div class="add-grid">'+CATS.map(function(k){
      var q=pend.filter(function(x){return x.cat.id===k.id}).reduce(function(s,x){return s+x.q},0);
      return '<button type="button" class="cat-tile" data-act="cat" data-id="'+k.id+'"'+(q?' aria-label="'+esc(k.nome)+', '+q+' por adicionar"':'')+'>'+catIcon(k)+'<span class="cat-label">'+esc(k.nome)+'</span>'+(q?'<span class="cat-n" aria-hidden="true">'+q+'</span>':'')+'</button>';
    }).join('')+'</div>';
}
function addBodyHTML(){
  var q=ui.addQ||'';
  if(q.trim()) return buscaHTML(q);
  return topHTML()+'<h4 class="bq-h">Categorias</h4>'+gradeHTML()+'<div class="dim add-count" id="addCount">'+addCountText(curCmd())+'</div>';
}
/* redesenha onde a linha estiver: na folha aberta ou na própria mesa */
function atualiza(){if(ui.sheet) renderSheet(); else if(ui.mesa!==null) renderDetail()}
/* adiciona na hora, com Desfazer que retira só o que este toque lançou */
function addComDesfazer(rotulo,lancar){
  var m=curMesa(), c=curCmd(); if(!m||!c) return;
  var antes={}, st=m.status, stServida=m.servida, mn=m.n, cid=c.id;
  c.itens.forEach(function(i){antes[i.id]=i.qtd});
  lancar();
  /* v44.36.0: um lançamento pode somar vários itens (sabores de bebida);
     o Desfazer retira tudo o que este toque lançou, item a item */
  var novos=c.itens.filter(function(i){return antes[i.id]!==i.qtd})
    .map(function(i){return {id:i.id,somou:i.qtd-(antes[i.id]||0)}});
  if(!novos.length) return;
  remember(rotulo,function(){
    var mm=mesaOf(mn), cc=mm&&mm.comandas.filter(function(x){return x.id===cid})[0]; if(!cc) return;
    novos.forEach(function(nv){
      var it=cc.itens.filter(function(x){return x.id===nv.id})[0]; if(!it) return;
      it.qtd-=nv.somou; if(it.qtd<1) cc.itens=cc.itens.filter(function(x){return x!==it});
    });
    if(st==='livre'&&!cc.nome.trim()&&mm.comandas.every(function(x){return !x.itens.length&&!x.pagamentos.length})){mm.status='livre';mm.aberta=null}
    else if(st==='conta') mm.status='conta';
    else if(st==='servida'){mm.status='servida';mm.servida=stServida}
    save();renderMain();atualiza();
  });
  toastUndo('Adicionado: '+rotulo);
}
function addHTML(){
  var m=curMesa(), c=curCmd(), pend=pendentes();
  var n=pend.reduce(function(s,x){return s+x.q},0), tot=pend.reduce(function(s,x){return s+x.tot},0);
  var quem=c.nome.trim()?', comanda de '+c.nome.trim():m.comandas.length>1?', '+cmdLabel(m,c):'';
  return sheetHead('Adicionar item',null,esc('Mesa '+m.n+quem))+
    '<div class="s-sub"><div class="cf-search add-search">'+IC.lupa+'<input id="addQ" type="search" data-bind="addq" placeholder="Buscar em todo o cardápio" aria-label="Buscar em todo o cardápio" autocomplete="off" enterkeyhint="search" value="'+esc(ui.addQ||'')+'"></div></div>'+
    '<div class="s-body"><div id="addBody">'+addBodyHTML()+'</div></div>'+
    '<div class="s-foot">'+rdRodape(rdContagem(n),n?rdBotao('add-pend','Concluir · '+fmt(tot)):rdBotao('close-sheet','Concluir'))+'</div>';
}
function addCountText(c){var n=c.itens.reduce(function(s,i){return s+i.qtd},0);return 'Na comanda: '+n+(n===1?' item':' itens')+' · '+fmt(conta(c))}

/* montar pizza */
/* produtos cadastrados na categoria Pizzas que não são sabor */
function pzExtras(){
  var cat=CATS.filter(function(c){return c.id==='pizza'})[0], out=[];
  if(!cat) return out;
  cat.itens.forEach(function(it){
    if(it.pz) return;
    if(it.vars) it.vars.forEach(function(x,i){out.push({k:it.id+'#'+i,nome:it.nome,rot:x.rot,det:'',preco:x.preco})});
    else out.push({k:it.id,nome:it.nome,rot:'',det:it.det||'',preco:it.preco});
  });
  return out;
}
function pzState(sh){
  if(sh.tipo==='Outras'){
    var e=pzExtras().filter(function(x){return x.k===sh.extra})[0];
    if(!e) return null;
    var donoE=esgProdutoDe(e.k.split('#')[0]);
    if(donoE&&esgBloqueio(donoE.it,donoE.cat,e.rot||null)) return null;
    return {extra:e,ss:[],base:e.preco,unit:e.preco,nome:e.nome,det:e.rot};
  }
  if(['P','M','G'].indexOf(sh.tam)<0) return null; /* tamanho exigido (v44.24.0): sem escolher, não lança */
  var ss=sh.sab.map(function(id){return SABORES[id]}).filter(Boolean);
  if(!ss.length||ss.length!==sh.sab.length) return null;
  if(ss.some(function(x){var dono=esgProdutoDe(x.pid);return dono&&esgEstadoProd(dono.it)})) return null;
  var base=Math.max.apply(null,ss.map(function(s){return s.preco[sh.tam]}));
  var borda=sh.borda?BORDA:0;
  var nome=ss.length===1?('Pizza '+sh.tam+' · '+ss[0].nome):('Pizza '+sh.tam);
  var det=[];
  if(ss.length===2) det.push('1/2 '+ss[0].nome+' + 1/2 '+ss[1].nome);
  if(sh.borda) det.push('Borda '+sh.borda+' (+'+fmt(BORDA)+')');
  return {ss:ss,base:base,unit:base+borda,nome:nome,det:det.join(' · ')};
}
function pzQtd(sh){var n=parseInt(sh.qtd,10);return n>=1?Math.min(n,99):1}
function pzFoot(sh){
  var p=pzState(sh), n=pzQtd(sh);
  var qty=rdStepper('pz-qtd','',n,'Quantidade de pizzas','data-bind="sh.qtd"',n<=1);
  if(!p){
    var foraPz=sh.tipo==='Outras'
      ?(function(){var e=pzExtras().filter(function(x){return x.k===sh.extra})[0];var dono=e?esgProdutoDe(e.k.split('#')[0]):null;return !!(dono&&esgBloqueio(dono.it,dono.cat,e.rot||null))})()
      :(sh.sab||[]).some(function(id){var sb=SABORES[id],dono=sb?esgProdutoDe(sb.pid):null;return !!(dono&&esgEstadoProd(dono.it))});
    return rdRodape(qty,rdBotao('',foraPz?'Esgotado':sh.tipo!=='Outras'&&['P','M','G'].indexOf(sh.tam)<0?'Escolha o tamanho':'Adicionar',true));
  }
  var txt=p.extra? esc(p.nome)+(p.det?' · '+esc(p.det):'')+' · '+fmt(p.unit) : p.ss.length===2? '½ '+esc(p.ss[0].nome)+' + ½ '+esc(p.ss[1].nome)+'<br><span class="dim">Vale o preço da mais cara: '+fmt(p.base)+', cada metade '+fmt(Math.round(p.base/2))+'</span>' : esc(p.ss[0].nome)+' · '+fmt(p.base);
  return '<div class="prev">'+txt+(sh.borda&&!p.extra?'<br><span class="dim">Borda '+esc(sh.borda)+' +'+fmt(BORDA)+'</span>':'')+'</div>'+rdRodape(qty,rdBotao('pz-add','Adicionar · '+fmt(p.unit*n)));
}
/* ranking dos mais pedidos (v44.23.0): #N no acento no canto + "mais pedido" cinza */
function rankHTML(n){return '<span class="pz-rank"><b>#'+n+'</b><small>mais pedido</small></span>'}
function pzListHTML(sh){
  var q=norm(sh.f||''), h='';
  var tipo=sh.tipo||'Salgadas';
  if(tipo==='Outras'){
    var ex=pzExtras().filter(function(e){return !q||norm(e.nome).indexOf(q)>=0}).map(function(e){
      var dono=esgProdutoDe(e.k.split('#')[0]);
      e.esg=!!(dono&&esgBloqueio(dono.it,dono.cat,e.rot||null));
      return e;
    }).sort(function(a,b){return (a.esg?1:0)-(b.esg?1:0)});
    if(!ex.length) return '<p class="empty">Nenhum produto encontrado.</p>';
    return '<div class="pz-grid">'+ex.map(function(e){
      var on=sh.extra===e.k, nomeE=e.nome+(e.rot?' · '+e.rot:'');
      if(e.esg) return '<button type="button" class="pz-card esg-card" data-act="esg-toast" data-rotulo="'+esc(nomeE)+'" aria-label="'+esc(nomeE)+', esgotado"><span class="pz-card-name">'+esc(nomeE)+'</span>'+esgPill()+'</button>';
      return '<button type="button" class="pz-card'+(on?' selected':'')+'" data-act="pz-extra" data-k="'+e.k+'" aria-pressed="'+on+'"><span class="pz-card-name">'+esc(nomeE)+'</span>'+(e.det?'<span class="cp-det">'+esc(e.det)+'</span>':'')+'<span class="pz-card-price">'+fmt(e.preco)+'</span></button>';
    }).join('')+'</div>';
  }
  var ranked=SABORES.filter(function(s){return s.tipo===tipo&&(!q||norm(s.nome).indexOf(q)>=0)})
    .slice().sort(function(a,b){return flavPop(b.nome)-flavPop(a.nome)||a.nome.localeCompare(b.nome,'pt-BR')});
  function sabFora(s){var dono=esgProdutoDe(s.pid);return !!(dono&&esgEstadoProd(dono.it))}
  if(!q){
    var top=ranked.filter(function(s){return flavPop(s.nome)>0&&!sabFora(s)}).slice(0,2);
    if(top.length) ranked=top.concat(ranked.filter(function(s){return top.indexOf(s)<0}));
  }
  ranked=ranked.filter(function(s){return !sabFora(s)}).concat(ranked.filter(sabFora));
  if(!ranked.length) return '<p class="empty">Nenhum sabor encontrado nesta categoria.</p>';
  var rankMap={}, pos=0;
  ranked.forEach(function(s){
    if(!sabFora(s)&&flavPop(s.nome)>0&&pos<3) rankMap[s.id]=++pos;
  });
  h+='<div class="pz-grid">'+ranked.map(function(s){
    var sel=sh.sab.indexOf(s.id)>=0, fora=sabFora(s);
    if(fora) return '<button type="button" class="pz-card esg-card" data-act="esg-toast" data-rotulo="'+esc(s.nome)+'" aria-label="'+esc(s.nome)+', esgotado"><span class="pz-card-name">'+esc(s.nome)+'</span>'+esgPill()+'</button>';
    return '<button type="button" class="pz-card'+(sel?' selected':'')+(rankMap[s.id]?' ranked':'')+'" data-act="pz-sab" data-sid="'+s.id+'" aria-pressed="'+sel+'">'+
      (rankMap[s.id]?rankHTML(rankMap[s.id]):'')+
      '<span class="pz-card-name">'+esc(s.nome)+'</span><span class="pz-card-price">'+fmt(s.preco[sh.tam||'G']) /* sem tamanho, referência é o G; atualiza ao escolher */+'</span>'+
      (sel?'<span class="pz-selected">½ selecionado</span>':'')+'</button>';
  }).join('')+'</div>';
  return h;
}
function pizzaHTML(sh){
  var tipo=sh.tipo||'Salgadas', outras=tipo==='Outras';
  var abas=['Salgadas','Doces'].concat(pzExtras().length?['Outras']:[]);
  var catPz=CATS.filter(function(c){return c.id==='pizza'})[0];
  return sheetHead('Montar pizza','pz-back',null,null,catPz?esgHdBtn(catPz):'')+
    '<div class="s-sub">'+(outras?'':tamCards('pz-size','data-t',sh.tam,false))+
    '<input class="input" id="pzF" data-bind="sh.f" type="search" placeholder="'+(outras?'Filtrar produtos':'Filtrar sabores (até 2)')+'" autocomplete="off" value="'+esc(sh.f||'')+'">'+
    '<div class="pz-tabs">'+abas.map(function(t){return '<button type="button" class="'+(tipo===t?'on':'')+'" aria-pressed="'+(tipo===t)+'" data-act="pz-type" data-tipo="'+t+'">'+t+'</button>'}).join('')+'</div></div>'+
    '<div class="s-body"><div id="pzList">'+pzListHTML(sh)+'</div>'+
    (outras?'':'<div class="sec">Borda</div><div class="sab-cards borda-cards">'+sabCard('pz-borda','data-b=""',!sh.borda,'Sem borda','',true)+BORDAS.map(function(b){return sabCard('pz-borda','data-b="'+b+'"',sh.borda===b,b,'+'+fmt(BORDA))}).join('')+'</div>')+
    '<label class="field"><span>Observação (opcional)</span><input data-bind="sh.obs" value="'+esc(sh.obs||'')+'" placeholder="'+(outras?'Ex.: sabor calabresa':'Ex.: sem cebola, bem assada')+'"></label></div>'+
    '<div class="s-foot" id="pzFoot">'+pzFoot(sh)+'</div>';
}

/* padrão de busca + filtro (igual ao da tela Finalizadas) */
var IC_TICK=svg('<path d="M20 6 9 17l-5-5" />');
var IC_ORDEM=svg('<path d="m21 16-4 4-4-4" /> <path d="M17 20V4" /> <path d="m3 8 4-4 4 4" /> <path d="M7 4v16" />');
var IC_FILTRO=svg('<path d="M3 6h18" /> <path d="M7 12h10" /> <path d="M10 18h4" />');
function searchRow(inp,withBtn,active){
  return '<div class="fin-search-row"><div class="cf-search">'+IC.lupa+inp+'</div>'+(withBtn?'<button type="button" class="flt-btn'+(active?' on':'')+'" data-act="sf-open" aria-label="Abrir filtros" title="Filtros">'+IC_FILTRO+'</button>':'')+'</div>';
}
function filterOverlay(sh,title,opts,cur){
  if(!sh.fOpen) return '';
  return filterPanelHTML(title,'CRITÉRIO','sf-close','sf-inside','sf-close',opts,cur,'sf-pick','v');
}
var SORT_PROD=[['padrao','Padrão'],['az','A–Z'],['asc','Menor preço'],['desc','Maior preço']];
var SORT_CAT=[['pop','Mais pedidos'],['az','A–Z'],['asc','Menor preço'],['desc','Maior preço']];
/* tela de produtos de uma categoria (mesmo visual da montagem de pizza) */
var CP_MAX=99;
function cpCat(sh){return CATS.filter(function(c){return c.id===sh.cat})[0]}
function cpItem(cat,pid){return cat.itens.filter(function(i){return i.id===pid})[0]}
function cpSel(){return rascunho().sel}
function cpPrice(it){return it.vars?'a partir de '+fmt(esgPreco(it)):fmt(it.preco)}
function cpQtyOf(it){
  var sel=cpSel(),n=0;
  if(it.vars) it.vars.forEach(function(x,vi){n+=sel[it.id+'#'+vi]||0}); else n=sel[it.id]||0;
  return n;
}
function cpStepper(k,n){
  return '<span class="cp-step"><button type="button" data-act="cp-q" data-k="'+k+'" data-d="-1" aria-label="Diminuir">−</button><b>'+n+'</b><button type="button" data-act="cp-q" data-k="'+k+'" data-d="1" aria-label="Aumentar">+</button></span>';
}
function cpListHTML(sh){
  var cat=cpCat(sh); if(!cat) return '<p class="empty">Categoria não encontrada.</p>';
  var q=norm(sh.q||'');
  var list=byPopName(cat.itens.filter(function(it){return !q||norm(it.nome).indexOf(q)>=0}),function(it){return it.nome},function(it){return itemPop(it.nome)});
  var so=sh.sort||'pop', pk=function(it){return it.vars?Math.min.apply(null,it.vars.map(function(x){return x.preco})):it.preco};
  if(so==='az') list.sort(function(a,b){return a.nome.localeCompare(b.nome,'pt-BR')});
  else if(so==='asc') list.sort(function(a,b){return pk(a)-pk(b)});
  else if(so==='desc') list.sort(function(a,b){return pk(b)-pk(a)});
  if(!list.length) return '<p class="empty">'+(q?'Nenhum produto encontrado.':'Nenhum produto nesta categoria.')+'</p>';
  var sel=cpSel();
  var disp=list.filter(function(it){return !esgBloqueio(it,cat)});
  var fora=list.filter(function(it){return !!esgBloqueio(it,cat)});
  var ordenada=disp.concat(fora);
  var rankMap={}, pos=0;
  if(so==='pop'&&!q) disp.forEach(function(it){
    if(itemPop(it.nome)>0&&pos<3) rankMap[it.id]=++pos;
  });
  var tamFora=0;
  list.forEach(function(it){
    if(esgParcial(it)) it.vars.forEach(function(x){if(esgEstadoVar(it,x.rot)) tamFora++});
  });
  var sum='';
  if(fora.length||tamFora){
    var partes=[disp.length+(disp.length===1?' disponível':' disponíveis')];
    if(fora.length) partes.push(fora.length+(fora.length===1?' esgotado':' esgotados'));
    if(tamFora) partes.push(tamFora+(tamFora===1?' tamanho esgotado':' tamanhos esgotados'));
    sum='<p class="esg-sum" role="status"><b>'+partes[0]+'</b>'+(partes.length>1?' · '+partes.slice(1).join(' · '):'')+'</p>';
  }
  function desdeDe(it){
    var estados=[];
    if(it.vars) it.vars.forEach(function(x){var e=esgEstadoVar(it,x.rot);if(e) estados.push(e.desde)});
    else if(esgEstadoProd(it)) estados.push(esgEstadoProd(it).desde);
    else if(esgFixo(it)) estados.push(esgFixo(it).desde);
    else (S.cfg.sabores||[]).forEach(function(x){var e=esgEstadoSabor(x);if(e) estados.push(e.desde)});
    return estados.length?Math.min.apply(null,estados):Date.now();
  }
  /* lista em linhas (v44.26.0, opção A aprovada): nome+preço à esquerda,
     ranking no meio longe do nome, stepper ou + circular à direita.
     Esgotados (v1.3.0) descem para o fim, apagados, com selo. */
  var html=sum+'<div class="cp-list">';
  ordenada.forEach(function(it,idx){
    if(idx===disp.length&&fora.length) html+='<h4 class="esg-sec">ESGOTADOS</h4>';
    var pop=!!rankMap[it.id], n=cpQtyOf(it), on=n>0;
    var info='<span class="cp-info"><span class="cp-name">'+esc(it.nome)+'</span>'+(detVisivel(it.det)?'<span class="cp-det">'+esc(it.det)+'</span>':'');
    var rank=pop?'<span class="cp-rank">'+rankHTML(rankMap[it.id])+'</span>':'';
    var plus='<span class="cp-plus" aria-hidden="true">+</span>';
    function linha(cls,preco,act,extra,tapAttrs){
      return '<div class="cp-row'+cls+'"'+(tapAttrs||'')+'><div class="cp-main">'+info+'<span class="cp-price">'+preco+'</span></span>'+rank+'<span class="cp-act">'+act+'</span></div>'+(extra||'')+'</div>';
    }
    var tap=' role="button" tabindex="0" data-act="cp-tap" data-p="'+it.id+'"';
    var bloq=esgBloqueio(it,cat);
    if(bloq){
      html+=linha(' esg-row','desde '+esgDiasTxt(desdeDe(it),Date.now(),esgViradaCfg(S.cfg)),esgPill(),'',
        ' role="button" tabindex="0" data-act="esg-toast" data-rotulo="'+esc(bloq)+'" aria-label="'+esc(it.nome)+', esgotado"');
      return;
    }
    if(nSabores(it)){
      if(!obsAberto(it.id)){html+=linha(on?' selected':'',fmt(it.preco),plus,'',tap+' aria-expanded="false"');return}
      html+='<div class="cp-row open selected"><div class="cp-main"'+tap+' aria-expanded="true">'+info+'<span class="cp-price">'+fmt(it.preco)+'</span></span>'+rank+'<span class="cp-act">'+plus+'</span></div>'+obsItemHTML(it)+'</div>';
      return;
    }
    if(it.vars){
      var open=sh.open===it.id;
      var rotsFora=it.vars.filter(function(x){return !!esgEstadoVar(it,x.rot)}).map(function(x){return x.rot});
      html+=linha((on?' selected':'')+(open?' open':''),cpPrice(it)+(rotsFora.length?' · '+esc(rotsFora.join(', '))+' esgotado':'')+(on?' · <b class="cp-n">'+n+'</b>':''),plus,
        open?'<span class="cp-vars">'+it.vars.map(function(x,vi){
          var k=it.id+'#'+vi, foraVar=!!esgEstadoVar(it,x.rot);
          return '<span class="cp-var'+(foraVar?' esg':'')+'"><span>'+esc(x.rot)+' <b>'+fmt(x.preco)+'</b></span>'+(foraVar?esgPill():cpStepper(k,sel[k]||0))+'</span>';
        }).join('')+'</span>':'',
        tap+' aria-expanded="'+open+'"');
      return;
    }
    if(produtoPedeSabor(it,cat)){
      var sabFora=(S.cfg.sabores||[]).filter(function(x){return !!esgEstadoSabor(x)}).length;
      html+=linha(on?' selected':'',fmt(it.preco)+' · escolher sabor'+(sabFora?' · '+sabFora+(sabFora===1?' sabor esgotado':' sabores esgotados'):''),plus,'',tap);
      return;
    }
    html+=linha(on?' selected':'',fmt(it.preco),on?cpStepper(it.id,n):plus,'',tap);
  });
  return html+'</div>';
}
function cpTotals(sh){
  var cat=cpCat(sh),sel=cpSel(),qtd=0,tot=0;
  if(!cat) return {qtd:0,tot:0};
  Object.keys(sel).forEach(function(k){
    var pr=k.split('#'),it=cpItem(cat,pr[0]); if(!it) return;
    var u=pr.length>1?(it.vars&&it.vars[+pr[1]]?it.vars[+pr[1]].preco:0):it.preco;
    qtd+=sel[k];tot+=u*sel[k];
  });
  return {qtd:qtd,tot:tot};
}
function cpFoot(sh){
  var t=cpTotals(sh);
  if(!t.qtd&&ui.obsItem&&cpItem(cpCat(sh),ui.obsItem.pid)) return rdRodape(rdContagem(0),rdBotao('close-sheet','Concluir'));
  return rdRodape(rdContagem(t.qtd),rdBotao('cp-add',t.qtd?'Adicionar · '+fmt(t.tot):'Adicionar',!t.qtd));
}
function catprodHTML(sh){
  var cat=cpCat(sh);
  return sheetHead(esc(cat?cat.nome:'Produtos'),'cp-back',null,null,cat?esgHdBtn(cat):'')+
    '<div class="s-sub">'+searchRow('<input id="cpQ" type="search" data-bind="sh.q" placeholder="Buscar produto" autocomplete="off" value="'+esc(sh.q||'')+'">',true,(sh.sort||'pop')!=='pop')+'</div>'+
    '<div class="s-body"><div id="cpList">'+cpListHTML(sh)+'</div></div>'+
    '<div class="s-foot" id="cpFoot">'+cpFoot(sh)+'</div>'+filterOverlay(sh,'Ordenar',SORT_CAT,sh.sort||'pop');
}

/* pagamento */
/* desconto e adicional */
function adjValue(sh,c){
  if(sh.modo==='pct'){var p=parseFloat(String(sh.valor).replace(',','.'));return isNaN(p)?0:Math.round(subtotal(c)*p/100)}
  return parseMoney(sh.valor);
}
function adjState(){
  if(!ui.adj) ui.adj={tipo:'desc',modo:'rs',valor:'',rot:'',err:'',edit:false};
  return ui.adj;
}
/* v44.12: Desconto/Adicional no padrão da folha de valor (v44.8):
   − valor + central, tocar no valor digita, seletor R$/% muda o significado
   (o número digitado fica, como nas taxas). Passo: % de 1 em 1, R$ 0,50. */
function adjNum(sh){var n=parseFloat(String(sh.valor).replace(',','.'));return isNaN(n)||n<0?0:n}
function adjValorFmt(sh){return sh.modo==='pct'?pctFmt(adjNum(sh))+'%':fmt(parseMoney(sh.valor))}
function adjStepVal(sh,d){
  if(sh.modo==='pct') return String(Math.max(0,Math.min(100,Math.round((adjNum(sh)+d)*10)/10))).replace('.',',');
  return inputMoney(Math.max(0,parseMoney(sh.valor)+d*50));
}
function adjCardHTML(c){
  var sh=adjState(), pct=sh.modo==='pct';
  return '<section class="adj-card">'+
    '<div class="adj-row"><div class="seg adj-tabs" role="group" aria-label="Tipo de ajuste"><button type="button" aria-pressed="'+(sh.tipo==='desc')+'" class="'+(sh.tipo==='desc'?'on':'')+'" data-act="adj-tipo" data-t="desc">− Desconto</button><button type="button" aria-pressed="'+(sh.tipo==='add')+'" class="'+(sh.tipo==='add'?'on':'')+'" data-act="adj-tipo" data-t="add">+ Adicional</button></div>'+
    '<div class="seg adj-mode" role="group" aria-label="Formato"><button type="button" aria-pressed="'+(!pct)+'" class="'+(!pct?'on':'')+'" data-act="adj-modo" data-m="rs">R$</button><button type="button" aria-pressed="'+pct+'" class="'+(pct?'on':'')+'" data-act="adj-modo" data-m="pct">%</button></div></div>'+
    (sh.edit
      ?'<div class="ajv-edit"><input class="input ajv-in" id="aValor" inputmode="decimal" data-bind="adj.valor" value="'+esc(sh.valor)+'" aria-label="Valor" autocomplete="off" placeholder="'+(pct?'0':'0,00')+'"></div>'
      :'<div class="ajv-step"><button type="button" data-act="adj-step" data-d="-1" aria-label="Diminuir">\u2212</button>'+
        '<button type="button" class="ajv-val" data-act="adj-edit" aria-label="Digitar valor: '+adjValorFmt(sh)+'">'+adjValorFmt(sh)+'</button>'+
        '<button type="button" data-act="adj-step" data-d="1" aria-label="Aumentar">+</button></div>')+
    (pct?'<div class="chips adj-chips">'+[5,10,15,20].map(function(p){return '<button type="button" class="chip'+(adjNum(sh)===p?' on':'')+'" data-act="adj-pct" data-p="'+p+'">'+p+'%</button>'}).join('')+'</div>':'')+
    '<label class="field adj-motivo"><span>Motivo (opcional)</span><input data-bind="adj.rot" value="'+esc(sh.rot||'')+'" placeholder="Cortesia, couvert…" autocomplete="off"></label>'+
    '<div class="chips adj-chips"><button type="button" class="chip'+(sh.rot==='Aniversário'?' on':'')+'" data-act="adj-motivo">Aniversário</button></div>'+
    '<div class="prev" id="adjPrev">'+adjPrevText(sh,c)+'</div>'+(sh.err?'<p class="err" role="alert">'+esc(sh.err)+'</p>':'')+
    '<button type="button" class="btn prim wide" data-act="adj-save"'+(c.itens.length?'':' disabled')+'>Aplicar</button></section>';
}
function adjPrevText(sh,c){
  var v=adjValue(sh,c);
  return 'Subtotal '+fmt(subtotal(c))+' → '+(sh.tipo==='desc'?'desconto de ':'adicional de ')+'<b>'+fmt(v)+'</b>';
}

function ajusteHTML(){
  var c=curCmd();
  return sheetHead('Desconto e adicional')+'<div class="s-body">'+(c?adjCardHTML(c):'')+'</div>';
}
function adjDraw(){renderDetail();if(ui.sheet&&ui.sheet.type==='ajuste') renderSheet()}
function fimHTML(s){
  var animaCheck=!s.checkAnimado; s.checkAnimado=true; /* M-16: uma vez só */
  return sheetHead('Mesa '+s.f.n+' finalizada','fim-ok',null,'fim-ok')+'<div class="s-body ct-fim"><span class="ct-fim-ic'+(animaCheck?' anima':'')+'" aria-hidden="true">'+IC_TICK+'</span>'+
    '<p>Total '+fmt(s.total)+(s.metodo?'<br>Recebido agora: '+fmt(s.valor)+' · '+METODOS[s.metodo]:'')+'</p>'+
    (s.troco?'<b class="ct-fim-troco">'+s.troco+'</b>':'')+'</div>'+
    '<div class="s-foot ct-fim-foot"><button type="button" class="btn wide" data-act="fim-desfazer">Desfazer</button><button type="button" class="btn prim wide" data-act="fim-ok">Concluir</button></div>';
}
/* calculadora */
function calcHTML(s){
  var keys=[['C','x'],['⌫','x'],['÷','op'],['×','op'],['7',''],['8',''],['9',''],['−','op'],['4',''],['5',''],['6',''],['+','op'],['1',''],['2',''],['3',''],['=','eq'],['0','z'],[',','']];
  return sheetHead('Calculadora')+
    '<div class="s-body"><div class="calc-disp"><small id="calcOp">'+calcOpText(s)+'</small><div id="calcDisp">'+esc(s.disp)+'</div></div>'+
    '<div class="calc-grid">'+keys.map(function(k){return '<button class="'+(k[1]==='x'?'':k[1])+'" data-act="calc" data-k="'+k[0]+'" aria-label="'+(k[0]==='⌫'?'Apagar':k[0])+'">'+k[0]+'</button>'}).join('')+'</div></div>'+
    '<div class="s-foot"><button class="btn wide" data-act="calc-use">Usar no valor a receber</button></div>';
}
function calcOpText(s){return s.op&&s.acc!=null? calcShow(s.acc)+' '+s.op : ''}
function calcShow(x){return String(Math.round(x*1e8)/1e8).replace('.',',')}
function calcNum(d){var n=parseFloat(String(d).replace(',','.'));return isNaN(n)?0:n}
function calcApply(a,b,op){return op==='+'?a+b:op==='−'?a-b:op==='×'?a*b:(b===0?NaN:a/b)}
function calcPress(k){
  var s=ui.sheet;
  if(/^\d$/.test(k)){
    if(s.fresh){s.disp=k;s.fresh=false}else if(s.disp.length<12){s.disp=s.disp==='0'?k:s.disp+k}
  }else if(k===','){
    if(s.fresh){s.disp='0,';s.fresh=false}else if(s.disp.indexOf(',')<0){s.disp+=','}
  }else if(k==='C'){s.disp='0';s.acc=null;s.op=null;s.fresh=true}
  else if(k==='⌫'){if(!s.fresh){s.disp=s.disp.length>1?s.disp.slice(0,-1):'0'}}
  else if(k==='='){
    if(s.op&&s.acc!=null){var r=calcApply(s.acc,calcNum(s.disp),s.op);s.disp=isFinite(r)?calcShow(r):'Erro';s.acc=null;s.op=null;s.fresh=true}
  }else{
    var cur=calcNum(s.disp);
    if(s.op&&!s.fresh&&s.acc!=null){var r2=calcApply(s.acc,cur,s.op);if(!isFinite(r2)){s.disp='Erro';s.acc=null;s.op=null;s.fresh=true;updCalc();return}s.acc=r2;s.disp=calcShow(r2)}
    else if(s.disp!=='Erro'){s.acc=cur}
    s.op=k;s.fresh=true;
  }
  updCalc();
}
function updCalc(){var s=ui.sheet,a=$('#calcDisp'),b=$('#calcOp');if(a)a.textContent=s.disp;if(b)b.textContent=calcOpText(s)}

/* confirmação */
function confirmHTML(s){
  return sheetHead(esc(s.title))+'<div class="s-body"><p style="margin-bottom:6px">'+esc(s.msg)+'</p></div>'+
    '<div class="s-foot" style="display:flex;gap:10px"><button class="btn" style="flex:1" data-act="close-sheet">Cancelar</button><button class="btn prim'+(s.danger?' danger':'')+'" style="flex:1'+(s.danger?';background:var(--c-atraso);color:var(--on-atr)':'')+'" data-act="confirm-yes">'+esc(s.label)+'</button></div>';
}
function confirmSheet(title,msg,label,danger,run){openSheet({type:'confirm',title:title,msg:msg,label:label,danger:danger,run:run})}

function saiRefri(sh){
  if(sh.volta==='mesa') closeSheet();
  else openSheet(sh.from?{type:'catprod',cat:sh.from,q:'',open:null,sort:'pop'}:{type:'add'},true); /* volta */
}
/* sabores de bebida (v44.36.0): mesmo comportamento da categoria
   (hambúrgueres) — tocar no sabor soma 1 e marca a linha com stepper
   − N + (.cp-step), vários sabores/quantidades pendentes na mesma
   folha, rodapé "N itens" + Adicionar · total; só lança no Adicionar.
   Seleção vive na folha (sh.sel por nome do sabor); fechar/voltar sem
   adicionar não lança nada. Preço uma vez só no topo. Sem ranking:
   não há mapa de popularidade por sabor de bebida (flavPop é pizza). */
function rfSel(sh){
  /* sem protótipo: sabor chamado "__proto__"/"constructor" seleciona
     como qualquer outro (objeto comum engolia a chave) */
  if(!sh.sel||typeof sh.sel!=='object') sh.sel=Object.create(null);
  else if(Object.getPrototypeOf(sh.sel)!==null){
    var limpo=Object.create(null);
    Object.keys(sh.sel).forEach(function(k){limpo[k]=sh.sel[k]});
    sh.sel=limpo;
  }
  return sh.sel;
}
function rfList(sh){
  /* nome duplicado no cadastro (backup/nuvem) entra uma vez só:
     rodapé e lançamento contam o mesmo */
  var list=[];
  S.cfg.sabores.forEach(function(x){if(list.indexOf(x)<0) list.push(x)});
  Object.keys(rfSel(sh)).forEach(function(x){if(list.indexOf(x)<0) list.push(x)});
  return list;
}
function rfTotals(sh){
  var e=FLAT[sh.i], sel=rfSel(sh), qtd=0;
  Object.keys(sel).forEach(function(k){if(!esgEstadoSabor(k)) qtd+=sel[k]||0});
  return {qtd:qtd,tot:qtd*(e?e.preco:0)};
}
function rfStepper(sabor,n){
  return '<span class="cp-step"><button type="button" data-act="rf-q" data-s="'+esc(sabor)+'" data-d="-1" aria-label="Diminuir '+esc(sabor)+'">−</button><b>'+n+'</b><button type="button" data-act="rf-q" data-s="'+esc(sabor)+'" data-d="1" aria-label="Aumentar '+esc(sabor)+'">+</button></span>';
}
function refriHTML(sh){
  var e=FLAT[sh.i], list=rfList(sh), sel=rfSel(sh), t=rfTotals(sh);
  var ordenada=list.filter(function(x){return !esgEstadoSabor(x)}).concat(list.filter(function(x){return !!esgEstadoSabor(x)}));
  return sheetHead(esc(e.nome),'pz-back')+
    '<div class="s-body"><p class="dim" style="margin-bottom:10px">'+fmt(e.preco)+' cada</p>'+
    (ordenada.length?'<div class="cp-list">'+ordenada.map(function(x){
      var n=sel[x]||0, on=n>0, fora=!!esgEstadoSabor(x);
      if(fora) return '<div class="cp-row rf-row esg-row" role="button" tabindex="0" data-act="esg-toast" data-rotulo="'+esc(x)+'" aria-label="'+esc(x)+', esgotado"><div class="cp-main"><span class="cp-info"><span class="cp-name">'+esc(x)+'</span></span><span class="cp-act">'+esgPill()+'</span></div></div>';
      return '<div class="cp-row rf-row'+(on?' selected':'')+'" role="button" tabindex="0" data-act="rf-tap" data-s="'+esc(x)+'" aria-pressed="'+on+'" aria-label="'+esc(x)+(on?', '+n+' selecionado'+(n>1?'s':''):'')+'"><div class="cp-main"><span class="cp-info"><span class="cp-name">'+esc(x)+'</span></span><span class="cp-act">'+(on?rfStepper(x,n):'<span class="cp-plus" aria-hidden="true">+</span>')+'</span></div></div>';
    }).join('')+'</div>':'<p class="empty">Nenhum sabor cadastrado.</p>')+
    '<div class="sec">Outro sabor</div><div class="pair" style="margin-top:8px"><input class="input" id="rfOutro" data-bind="sh.outro" placeholder="Ex.: Sprite" autocomplete="off" value="'+esc(sh.outro||'')+'"><button class="btn prim" data-act="rf-outro">Adicionar</button></div></div>'+
    '<div class="s-foot">'+rdRodape(rdContagem(t.qtd),
      rdBotao('rf-add',t.qtd?'Adicionar · '+fmt(t.tot):'Adicionar',!t.qtd))+'</div>';
}


/* tela de marcar esgotados: mesma folha para a categoria (ícone no topo),
   para Ajustes › Esgotados e para o Revisar do banner. Ordem congelada na
   abertura (esgotados primeiro) para a linha não pular ao alternar. */
function esgLinhas(catId){
  var virada=esgViradaCfg(S.cfg), agora=Date.now();
  function subDe(estado,precoTxt){
    return estado?'Esgotado '+esgDiasTxt(estado.desde,agora,virada):precoTxt;
  }
  function ordenaGrupo(linhas){
    return linhas.filter(function(x){return !!x.estado}).sort(function(a,b){return a.estado.desde-b.estado.desde})
      .concat(linhas.filter(function(x){return !x.estado}));
  }
  var cats=catId?CATS.filter(function(c){return c.id===catId}):CATS;
  var out=[], saboresEntraram=false;
  function linhasSabores(){
    var linhas=(S.cfg.sabores||[]).map(function(nome){
      var e=esgEstadoSabor(nome);
      return {chave:esgChaveSabor(nome),grupo:'Sabores de refri',tipo:'sabor',pid:'',rot:'',nome:nome,estado:e,sub:subDe(e,'Sabor de refri')};
    });
    return ordenaGrupo(linhas);
  }
  cats.forEach(function(cat){
    var linhas=[];
    cat.itens.forEach(function(it){
      if(it.vars){
        it.vars.forEach(function(x){
          var e=esgEstadoVar(it,x.rot);
          linhas.push({chave:esgChaveVar(it.id,x.rot),grupo:cat.nome,tipo:'var',pid:it.id,rot:x.rot,nome:it.nome+' · '+x.rot,estado:e,sub:subDe(e,fmt(x.preco))});
        });
      }else{
        var e2=esgEstadoProd(it);
        linhas.push({chave:esgChaveProd(it.id),grupo:cat.nome,tipo:'prod',pid:it.id,rot:'',nome:it.nome,estado:e2,sub:subDe(e2,prodPrecoTxt(it))});
      }
    });
    out=out.concat(ordenaGrupo(linhas));
    if(catPedeSabor(cat)){out=out.concat(linhasSabores());saboresEntraram=true}
  });
  if(!saboresEntraram&&!catId) out=out.concat(linhasSabores());
  return out;
}
function esgListHTML(sh){
  var linhas=esgLinhas(sh.cat), mapa={};
  linhas.forEach(function(x){mapa[x.chave]=x});
  var ordem=(sh.ordem&&sh.ordem.length?sh.ordem:linhas.map(function(x){return x.chave}))
    .map(function(k){return mapa[k]}).filter(Boolean);
  var q=norm(sh.q||'');
  if(q) ordem=ordem.filter(function(x){return norm(x.nome+' '+x.grupo).indexOf(q)>=0});
  else if(sh.esgGrupo) ordem=ordem.filter(function(x){return x.grupo===sh.esgGrupo});
  if(!ordem.length) return '<p class="empty">'+(q?'Nenhum produto encontrado.':'Nenhum produto aqui ainda.')+'</p>';
  var h='', grupoAtual=null;
  ordem.forEach(function(x){
    if(x.grupo!==grupoAtual){grupoAtual=x.grupo;h+='<h2 class="sec-label esg-grupo">'+esc(x.grupo)+'</h2>'}
    var on=!!x.estado;
    h+='<button type="button" class="esg-switch-row" role="switch" aria-checked="'+on+'" data-act="esg-toggle" data-tipo="'+x.tipo+'" data-p="'+x.pid+'" data-rot="'+esc(x.rot)+'" data-nome="'+esc(x.nome)+'" aria-label="Esgotado: '+esc(x.nome)+'">'+
      '<span class="esg-switch-tx"><b>'+esc(x.nome)+'</b><small>'+esc(x.sub)+'</small></span>'+
      '<span class="switch esg-switch'+(on?' on':'')+'" aria-hidden="true"><i></i></span></button>';
  });
  return h;
}
function esgChipsHTML(sh){
  var grupos=[],cont={};
  esgLinhas(null).forEach(function(x){
    if(grupos.indexOf(x.grupo)<0) grupos.push(x.grupo);
    if(x.estado) cont[x.grupo]=(cont[x.grupo]||0)+1;
  });
  function chip(rotulo,grupo){
    var on=(sh.esgGrupo||null)===grupo;
    var n=grupo?cont[grupo]:esgContagem();
    return '<button type="button" class="chip'+(on?' on':'')+'" data-act="esg-grupo" data-g="'+esc(grupo||'')+'" aria-pressed="'+on+'">'+esc(rotulo)+(n?'<span class="esg-chip-n">'+n+'</span>':'')+'</button>';
  }
  return '<div class="esg-chips" role="group" aria-label="Categoria">'+chip('Todas',null)+
    grupos.map(function(g){return chip(g,g)}).join('')+'</div>';
}
function esgotadosHTML(sh){
  var cat=sh.cat?CATS.filter(function(c){return c.id===sh.cat})[0]:null;
  var n=esgContagem();
  return sheetHead('Esgotados','esg-back',cat?esc(cat.nome):n+(n===1?' esgotado':' esgotados'),'esg-back')+
    (cat?'':'<div class="s-sub">'+searchRow('<input id="esgQ" type="search" data-bind="sh.q" placeholder="Buscar produto ou sabor" autocomplete="off" value="'+esc(sh.q||'')+'">',false)+esgChipsHTML(sh)+'</div>')+
    '<div class="s-body"><div id="esgList">'+esgListHTML(sh)+'</div></div>'+
    '<div class="s-foot"><button type="button" class="btn prim wide" data-act="esg-done">Concluir</button></div>';
}
function abreEsgotados(catId,voltaSheet,vencidas){
  openSheet({type:'esgotados',cat:catId||null,q:'',esgGrupo:null,voltaSheet:voltaSheet||null,
    vencidas:vencidas||null,ordem:esgLinhas(catId).map(function(x){return x.chave})});
}
function esgDepoisToggle(r){
  var caiu=r.marcou?esgPurgar():[];
  ui.tops=null;
  save();
  if(ui.sheet) renderSheet();
  renderMain();
  if(ui.mesa!==null) renderDetail();
  var unicos=caiu.filter(function(x,i){return caiu.indexOf(x)===i});
  if(r.marcou) toast(r.rotulo+' esgotado'+(unicos.length?' · seleção removida: '+unicos.join(', '):''),'info');
  else toast(r.rotulo+' disponível de novo','ok');
}
function esgSai(sh,concluiu){
  if(concluiu&&sh.vencidas&&sh.vencidas.length){
    esgAdiar(Date.now(),sh.vencidas);
    save();
    toast('Revisão concluída. Pergunto de novo em 3 dias.','ok');
  }
  if(sh.voltaSheet) openSheet(sh.voltaSheet,true);
  else{closeSheet();renderMain();if(ui.mesa!==null) renderDetail()}
}
/* C8: item novo esgotado na mesa pede confirmação antes de passar */
function passarEsgHTML(s){
  return sheetHead('Item esgotado','close-sheet','Mesa '+s.n)+
    '<div class="s-body"><p style="margin-bottom:10px">Estes itens novos estão esgotados:</p>'+
    '<div class="prev">'+s.rotulos.map(function(x){return esc(x)}).join('<br>')+'</div></div>'+
    '<div class="s-foot" style="display:flex;gap:10px"><button type="button" class="btn" style="flex:1" data-act="passar-esg-remover">Remover esgotados</button>'+
    '<button type="button" class="btn prim" style="flex:1" data-act="passar-esg-sim">Passar mesmo assim</button></div>';
}

/* configurações */
function cfHead(title,backAct){return sheetHead(esc(title),backAct)}
function configHTML(sh){
  if(sh.view==='cats') return cfCats(sh);
  if(sh.view==='prods') return cfProds(sh);
  if(sh.view==='item') return cfItem(sh);
  if(sh.view==='obs') return cfObs(sh);
  if(sh.view==='favs') return cfFavs();
  if(sh.view==='favpick') return cfFavPick(sh);
  if(sh.view==='favedit') return cfFavEdit(sh);
  return cfCats(sh);
}
function viradaFmt(m){return P2(Math.floor(m/60))+':'+P2(m%60)}
function nProdutos(){return CATS.reduce(function(s,c){return s+c.itens.length},0)}
function cfObs(sh){
  return cfHead('Observações rápidas','cf-back')+
    '<div class="s-body">'+
    ((S.cfg.atalhos||[]).length?(S.cfg.atalhos||[]).map(function(x,i){return '<div class="sab-row"><span>'+esc(x)+'</span><button class="x" data-act="atalho-del" data-i="'+i+'" aria-label="Remover '+esc(x)+'">×</button></div>'}).join(''):'<p class="empty">Nenhuma observação cadastrada.</p>')+
    '</div><div class="s-foot"><div class="cf-edit flush"><input class="input" data-bind="sh.novoAt" placeholder="Nova observação" autocomplete="off" value="'+esc(sh.novoAt||'')+'"><button class="btn prim" data-act="atalho-add">Adicionar</button></div></div>';
}

function catListHTML(sh){
  var q=norm(sh.fq||''), h='';
  if(!q||norm('esgotados').indexOf(q)>=0)
    h+='<div class="cf-row"><button class="cf-main" data-act="cf-esgotados"><span class="cf-nm">'+IC.ban+'<b>Esgotados</b></span><small>'+esgContagem()+'</small></button></div>';
  if(!q||norm('todos os produtos').indexOf(q)>=0)
    h+='<div class="cf-row"><button class="cf-main" data-act="cf-go" data-v="prods" data-c="all"><b>Todos os produtos</b><small>'+nProdutos()+'</small></button></div>';
  var list=CATS.filter(function(c){return !q||norm(c.nome).indexOf(q)>=0});
  list.forEach(function(c){
    if(sh.ren===c.id){
      var canDel=c.itens.length===0&&c.id!=='pizza'&&CATS.length>1;
      h+='<div class="card cf-card"><span class="cf-lbl top">Nome</span>'+
        '<div class="cf-edit"><input class="input" id="cfRen" data-bind="sh.renNome" value="'+esc(sh.renNome||'')+'" autocomplete="off"><button class="btn prim" data-act="cf-cat-save">Salvar</button></div>'+
        '<span class="cf-lbl top">Ícone</span>'+icPickerHTML(sh.renIc||catIcKey(c))+
        '<div class="cf-actions"><button class="btn ghost sm" data-act="cf-cat-cancel">Cancelar</button>'+
        (canDel?(sh.delCat?'<button class="btn sm confirm-del" data-act="cf-cat-del-yes">Confirmar exclusão</button>':'<button class="btn ghost sm danger" data-act="cf-cat-del">Excluir categoria</button>'):'')+'</div>'+
        (!canDel&&c.id!=='pizza'&&c.itens.length?'<p class="per-note cf-note">Só dá para excluir categorias vazias.</p>':'')+'</div>';
    }else{
      h+='<div class="cf-row"><button class="cf-main" data-act="cf-go" data-v="prods" data-c="'+c.id+'"><span class="cf-nm">'+catIcon(c)+'<b>'+esc(c.nome)+'</b></span><small>'+c.itens.length+'</small></button>'+
        '<button class="cf-pen" data-act="cf-cat-ren" data-c="'+c.id+'" aria-label="Renomear '+esc(c.nome)+'">'+IC.pen+'</button></div>';
    }
  });
  return h||'<p class="empty">Nenhuma categoria encontrada.</p>';
}
function cfCats(sh){
  return cfHead('Produtos','cf-back')+
    '<div class="s-sub">'+searchRow('<input id="cfFq" type="search" data-bind="sh.fq" placeholder="Buscar categoria" autocomplete="off" value="'+esc(sh.fq||'')+'">',false)+'</div>'+
    '<div class="s-body"><div id="catList">'+catListHTML(sh)+'</div></div>'+
    '<div class="s-foot">'+(sh.icOpen?'<span class="cf-lbl top">Ícone</span>'+icPickerHTML(sh.newIc||'tag'):'')+'<div class="cf-edit flush"><button type="button" class="ic-cur" data-act="cf-ic-toggle" aria-label="Escolher ícone" aria-expanded="'+(!!sh.icOpen)+'">'+catSvg(sh.newIc||'tag')+'</button><input class="input" id="cfNewCat" data-bind="sh.newCat" placeholder="Nova categoria" autocomplete="off" value="'+esc(sh.newCat||'')+'"><button class="btn prim" data-act="cf-cat-new">+ Criar</button></div></div>';
}
function prodPrecoTxt(it){
  if(it.pz) return 'P '+short(it.pz.P)+' · M '+short(it.pz.M)+' · G '+short(it.pz.G);
  if(it.vars) return 'a partir de '+fmt(Math.min.apply(null,it.vars.map(function(x){return x.preco})));
  return fmt(it.preco);
}
function prodPrecoKey(it){return it.pz?it.pz.P:(it.vars?Math.min.apply(null,it.vars.map(function(x){return x.preco})):it.preco)}
function prodListHTML(sh){
  var q=norm(sh.pq||''), rows=[];
  CATS.forEach(function(c){
    if(sh.c!=='all'&&c.id!==sh.c) return;
    c.itens.forEach(function(it){if(!q||norm(it.nome).indexOf(q)>=0) rows.push({it:it,cat:c})});
  });
  if(sh.sort==='az') rows.sort(function(a,b){return a.it.nome.localeCompare(b.it.nome,'pt-BR')});
  else if(sh.sort==='asc') rows.sort(function(a,b){return prodPrecoKey(a.it)-prodPrecoKey(b.it)});
  else if(sh.sort==='desc') rows.sort(function(a,b){return prodPrecoKey(b.it)-prodPrecoKey(a.it)});
  if(!rows.length) return '<p class="empty">'+(q?'Nenhum produto encontrado.':'Nenhum produto aqui ainda.')+'</p>';
  return rows.map(function(r){
    var selo='';
    if(esgBloqueio(r.it,r.cat)) selo=esgPill();
    else if(esgParcial(r.it)) selo=esgPill(r.it.vars.filter(function(x){return !!esgEstadoVar(r.it,x.rot)}).map(function(x){return x.rot}).join(', ')+' esgotado');
    return '<button class="cf-prod'+(selo?' esg-row':'')+'" data-act="cf-item" data-p="'+r.it.id+'"><div><b>'+esc(r.it.nome)+'</b>'+(sh.c==='all'?'<small>'+esc(r.cat.nome)+'</small>':'')+(selo?'<small class="esg-cf">'+selo+'</small>':'')+'</div><span class="r-price">'+prodPrecoTxt(r.it)+'</span><span class="chev">›</span></button>';
  }).join('');
}
function cfProds(sh){
  var cat=sh.c==='all'?null:CATS.filter(function(c){return c.id===sh.c})[0];
  return cfHead(cat?cat.nome:'Todos os produtos','cf-back')+
    '<div class="s-sub">'+searchRow('<input id="cfPq" type="search" data-bind="sh.pq" placeholder="Buscar produto" autocomplete="off" value="'+esc(sh.pq||'')+'">',true,(sh.sort||'padrao')!=='padrao')+'</div>'+
    '<div class="s-body"><div id="prodList">'+prodListHTML(sh)+'</div></div>'+
    '<div class="s-foot"><button class="btn prim wide" data-act="cf-new">+ Novo produto</button></div>'+filterOverlay(sh,'Ordenar',SORT_PROD,sh.sort||'padrao');
}
function findProd(pid){
  for(var i=0;i<CATS.length;i++) for(var j=0;j<CATS[i].itens.length;j++) if(CATS[i].itens[j].id===pid) return {it:CATS[i].itens[j],cat:CATS[i]};
  return null;
}
function draftFrom(it,cat){
  var d={pid:it.id,isNew:false,nome:it.nome,det:it.det||'',cat:cat.id,kind:it.pz?'pz':(it.vars?'vars':'simple'),sabor:!!it.sabor,preco:'',vars:[],P:'',M:'',G:'',tipo:it.tipo==='Doces'?'Doces':'Salgadas'};
  if(it.pz){d.P=moneyStr(it.pz.P);d.M=moneyStr(it.pz.M);d.G=moneyStr(it.pz.G)}
  else if(it.vars) d.vars=it.vars.map(function(x){return {rot:x.rot,preco:moneyStr(x.preco)}});
  else d.preco=moneyStr(it.preco);
  return d;
}
function draftNew(sh){
  var c=(sh.c&&sh.c!=='all')?sh.c:CATS[0].id;
  return {pid:null,isNew:true,nome:'',det:'',cat:c,kind:'simple',sabor:false,preco:'',vars:[{rot:'',preco:''}],P:'',M:'',G:'',tipo:'Salgadas'};
}
function cfItem(sh){
  var d=sh.dr, h='';
  h+=cfHead(d.isNew?'Novo produto':'Editar produto','cf-back')+'<div class="s-body">';
  if(d.isNew){
    var ks=[['simple','Item simples'],['vars','Com tamanhos']];
    if(d.cat==='pizza') ks.push(['pz','Sabor de pizza']);
    h+='<span class="cf-lbl top">Tipo</span><div class="seg wrap">'+ks.map(function(k){return '<button class="'+(d.kind===k[0]?'on':'')+'" data-act="cf-kind" data-k="'+k[0]+'">'+k[1]+'</button>'}).join('')+'</div>';
  }
  h+='<label class="field"><span>Nome</span><input data-bind="dr.nome" value="'+esc(d.nome)+'" autocomplete="off" placeholder="Nome do produto"></label>';
  if(d.kind==='simple'){
    h+='<label class="field"><span>Preço</span><div class="money"><span>R$</span><input inputmode="decimal" data-bind="dr.preco" value="'+esc(d.preco)+'" autocomplete="off" placeholder="0,00"></div></label>'+
      '<label class="field"><span>Descrição</span><input data-bind="dr.det" value="'+esc(d.det)+'" autocomplete="off" placeholder="Ex.: carne, farofa, vinagrete"></label>'+
      (catPedeSabor(CATS.filter(function(c){return c.id===d.cat})[0])?'<button class="toggle'+(d.sabor?' on':'')+'" role="switch" aria-checked="'+d.sabor+'" data-act="cf-sabor"><span>Pedir sabor</span><i></i></button>':'');
    if(d.sabor&&catPedeSabor(CATS.filter(function(c){return c.id===d.cat})[0])){
      h+='<span class="cf-lbl top">Sabores</span>'+
        S.cfg.sabores.map(function(x,i){return '<div class="sab-row"><span>'+esc(x)+(esgEstadoSabor(x)?' '+esgPill():'')+'</span><button class="x" data-act="cfg-sab-del" data-s="'+i+'" aria-label="Remover '+esc(x)+'">×</button></div>'}).join('')+
        '<div class="cf-edit top"><input class="input" data-bind="sh.novoSab" placeholder="Novo sabor" autocomplete="off" value="'+esc(sh.novoSab||'')+'"><button class="btn prim" data-act="cfg-sab-add">Adicionar</button></div>';
    }
  }else if(d.kind==='vars'){
    h+='<span class="cf-lbl">Tamanhos</span>'+d.vars.map(function(v,i){
      return '<div class="cf-var"><input class="input" data-bind="dr.vars.'+i+'.rot" value="'+esc(v.rot)+'" placeholder="Ex.: 300 g" autocomplete="off" aria-label="Nome do tamanho"><div class="money"><span>R$</span><input inputmode="decimal" data-bind="dr.vars.'+i+'.preco" value="'+esc(v.preco)+'" placeholder="0,00" autocomplete="off" aria-label="Preço"></div>'+
        (d.vars.length>1?'<button class="x" data-act="cf-var-del" data-j="'+i+'" aria-label="Remover tamanho">×</button>':'<span></span>')+'</div>';
    }).join('')+'<button class="btn ghost sm" data-act="cf-var-add">+ Tamanho</button>';
  }else{
    h+='<span class="cf-lbl">Tipo</span><div class="seg">'+['Salgadas','Doces'].map(function(t){return '<button class="'+(d.tipo===t?'on':'')+'" data-act="cf-tipo" data-t="'+t+'">'+t.slice(0,-1)+(t==='Salgadas'?'':'')+'</button>'}).join('')+'</div>'+
      '<span class="cf-lbl top">Preços</span><div class="cf-3">'+['P','M','G'].map(function(t){return '<label class="field flush"><span>'+t+' · '+TAMS[t]+'</span><div class="money"><span>R$</span><input inputmode="decimal" data-bind="dr.'+t+'" value="'+esc(d[t])+'" placeholder="0,00" autocomplete="off"></div></label>'}).join('')+'</div>';
  }
  if(!d.isNew){
    var atual=findProd(d.pid);
    if(atual){
      if(atual.it.vars){
        h+=atual.it.vars.map(function(x){
          var on=!!esgEstadoVar(atual.it,x.rot);
          return '<button class="toggle esg-toggle'+(on?' on':'')+'" role="switch" aria-checked="'+on+'" data-act="cf-esg-toggle" data-p="'+atual.it.id+'" data-rot="'+esc(x.rot)+'"><span>Esgotado · '+esc(x.rot)+'</span><i></i></button>';
        }).join('');
      }else{
        var onP=!!esgEstadoProd(atual.it);
        h+='<button class="toggle esg-toggle'+(onP?' on':'')+'" role="switch" aria-checked="'+onP+'" data-act="cf-esg-toggle" data-p="'+atual.it.id+'"><span>Esgotado</span><i></i></button>';
      }
    }
  }
  h+='<label class="field cf-catfield"><span>Categoria</span><select class="st-sel" data-chg="cf-cat"'+(d.kind==='pz'?' disabled':'')+'>'+CATS.map(function(c){return '<option value="'+c.id+'"'+(c.id===d.cat?' selected':'')+'>'+esc(c.nome)+'</option>'}).join('')+'</select></label>';
  if(sh.err) h+='<p class="err">'+esc(sh.err)+'</p>';
  if(!d.isNew) h+=(sh.delAsk?'<button class="btn wide confirm-del cf-delbtn" data-act="cf-del-yes">Confirmar exclusão</button>':'<button class="btn ghost wide danger cf-delbtn" data-act="cf-del">Excluir produto</button>');
  h+='</div><div class="s-foot"><button class="btn prim wide" data-act="cf-save">'+(d.isNew?'Adicionar produto':'Salvar')+'</button></div>';
  return h;
}
/* ações das configurações e do tipo do pedido */
function cfClick(a,d,sh){
  var cfg=sh&&sh.type==='config';
  if(a==='tipo'){
    var cc=curCmd(); if(!cc) return true;
    if((cc.tipo||'local')===d.t) return true;
    if(cc.pagamentos.length){toast('Há pagamentos nesta comanda. Remova-os para mudar o tipo.','erro');return true}
    cc.tipo=d.t;
    cc.ajustes=cc.ajustes.filter(function(x){return x.auto!=='delivery'});
    var entV=d.t==='delivery'?entregaValor(S.cfg,subtotal(cc)):0;
    if(entV>0) cc.ajustes.push({id:uid(),tipo:'add',modo:'val',valor:entV,rot:'Taxa de delivery',auto:'delivery'});
    save();renderDetail();
    toast(d.t==='delivery'?(entV>0?'Delivery: taxa de '+entregaRotulo(S.cfg)+' incluída'+(S.cfg.deliveryFmt==='pct'?' · '+fmt(entV):''):entregaAtiva(S.cfg)?'Delivery':'Delivery (taxa zerada nas configurações)'):tipoLab(d.t),'info');
    return true;
  }
  if(a.indexOf('cf-')!==0||!cfg) return false;
  var catSel;
  switch(a){
    case 'cf-go': sh.view=d.v;sh.err='';if(d.v==='prods'){sh.c=d.c;sh.sort='padrao';sh.pq=''}renderSheet('passo');break;
    case 'cf-esgotados': abreEsgotados(null,sh);break;
    case 'cf-esg-toggle':
      var alvoEsg=findProd(d.p); if(!alvoEsg) break;
      esgDepoisToggle(d.rot?esgAlternarVar(alvoEsg.it,d.rot,Date.now()):esgAlternarProd(alvoEsg.it,Date.now()));
      break;
    case 'cf-back':
      sh.err='';sh.delAsk=false;
      if(sh.view==='favedit'){sh.view='favs'} else if(sh.view==='favpick'){sh.view=sh.fd&&sh.fd.t?'favedit':'favs';sh.fq2=''} else
      if(sh.view==='item') sh.view='prods'; else if(sh.view==='prods'){sh.view='cats';sh.fq=''}
      else{closeSheet();if(ui.mesa!==null)renderDetail();break}
      renderSheet('volta');break;
    case 'cf-modo': S.cfg.topModo=d.v==='fav'?'fav':'pop';save();renderSheet();renderMain();if(ui.mesa!==null) renderDetail();break;
    case 'cf-fav': favAbre(sh,+d.i);renderSheet('passo');break;
    case 'cf-fav-trocar': sh.view='favpick';sh.fq2='';renderSheet('passo');break;
    case 'cf-fav-pz': case 'cf-fav-prod':
      var ant=sh.fd.apelido, novoT=a==='cf-fav-pz'?'pz':'prod';
      if(!(novoT==='pz'&&sh.fd.t==='pz')&&!(novoT==='prod'&&sh.fd.pid===d.p)){sh.fd=favRascunho(null);sh.fd.t=novoT;sh.fd.pid=d.p||''}
      else sh.fd.apelido=ant;
      sh.view='favedit';sh.fq2='';renderSheet('volta');break; /* escolheu: volta à edição */
    case 'cf-fav-sab':
      var px=sh.fd.sabores.indexOf(d.p);
      if(px>=0) sh.fd.sabores.splice(px,1); else if(sh.fd.sabores.length<2) sh.fd.sabores.push(d.p); else{toast('Máximo de 2 sabores. Toque em um para trocar.','erro');break}
      renderSheet();break;
    case 'cf-fav-sab-perguntar': sh.fd.sabores=[];renderSheet();break;
    case 'cf-fav-set': sh.fd[d.k]=d.k==='borda'&&d.v==='perguntar'?null:d.v;renderSheet();break;
    case 'cf-fav-save':
      var fd2=sh.fd, ap2=fd2.apelido.trim().slice(0,24);
      var novoFav=fd2.t==='pz'?{t:'pz',sabores:fd2.sabores.slice(),tam:fd2.tam,apelido:ap2}
        :{t:'prod',pid:fd2.pid,tam:fd2.tam,sabor:fd2.sabor,brotos:fd2.brotos.map(function(z){return z.trim()}),apelido:ap2};
      if(fd2.t==='pz'){var bd2=bordaFav(fd2);if(bd2!==null) novoFav.borda=bd2} /* Perguntar salva sem o campo */
      S.cfg.favoritos[sh.fi]=novoFav;
      S.cfg.topModo='fav';save();sh.view='favs';renderSheet('volta');if(ui.mesa!==null) renderDetail();toast('Atalho salvo','ok');break;
    case 'cf-fav-del': S.cfg.favoritos[sh.fi]=null;save();sh.view='favs';renderSheet('volta');if(ui.mesa!==null) renderDetail();break;
    case 'cf-ic-toggle': sh.icOpen=!sh.icOpen;renderSheet();break;
    case 'cf-ic-pick':
      if(!CAT_IC_BY[d.i]) break;
      if(sh.ren){sh.renIc=d.i}else{sh.newIc=d.i;sh.icOpen=false}
      renderSheet();break;
    case 'cf-cat-ren': sh.ren=d.c;sh.renIc=catIcKey(CATS.filter(function(c){return c.id===d.c})[0]);sh.renNome=(CATS.filter(function(c){return c.id===d.c})[0]||{}).nome||'';sh.delCat=false;sh.err='';renderSheet();setTimeout(function(){var i=$('#cfRen');if(i)i.focus()},0);break;
    case 'cf-cat-cancel': sh.ren=null;sh.delCat=false;renderSheet();break;
    case 'cf-cat-save':
      var nn=(sh.renNome||'').trim();
      if(!nn){toast('Digite o nome da categoria','erro');break}
      if(CATS.some(function(c){return c.id!==sh.ren&&norm(c.nome)===norm(nn)})){toast('Já existe uma categoria com esse nome','erro');break}
      catSel=CATS.filter(function(c){return c.id===sh.ren})[0];
      if(catSel){catSel.nome=nn.slice(0,40);if(CAT_IC_BY[sh.renIc])catSel.ic=sh.renIc;save();rebuildCatalog()}
      sh.ren=null;renderSheet();break;
    case 'cf-cat-del': sh.delCat=true;renderSheet();break;
    case 'cf-cat-del-yes':
      catSel=CATS.filter(function(c){return c.id===sh.ren})[0];
      if(catSel&&catSel.itens.length===0&&catSel.id!=='pizza'&&CATS.length>1){S.cfg.cats=CATS.filter(function(c){return c!==catSel});rebuildCatalog();save();toast('Categoria excluída','ok')}
      sh.ren=null;sh.delCat=false;renderSheet();break;
    case 'cf-cat-new':
      var nc2=(sh.newCat||'').trim();
      if(!nc2){toast('Digite o nome da nova categoria','erro');break}
      if(CATS.some(function(c){return norm(c.nome)===norm(nc2)})){toast('Essa categoria já existe','erro');break}
      S.cfg.cats.push({id:uid(),nome:nc2.slice(0,40),ic:CAT_IC_BY[sh.newIc]?sh.newIc:'tag',itens:[]});rebuildCatalog();save();sh.newCat='';sh.newIc='';sh.icOpen=false;renderSheet();
      setTimeout(function(){var b=document.querySelector('#catList');if(b&&b.parentNode) b.parentNode.scrollTop=b.parentNode.scrollHeight},0);
      toast('Categoria criada','ok');break;
    case 'cf-item':
      var fp=findProd(d.p);
      if(fp){sh.dr=draftFrom(fp.it,fp.cat);sh.err='';sh.delAsk=false;sh.view='item';renderSheet('passo')}
      break;
    case 'cf-new': sh.dr=draftNew(sh);sh.err='';sh.delAsk=false;sh.view='item';renderSheet('passo');break;
    case 'cf-kind': sh.dr.kind=d.k;sh.err='';renderSheet();break;
    case 'cf-tipo': sh.dr.tipo=d.t;renderSheet();break;
    case 'cf-sabor': var estavaSabor=!!sh.dr.sabor;sh.dr.sabor=!sh.dr.sabor;renderSheet();animaMicro(document.querySelector('[data-act="cf-sabor"]'),estavaSabor);break;
    case 'cf-var-add': sh.dr.vars.push({rot:'',preco:''});renderSheet();break;
    case 'cf-var-del': sh.dr.vars.splice(+d.j,1);renderSheet();break;
    case 'cf-del': sh.delAsk=true;renderSheet();break;
    case 'cf-del-yes':
      var fd=findProd(sh.dr.pid);
      if(fd){fd.cat.itens=fd.cat.itens.filter(function(x){return x!==fd.it});
        Object.keys(S.cfg.esgLapides||{}).forEach(function(k){if(k===esgChaveProd(fd.it.id)||k.indexOf('v:'+fd.it.id+'|')===0) delete S.cfg.esgLapides[k]});
        rebuildCatalog();esgPurgar();save();toast('Produto excluído','ok')}
      sh.view='prods';sh.delAsk=false;renderSheet('volta');break;
    case 'cf-save':
      var dr=sh.dr, nome=(dr.nome||'').trim(), o;
      if(!nome){sh.err='Informe o nome do produto.';renderSheet();break}
      var pz=null, vars=null, preco=0;
      if(dr.kind==='pz'){
        pz={P:parseMoney(dr.P),M:parseMoney(dr.M),G:parseMoney(dr.G)};
        if(!(pz.P>0&&pz.M>0&&pz.G>0)){sh.err='Informe o preço dos três tamanhos (P, M e G).';renderSheet();break}
      }else if(dr.kind==='vars'){
        var rows=dr.vars.filter(function(r){return (r.rot||'').trim()||(r.preco||'').trim()});
        if(!rows.length||rows.some(function(r){return !(r.rot||'').trim()||!(parseMoney(r.preco)>0)})){sh.err='Cada tamanho precisa de nome e preço maior que zero.';renderSheet();break}
        vars=rows.map(function(r){return {rot:r.rot.trim(),preco:parseMoney(r.preco)}});
      }else{
        preco=parseMoney(dr.preco);
        if(!(preco>0)){sh.err='Informe um preço maior que zero.';renderSheet();break}
      }
      var found=dr.isNew?null:findProd(dr.pid);
      if(dr.isNew){o={id:uid()}}else{if(!found){sh.view='prods';renderSheet('volta');break}o=found.it}
      var esgAntigoSave=o.esg||null, esgVarsAntigoSave=o.esgVars||null;
      var varsAntigasSave=(o.vars||[]).map(function(x){return x.rot});
      o.nome=nome.slice(0,60);
      if(pz){o.pz=pz;o.tipo=dr.tipo;delete o.preco;delete o.vars;delete o.sabor;o.det=''}
      else{
        o.det=(dr.det||'').trim().slice(0,80);
        delete o.pz;delete o.tipo;
        if(vars){o.vars=vars;delete o.preco;delete o.sabor}
        else{o.preco=preco;delete o.vars;if(dr.sabor)o.sabor=true;else delete o.sabor}
      }
      if(vars){
        var novoEsgVarsSave={};
        vars.forEach(function(x,xi){
          var e=null;
          if(esgVarsAntigoSave) Object.keys(esgVarsAntigoSave).forEach(function(k){if(esgNorm(k)===esgNorm(x.rot)) e=esgVarsAntigoSave[k]});
          if(!e&&esgVarsAntigoSave&&varsAntigasSave[xi]){
            Object.keys(esgVarsAntigoSave).forEach(function(k){if(esgNorm(k)===esgNorm(varsAntigasSave[xi])) e=esgVarsAntigoSave[k]});
          }
          if(!e&&esgAntigoSave) e=esgAntigoSave;
          if(e) novoEsgVarsSave[norm(x.rot).replace(/\s+/g,' ').trim()]=e;
        });
        delete o.esg;
        if(Object.keys(novoEsgVarsSave).length) o.esgVars=novoEsgVarsSave; else delete o.esgVars;
      }else{
        delete o.esgVars;
        if(!esgAntigoSave&&esgVarsAntigoSave){
          var maisAntigoSave=null;
          Object.keys(esgVarsAntigoSave).forEach(function(k){var e=esgVarsAntigoSave[k];if(e&&(!maisAntigoSave||e.desde<maisAntigoSave.desde)) maisAntigoSave=e});
          if(maisAntigoSave) o.esg=maisAntigoSave;
        }
      }
      var dest=CATS.filter(function(c){return c.id===dr.cat})[0]||CATS[0];
      if(found&&found.cat!==dest){found.cat.itens=found.cat.itens.filter(function(x){return x!==o});dest.itens.push(o)}
      else if(!found) dest.itens.push(o);
      rebuildCatalog();save();
      sh.view='prods';sh.err='';sh.delAsk=false;sh.dr=null;
      renderSheet('volta');toast(dr.isNew?'Produto adicionado':'Produto salvo','ok');break;
    default: return false;
  }
  return true;
}

/* ---------- ações ---------- */
/* PDF-BEGIN */
/* PDF: gerador próprio (Helvetica padrão do PDF, sem biblioteca externa, funciona offline) */
var PDF_R=[278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,
  278,278,584,584,584,556,1015,
  667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,
  278,278,278,469,556,333,
  556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,
  334,260,334,584];
var PDF_B=[278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,
  556,556,556,556,556,556,556,556,556,556,
  333,333,584,584,584,611,975,
  722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,
  333,278,333,584,556,333,
  556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,
  389,280,389,584];
function pdfClean(s){
  return String(s==null?'':s)
    .replace(/[   ]/g,' ')
    .replace(/[−–—]/g,'-')
    .replace(/[‘’]/g,"'")
    .replace(/[“”]/g,'"')
    .replace(/…/g,'...')
    .replace(/→/g,'->')
    .replace(/[\r\n\t]+/g,' ')
    .replace(/[^ -~¡-ÿ]/gu,'?');
}
function pdfEsc(s){return s.replace(/[\\()]/g,'\\$&')}
function pdfCharW(ch,bold){
  var c=ch.charCodeAt(0), T=bold?PDF_B:PDF_R;
  if(c>=32&&c<=126) return T[c-32];
  if(c===0xBD) return 834;
  if(c===0xD7) return 584;
  if(c===0xB7) return 278;
  if(c===0xBA) return 365;
  if(c===0xAA) return 370;
  var bc=ch.normalize('NFD').charCodeAt(0);
  if(bc>=32&&bc<=126) return T[bc-32];
  return 556;
}
function pdfW(s,bold,size){var w=0;for(var i=0;i<s.length;i++) w+=pdfCharW(s.charAt(i),bold);return w*size/1000}
function pdfFit(s,bold,size,maxW){
  s=pdfClean(s);
  if(pdfW(s,bold,size)<=maxW) return s;
  while(s.length>1&&pdfW(s+'...',bold,size)>maxW) s=s.slice(0,-1);
  return s+'...';
}
function pdfWrap(s,bold,size,maxW){
  var words=pdfClean(s).split(' '), lines=[], cur='';
  words.forEach(function(w){
    if(!w) return;
    var t=cur?cur+' '+w:w;
    if(pdfW(t,bold,size)<=maxW){cur=t;return}
    if(cur){lines.push(cur);cur=''}
    while(pdfW(w,bold,size)>maxW&&w.length>1){
      var k=w.length;
      while(k>1&&pdfW(w.slice(0,k),bold,size)>maxW) k--;
      lines.push(w.slice(0,k));w=w.slice(k);
    }
    cur=w;
  });
  if(cur) lines.push(cur);
  return lines.length?lines:[''];
}

/* datas e períodos (dia começa à meia-noite, semana de segunda a domingo) */
var P2=function(n){return String(n).padStart(2,'0')};
var DIAS_LONGO=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
var DIAS_CURTO=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
var MESES_NOME=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
var MESES_CURTO=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
function pdfDT(t){if(!t) return '-';var d=new Date(t);return P2(d.getDate())+'/'+P2(d.getMonth()+1)+'/'+d.getFullYear()+' '+P2(d.getHours())+':'+P2(d.getMinutes())}
function pdfDM(t){var d=new Date(t);return P2(d.getDate())+'/'+P2(d.getMonth()+1)+' '+P2(d.getHours())+':'+P2(d.getMinutes())}
function pdfMin(m){return m<60?m+' min':Math.floor(m/60)+'h'+P2(m%60)}
/* Dia operacional: o expediente só vira à hora da "virada" (cfg.virada, em minutos; padrão 05:00).
   Pedidos fechados entre 00:00 e a virada (ex.: 00:30) continuam no expediente anterior. */
function opDate(t){return new Date(t-VIRADA*60000)}
function pdfDayKey(t){var d=opDate(t);return d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate())}
function pdfDiaCurto(t){var d=opDate(t);return DIAS_CURTO[d.getDay()]+' · '+P2(d.getDate())+'/'+P2(d.getMonth()+1)}
function dayStart(t){var d=new Date(t);d.setMinutes(d.getMinutes()-VIRADA);d.setHours(0,0,0,0);d.setMinutes(VIRADA);return d.getTime()}
function addDays(t,n){var d=new Date(t);d.setDate(d.getDate()+n);return d.getTime()}
/* v44.34.0 período livre: datas 'AAAA-MM-DD' do expediente (dia operacional).
   De 01/10 começa na virada de 01/10; Até 30/11 inclui o expediente inteiro
   de 30/11 (termina na virada de 01/12) — a virada vale nas duas bordas. */
function finISO(d){return d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate())}
function finDataBR(iso){var p=String(iso||'').split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:''}
function finPerParse(iso){
  var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||''));
  if(!m) return null;
  var d=new Date(+m[1],+m[2]-1,+m[3]);
  return finISO(d)===iso?d:null; /* 30/02 rola p/ março: inválida */
}
function finPerErro(de,ate){
  if(!finPerParse(de)||!finPerParse(ate)) return 'Informe as duas datas.';
  if(de>ate) return 'A data inicial é depois da final.';
  return '';
}
/* padrão ao entrar no Período: o mês passado inteiro (é para alcançar os
   meses que as outras abas não mostram; 30 dias está a um toque no chip) */
function finPerPadrao(now){
  var o=opDate(now||Date.now());
  return {de:finISO(new Date(o.getFullYear(),o.getMonth()-1,1)),
          ate:finISO(new Date(o.getFullYear(),o.getMonth(),0))};
}
function finAtalho(tipo,now){
  if(tipo==='mespassado') return finPerPadrao(now);
  var o=opDate(now||Date.now()); /* últimos 30 dias: hoje e os 29 anteriores */
  return {de:finISO(new Date(o.getFullYear(),o.getMonth(),o.getDate()-29)),ate:finISO(o)};
}
function finRange(f,now,per){
  var s=dayStart(now||Date.now()), ini, fim, d, o=opDate(s);
  if(f==='ontem'){ini=addDays(s,-1);fim=s}
  else if(f==='semana'){ini=addDays(s,-((o.getDay()+6)%7));fim=addDays(ini,7)}
  else if(f==='mes'){ini=new Date(o.getFullYear(),o.getMonth(),1,0,VIRADA).getTime();fim=new Date(o.getFullYear(),o.getMonth()+1,1,0,VIRADA).getTime()}
  else if(f==='periodo'){
    var p=(per&&!finPerErro(per.de,per.ate))?per:finPerPadrao(now);
    var a=finPerParse(p.de), b=finPerParse(p.ate);
    ini=new Date(a.getFullYear(),a.getMonth(),a.getDate(),0,VIRADA).getTime();
    fim=new Date(b.getFullYear(),b.getMonth(),b.getDate()+1,0,VIRADA).getTime();
  }
  else{ini=s;fim=addDays(s,1)}
  return {ini:ini,fim:fim};
}
function finInfo(f,now,per){
  var R=finRange(f,now,per), a=opDate(R.ini), b=opDate(R.fim-1), o={ini:R.ini,fim:R.fim};
  var dm=function(d){return P2(d.getDate())+'/'+P2(d.getMonth()+1)};
  if(f==='periodo'){
    var p=(per&&!finPerErro(per.de,per.ate))?per:finPerPadrao(now);
    o.titulo='Resumo do período';
    o.periodo=finDataBR(p.de)+' a '+finDataBR(p.ate);
    o.txt=o.periodo;
    o.slug='periodo-'+p.de+'-a-'+p.ate;
    var dc=function(d){return P2(d.getDate())+' '+MESES_CURTO[d.getMonth()]};
    o.curto=p.de===p.ate?dc(a)+' '+a.getFullYear()
      :dc(a)+(a.getFullYear()!==b.getFullYear()?' '+a.getFullYear():'')+' – '+dc(b)+(a.getFullYear()!==b.getFullYear()?' '+b.getFullYear():'');
  }else if(f==='semana'){
    o.titulo='Resumo da semana';
    o.periodo=dm(a)+' a '+dm(b)+'/'+b.getFullYear();
    o.txt='Semana de segunda a domingo · '+dm(a)+' a '+dm(b);
    o.slug='semana-'+pdfDayKey(R.ini);
  }else if(f==='mes'){
    o.titulo='Resumo do mês';
    o.periodo=MESES_NOME[a.getMonth()]+' de '+a.getFullYear();
    o.txt=o.periodo;
    o.slug='mes-'+a.getFullYear()+'-'+P2(a.getMonth()+1);
  }else{
    o.titulo=f==='ontem'?'Resumo de ontem':'Resumo de hoje';
    o.periodo=dm(a)+'/'+a.getFullYear();
    var dl=DIAS_LONGO[a.getDay()];
    o.txt=dl.charAt(0).toUpperCase()+dl.slice(1)+', '+o.periodo;
    o.slug=(f==='ontem'?'ontem-':'hoje-')+pdfDayKey(R.ini);
  }
  return o;
}

/* base do documento: páginas, texto, linhas, tabelas e montagem do arquivo */
var PDF_INK='0.09 0.09 0.10',PDF_DIM='0.42 0.42 0.46',PDF_LINE='0.85 0.85 0.87',PDF_PANEL='0.95 0.95 0.96',PDF_RED='0.90 0.04 0.08';
function pdfDoc(){
  var d={W:595.28,H:841.89,M:42,BOT:58,pages:[],ops:null,y:0};
  var n2=function(v){return String(Math.round(v*100)/100)};
  d.CW=d.W-2*d.M;
  d.newPage=function(){d.ops=[];d.pages.push(d.ops);d.y=d.M};
  d.txt=function(s,px,base,size,bold,col,al){
    s=pdfClean(s);
    var w=pdfW(s,bold,size);
    if(al==='r') px-=w; else if(al==='c') px-=w/2;
    d.ops.push('BT '+col+' rg /'+(bold?'F2':'F1')+' '+size+' Tf '+n2(px)+' '+n2(d.H-base)+' Td ('+pdfEsc(s)+') Tj ET');
  };
  d.rectOp=function(px,top,w,h,col){return col+' rg '+n2(px)+' '+n2(d.H-top-h)+' '+n2(w)+' '+n2(h)+' re f'};
  d.line=function(x1,x2,at,wd,col){d.ops.push(col+' RG '+wd+' w '+n2(x1)+' '+n2(d.H-at)+' m '+n2(x2)+' '+n2(d.H-at)+' l S')};
  d.need=function(h,cont){if(d.y+h>d.H-d.BOT){d.newPage();if(cont) cont()}};
  d.header=function(sub,big,size){
    d.txt("Le' Garçom",d.M,d.y+16,20,true,PDF_INK);
    d.txt(sub,d.M,d.y+31,10,false,PDF_DIM);
    d.txt(big,d.W-d.M,d.y+24,size,true,PDF_INK,'r');
    d.y+=42; d.line(d.M,d.W-d.M,d.y,2,PDF_RED); d.y+=18;
  };
  d.section=function(title){d.need(70);d.txt(title,d.M+6,d.y+8,7.5,true,PDF_INK);d.y+=16};
  /* cols: [{h:'TÍTULO',x:offset,w:largura,r:alinhar à direita,b:negrito}] */
  d.table=function(cols,rows,o){
    o=o||{};
    var rh=o.rh||17, sz=o.size||9.5, M=d.M, W=d.W;
    function head(){
      cols.forEach(function(c){d.txt(c.h,c.r?M+c.x+c.w-6:M+c.x+6,d.y+8,7.5,true,PDF_DIM,c.r?'r':'l')});
      d.y+=13; d.line(M,W-M,d.y,0.6,PDF_LINE); d.y+=4;
    }
    d.need(rh*2+20); head();
    rows.forEach(function(r,ri){
      d.need(rh,head);
      var last=o.boldLast&&ri===rows.length-1;
      cols.forEach(function(c,ci){
        var b=last||c.b, s=pdfFit(r[ci]==null?'':String(r[ci]),b,sz,c.w-12);
        d.txt(s,c.r?M+c.x+c.w-6:M+c.x+6,d.y+11,sz,b,PDF_INK,c.r?'r':'l');
      });
      d.line(M,W-M,d.y+rh-1.5,0.4,PDF_LINE);
      d.y+=rh;
    });
    d.y+=(o.after==null?14:o.after);
  };
  d.finish=function(title,footL){
    var N=d.pages.length, now=Date.now(), W=d.W, H=d.H, M=d.M, k;
    d.pages.forEach(function(o,pi){
      d.ops=o;
      d.line(M,W-M,H-40,0.5,PDF_LINE);
      d.txt(footL+' · Gerado em '+pdfDT(now),M,H-26,8,false,PDF_DIM);
      d.txt('Página '+(pi+1)+' de '+N,W-M,H-26,8,false,PDF_DIM,'r');
    });
    var objs=[null,'<< /Type /Catalog /Pages 2 0 R >>',null,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
    var kids=[];
    d.pages.forEach(function(o,i){
      var pid=5+i*2, cid=6+i*2, data=o.join('\n');
      kids.push(pid+' 0 R');
      objs[pid]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+cid+' 0 R >>';
      objs[cid]='<< /Length '+data.length+' >>\nstream\n'+data+'\nendstream';
    });
    objs[2]='<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+N+' >>';
    var infoId=5+N*2;
    objs[infoId]='<< /Title ('+pdfEsc(pdfClean(title))+') /Producer (Le Garcom) >>';
    var out='%PDF-1.4\n%âãÏÓ\n', offs=[];
    for(k=1;k<=infoId;k++){offs[k]=out.length;out+=k+' 0 obj\n'+objs[k]+'\nendobj\n'}
    var xr=out.length;
    out+='xref\n0 '+(infoId+1)+'\n0000000000 65535 f \n';
    for(k=1;k<=infoId;k++) out+=String(offs[k]).padStart(10,'0')+' 00000 n \n';
    out+='trailer\n<< /Size '+(infoId+1)+' /Root 1 0 R /Info '+infoId+' 0 R >>\nstartxref\n'+xr+'\n%%EOF\n';
    var u=new Uint8Array(out.length);
    for(k=0;k<out.length;k++) u[k]=out.charCodeAt(k)&255;
    return u;
  };
  return d;
}
var pdfMetLabel=function(k){return METODOS[k]};

/* PDF de uma mesa fechada */
function buildResumoPdf(x){
  var d=pdfDoc(), M=d.M, W=d.W, CW=d.CW, txt=d.txt, line=d.line, need=d.need;
  var INK=PDF_INK, DIM=PDF_DIM, LINE=PDF_LINE, PANEL=PDF_PANEL;
  d.newPage();
  d.header('Resumo da mesa fechada','Mesa '+x.n,28);

  var nomes=x.comandas.map(function(c){return c.nome.trim()}).filter(Boolean).join(', ')||'Sem nome';
  var colB=M+CW/2, half=CW/2-10;
  function info(lab,val,px){txt(lab,px,d.y+8,7.5,true,DIM);txt(pdfFit(val,true,11,half),px,d.y+22,11,true,INK)}
  info('ABERTA EM',pdfDT(x.aberta),M); info('FECHADA EM',pdfDT(x.fechada),colB); d.y+=34;
  info('PERMANÊNCIA',x.aberta?pdfMin(Math.max(1,Math.round((x.fechada-x.aberta)/60000))):'-',M);
  info('COMANDAS',String(x.comandas.length),colB); d.y+=34;
  txt('CLIENTES',M,d.y+8,7.5,true,DIM);
  var nl0=pdfWrap(nomes,true,11,CW);
  nl0.forEach(function(l,i){txt(l,M,d.y+22+i*14,11,true,INK)});
  d.y+=22+nl0.length*14+10;

  var UR=W-M-100, TR=W-M-6, IX=M+46, IW=UR-78-IX;
  var PH=M+6, PQ=M+64, PF=M+190, PC=M+372, PT=M+436;

  x.comandas.forEach(function(c,ci){
    need(130);
    var tit='Comanda '+(ci+1)+(c.nome.trim()?' · '+c.nome.trim():'')+(c.tipo&&c.tipo!=='local'?' · '+tipoLab(c.tipo):'');
    d.ops.push(d.rectOp(M,d.y,CW,24,PANEL));
    txt(pdfFit(tit,true,11,CW-130),M+10,d.y+16,11,true,INK);
    txt(fmt(total(c)),W-M-10,d.y+16,11,true,INK,'r');
    d.y+=34;

    function cont(){
      txt(pdfFit(tit,true,8.5,CW-120)+' · continuação',M+6,d.y+10,8.5,true,DIM);
      d.y+=22;
    }
    function itHead(){
      txt('QTD',M+6,d.y+8,7.5,true,DIM);txt('ITEM',IX,d.y+8,7.5,true,DIM);
      txt('UNIT.',UR,d.y+8,7.5,true,DIM,'r');txt('TOTAL',TR,d.y+8,7.5,true,DIM,'r');
      d.y+=13;line(M,W-M,d.y,0.6,LINE);d.y+=4;
    }
    if(!c.itens.length){txt('Nenhum item nesta comanda.',M+6,d.y+10,9.5,false,DIM);d.y+=22}
    else{
      itHead();
      c.itens.forEach(function(i){
        var nl=pdfWrap(i.nome,false,10,IW), det=[];
        if(i.det) det=det.concat(pdfWrap(i.det,false,8.5,IW));
        if(i.obs) det=det.concat(pdfWrap('Obs.: '+i.obs,false,8.5,IW));
        var h=nl.length*12.5+det.length*11+8;
        need(h,function(){cont();itHead()});
        txt(i.qtd+'×',M+6,d.y+11,10,true,INK);
        nl.forEach(function(l,k){txt(l,IX,d.y+11+k*12.5,10,false,INK)});
        txt(fmt(i.unit),UR,d.y+11,10,false,INK,'r');
        txt(fmt(i.unit*i.qtd),TR,d.y+11,10,true,INK,'r');
        det.forEach(function(l,k){txt(l,IX,d.y+nl.length*12.5+10+k*11,8.5,false,DIM)});
        line(M,W-M,d.y+h-2,0.4,LINE);
        d.y+=h;
      });
    }

    var LX=M+CW*0.46, rows=[['Subtotal',fmt(subtotal(c))]];
    c.ajustes.forEach(function(a){
      rows.push([(a.tipo==='desc'?'Desconto':'Adicional')+(a.rot?' · '+a.rot:'')+(a.modo==='pct'?' ('+pctFmt(a.valor)+'%)':''),(a.tipo==='desc'?'-':'+')+fmt(ajusteVal(c,a))]);
    });
    if(taxas(c)>0) rows.push([taxaLabel(c.pagamentos),'+'+fmt(taxas(c))]);
    need(rows.length*15+40,cont);
    d.y+=6;
    rows.forEach(function(r){
      txt(pdfFit(r[0],false,9.5,TR-LX-80),LX,d.y+10,9.5,false,DIM);
      txt(r[1],TR,d.y+10,9.5,false,INK,'r');
      d.y+=15;
    });
    line(LX,W-M,d.y+2,0.6,LINE); d.y+=8;
    txt('Total da comanda',LX,d.y+12,11,true,INK);txt(fmt(total(c)),TR,d.y+12,11,true,INK,'r');
    d.y+=30;

    function payHead(){
      txt('HORA',PH,d.y+8,7.5,true,DIM);txt('QUEM PAGOU',PQ,d.y+8,7.5,true,DIM);txt('FORMA',PF,d.y+8,7.5,true,DIM);
      txt('VALOR DA CONTA',PC,d.y+8,7.5,true,DIM,'r');txt('TAXA',PT,d.y+8,7.5,true,DIM,'r');txt('TOTAL PAGO',TR,d.y+8,7.5,true,DIM,'r');
      d.y+=13;line(M,W-M,d.y,0.6,LINE);d.y+=4;
    }
    need(70,cont);
    txt('PAGAMENTOS',M+6,d.y+8,7.5,true,INK); d.y+=16;
    if(!c.pagamentos.length){txt('Nenhum pagamento registrado.',M+6,d.y+10,9.5,false,DIM);d.y+=24}
    else{
      payHead();
      c.pagamentos.forEach(function(p){
        need(18,function(){cont();payHead()});
        txt(pdfDM(p.ts),PH,d.y+11,9.5,false,INK);
        txt(pdfFit(p.quem||'-',false,9.5,PF-PQ-8),PQ,d.y+11,9.5,false,INK);
        txt(METODOS[p.metodo]||p.metodo,PF,d.y+11,9.5,true,INK);
        txt(fmt(p.valor),PC,d.y+11,9.5,false,INK,'r');
        txt(p.taxa?fmt(p.taxa):'-',PT,d.y+11,9.5,false,INK,'r');
        txt(fmt(p.valor+p.taxa),TR,d.y+11,9.5,true,INK,'r');
        line(M,W-M,d.y+16,0.4,LINE);
        d.y+=18;
      });
      need(22,cont);
      txt('Total pago nesta comanda',PQ,d.y+12,9.5,true,DIM);txt(fmt(pago(c)),TR,d.y+12,10,true,INK,'r');
      d.y+=30;
    }
  });

  var tot=0,taxa=0,nIt=0,by={},pags=[];
  x.comandas.forEach(function(c){
    tot+=total(c);
    c.pagamentos.forEach(function(p){by[p.metodo]=(by[p.metodo]||0)+p.valor+p.taxa;taxa+=p.taxa;pags.push(p)});
    c.itens.forEach(function(i){nIt+=i.qtd});
  });
  var ks=Object.keys(METODOS).filter(function(k){return by[k]>0});
  need(170+ks.length*16);
  var po=d.ops, idx=po.length; po.push('');
  var top0=d.y, yy=top0+20;
  txt('RESUMO DA MESA',M+14,yy,7.5,true,DIM); yy+=17;
  txt('Itens consumidos',M+14,yy,10,false,INK);txt(String(nIt),W-M-14,yy,10,true,INK,'r'); yy+=17;
  if(ks.length){
    txt('RECEBIDO POR FORMA DE PAGAMENTO',M+14,yy,7.5,true,DIM); yy+=15;
    ks.forEach(function(k){txt(pdfMetLabel(k),M+14,yy,10,false,INK);txt(fmt(by[k]),W-M-14,yy,10,true,INK,'r');yy+=16});
  }
  if(taxa>0){txt(taxaLabel(pags).replace('Taxa de serviço','Taxa de serviço incluída'),M+14,yy,10,false,INK);txt(fmt(taxa),W-M-14,yy,10,true,INK,'r');yy+=16}
  line(M+14,W-M-14,yy-4,0.6,LINE); yy+=16;
  txt('Total da mesa',M+14,yy,14,true,INK);txt(fmt(tot),W-M-14,yy,16,true,INK,'r');
  var hSum=yy+14-top0;
  po[idx]=d.rectOp(M,top0,CW,hSum,PANEL);
  d.y=top0+hSum;
  return d.finish('Resumo da mesa '+x.n,"Le' Garçom · Mesa "+x.n);
}

/* PDF do período (hoje, ontem, semana ou mês) */
function periodoStats(list){
  var s={nMesas:list.length,nCmd:0,nIt:0,total:0,desc:0,add:0,taxa:0,by:{},dias:{},itens:{}};
  list.forEach(function(x){
    var dk=pdfDayKey(x.fechada), dia=s.dias[dk]||(s.dias[dk]={t:x.fechada,n:0,total:0});
    dia.n++;
    x.comandas.forEach(function(c){
      var tc=total(c);
      s.nCmd++; s.total+=tc; dia.total+=tc;
      c.ajustes.forEach(function(a){var v=ajusteVal(c,a); if(a.tipo==='desc') s.desc+=v; else s.add+=v});
      c.itens.forEach(function(i){
        s.nIt+=i.qtd;
        var it=s.itens[i.nome]||(s.itens[i.nome]={q:0,v:0});
        it.q+=i.qtd; it.v+=i.unit*i.qtd;
      });
      c.pagamentos.forEach(function(p){
        var v=p.valor+p.taxa;
        s.by[p.metodo]=(s.by[p.metodo]||0)+v; s.taxa+=p.taxa;
      });
    });
  });
  return s;
}
function buildPeriodoPdf(list,info){
  var d=pdfDoc(), M=d.M, W=d.W, CW=d.CW, txt=d.txt, line=d.line;
  var INK=PDF_INK, DIM=PDF_DIM, LINE=PDF_LINE, PANEL=PDF_PANEL;
  var s=periodoStats(list), asc=list.slice().sort(function(a,b){return a.fechada-b.fechada});
  d.newPage();
  d.header(info.titulo,info.periodo,info.bigSize||20);

  var tm=s.nMesas?Math.round(s.total/s.nMesas):0;
  var top0=d.y, po=d.ops, idx=po.length; po.push('');
  var cw4=(CW-28)/4, yy=top0+20;
  [['MESAS FECHADAS',String(s.nMesas)],['COMANDAS',String(s.nCmd)],['ITENS CONSUMIDOS',String(s.nIt)],['TICKET MÉDIO POR MESA',fmt(tm)]].forEach(function(k,i){
    txt(k[0],M+14+i*cw4,yy,7,true,DIM);txt(k[1],M+14+i*cw4,yy+18,13,true,INK);
  });
  yy+=38; line(M+14,W-M-14,yy,0.6,LINE); yy+=22;
  txt('Total vendido',M+14,yy,13,true,INK); txt(fmt(s.total),W-M-14,yy,18,true,INK,'r');
  var hP=yy+14-top0;
  po[idx]=d.rectOp(M,top0,CW,hP,PANEL);
  d.y=top0+hP+20;

  var ks=Object.keys(METODOS).filter(function(k){return s.by[k]>0});
  d.section('RECEBIDO POR FORMA DE PAGAMENTO');
  if(!ks.length){txt('Nenhum pagamento no período.',M+6,d.y+10,9.5,false,DIM);d.y+=26}
  else d.table([{h:'FORMA',x:0,w:300,b:true},{h:'VALOR',x:300,w:130,r:true},{h:'% DO TOTAL',x:430,w:81,r:true}],
    ks.map(function(k){return [pdfMetLabel(k),fmt(s.by[k]),s.total>0?(s.by[k]/s.total*100).toFixed(1).replace('.',',')+'%':'-']}));

  var aj=[];
  if(s.desc>0) aj.push(['Descontos concedidos','-'+fmt(s.desc)]);
  if(s.add>0) aj.push(['Adicionais','+'+fmt(s.add)]);
  if(s.taxa>0) aj.push(['Taxa de serviço no crédito (já incluída no total)',fmt(s.taxa)]);
  if(aj.length){d.section('AJUSTES E TAXAS');d.table([{h:'ITEM',x:0,w:380},{h:'VALOR',x:380,w:131,r:true}],aj)}

  var dk=Object.keys(s.dias).sort();
  if(dk.length>1){
    d.section('VENDAS POR DIA');
    d.table([{h:'DIA',x:0,w:250},{h:'MESAS',x:250,w:100,r:true},{h:'TOTAL',x:350,w:161,r:true}],
      dk.map(function(k){var a=s.dias[k];return [pdfDiaCurto(a.t),String(a.n),fmt(a.total)]}));
  }

  var its=Object.keys(s.itens).map(function(k){return {n:k,q:s.itens[k].q,v:s.itens[k].v}})
    .sort(function(a,b){return b.q-a.q||b.v-a.v}).slice(0,15);
  if(its.length){
    d.section('ITENS MAIS VENDIDOS (ATÉ 15)');
    d.table([{h:'QTD',x:0,w:50},{h:'ITEM',x:50,w:340},{h:'TOTAL',x:390,w:121,r:true}],
      its.map(function(i){return [i.q+'×',i.n,fmt(i.v)]}));
  }

  d.section('MESAS FECHADAS');
  d.table([{h:'FECHADA EM',x:0,w:82},{h:'MESA',x:82,w:44},{h:'CLIENTES',x:126,w:170},{h:'PAGAMENTO',x:296,w:125},{h:'TOTAL',x:421,w:90,r:true}],
    asc.map(function(x){
      var nm=x.comandas.map(function(c){return c.nome.trim()}).filter(Boolean).join(', ')||'-';
      var fm={}; x.comandas.forEach(function(c){c.pagamentos.forEach(function(p){fm[p.metodo]=1})});
      var fs=Object.keys(METODOS).filter(function(k){return fm[k]}).map(function(k){return METODOS[k]}).join(', ')||'-';
      var t=x.comandas.reduce(function(a,c){return a+total(c)},0);
      return [pdfDM(x.fechada),String(x.n),nm,fs,fmt(t)];
    }));
  return d.finish(info.titulo+' '+info.periodo,"Le' Garçom · "+info.titulo+' · '+info.periodo);
}

/* entrega: menu de compartilhar do celular (Drive, WhatsApp, imprimir...) ou download */
function entregarPdf(bytes,nome,titulo){
  var file=null;
  try{file=new File([bytes],nome,{type:'application/pdf'})}catch(e){}
  function baixar(){
    var url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
    var a=document.createElement('a');a.href=url;a.download=nome;document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url)},4000);
    toast('PDF gerado. Procure em Downloads.','ok');
  }
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})){
    navigator.share({files:[file],title:titulo}).catch(function(e){if(!e||e.name!=='AbortError') baixar()});
  }else baixar();
}
function salvarPdf(x){
  var bytes;
  try{bytes=buildResumoPdf(x)}catch(e){toast('Não foi possível gerar o PDF','erro');return}
  var d=new Date(x.fechada);
  entregarPdf(bytes,'le-garcom-mesa-'+x.n+'-'+d.getFullYear()+'-'+P2(d.getMonth()+1)+'-'+P2(d.getDate())+'-'+P2(d.getHours())+P2(d.getMinutes())+'.pdf','Resumo da mesa '+x.n);
}
function salvarPeriodo(f,per){
  var info=finInfo(f,null,per), list=finList(f,per), bytes;
  /* decisão: o PDF da aba Período respeita o filtro de pagamento (só as
     comandas no método, como promete a entrega); o PDF das abas antigas
     continua sendo o do período inteiro da aba, como sempre foi — o
     filtro não muda o comportamento delas */
  if(f==='periodo') list=finListaMetodo(list,ui.finMet||'');
  if(!list.length){toast('Não há mesas finalizadas neste período','erro');return}
  try{bytes=buildPeriodoPdf(list,info)}catch(e){toast('Não foi possível gerar o PDF','erro');return}
  entregarPdf(bytes,'le-garcom-resumo-'+info.slug+'.pdf',info.titulo+' · '+info.periodo);
}
/* PDF do cliente da busca global: mesma máquina do período, lista só com
   os pedidos dele (respeita o filtro de pagamento ativo) */
function salvarCliente(){
  var q=norm((ui.finQ||'').trim());
  var list=S.fin.slice().sort(function(a,b){return b.fechada-a.fechada}).filter(finMatch);
  var r=finClientePdf(list,q,ui.finMet||''), bytes;
  if(!r){toast('Nenhum pedido com esse nome','erro');return}
  var info=finClienteInfo(r.cliente);
  try{bytes=buildPeriodoPdf(r.lista,info)}catch(e){toast('Não foi possível gerar o PDF','erro');return}
  entregarPdf(bytes,'le-garcom-resumo-'+info.slug+'.pdf',info.titulo+' · '+info.periodo);
}
/* PDF-END */

/* backup na nuvem: login Google + cópia dos dados no Firestore */
var fmtQuando=function(t){return new Date(t).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})};
function backupHTML(sh){
  return sheetHead('Conta Google e backup')+
    '<div class="s-body">'+
    '<div class="prev" id="cloud-account-status">Verificando conexão…</div>'+
    '<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:12px">'+
      '<button class="btn prim wide" data-act="cloud-login" id="cloud-login-btn">Entrar com Google</button>'+
      '<button class="btn wide" data-act="cloud-sync" id="cloud-sync-btn" hidden>Sincronizar agora</button>'+
      '<button class="btn wide" data-act="cloud-logout" id="cloud-logout-btn" hidden>Sair da conta</button>'+
    '</div>'+
    '<div class="sec">Estado da sincronização</div>'+
    '<div class="prev" id="cloud-sync-status">'+esc(cloudStatusValue)+'</div>'+
    (sh.err?'<p class="err" style="margin-top:10px">'+esc(sh.err)+'</p>':'')+'</div>';
}

/* ---------- Login Google + backup/sincronização na nuvem ---------- */
var FIREBASE_CONFIG={
  apiKey:'AIzaSyD0mBWWVCn_UcWw0_Mn7KqEo4Zj3VHCVt8',
  authDomain:'diariocompras-e21f1.firebaseapp.com',
  projectId:'diariocompras-e21f1',
  appId:'1:649695016743:web:9b14db9cfaab1588d49b02'
};
var FBV='10.12.0', FB=null, CU=null, cloudReady=false, cloudBusy=false, cloudStatusValue='Aguardando inicialização do serviço.';
var cloudTimer=null, applyingCloud=false, cloudLastAt=0, cloudDocPath='le-garcom', cloudPending=false, cloudConflict=false;
function cloudStatus(msg){cloudStatusValue=msg||'';var el=$('#cloud-sync-status');if(el)el.textContent=cloudStatusValue;paintBackupCard()}
function cloudAccountStatus(msg){var el=$('#cloud-account-status');if(el)el.textContent=msg||''}
function cloudRender(){
  paintBackupCard();
  var login=$('#cloud-login-btn'),sync=$('#cloud-sync-btn'),logout=$('#cloud-logout-btn');
  if(!login)return;
  login.hidden=!!CU; sync.hidden=!CU; logout.hidden=!CU;
  if(CU) cloudAccountStatus('Conectado: '+(CU.email||'conta Google'));
  else cloudAccountStatus(FB?'Nenhuma conta conectada.':'Preparando login Google…');
}
function cloudErr(e){
  var c=e&&e.code;
  if(c==='auth/popup-closed-by-user'||c==='auth/cancelled-popup-request')return 'Login cancelado.';
  if(c==='auth/unauthorized-domain')return 'Este endereço não está autorizado no Firebase Authentication. Adicione o domínio em Configurações > Domínios autorizados.';
  if(c==='auth/network-request-failed')return 'Sem conexão com a internet.';
  if(c==='timeout')return 'A conexão está lenta ou sem internet.';
  if(c==='backup-failed')return 'Sem espaço para guardar a cópia de segurança neste aparelho. Nada foi substituído.';
  if(c==='permission-denied'||c==='firestore/permission-denied')return 'O Firestore negou o acesso. Confira as regras de segurança.';
  return 'Não foi possível concluir a operação'+(c?' ('+c+')':'')+'.';
}
async function cloudLoadFB(){
  if(FB)return FB;
  var base='https://www.gstatic.com/firebasejs/'+FBV+'/';
  var m=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
  var app=m[0].initializeApp(FIREBASE_CONFIG,'legarcom-cloud');
  FB={A:m[1],F:m[2],auth:m[1].getAuth(app),db:m[2].getFirestore(app)};
  return FB;
}
function cloudRoot(){
  return FB.F.doc(FB.db,'usuarios',CU.uid,cloudDocPath,'estado');
}
/* Partes versionadas: 'parte-<versão>-<n>'. Sem versão = formato antigo 'parte-<n>'. */
function cloudChunksRef(ver,i){
  return FB.F.doc(FB.db,'usuarios',CU.uid,cloudDocPath,ver?('parte-'+ver+'-'+i):('parte-'+i));
}
var cloudEnc=new TextEncoder();
function cloudUtf8Chunks(str,maxBytes){
  var out=[],part='',bytes=0;
  for(var ch of str){
    var n=cloudEnc.encode(ch).length;
    if(bytes+n>maxBytes&&part){out.push(part);part='';bytes=0}
    part+=ch;bytes+=n;
  }
  if(part)out.push(part);
  return out;
}
function withTimeout(p,ms){
  return new Promise(function(res,rej){
    var t=setTimeout(function(){var e=new Error('timeout');e.code='timeout';rej(e)},ms);
    Promise.resolve(p).then(function(v){clearTimeout(t);res(v)},function(e){clearTimeout(t);rej(e)});
  });
}
function stateHasData(st){
  return st.mesas.some(function(m){return m.status!=='livre'||(m.comandas||[]).length>0})||st.fin.length>0;
}
function stateSummary(st){
  var ab=st.mesas.filter(function(m){return m.status!=='livre'||(m.comandas||[]).length>0}).length;
  return ab+(ab===1?' mesa aberta':' mesas abertas')+' · '+st.fin.length+(st.fin.length===1?' finalizada':' finalizadas');
}
function cloudMarkSynced(base,rev){
  syncMeta={uid:CU.uid,known:true,base:base,dirty:(rev!==undefined&&rev!==localRev)};
  syncMetaSave();cloudConflict=false;
}
/* Envia o estado local. Só grava se a nuvem ainda estiver na versão expectedBase; senão lança 'sync-conflict'.
   As partes novas vão primeiro, com versão própria; a troca para elas é um único documento (estado), dentro de uma transação. */
async function cloudPush(expectedBase){
  cloudStatus('Enviando alterações para a nuvem…');
  var rev=localRev,chunks=cloudUtf8Chunks(JSON.stringify(S),500000);
  var ver=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  var written=0,old=null,stamp=0;
  try{
    for(var i=0;i<chunks.length;i++){
      await withTimeout(FB.F.setDoc(cloudChunksRef(ver,i),{text:chunks[i],index:i,ver:ver,updatedAt:Date.now()}),30000);
      written++;
    }
    var rootRef=cloudRoot();
    await withTimeout(FB.F.runTransaction(FB.db,async function(tx){
      var snap=await tx.get(rootRef);
      var cur=snap.exists()?snap.data():null;
      var curAt=cur?(Number(cur.updatedAt)||0):0;
      if(curAt!==expectedBase){var er=new Error('sync-conflict');er.code='sync-conflict';throw er}
      stamp=Math.max(Date.now(),curAt+1);old=cur;
      tx.set(rootRef,{chunks:chunks.length,ver:ver,updatedAt:stamp,format:2,app:'le-garcom'});
    }),30000);
  }catch(e){
    for(var k=0;k<written;k++){try{FB.F.deleteDoc(cloudChunksRef(ver,k)).catch(function(){})}catch(x){}}
    throw e;
  }
  cloudMarkSynced(stamp,rev);
  cloudLastAt=Date.now();
  cloudStatus('Sincronizado em '+fmtQuando(cloudLastAt)+'.');
  if(old){
    var oc=Number(old.chunks)||0;
    for(var j=0;j<oc;j++){try{FB.F.deleteDoc(cloudChunksRef(old.ver,j)).catch(function(){})}catch(x){}}
  }
}
/* Envio automático depois de cada alteração. */
async function cloudWriteState(){
  if(!CU||!FB||applyingCloud||cloudConflict)return;
  if(cloudBusy){cloudPending=true;return}
  var m=syncMetaGet();
  if(!(m.known&&m.uid===CU.uid)){cloudSync(false);return}
  if(!m.dirty)return;
  cloudBusy=true;var again=false;
  try{await cloudPush(m.base)}
  catch(e){
    if(e&&e.code==='sync-conflict')again=true;
    else{
      cloudStatus(cloudErr(e)+' Seus dados continuam neste aparelho e serão enviados quando a conexão voltar.');
      clearTimeout(cloudTimer);cloudTimer=setTimeout(function(){cloudWriteState()},30000);
    }
  }
  finally{cloudBusy=false}
  if(again){cloudSync(false);return}
  if(cloudPending){cloudPending=false;scheduleCloudSave()}
}
function scheduleCloudSave(){
  if(!CU||!FB||applyingCloud||cloudConflict)return;
  clearTimeout(cloudTimer);
  cloudTimer=setTimeout(function(){cloudWriteState()},1200);
}
async function cloudReadState(){
  var root=await FB.F.getDoc(cloudRoot());
  if(!root.exists())return null;
  var data=root.data(),count=Number(data.chunks)||0;
  if(!count||count>1000)throw new Error('backup-invalid');
  var all='';
  for(var i=0;i<count;i++){
    var d=await FB.F.getDoc(cloudChunksRef(data.ver,i));
    if(!d.exists()||typeof d.data().text!=='string')throw new Error('backup-incomplete');
    all+=d.data().text;
  }
  var parsed=JSON.parse(all);
  if(!parsed||!Array.isArray(parsed.mesas)||!Array.isArray(parsed.fin))throw new Error('backup-invalid');
  return {state:parsed,updatedAt:Number(data.updatedAt)||0};
}
async function cloudApplyState(state){
  /* Guarda uma cópia local antes de substituir; se não houver espaço, não substitui. */
  var bk=KEY+'-antes-cloud-'+Date.now(),txt=JSON.stringify(S),okBk=false;
  pruneLocalBackups(2);
  try{localStorage.setItem(bk,txt);okBk=true}catch(e){
    pruneLocalBackups(0);
    try{localStorage.setItem(bk,txt);okBk=true}catch(e2){}
  }
  if(!okBk){var er=new Error('backup-failed');er.code='backup-failed';throw er}
  applyingCloud=true;
  try{
    S=normalize(state);TAXA=taxaVigente(S.cfg);TAXAFIXA=taxaFixaVigente(S.cfg);VIRADA=viradaVigente(S.cfg);rebuildCatalog();esgPurgar();save();
    /* folhas abertas (confirmar, pagar...) seguram objetos do estado antigo; a tela Backup fica, pois mostra o resultado */
    if(ui.sheet&&ui.sheet.type!=='backup') closeSheet();
    ui.mesa=null;ui.cid=null;ui.tab='mesas';ui.obsOpen=null;ui.finOpen=null;ui.finF='hoje';
    renderDetail();renderMain();
  }finally{applyingCloud=false}
}
/* v44.33.0: loading reutilizável — qualquer .btn/.pass-btn/.add-top que
   espera resposta (por id ou pelo elemento); toque travado pelo CSS. */
function btnBusy(id,on){
  var b=typeof id==='string'?document.getElementById(id):id;if(!b)return;
  b.classList.toggle('loading',!!on);
  if(on){
    b.setAttribute('aria-busy','true');
    /* M-04: sem giro em reduced-motion, o rótulo diz o que está acontecendo */
    if(semMov()&&!b.dataset.rotulo){b.dataset.rotulo=('innerHTML' in b)?b.innerHTML:b.textContent;b.textContent='Carregando…'}
  }else{
    b.removeAttribute('aria-busy');
    if(b.dataset.rotulo){if('innerHTML' in b)b.innerHTML=b.dataset.rotulo;else b.textContent=b.dataset.rotulo;delete b.dataset.rotulo}
  }
}
async function cloudLogin(){
  btnBusy('cloud-login-btn',true);
  try{
    if(!FB)await cloudLoadFB();
    var provider=new FB.A.GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
    try{await FB.A.signInWithPopup(FB.auth,provider)}
    catch(e){
      if(e&&(['auth/popup-blocked','auth/operation-not-supported-in-this-environment'].indexOf(e.code)>=0))await FB.A.signInWithRedirect(FB.auth,provider);
      else throw e;
    }
  }catch(e){var msg=cloudErr(e);cloudStatus(msg);toast(msg,'erro')}
  finally{btnBusy('cloud-login-btn',false)}
}
async function cloudSync(force){
  if(!CU||!FB){toast('Entre com sua conta Google primeiro','erro');return}
  if(cloudBusy){toast('Sincronização em andamento','info');return}
  cloudBusy=true;clearTimeout(cloudTimer);cloudStatus('Verificando a cópia na nuvem…');btnBusy('cloud-sync-btn',true);
  try{await cloudReconcile(force)}
  catch(e){var msg=cloudErr(e);cloudStatus(msg+' Seus dados continuam neste aparelho.');toast(msg,'erro')}
  finally{
    cloudBusy=false;btnBusy('cloud-sync-btn',false);
    if(cloudPending){cloudPending=false;scheduleCloudSave()}
  }
}
/* Compara este aparelho com a nuvem e só pergunta quando os dois mudaram. */
async function cloudReconcile(force){
  var remote=await withTimeout(cloudReadState(),30000);
  if(!remote){await cloudPush(0);toast('Primeira cópia enviada para a nuvem','ok');return}
  var m=syncMetaGet(),mine=m.known&&m.uid===CU.uid;
  var same=false;try{same=JSON.stringify(S)===JSON.stringify(remote.state)}catch(e){}
  if(same){cloudMarkSynced(remote.updatedAt);cloudStatus('Sincronizado. Este aparelho e a nuvem estão iguais.');return}
  if(force){cloudAskConflict(remote);return}
  var remoteChanged=!mine||remote.updatedAt!==m.base;
  if(mine){
    if(!remoteChanged&&!m.dirty){cloudStatus('Sincronizado.');return}
    if(!remoteChanged){await cloudPush(remote.updatedAt);toast('Dados enviados para a nuvem','ok');return}
    if(!m.dirty){await cloudPull(remote);return}
  }else{
    if(!stateHasData(remote.state)){await cloudPush(remote.updatedAt);toast('Dados enviados para a nuvem','ok');return}
    if(!stateHasData(S)){await cloudPull(remote);return}
  }
  cloudAskConflict(remote);
}
async function cloudPull(remote){
  await cloudApplyState(remote.state);
  cloudMarkSynced(remote.updatedAt);
  cloudStatus('Cópia da nuvem carregada ('+fmtQuando(remote.updatedAt)+').');
  toast('Dados sincronizados','ok');
}
function cloudAskConflict(remote){
  cloudConflict=true;clearTimeout(cloudTimer);
  cloudStatus('Este aparelho e a nuvem têm movimentos diferentes. Escolha qual manter.');
  if(ui.sheet&&ui.sheet.type!=='backup'){toast('Dados diferentes da nuvem. Abra Backup para escolher.','erro');return}
  openSheet({type:'syncconflict',remote:remote});
}
function syncConflictHTML(s){
  var r=s.remote;
  return sheetHead('Dados diferentes','close-sheet')+
    '<div class="s-body">'+
    '<p style="margin-bottom:14px">Este aparelho e a nuvem têm movimentos diferentes. Escolha qual versão manter. A outra será substituída.</p>'+
    '<div class="prev" style="margin-bottom:10px"><b>Este aparelho</b><br>'+esc(stateSummary(S))+'</div>'+
    '<div class="prev" style="margin-bottom:14px"><b>Nuvem</b> · salva em '+esc(fmtQuando(r.updatedAt))+'<br>'+esc(stateSummary(r.state))+'</div>'+
    '</div>'+
    '<div class="s-foot" style="display:flex;gap:10px"><button class="btn" style="flex:1" data-act="sync-cloud">Usar a nuvem</button><button class="btn" style="flex:1" data-act="sync-local">Manter este aparelho</button></div>';
}
async function syncChoose(which){
  var sh=ui.sheet;if(!sh||sh.type!=='syncconflict'||cloudBusy)return;
  var remote=sh.remote;closeSheet();
  cloudBusy=true;
  try{
    if(which==='cloud')await cloudPull(remote);
    else{await cloudPush(remote.updatedAt);toast('Dados deste aparelho enviados para a nuvem','ok')}
  }catch(e){
    if(e&&e.code==='sync-conflict'){cloudBusy=false;cloudConflict=false;cloudSync(false);return}
    var msg=cloudErr(e);cloudStatus(msg);toast(msg,'erro');
  }finally{cloudBusy=false}
  if(cloudPending){cloudPending=false;scheduleCloudSave()}
}
async function cloudLogout(){
  if(!FB)return;
  if(!confirm('Sair da conta Google? Os dados deste aparelho serão mantidos.'))return;
  try{await FB.A.signOut(FB.auth);CU=null;cloudConflict=false;clearTimeout(cloudTimer);cloudRender();cloudStatus('Sessão encerrada. Os dados continuam neste aparelho.')}
  catch(e){cloudStatus(cloudErr(e))}
}
/* Pode ser chamada várias vezes (abertura, internet voltou, app voltou à tela): só inicia se ainda não iniciou nem está iniciando. */
var cloudInitBusy=false;
async function cloudInit(){
  if(cloudInitBusy||unsubAuth) return;
  cloudInitBusy=true;
  try{
    await cloudLoadFB();
    if(!alive) return;
    unsubAuth=FB.A.onAuthStateChanged(FB.auth,async function(user){
      if(!alive) return;
      CU=user||null;cloudConflict=false;cloudRender();
      if(CU){cloudStatus('Conta conectada. Conferindo a cópia na nuvem…');await cloudSync(false)}
      else cloudStatus('Entre com Google para ativar o backup na nuvem.');
    });
    if(!alive){if(unsubAuth){try{unsubAuth()}catch(e){}} return}
    cloudReady=true;cloudRender();
  }catch(e){if($('#cloud-account-status')) cloudAccountStatus('Login Google indisponível agora. O app continua funcionando localmente.'); cloudStatus(cloudErr(e))}
  finally{cloudInitBusy=false}
}
/* A internet voltou: se o Firebase nunca chegou a carregar (app aberto offline), tenta de novo; senão reenvia o que estiver pendente. */
function cloudRetomar(){
  if(!alive) return;
  if(!unsubAuth){cloudInit();return}
  if(CU&&!cloudConflict) scheduleCloudSave();
}

var tt, toastSeq=0;
/* v44.29.0: snackbar escuro (opção A) — tipo 'ok' (✓ verde), 'erro' (! vermelho)
   ou 'info' (neutro, sem ícone). Erro nunca tem cara de confirmação.
   M-07 (v44.31.0): substituir mensagem visível re-entra (fade+4px 150ms, entrada intacta na v44.31.1);
   ao expirar, o texto fica até o fim da saída e só então limpa. */
function toastMostra(el,cls,html){
  var visivel=el.classList&&el.classList.contains('on');
  el.className=cls;
  el.innerHTML=html;
  if(visivel&&!semMov()){
    void el.offsetWidth;
    el.classList.add('reentra');
  }
}
function toastEsconde(el,seq){
  el.classList.remove('on');
  el.classList.add('saindo');
  setTimeout(function(){
    if(seq!==toastSeq||el.classList.contains('on')) return;
    el.className='';el.textContent='';
  },120);
}
function toast(msg, tipo){
  var el=$('#toast'); if(!el) return;
  clearTimeout(tt);
  var seq=++toastSeq;
  var t=(tipo==='ok'||tipo==='erro')?tipo:'info';
  toastMostra(el,'on t-'+t,(t==='info'?'':'<span class="t-ic" aria-hidden="true">'+(t==='ok'?'✓':'!')+'</span>')+'<span class="t-msg">'+esc(msg)+'</span>');
  tt=setTimeout(function(){toastEsconde(el,seq)},1800);
}


/* ---------- transferir mesa ---------- */
function xferCmds(src,scope){
  var c=curCmd();
  return (scope==='one'&&src.comandas.length>1&&c)?[c]:src.comandas.slice();
}
function xferResumo(cmds){
  var n=cmds.reduce(function(s,c){return s+c.itens.reduce(function(a,i){return a+i.qtd},0)},0);
  var t=cmds.reduce(function(s,c){return s+total(c)},0);
  var nomes=cmds.map(function(c){return c.nome.trim()}).filter(Boolean).join(' · ');
  return {n:n,t:t,nomes:nomes};
}
function transferHTML(s){
  var src=curMesa(); if(!src) return sheetHead('Transferir mesa');
  var cmds=xferCmds(src,s.scope), r=xferResumo(cmds), multi=src.comandas.length>1;
  var livres=S.mesas.filter(function(m){return m.n!==src.n&&m.status==='livre'});
  var ocup=S.mesas.filter(function(m){return m.n!==src.n&&m.status!=='livre'});
  var h=sheetHead('Transferir Mesa '+src.n)+'<div class="s-body">';
  if(multi){
    var c=curCmd();
    h+='<div class="seg" role="group" aria-label="O que transferir">'+
      '<button class="'+(s.scope!=='one'?'on':'')+'" data-act="transfer-scope" data-v="all">Mesa toda<small>'+src.comandas.length+' comandas</small></button>'+
      '<button class="'+(s.scope==='one'?'on':'')+'" data-act="transfer-scope" data-v="one">Só esta<small>'+esc(c?cmdLabel(src,c):'')+'</small></button></div>';
  }
  h+='<div class="xf-sum"><div><b>'+(r.nomes?esc(r.nomes):'Sem nome')+'</b><small>'+r.n+(r.n===1?' item':' itens')+'</small></div><strong>'+fmt(r.t)+'</strong></div>';
  h+='<div class="sec">Mesas livres</div>';
  h+=livres.length?'<div class="xf-grid">'+livres.map(function(m){return '<button class="xf-tile" data-act="transfer-to" data-n="'+m.n+'" aria-label="Transferir para a mesa '+m.n+', livre">'+m.n+'</button>'}).join('')+'</div>':'<p class="lane-empty">Nenhuma mesa livre.</p>';
  if(ocup.length){
    h+='<div class="sec">Juntar com mesa ocupada</div><div class="xf-grid xf-grid2">'+ocup.map(function(m){
      var k=mesaEstado(m), nm=m.comandas.map(function(c){return c.nome.trim()}).filter(Boolean).join(' · ');
      return '<button class="xf-tile xf-busy st-'+k+'" data-act="transfer-to" data-n="'+m.n+'" aria-label="Juntar com a mesa '+m.n+', '+ST_LABEL[m.status]+'"><span class="xf-n">'+m.n+'</span><span class="xf-meta"><i class="d-status-dot"></i>'+esc(nm||ST_LABEL[m.status])+'</span><small>'+fmt(mesaTotal(m))+'</small></button>';
    }).join('')+'</div>';
  }
  return h+'</div>';
}
var XF_RANK={aberta:1,servida:2,conta:3};
function doTransfer(destN,scope){
  var src=curMesa(), dest=mesaOf(destN);
  if(!src||!dest||src===dest) return;
  var cmds=xferCmds(src,scope), r=xferResumo(cmds);
  if(!cmds.length) return;
  var snapS=JSON.stringify(src), snapD=JSON.stringify(dest), sn=src.n, dn=dest.n;
  var destLivre=dest.status==='livre';
  var srcAll=cmds.length===src.comandas.length;
  if(destLivre){
    dest.comandas=cmds;
    dest.status=src.status==='livre'?'aberta':src.status;
    dest.aberta=src.aberta||Date.now();
    dest.prep=src.prep||null;
    dest.passada=src.passada||null;dest.passadoEm=src.passadoEm||null;dest.servida=src.servida||null;
  }else{
    dest.comandas=dest.comandas.concat(cmds);
    if(src.aberta&&(!dest.aberta||src.aberta<dest.aberta)) dest.aberta=src.aberta;
    if(src.prep&&(!dest.prep||src.prep<dest.prep)) dest.prep=src.prep;
    if(src.passada&&(!dest.passada||src.passada.ts>dest.passada.ts)){dest.passada=src.passada;dest.passadoEm=src.passadoEm;
      /* v44.16: hora de servida é corte dos avisos — guardar a mais recente
         das duas mesas em vez de limpar (atraso/lembrete não ressuscitam) */
      var sv=[dest.servida,src.servida].filter(function(x){return typeof x==='number'});
      dest.servida=sv.length?Math.max.apply(null,sv):null}
    if((XF_RANK[src.status]||0)>(XF_RANK[dest.status]||0)) dest.status=src.status;
  }
  reabreComNovos(dest);
  if(srcAll){src.status='livre';src.aberta=null;src.prep=null;src.passadoEm=null;src.passada=null;src.servida=null;src.comandas=[]}
  else src.comandas=src.comandas.filter(function(c){return cmds.indexOf(c)<0});
  remember('transferir mesa',function(){
    S.mesas[sn-1]=JSON.parse(snapS);S.mesas[dn-1]=JSON.parse(snapD);
    ui.mesa=sn;ui.cid=null;save();renderMain();
  });
  ui.mesa=dn;ui.cid=cmds[0].id;ui.dtab='prod';ui.obsOpen=null;ui.sheet=null;
  save();closeSheet();renderDetail();renderMain();
  toastUndo(destLivre?'Mesa '+sn+' → '+dn:'Mesa '+sn+' junta à '+dn);
}
function toastUndo(msg){
  var el=$('#toast'); if(!el) return;
  clearTimeout(tt);
  var seq=++toastSeq;
  toastMostra(el,'on undo','<span class="t-msg">'+esc(msg)+'</span><button type="button" data-act="undo">Desfazer</button>');
  tt=setTimeout(function(){toastEsconde(el,seq)},6000);
}

function openMesa(n){
  var m=mesaOf(n);
  if(!m) return;
  if(m.status==='livre') ui.mesaNova=n;
  if(!m.comandas.length){m.comandas.push(newCmd());save()}
  ui.rec=null;ui.mesa=n;ui.cid=m.comandas[0].id;ui.dtab='prod';ui.obsOpen=null;ui.selItem=null;ui.cmdOpen=undefined;
  ui.tops=null;ui.addQ='';ui.addOpen=null;ui.obsItem=null;
  var d=$('#detail');
  renderDetail();
  animaTela(d);
  var pane=document.querySelector('.swipe-pane[data-pane="prod"]');
  if(pane) pane.scrollTop=0;
}
function doPassar(mm,confirmado){
  if(!mm) return;
  if(!confirmado){
    var novosEsg=itensEsgotadosNovos(mm);
    if(novosEsg.length){
      var rotulosEsg=novosEsg.map(function(x){return x.rotulo}).filter(function(x,i,a){return a.indexOf(x)===i});
      openSheet({type:'passar-esg',n:mm.n,rotulos:rotulosEsg});
      return;
    }
  }
  var snapP=JSON.stringify(mm), nP=passarItens(mm,Date.now()), mnP=mm.n;
  if(!nP) return;
  activate(mm);
  remember('passar ao caixa',function(){S.mesas[mnP-1]=JSON.parse(snapP);save();if(ui.mesa===mnP) renderDetail();renderMain()});
  ui.selItem=null;ui.obsOpen=null;save();if(ui.mesa!==null) renderDetail();renderMain();
  toastUndo('Passado ao caixa: '+nP+(nP===1?' item':' itens'));
}
/* v44.32.0: voltar da mesa para a lista é instantâneo, sem animação de saída. */
function backToMesas(){
  ui.rec=null;
  var m=curMesa();
  if(m&&m.status==='livre'){m.comandas=[]}
  if(m){m.comandas=m.comandas.filter(function(c,i){return i===0||c.itens.length||c.nome.trim()||c.pagamentos.length})}
  ui.mesa=null;ui.obsOpen=null;save();closeSheet();renderDetail();renderMain();
}
function addItem(nome,det,unit,qtd,obs,meta){
  var m=curMesa(), c=curCmd();
  if(!m||!c) return false;
  if(meta){
    var bloqFinal=null;
    if(Array.isArray(meta.saboresPids)){
      meta.saboresPids.forEach(function(pid){
        var dono=esgProdutoDe(pid);
        if(dono&&esgEstadoProd(dono.it)) bloqFinal=dono.it.nome;
      });
    }
    if(!bloqFinal&&meta.pid){
      var dono2=esgProdutoDe(meta.pid);
      if(dono2) bloqFinal=esgBloqueio(dono2.it,dono2.cat,meta.variacao!=null?meta.variacao:null);
    }
    if(!bloqFinal&&meta.sabor&&esgEstadoSabor(meta.sabor)) bloqFinal=meta.sabor;
    if(bloqFinal){toast(bloqFinal+' esgotado','erro');return false}
  }
  activate(m);
  qtd=qtd>=1?Math.min(99,qtd):1;
  var key=nome+'|'+det+'|'+unit+'|'+(obs||'');
  var ex=c.itens.filter(function(i){return i.k===key&&!i.passado})[0];
  if(ex){ex.qtd=Math.min(999,ex.qtd+qtd);ui.novoItem=ex.id}
  else{var novo={id:uid(),k:key,nome:nome,det:det||'',unit:unit,qtd:qtd,obs:obs||'',passado:false,passadoEm:null,criadoEm:Date.now(),meta:meta||null};c.itens.push(novo);ui.novoItem=novo.id}
  reabreComNovos(m);
  save();renderDetail();
  if(ui.sheet&&ui.sheet.type==='add') renderSheet();
  toast('Adicionado: '+nome+(qtd>1?' ×'+qtd:''),'ok');
  return true;
}
function concluiMesa(m,p,troco){
  var tot=mesaTotal(m), f=fechaMesa(m);
  ui.mesa=null;ui.rec=null;ui.obsOpen=null;ui.tab='mesas';
  save();
  openSheet({type:'fim',t:Date.now(),f:f,total:tot,pagoId:p?p.id:null,valor:p?p.valor+p.taxa:0,metodo:p?p.metodo:'',troco:troco});
  renderDetail();renderMain();
}
/* digitação na Conta: atualiza só o entorno, sem derrubar o campo em foco */
function recDigita(campo,val){
  var r=recAtual(), c=curCmd(); if(!r||!c) return;
  r[campo]=val;
  if(campo==='valor'){
    r.n=0;r.k=0;r.nOpen=false;r.sel=null;r.aviso='';
    ['#recParte','.ct-passo','.ct-itens','.ct-aviso'].forEach(function(q){var el=$(q);if(el) el.remove()});
    document.querySelectorAll('.ct-atalhos .ct-chip').forEach(function(el){el.classList.remove('on');el.setAttribute('aria-pressed','false')});
    var e=recEstado(c,r), x=$('#recExtra'), er=$('#recErr'), q=$('#recQuem');
    if(x) x.innerHTML=recExtraHTML(c,r);
    if(er) er.textContent=e.erro;
    if(q) q.hidden=!(e.valor>0&&e.valor<restante(c));
  }
  var bar=$('#dBar'); if(bar) bar.innerHTML=barHTML();
}
/* ao entrar na Conta, uma comanda já quitada cede a vez à próxima pendente */
function contaEntra(){
  var m=curMesa(), c=curCmd(); if(!m||!c) return;
  ui.rec=null;
  if(c.itens.length&&restante(c)<=0){var px=proximaPendente(m);if(px){ui.cid=px.id;ui.cmdOpen=px.id}}
}
/* depois de receber, nenhum "Desfazer" anterior pode reverter itens ou mesa por cima do pagamento */
function limpaDesfazer(){
  hist.length=0;clearTimeout(tt);toastSeq++;
  var el=$('#toast');if(el){el.className='';el.textContent=''}
}
function aplicaEntrega(c,v){
  if(!defineEntrega(c,v)){toast('A conta ficaria abaixo do já pago. Remova o pagamento antes.','erro');return}
  var r=recAtual();recSaldoMudou(r,true);r.entOutro=false;save();renderDetail();renderMain();
}
function contaClick(a,d,sh){
  if(!/^(rec-|ent-|fim-)|^(open-ajuste|adj-motivo)$/.test(a)) return false;
  if(a.indexOf('fim-')===0&&sh&&Date.now()-sh.t<600) return true; /* toque duplo em Receber não atravessa a confirmação */
  if(a==='fim-ok'){closeSheet();renderMain();return true}
  if(a==='fim-desfazer'){
    if(!sh||sh.type!=='fim') return true;
    var ok=reabreMesa(sh.f,sh.pagoId);
    closeSheet();
    if(!ok){toast('Não foi possível desfazer: a mesa já mudou.','erro');renderMain();return true}
    var alvo=sh.f.copia.comandas.filter(function(x){return x.pagamentos.some(function(p){return p.id===sh.pagoId})})[0]||sh.f.copia.comandas[0];
    save();ui.mesa=sh.f.n;ui.cid=alvo.id;ui.dtab='res';ui.rec=null;ui.selItem=null;ui.cmdOpen=undefined;renderDetail();renderMain();return true;
  }
  if(a==='adj-motivo'){adjState().rot='Aniversário';adjDraw();return true}
  var m=curMesa(), c=curCmd(); if(!m||!c) return true;
  if(a==='open-ajuste'){openSheet({type:'ajuste'});return true}
  if(a==='rec-cmd'){ui.cid=d.id;ui.cmdOpen=d.id;renderDetail();return true}
  var r=recAtual();
  if(a==='ent-set'){if(d.v==='outro'){r.entOutro=true;r.ent='';renderDetail()}else aplicaEntrega(c,+d.v);return true}
  if(a==='ent-ok'){var ev=parseMoney(r.ent);if(ev<=0&&String(r.ent).trim()!=='0'){toast('Informe o valor da entrega','erro');return true}aplicaEntrega(c,ev);return true}
  if(a==='rec-go'){
    if(restante(c)<=0){if(finishState(m).ok) concluiMesa(m,null,'');return true}
    var troco=r.metodo==='dinheiro'?trocoTexto(c,r):'';
    if(troco.indexOf('Troco')!==0) troco='';
    var p=recebe(c,r); if(!p) return true;
    limpaDesfazer();save();
    if(finishState(m).ok){concluiMesa(m,p,troco);return true}
    var aviso='Recebido '+fmt(p.valor+p.taxa)+' · '+METODOS[p.metodo]+(troco?' · '+troco:'');
    if(restante(c)<=0){var px=proximaPendente(m);if(px){ui.cid=px.id;ui.cmdOpen=px.id}}
    recAtual().aviso=aviso;renderDetail();renderMain();
    var pn=document.querySelector('.swipe-pane[data-pane="res"]');if(pn) pn.scrollTop=0;
    return true;
  }
  var microTaxa=null;
  if(a==='rec-ver') r.itens=!r.itens;
  else if(a==='rec-m'){r.metodo=d.m;r.entregue=null;r.outro=''}
  else if(a==='rec-taxa'){microTaxa=!!r.taxa;r.taxa=!r.taxa}
  else if(a==='rec-nota'){r.entregue=d.v;r.outro=''}
  else if(a==='rec-n'){recDivide(r,r.n+(+d.d));r.nOpen=true}
  else if(a==='rec-n-edit'){r.nEdit=true;renderDetail();var rn=$('#recN');if(rn){rn.focus();rn.select()}return true}
  else if(a==='rec-item'){
    var it=c.itens.filter(function(i){return i.id===d.id})[0]; if(!it||!r.sel) return true;
    var q=(r.sel[it.id]||0)+1; r.sel[it.id]=q>it.qtd?0:q;
    r.valor=inputMoney(itensSoma(c,r.sel));r.entregue=null;
  }
  else if(a==='rec-atalho'){
    var v=d.v, abrir=v==='itens'&&!r.sel;
    recSaldoMudou(r);r.nOpen=false;
    if(v==='2'||v==='3') recDivide(r,+v);
    else if(v==='n'){recDivide(r,4);r.nOpen=true}
    else if(abrir){r.sel={};r.valor=''}
  }
  r.aviso='';
  renderDetail();
  if(microTaxa!==null) animaMicro(document.querySelector('[data-act="rec-taxa"]'),microTaxa);
  return true;
}

on(document,'click',function(e){
  if(ui.suppressClick){e.preventDefault();e.stopPropagation();return}
  var t=e.target.closest('[data-act]'); if(!t) return;
  var a=t.dataset.act, d=t.dataset, m=curMesa(), c=curCmd(), sh=ui.sheet, it;
  animaSelecao(t); /* M-15: captura a seleção antes de qualquer render */
  if(sh&&a.indexOf('sf-')===0){
    if(a==='sf-open') sh.fOpen=true; else if(a==='sf-close') sh.fOpen=false; else if(a==='sf-pick'){sh.sort=d.v;sh.fOpen=false} else return;
    renderSheet();
    if(a==='sf-open') animaFolha(document.querySelector('.flt-overlay')); /* abrir anima; fechar/escolher instantâneo */
    return;
  }
  if(contaClick(a,d,sh)) return;
  if(favClick(a,d,sh)) return;
  if(cfClick(a,d,sh)) return;
  switch(a){
    case 'tab': var trocouAba=ui.tab!==d.v;ui.tab=d.v;renderMain();window.scrollTo(0,0);if(trocouAba)animaTela($('#view'));break;
    case 'open-ordem': openSheet({type:'ordem'});break;
    case 'ordem-set': S.cfg.ordem=(d.v==='recentes'||d.v==='atrasos')?d.v:'antigas';save();closeSheet();renderMain();break;
    case 'mesa-servida': var ms=mesaOf(+d.n); if(ms&&atrasada(ms)){ms.servida=Date.now();ms.status='servida';save();renderMain();if(ui.mesa!==null)renderDetail()}break;
    case 'lembrete-toggle': var estavaLembrete=S.cfg.lembrete.ligado!==false;S.cfg.lembrete.ligado=!S.cfg.lembrete.ligado;save();renderMain();animaMicro(document.querySelector('[data-act="lembrete-toggle"] .switch'),estavaLembrete);break;
    case 'atraso-toggle': var estavaAtraso=S.cfg.atraso.ligado!==false;S.cfg.atraso.ligado=!S.cfg.atraso.ligado;save();renderMain();animaMicro(document.querySelector('[data-act="atraso-toggle"] .switch'),estavaAtraso);break;
    case 'notif-toggle':
      if(S.cfg.notif){S.cfg.notif=false;save();renderMain();break}
      if(!('Notification' in window)){toast('Este navegador não tem notificações.','erro');break}
      Notification.requestPermission().then(function(p){
        if(p==='granted'){S.cfg.notif=true;notifSeed();save();renderMain();toast('Notificações ligadas','ok')}
        else toast('Permissão negada. Libere nas configurações do Android.','erro');
      }).catch(function(){toast('Não consegui pedir a permissão.','erro')});
      break;
    case 'open-novo': openSheet({type:'novo',tipo:'local'});break;
    case 'novo-tipo': if(sh&&sh.type==='novo'){sh.tipo=d.t;renderSheet()}break;
    case 'novo-mesa':
      if(sh&&sh.type==='novo'){var mm=mesaOf(+d.n);if(!mm||mm.status!=='livre'){toast('Essa mesa já foi aberta.','erro');renderSheet();break}var tp=sh.tipo;closeSheet();openMesa(+d.n);if(tp!=='local')cfClick('tipo',{t:tp},null)}break;
    case 'open-mesa': openMesa(+d.n);break;
    case 'back': backToMesas();break;
    case 'dtab':
      ui.dtab=d.v==='res'?'res':'prod';
      ui.rec=null;
      if(ui.dtab==='res') contaEntra();
      var rp=document.querySelector('.swipe-pane[data-pane="res"]'); if(rp) rp.innerHTML=bodyResumo();
      var pp=document.querySelector('.swipe-pane[data-pane="prod"]'); if(pp) pp.innerHTML=bodyProd();
      renderHead();
      syncTabs();
      var pane=document.querySelector('.swipe-pane[data-pane="'+(ui.dtab==='res'?'res':'prod')+'"]');
      if(pane) pane.scrollTop=0;
      break;
    case 'passar': doPassar(m);break;
    case 'passar-mesa': doPassar(mesaOf(+d.n));break;
    case 'pedir-conta':
      if(mesaQtd(m)>0){
        pedirConta(m);ui.dtab='res';contaEntra();ui.selItem=null;save();renderDetail();renderMain();
        /* M-01: Conta pelo rodapé também desliza (render posiciona
           instantâneo; volta o trilho e desliza até o Resumo) */
        var trConta=$('#swipeTrack');
        if(trConta&&!semMov()){trConta.classList.add('noanim');trConta.style.transform='translateX(0%)';void trConta.offsetWidth;trConta.classList.remove('noanim');placeTrack(false)}
      }
      break;
    case 'sel-item': ui.selItem=ui.selItem===d.id?null:d.id;ui.obsOpen=null;renderDetail();break;
    case 'cmd-toggle':
      if(cmdAberta(m)===d.id){ui.cmdOpen=null}else{ui.cmdOpen=d.id;ui.cid=d.id}
      ui.selItem=null;ui.obsOpen=null;renderDetail();break;
    case 'cmd-nova':
      closeSheet();openSheet({type:'cmdnome',mode:'nova',atual:c?c.nome:'',nome:''});
      setTimeout(function(){var x=$('#cmdNovo');if(x)x.focus()},60);break;
    case 'menu-cmd':
      if(sh&&sh.type==='mesamenu'){sh.cid=d.id;renderSheet();var mc=$('#sheet .mm-chip.on');if(mc)mc.focus()}
      break;
    case 'cmd-nome':
      var alvo=(m&&sh&&sh.type==='mesamenu'&&m.comandas.length>1)?menuCmd(m,sh):c;
      if(alvo) ui.cid=alvo.id;
      closeSheet();openSheet({type:'cmdnome',mode:'ren',cid:alvo?alvo.id:null,atual:alvo?alvo.nome:''});
      setTimeout(function(){var x=$('#cmdAtual');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},60);break;
    case 'cmd-ok':
      if(!sh||sh.type!=='cmdnome') break;
      if(sh.cid) c=m.comandas.filter(function(x){return x.id===sh.cid})[0];
      if(!c) break;
      c.nome=String(sh.atual||'').trim().slice(0,40);
      if(sh.mode==='nova'){
        var ncn=newCmd();ncn.nome=String(sh.nome||'').trim().slice(0,40);
        m.comandas.push(ncn);activate(m);ui.cid=ncn.id;ui.cmdOpen=ncn.id;ui.dtab='prod';
      }
      ui.selItem=null;save();closeSheet();renderDetail();renderMain();break;
    case 'tipo-open': openSheet({type:'tipo'});break;
    case 'estado-open': if(m&&mesaQtd(m)>0) openSheet({type:'estado'});break;
    case 'estado-set':
      if(m&&aplicarEstado(m,d.v,Date.now())){
        if(d.v==='conta'){ui.dtab='res';ui.selItem=null;contaEntra()}
        save();closeSheet();renderDetail();renderMain();
      }
      break;
    case 'tipo-set': cfClick('tipo',{t:d.t},null);closeSheet();break;
    case 'del-passado-open':
      var dc=(m&&sh&&sh.type==='mesamenu'&&m.comandas.length>1)?menuCmd(m,sh).id:null;
      closeSheet();openSheet({type:'delpassado',cid:dc});break;
    case 'del-passado':
      confirmSheet('Excluir item passado?','Este item já foi passado ao caixa. Excluir aqui não avisa o caixa.','Excluir',true,function(){
        m.comandas.forEach(function(cc){
          if(cc.itens.some(function(i){return i.id===d.id})){
            if(temPagto(cc)){toast(MSG_TRAVA,'erro');return}
            cc.itens=cc.itens.filter(function(i){return i.id!==d.id});
          }
        });
        ui.selItem=null;save();closeSheet();renderDetail();renderMain();
      });break;
    case 'inc': it=itemById(d.id);if(it&&!it.passado&&itemEsgotado(it)){toast(itemEsgotado(it)+' esgotado','erro');break}if(it&&!it.passado){var pq=it.qtd;it.qtd=Math.min(999,it.qtd+1);reabreComNovos(m);remember('quantidade', function(){restoreItem(m.n,c.id,it.id,'qtd',pq)});save();renderDetail()}break;
    case 'dec': if(temPagto(c)){toast(MSG_TRAVA,'erro');break}
      it=itemById(d.id);if(it&&!it.passado&&it.qtd>1){var pq2=it.qtd;it.qtd=Math.max(1,it.qtd-1);remember('quantidade', function(){restoreItem(m.n,c.id,it.id,'qtd',pq2)});save();renderDetail()}break;
    case 'rm-item':
      if(temPagto(c)){toast(MSG_TRAVA,'erro');break}
      it=itemById(d.id);
      if(it){
        var idx=c.itens.indexOf(it);
        var snap=JSON.parse(JSON.stringify(it));
        var cidR=c.id, midR=m.n, nomeR=it.nome;
        var elRemovido=document.querySelector('.it2[data-id="'+d.id+'"]');
        var rectRemovido=elRemovido?elRemovido.getBoundingClientRect():null;
        c.itens=c.itens.filter(function(i){return i.id!==d.id});
        remember('remover '+nomeR, function(){
          var mm=mesaOf(midR); if(!mm) return;
          var cc=mm.comandas.filter(function(x){return x.id===cidR})[0]; if(!cc) return;
          cc.itens.splice(Math.min(idx,cc.itens.length),0,snap);
          if(!snap.passado) reabreComNovos(mm);
          save(); if(ui.mesa===midR) renderDetail(); else renderMain();
        });
        save();renderDetail();saiItem(elRemovido,rectRemovido);toastUndo('Removido: '+nomeR);
      }
      break;
    case 'obs': ui.obsOpen=ui.obsOpen===d.id?null:d.id;renderDetail();setTimeout(function(){var x=$('#obsTxt');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},30);break;
    case 'obs-ok':
      it=itemById(d.id);var ta=$('#obsTxt');
      if(it&&ta){
        var prevObs=it.obs||'';
        var nextObs=ta.value.trim();
        it.obs=nextObs;
        if(it.obs) it.k=it.k+'|'+it.id;
        if(prevObs!==nextObs) remember('observação', function(){restoreItem(m.n,c.id,it.id,'obs',prevObs)});
      }
      ui.obsOpen=null;save();renderDetail();break;
    case 'free-mesa':
      if(mesaTemPagto(m)){closeSheet();toast('Mesa com pagamento: remova os pagamentos para liberar.','erro');break}
      confirmSheet('Liberar mesa '+m.n+'?','Os itens e pagamentos lançados nesta mesa serão descartados.','Liberar mesa',true,function(){m.status='livre';m.aberta=null;m.prep=null;m.passadoEm=null;m.passada=null;m.servida=null;m.comandas=[];ui.mesa=null;save();closeSheet();renderDetail();renderMain()});break;
    case 'rm-cmd':
      if(temPagto(c)){toast('Comanda com pagamento: remova o pagamento para excluir.','erro');break}
      confirmSheet('Excluir comanda?','A comanda “'+cmdLabel(m,c)+'” e seus itens serão apagados.','Excluir',true,function(){m.comandas=m.comandas.filter(function(x){return x.id!==c.id});ui.cid=m.comandas[0].id;save();closeSheet();renderDetail()});break;
    /* cardápio */
    case 'open-add': ui.q='';ui.addQ='';ui.addOpen=null;ui.obsItem=null;openSheet({type:'add'});break;
    case 'bq-limpar': ui.addQ='';renderSheet();var il=$('#addQ');if(il)il.focus();break;
    case 'bq-open': var bp=achaProduto(d.p);if(bp&&esgBloqueio(bp.it,bp.cat)){toast(esgBloqueio(bp.it,bp.cat)+' esgotado','erro');break}ui.addOpen=ui.addOpen===d.p?null:d.p;atualiza();break;
    case 'bq-sabor': var bs2=FLAT[+d.i]?achaProduto(FLAT[+d.i].id):null;if(bs2&&esgBloqueio(bs2.it,bs2.cat)){toast(esgBloqueio(bs2.it,bs2.cat)+' esgotado','erro');break}if(FLAT[+d.i]) openSheet({type:'refri',i:+d.i,outro:'',from:null,volta:sh?'':'mesa'});break;
    case 'agora':
      var ap=achaProduto(d.p); if(!ap) break;
      var av2=d.vi!==undefined?ap.it.vars[+d.vi]:null;
      var bloqAgora=esgBloqueio(ap.it,ap.cat,av2?av2.rot:null);
      if(bloqAgora){toast(bloqAgora+' esgotado','erro');break}
      addComDesfazer(ap.it.nome+(av2?' · '+av2.rot:''),function(){
        if(av2) addItem(ap.it.nome,av2.rot,av2.preco,1,'',{grupo:ap.cat.nome,variacao:av2.rot,pid:ap.it.id});
        else addItem(ap.it.nome,detVisivel(ap.it.det),ap.it.preco,1,'',{grupo:ap.cat.nome,pid:ap.it.id});
      });
      break;
    case 'obs-abre': var op=achaProduto(d.p);if(op&&esgBloqueio(op.it,op.cat)&&!obsAberto(d.p)){toast(esgBloqueio(op.it,op.cat)+' esgotado','erro');break}ui.obsItem=obsAberto(d.p)?null:{pid:d.p,obs:''};atualiza();break;
    case 'obs-add':
      var sp2=achaProduto(d.p); if(!sp2||!obsAberto(d.p)) break;
      if(esgBloqueio(sp2.it,sp2.cat)){toast(esgBloqueio(sp2.it,sp2.cat)+' esgotado','erro');break}
      var obsS=(ui.obsItem.obs||'').trim();
      ui.obsItem=null;
      addComDesfazer(sp2.it.nome,function(){addItem(sp2.it.nome,detVisivel(sp2.it.det),sp2.it.preco,1,obsS,{grupo:sp2.cat.nome,pid:sp2.it.id})});
      atualiza();
      break;
    case 'bq-pz': case 'bq-extra':
      if(a==='bq-pz'){
        var sbEsg=SABORES[+d.sid], donoEsg=sbEsg?esgProdutoDe(sbEsg.pid):null;
        if(donoEsg&&esgEstadoProd(donoEsg.it)){toast(donoEsg.it.nome+' esgotado','erro');break}
      }else{
        var prEsg=String(d.k).split('#'), donoEsg2=esgProdutoDe(prEsg[0]);
        var rotEsg=prEsg.length>1&&donoEsg2&&donoEsg2.it.vars&&donoEsg2.it.vars[+prEsg[1]]?donoEsg2.it.vars[+prEsg[1]].rot:null;
        if(donoEsg2&&esgBloqueio(donoEsg2.it,donoEsg2.cat,rotEsg)){toast(esgBloqueio(donoEsg2.it,donoEsg2.cat,rotEsg)+' esgotado','erro');break}
      }
      var rb=rascunho();
      if(!rb.pz) rb.pz={type:'pizza',tam:'',sab:[],borda:'',qtd:1,f:'',obs:'',tipo:'Salgadas'};
      rb.pz.f='';rb.pz.volta=sh&&sh.type==='add'?'':'mesa';
      if(a==='bq-extra'){rb.pz.tipo='Outras';rb.pz.extra=d.k;openSheet(rb.pz);break}
      var bs=+d.sid, cheio=rb.pz.sab.indexOf(bs)<0&&rb.pz.sab.length>=2;
      if(rb.pz.sab.indexOf(bs)<0&&!cheio) rb.pz.sab.push(bs);
      rb.pz.tipo=SABORES[bs].tipo;openSheet(rb.pz);
      if(cheio) toast('Máximo de 2 sabores. Toque em um para trocar.','erro');
      break;
    case 'cat':
      ui.obsItem=null;
      if(d.id==='pizza'){
        var rz=rascunho();
        if(!rz.pz) rz.pz={type:'pizza',tam:'',sab:[],borda:'',qtd:1,f:'',obs:'',tipo:'Salgadas'};
        rz.pz.f='';rz.pz.volta='';openSheet(rz.pz);
      }
      else openSheet({type:'catprod',cat:d.id,q:'',open:null,sort:'pop'});
      break;
    case 'cp-back': ui.obsItem=null;ui.q='';ui.allCats=false;openSheet({type:'add'},true);break; /* volta */
    case 'cp-tap':
      var cc=cpCat(sh),ci=cc&&cpItem(cc,d.p); if(!ci) break;
      if(esgBloqueio(ci,cc)){toast(esgBloqueio(ci,cc)+' esgotado','erro');break}
      if(nSabores(ci)){ui.obsItem=obsAberto(ci.id)?null:{pid:ci.id,obs:''};renderSheet();break}
      if(produtoPedeSabor(ci,cc)){var fe=FLAT.filter(function(x){return x.id===ci.id})[0];if(fe)openSheet({type:'refri',i:fe.i,outro:'',from:cc.id});break}
      if(ci.vars){sh.open=sh.open===ci.id?null:ci.id;renderSheet();break}
      var cs0=cpSel();cs0[ci.id]=Math.min(CP_MAX,(cs0[ci.id]||0)+1);renderSheet();break;
    case 'cp-q':
      if(+d.d>0){
        var prQ=String(d.k).split('#'), donoQ=esgProdutoDe(prQ[0]);
        var rotQ=prQ.length>1&&donoQ&&donoQ.it.vars&&donoQ.it.vars[+prQ[1]]?donoQ.it.vars[+prQ[1]].rot:null;
        if(donoQ&&esgBloqueio(donoQ.it,donoQ.cat,rotQ)){toast(esgBloqueio(donoQ.it,donoQ.cat,rotQ)+' esgotado','erro');break}
      }
      var cs1=cpSel(),nq=(cs1[d.k]||0)+(+d.d);
      if(nq<=0) delete cs1[d.k]; else cs1[d.k]=Math.min(CP_MAX,nq);
      renderSheet();break;
    case 'cp-add':
      var ca=cpCat(sh); if(!ca) break;
      var daqui=pendentes().filter(function(x){return x.cat&&x.cat.id===ca.id}); if(!daqui.length) break;
      var fazer=addPendentes(daqui);
      ui.q='';openSheet({type:'add'},true);fazer(); /* concluiu: volta */
      break;
    case 'add-pend':
      var todos=pendentes(); if(!todos.length) break;
      var fazerT=addPendentes(todos);
      closeSheet();fazerT();
      break;
    case 'rf-tap':
      if(d.s&&esgEstadoSabor(d.s)){toast(d.s+' esgotado','erro');break}
      var selt=rfSel(sh);
      if(d.s) selt[d.s]=Math.min(CP_MAX,(selt[d.s]||0)+1);
      renderSheet();break;
    case 'rf-q':
      if(+d.d>0&&esgEstadoSabor(d.s)){toast(d.s+' esgotado','erro');break}
      var selq=rfSel(sh), nqrf=(selq[d.s]||0)+(+d.d);
      if(nqrf<=0) delete selq[d.s]; else selq[d.s]=Math.min(CP_MAX,nqrf);
      renderSheet();break;
    case 'rf-outro':
      var so=(sh.outro||'').trim().slice(0,40);
      if(!so){toast('Digite o sabor','erro');break}
      /* nome já conhecido (cadastrado ou já pendente, sem acento) soma
         na linha existente em vez de duplicar */
      var conhecido=rfList(sh).filter(function(x){return norm(x)===norm(so)})[0];
      if(esgEstadoSabor(conhecido||so)){toast((conhecido||so)+' esgotado','erro');break}
      var selo=rfSel(sh), chave=conhecido||so;
      selo[chave]=Math.min(CP_MAX,(selo[chave]||0)+1);
      sh.outro='';renderSheet();break;
    case 'rf-add':
      var er=FLAT[sh.i], selA=rfSel(sh), pendRf=rfList(sh).filter(function(x){return selA[x]>0&&!esgEstadoSabor(x)});
      if(!er||!pendRf.length) break;
      var donoRf=esgProdutoDe(er.id);
      if(donoRf&&esgEstadoProd(donoRf.it)){toast(donoRf.it.nome+' esgotado','erro');break}
      var itensRf=pendRf.map(function(x){return {sabor:x,q:selA[x]}});
      var nRf=itensRf.reduce(function(s2,x){return s2+x.q},0);
      ui.q='';saiRefri(sh);
      addComDesfazer(nRf===1?er.nome+' · '+itensRf[0].sabor:er.nome+' · '+nRf+' itens',function(){
        itensRf.forEach(function(x){addItem(er.nome+' · '+x.sabor,'',er.preco,x.q,'',{grupo:'Bebidas',base:er.nome,sabor:x.sabor,pid:er.id})});
      });
      break;
    case 'pz-back': if(sh&&sh.volta==='mesa'){closeSheet();renderDetail();break}
      if(sh&&sh.type==='refri'&&sh.from){openSheet({type:'catprod',cat:sh.from,q:'',open:null,sort:'pop'},true);break} /* volta */
      ui.q='';ui.allCats=false;openSheet({type:'add'},true);break; /* volta */
    case 'pz-size': sh.tam=d.t;renderSheet();break;
    case 'pz-type': sh.tipo=d.tipo;renderSheet();break;
    case 'pz-sab':
      var sid=+d.sid,ix=sh.sab.indexOf(sid);
      if(ix<0){
        var sbPz=SABORES[sid], donoPz=sbPz?esgProdutoDe(sbPz.pid):null;
        if(donoPz&&esgEstadoProd(donoPz.it)){toast(donoPz.it.nome+' esgotado','erro');break}
      }
      if(ix>=0) sh.sab.splice(ix,1); else if(sh.sab.length<2) sh.sab.push(sid); else toast('Máximo de 2 sabores. Toque em um para trocar.','erro');
      renderSheet();break;
    case 'pz-borda': sh.borda=d.b;renderSheet();break;
    case 'pz-qtd': sh.qtd=Math.max(1,Math.min(99,pzQtd(sh)+(+d.d)));renderSheet();break;
    case 'pz-extra':
      if(sh.extra!==d.k){
        var prPz=String(d.k).split('#'), donoPz2=esgProdutoDe(prPz[0]);
        var rotPz=prPz.length>1&&donoPz2&&donoPz2.it.vars&&donoPz2.it.vars[+prPz[1]]?donoPz2.it.vars[+prPz[1]].rot:null;
        if(donoPz2&&esgBloqueio(donoPz2.it,donoPz2.cat,rotPz)){toast(esgBloqueio(donoPz2.it,donoPz2.cat,rotPz)+' esgotado','erro');break}
      }
      sh.extra=sh.extra===d.k?null:d.k;renderSheet();break;
    case 'pz-add':
      if(!pzState(sh)) break;
      if(rascunho().pz===sh) rascunho().pz=null;ui.q='';if(sh.volta==='mesa'){closeSheet();addPizza(sh);break}openSheet({type:'add'},true);addPizza(sh);break; /* concluiu: volta */

    /* pagamento */
    case 'rm-pay': confirmSheet('Remover pagamento?','O valor volta para o restante da comanda.','Remover',true,function(){c.pagamentos=c.pagamentos.filter(function(x){return x.id!==d.id});recSaldoMudou(ui.rec);save();closeSheet();renderDetail();renderMain()});break;

    /* ajustes */
    case 'adj-tipo': adjState().tipo=d.t;adjState().err='';adjDraw();break;
    case 'adj-modo': adjState().modo=d.m;adjState().err='';adjDraw();var am=$('#aValor');if(am){am.focus();am.select()}break;
    case 'adj-step': adjState().valor=adjStepVal(adjState(),+d.d);adjState().err='';adjDraw();break;
    case 'adj-edit': adjState().edit=true;adjDraw();var ae=$('#aValor');if(ae){ae.focus();ae.select()}break;
    case 'adj-pct': adjState().valor=d.p;adjState().edit=false;adjState().err='';adjDraw();break;
    case 'adj-save':
      var aj=adjState(), av=adjValue(aj,c);
      if(av<=0){aj.err='Informe um valor maior que zero.';adjDraw();break}
      if(aj.modo==='pct'&&parseFloat(String(aj.valor).replace(',','.'))>100){aj.err='A porcentagem máxima é 100%.';adjDraw();break}
      c.ajustes.push({id:uid(),tipo:aj.tipo,modo:aj.modo,valor:aj.modo==='pct'?parseFloat(String(aj.valor).replace(',','.')):av,rot:(aj.rot||'').trim()});
      if(pagoExcede(c)){c.ajustes.pop();aj.err='Isso deixa a conta em '+fmt(conta(c))+', abaixo do já pago ('+fmt(abatido(c))+'). Remova o pagamento antes.';adjDraw();break}
      ui.adj={tipo:aj.tipo,modo:aj.modo,valor:'',rot:'',err:'',edit:false};
      recSaldoMudou(ui.rec,true);save();closeSheet();renderDetail();renderMain();toast((aj.tipo==='desc'?'Desconto':'Adicional')+' aplicado','ok');break;
    case 'rm-adj':
      var ajAntes=c.ajustes;
      c.ajustes=c.ajustes.filter(function(x){return x.id!==d.id});
      if(pagoExcede(c)){c.ajustes=ajAntes;toast('Sem este ajuste a conta fica abaixo do já pago. Remova o pagamento antes.','erro');break}
      recSaldoMudou(ui.rec,true);save();adjDraw();renderMain();break;

    /* calculadora */
    case 'open-calc': openSheet({type:'calc',disp:'0',acc:null,op:null,fresh:true});break;
    case 'calc': calcPress(d.k);break;
    case 'calc-use':
      var cv=parseMoney(sh.disp);
      if(cv<=0){toast('Faça uma conta primeiro','erro');break}
      if(restante(c)<=0){toast('A comanda já está paga','erro');break}
      var rc=recAtual();recSaldoMudou(rc);rc.nOpen=false;rc.valor=inputMoney(Math.min(cv,restante(c)));closeSheet();renderDetail();break;

    /* finalizadas */
    case 'fin-toggle': ui.finAnim=ui.finOpen===d.id?null:d.id;ui.finOpen=ui.finOpen===d.id?null:d.id;renderMain();break;
    case 'fin-pdf': var fx=S.fin.filter(function(z){return z.id===d.id})[0];if(fx) salvarPdf(fx);break;
    case 'fin-f': ui.finF=d.v;if(d.v==='periodo'&&!ui.finPer)ui.finPer=finPerPadrao();ui.finLim=FIN_LOTE;renderMain();break;
    case 'fin-per-open': if(!ui.finPer)ui.finPer=finPerPadrao();openSheet({type:'finper',de:ui.finPer.de,ate:ui.finPer.ate,err:''});break;
    case 'fin-per-atalho': if(sh&&sh.type==='finper'){var fa=finAtalho(d.v);sh.de=fa.de;sh.ate=fa.ate;sh.err='';renderSheet()}break;
    case 'fin-per-ok':
      if(sh&&sh.type==='finper'){
        var deEl=$('#finDe'), ateEl=$('#finAte');
        var de=deEl?deEl.value:sh.de, ate=ateEl?ateEl.value:sh.ate;
        var erro=finPerErro(de,ate);
        if(erro){sh.de=de;sh.ate=ate;sh.err=erro;renderSheet();break}
        ui.finPer={de:de,ate:ate};ui.finF='periodo';ui.finLim=FIN_LOTE;
        closeSheet();renderMain(); /* fechar instantâneo */
      }
      break;
    case 'fin-mais': ui.finLim=(ui.finLim||FIN_LOTE)+FIN_LOTE;var flm=$('#finList');if(flm)flm.innerHTML=finCardsHTML();break;
    case 'fin-pdf-cli': salvarCliente();break;
    case 'fin-filter-open': ui.finFiltersOpen=true;renderMain();animaFolha(document.querySelector('.flt-overlay'));break;
    case 'fin-filter-close': case 'fin-filter-outside': ui.finFiltersOpen=false;renderMain();break; /* fechar instantâneo */
    case 'fin-filter-inside': break;
    case 'fin-met': ui.finMet=d.m||'';ui.finFiltersOpen=false;ui.finLim=FIN_LOTE;renderMain();break; /* escolher fecha instantâneo */
    case 'fin-pdf-per': salvarPeriodo(ui.finF||'hoje',ui.finPer);break;
    case 'fin-clear': confirmSheet('Apagar todo o histórico?','Todas as mesas finalizadas, de todos os dias, serão apagadas deste aparelho. Faça um backup antes se quiser guardar.','Apagar tudo',true,function(){S.fin=[];ui.finOpen=null;save();closeSheet();renderMain()});break;

    case 'esg-toast': toast((d.rotulo||'Item')+' esgotado','erro');break;
    case 'esg-cat': abreEsgotados(d.c,sh);break;
    case 'aj-esgotados': abreEsgotados(null,null);break;
    case 'esg-revisar': abreEsgotados(null,null,esgVencidos(Date.now()).map(function(x){return x.chave}));break;
    case 'esg-continuam':
      if(esgAdiar(Date.now())){save();renderMain();toast('Continuam esgotados. Reviso de novo em 3 dias.','ok')}
      break;
    case 'esg-toggle':
      if(!sh||sh.type!=='esgotados') break;
      if(d.tipo==='sabor') esgDepoisToggle(esgAlternarSabor(d.nome,Date.now()));
      else{
        var donoTg=esgProdutoDe(d.p); if(!donoTg) break;
        esgDepoisToggle(d.tipo==='var'?esgAlternarVar(donoTg.it,d.rot,Date.now()):esgAlternarProd(donoTg.it,Date.now()));
      }
      break;
    case 'esg-grupo':
      if(!sh||sh.type!=='esgotados') break;
      sh.esgGrupo=d.g||null;renderSheet();break;
    case 'esg-back': if(sh&&sh.type==='esgotados') esgSai(sh,false);break;
    case 'esg-done': if(sh&&sh.type==='esgotados') esgSai(sh,true);break;
    case 'passar-esg-sim':
      var mmPassar=sh?mesaOf(sh.n):null;
      closeSheet();doPassar(mmPassar,true);break;
    case 'passar-esg-remover':
      var mmRem=sh?mesaOf(sh.n):null; if(!mmRem) break;
      var novosRem=itensEsgotadosNovos(mmRem);
      if(novosRem.some(function(x){return temPagto(x.c)})){toast(MSG_TRAVA,'erro');break}
      var snapRem=JSON.stringify(mmRem), mnRem=mmRem.n;
      novosRem.forEach(function(x){x.c.itens=x.c.itens.filter(function(i){return i!==x.i})});
      remember('remover esgotados',function(){S.mesas[mnRem-1]=JSON.parse(snapRem);save();if(ui.mesa===mnRem) renderDetail();renderMain()});
      ui.selItem=null;save();closeSheet();if(ui.mesa!==null) renderDetail();renderMain();
      toastUndo('Removidos '+novosRem.length+(novosRem.length===1?' item esgotado':' itens esgotados'));
      break;
    case 'aj-prods': abreConfig({view:'cats'});break;
    case 'aj-favs': abreConfig({view:'favs'});break;
    case 'aj-obs': abreConfig({view:'obs'});break;
    case 'aj-virada-open': ajvAbre('virada');break;
    case 'aj-taxa-open': ajvAbre('taxa');break;
    case 'aj-del-open': ajvAbre('delivery');break;
    case 'aj-aviso-open': ajvAbre(d.k);break;
    case 'aj-mesas-open': ajvAbre('mesas');break;
    case 'taxa-toggle': var estavaTaxaCfg=!!S.cfg.taxaOn;S.cfg.taxaOn=!S.cfg.taxaOn;TAXA=taxaVigente(S.cfg);TAXAFIXA=taxaFixaVigente(S.cfg);save();renderMain();animaMicro(document.querySelector('[data-act="taxa-toggle"] .switch'),estavaTaxaCfg);break;
    case 'delivery-toggle': var estavaDelivery=!!S.cfg.deliveryOn;S.cfg.deliveryOn=!S.cfg.deliveryOn;save();renderMain();animaMicro(document.querySelector('[data-act="delivery-toggle"] .switch'),estavaDelivery);break;
    case 'virada-toggle': var estavaVirada=!!S.cfg.viradaOn;S.cfg.viradaOn=!S.cfg.viradaOn;VIRADA=viradaVigente(S.cfg);lastDay=dayStart(Date.now());save();renderMain();animaMicro(document.querySelector('[data-act="virada-toggle"] .switch'),estavaVirada);break;
    case 'ajv-step': if(sh&&sh.type==='aj-valor'&&!sh.edit){sh.v=ajvClamp(sh.campo,sh.fmt,sh.v+(+d.d)*ajvPasso(sh.campo,sh.fmt));sh.err='';renderSheet()}break;
    case 'ajv-edit': if(sh&&sh.type==='aj-valor'){sh.raw=ajvRawDe(sh.campo,sh.fmt,sh.v);sh.edit=true;sh.err='';renderSheet();var ai=$('#ajvRaw');if(ai){ai.focus();ai.select()}}break;
    case 'ajv-fmt': if(sh&&sh.type==='aj-valor'&&d.f!==sh.fmt){
      /* min<->h converte a mesma quantidade; %<->R$ mantém o número digitado e muda o significado */
      if((sh.campo==='lembrete'||sh.campo==='atraso')&&sh.edit){var pv=ajvParse(sh.campo,sh.fmt,sh.raw);if(pv!==null)sh.raw=ajvRawDe(sh.campo,d.f,pv)}
      sh.fmt=d.f;sh.err='';renderSheet();var af=$('#ajvRaw');if(af){af.focus();af.select()}}break;
    case 'ajv-aplicar': if(sh&&sh.type==='aj-valor')ajvAplica(sh);break;
    case 'cfg-sab-add':
      var ns=(sh.novoSab||'').trim();
      if(!ns) break;
      if(S.cfg.sabores.some(function(z){return norm(z)===norm(ns)})){toast('Esse sabor já existe','erro');break}
      S.cfg.sabores.push(ns.slice(0,40));sh.novoSab='';save();renderSheet();break;
    case 'cfg-sab-del':
      var sabDel=S.cfg.sabores[+d.s];
      S.cfg.sabores.splice(+d.s,1);
      if(sabDel){
        Object.keys(S.cfg.esgSabores||{}).forEach(function(k){if(esgNorm(k)===esgNorm(sabDel)) delete S.cfg.esgSabores[k]});
        delete (S.cfg.esgLapides||{})[esgChaveSabor(sabDel)];
        esgPurgar();
      }
      save();renderSheet();break;
    case 'atalho-add':
      if(!sh||sh.type!=='config') break;
      var na=(sh.novoAt||'').trim();
      if(!na){toast('Escreva a observação','erro');break}
      if((S.cfg.atalhos||[]).some(function(z){return norm(z)===norm(na)})){toast('Esse atalho já existe','erro');break}
      S.cfg.atalhos.push(na.slice(0,40)); sh.novoAt=''; save(); renderSheet(); break;
    case 'atalho-del':
      if(!sh||sh.type!=='config') break;
      S.cfg.atalhos.splice(+d.i,1); save(); renderSheet(); break;
    case 'pick-q':
      var kk=d.k;
      var nn=Math.max(1,Math.min(99,qPick(kk)+(+d.d||0)));
      ui.pick[kk]=String(nn);
      document.querySelectorAll('input.qty').forEach(function(el){if(el.getAttribute('data-k')===kk) el.value=String(nn)});
      break;
    case 'obs-chip':
      var ta2=$('#obsTxt'); if(!ta2) break;
      var phrase=(S.cfg.atalhos||[])[+d.i]; if(!phrase) break;
      var parts=ta2.value.split(',').map(function(s){return s.trim()}).filter(Boolean);
      var ixp=-1; parts.forEach(function(p,i){if(p.toLowerCase()===phrase.toLowerCase()) ixp=i});
      if(ixp>=0) parts.splice(ixp,1); else parts.push(phrase);
      ta2.value=parts.join(', ');
      t.classList.toggle('on', ixp<0);
      break;
    case 'undo': undoLast(); if(ui.mesa!==null) renderDetail(); if(ui.sheet&&ui.sheet.type==='add') renderSheet(); break;
    case 'open-backup': openSheet({type:'backup',txt:'',err:''});break;
    case 'cloud-login': cloudLogin();break;
    case 'cloud-sync': cloudSync(false);break;
    case 'cloud-logout': cloudLogout();break;
    case 'close-sheet': closeSheet(); if(ui.mesa!==null) renderDetail(); break;
    case 'sync-cloud': syncChoose('cloud');break;
    case 'sync-local': syncChoose('local');break;
    case 'mesa-menu': openSheet({type:'mesamenu'});break;
    case 'transfer-open': openSheet({type:'transfer',scope:'all'});break;
    case 'transfer-scope': if(sh){sh.scope=d.v;renderSheet()}break;
    case 'transfer-to': {
      var dn=parseInt(d.n,10), dm=mesaOf(dn), scp=(sh&&sh.scope)||'all';
      if(!dm) break;
      if(dm.status==='livre') doTransfer(dn,scp);
      else confirmSheet('Juntar com a Mesa '+dn+'?','Os itens e comandas serão adicionados à Mesa '+dn+', que já está aberta.','Juntar',false,function(){doTransfer(dn,scp)});
      break;}
    case 'confirm-yes': if(sh&&sh.run) sh.run();break;
  }
});

/* M-09: 'Mais vendidos' anima uma vez por abertura — a classe .abre só
   entra no toggle de abertura e sai ao fechar; re-render não re-anima */
on(document,'toggle',function(e){
  var d=e.target;
  if(!d||!d.classList||!d.classList.contains('fin-more')) return;
  if(d.open){d.classList.remove('abre');void d.offsetWidth;d.classList.add('abre')}
  else d.classList.remove('abre');
},true);
on(document,'input',function(e){
  var t=e.target.closest('[data-bind]'); if(!t) return;
  var b=t.dataset.bind, val=t.value, sh=ui.sheet;
  if(b==='cli'){var cc=curCmd(),mc=curMesa();if(cc&&mc){cc.nome=String(val).slice(0,40);if(cc.nome.trim()) activate(mc);save()}}
  else if(b.indexOf('fp.')===0&&sh&&sh.type==='fav'){
    if(b==='fp.outro'){sh.outro=val;sh.sabor=''} else sh.obs=val;
    var cxf=t.closest('.panel');
    if(b==='fp.outro') cxf.querySelectorAll('[data-k="sabor"]').forEach(function(ch){ch.setAttribute('aria-pressed',false);ch.classList.remove('on');var ck=ch.querySelector('.sab-check');if(ck)ck.remove()});
    var ff=$('#favFoot');if(ff)ff.innerHTML=favFootHTML(sh);
    favMarcas(sh);
  }
  else if(b.indexOf('fd.')===0&&sh&&sh.fd){if(b==='fd.apelido') sh.fd.apelido=val}
  else if(b.indexOf('dr.')===0&&sh&&sh.dr){
    var pth=b.slice(3).split('.'), ob=sh.dr;
    for(var pi=0;pi<pth.length-1;pi++) ob=ob[pth[pi]];
    ob[pth[pth.length-1]]=val; sh.err='';
  }
  else if(b.indexOf('adj.')===0){var ja=adjState();ja[b.slice(4)]=val;if(b==='adj.valor'){ja.err='';var ap=$('#adjPrev');if(ap)ap.innerHTML=adjPrevText(ja,curCmd())}}
  else if(b==='obs-item'&&ui.obsItem){ui.obsItem.obs=val}
  else if(b.indexOf('rec.')===0){recDigita(b.slice(4),val)}
  else if(b==='addq'){ui.addQ=val;var abd=$('#addBody');if(abd)abd.innerHTML=addBodyHTML();var sbd=$('#sheet .s-body');if(sbd)sbd.scrollTop=0}
  else if(b==='finq'){ui.finQ=val;ui.finLim=FIN_LOTE;var fl=$('#finList');if(fl) fl.innerHTML=finCardsHTML()}
  else if(b==='ajq'){ui.ajQ=val;var ab=$('#ajBody');if(ab)ab.innerHTML=ajustesRowsHTML()}
  else if(b==='pick'){ui.pick[t.dataset.k]=val}
  else if(b.indexOf('sh.')===0&&sh){
    sh[b.slice(3)]=val;
    if(sh.type==='catprod'&&b==='sh.q'){var cpl=$('#cpList');if(cpl)cpl.innerHTML=cpListHTML(sh)}
    else if(sh.type==='pizza'&&b==='sh.f'){var pl=$('#pzList');if(pl)pl.innerHTML=pzListHTML(sh)}
    else if(sh.type==='pizza'&&b==='sh.qtd'){var pf=$('#pzFoot');if(pf)pf.innerHTML=pzFoot(sh)}
    else if(sh.type==='config'&&b==='sh.fq2'){var fp2=$('#favPick');if(fp2)fp2.innerHTML=favPickListHTML(sh);var fs2=$('#favSabs');if(fs2)fs2.innerHTML=favSabListHTML(sh)}
    else if(sh.type==='config'&&b==='sh.fq'){var cl=$('#catList');if(cl)cl.innerHTML=catListHTML(sh)}
    else if(sh.type==='config'&&b==='sh.pq'){var pl2=$('#prodList');if(pl2)pl2.innerHTML=prodListHTML(sh)}
    else if(sh.type==='esgotados'&&b==='sh.q'){var el2=$('#esgList');if(el2)el2.innerHTML=esgListHTML(sh)}
  }
});
on(document,'change',function(e){
  var t=e.target.closest('[data-chg]'); if(!t) return;
  var k=t.dataset.chg, c=curCmd(), m=curMesa(), it;
  if(k==='qty'){it=itemById(t.dataset.id);if(it){if(it.passado){renderDetail();return}if(c&&temPagto(c)){toast(MSG_TRAVA,'erro');renderDetail();return}var n=parseInt(t.value,10);var prevQ=it.qtd;var novaQ=n>=1?Math.min(n,999):1;if(novaQ>prevQ&&itemEsgotado(it)){toast(itemEsgotado(it)+' esgotado','erro');renderDetail();return}it.qtd=novaQ;if(it.qtd>prevQ) reabreComNovos(m);if(prevQ!==it.qtd&&m&&c) remember('quantidade', function(){restoreItem(m.n,c.id,it.id,'qtd',prevQ)});save();renderDetail()}}
  else if(k==='rec-n'){var rr=recAtual();if(rr){recDivide(rr,parseInt(t.value,10));rr.nOpen=true;renderDetail()}}
  else if(k==='fav-qty'){if(ui.sheet&&ui.sheet.type==='fav'){var fq=parseInt(t.value,10);ui.sheet.qtd=fq>=1?Math.min(fq,99):1;renderSheet()}}
  else if(k==='cf-cat'&&ui.sheet&&ui.sheet.dr){ui.sheet.dr.cat=t.value;if(ui.sheet.dr.kind==='pz'&&t.value!=='pizza')ui.sheet.dr.kind='simple';renderSheet()}
});
on(document,'focusin',function(e){var t=e.target;if(t.id==='recValor'||(t.classList&&t.classList.contains('qty'))) setTimeout(function(){try{t.select()}catch(x){}},0)});
on(document,'focusout',function(e){
  if(e.target&&e.target.id==='cmdInline') setTimeout(function(){if(ui.mesa!==null&&!(document.activeElement&&document.activeElement.id==='cmdInline')){renderDetail();renderMain()}},0);
});
on(document,'keydown',function(e){
  if(e.key==='Enter'&&e.target&&e.target.id==='cmdInline'){e.preventDefault();e.target.blur();return}
  /* v43: valores de linha (span com data-act + tabindex) abrem a folha pelo teclado */
  if((e.key==='Enter'||e.key===' ')&&e.target&&e.target.matches&&e.target.matches('[data-act][tabindex]')){e.preventDefault();e.target.click();return}
  if(e.key==='Escape'){if(ui.sheet){if(ui.sheet.type!=='fim') closeSheet()} else if(ui.mesa!==null) backToMesas()}
});

/* ---------- relógio e atrasos ---------- */
var lateSig='', lastDay=dayStart(Date.now()), esgSig='';
function sigEsg(){return esgVencidos(Date.now()).map(function(x){return x.chave}).join(',')}
function sigLate(){return S.mesas.map(function(m){var l=lembrete(m);return (atrasada(m)?'A':'')+(l?'L'+l.n:'')?m.n+':'+(atrasada(m)?'A':'')+(l?'L'+l.n:''):''}).filter(Boolean).join(',')}
function tick(){
  document.querySelectorAll('[data-since]').forEach(function(el){el.textContent=(el.dataset.fmt==='curta'?durCurta:dur)(+el.dataset.since)});
  var dn=dayStart(Date.now());
  if(dn!==lastDay){
    lastDay=dn;
    var af0=document.activeElement, digitando0=af0&&(af0.tagName==='INPUT'||af0.tagName==='TEXTAREA');
    if(!digitando0&&!ui.sheet) renderMain();
  }
  var se=sigEsg();
  if(se!==esgSig){
    esgSig=se;
    var afE=document.activeElement, digitandoE=afE&&(afE.tagName==='INPUT'||afE.tagName==='TEXTAREA');
    if(!digitandoE&&!ui.sheet&&ui.mesa===null) renderMain();
  }
  notifChecar();
  var s=sigLate();
  if(s!==lateSig){
    lateSig=s;
    var ae=document.activeElement;
    var typing=ae&&(ae.tagName==='INPUT'||ae.tagName==='TEXTAREA');
    if(!typing){renderMain();if(ui.mesa!==null) renderHead()}
  }
}
lateSig=sigLate();esgSig=sigEsg();seedAvisos();notifSeed();
var hashMesa=/^#mesa-(\d+)$/.exec(location.hash||'');
if(hashMesa){try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}openMesa(+hashMesa[1])}
renderMain();renderDetail();tick();
pruneLocalBackups(3);
cloudInit();
on(window,'online',cloudRetomar);
var timer=setInterval(tick,20000);
on(document,'visibilitychange',function(){if(!document.hidden&&alive){tick();cloudInit()}});
return function stop(){
  alive=false;
  clearInterval(timer);
  clearTimeout(tt);
  clearTimeout(cloudTimer);
  if(unsubAuth){try{unsubAuth()}catch(e){}}
  listeners.forEach(function(x){x[0].removeEventListener(x[1],x[2],x[3]);});
};
}


mountGarcom(document.body);

/* ===== Bloco JavaScript auxiliar originalmente no HTML ===== */

try{
  if(navigator.storage&&navigator.storage.persist) navigator.storage.persist();
  if('serviceWorker' in navigator){
    var updating=false;
    var showUpdate=function(reg){
      if(document.getElementById('update-bar'))return;
      var bar=document.createElement('div');bar.id='update-bar';bar.setAttribute('role','status');
      bar.innerHTML='<span>Nova versão disponível</span><button type="button">Atualizar</button>';
      bar.querySelector('button').addEventListener('click',function(){
        updating=true;
        var w=reg.waiting;
        if(w)w.postMessage({type:'SKIP_WAITING'});else location.reload();
      });
      document.body.appendChild(bar);
    };
    navigator.serviceWorker.addEventListener('controllerchange',function(){if(updating)location.reload()});
    window.addEventListener('load',function(){
      navigator.serviceWorker.register('sw.js').then(function(reg){
        if(reg.waiting&&navigator.serviceWorker.controller)showUpdate(reg);
        reg.addEventListener('updatefound',function(){
          var nw=reg.installing;if(!nw)return;
          nw.addEventListener('statechange',function(){
            if(nw.state==='installed'&&navigator.serviceWorker.controller)showUpdate(reg);
          });
        });
        document.addEventListener('visibilitychange',function(){if(!document.hidden)reg.update().catch(function(){})});
      }).catch(function(){});
    });
  }
}catch(e){}
