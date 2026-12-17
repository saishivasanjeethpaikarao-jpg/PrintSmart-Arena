(function(){
"use strict";
var reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/* Shifty queue progress tween + Konva interactive demo (Ink & Amber) */
var statusEl=document.getElementById("demoStatus"),bar=document.getElementById("queueBar");
function setStatus(t){if(statusEl)statusEl.textContent=t;}
function runQueue(){
 if(!bar)return;
 if(reduced||!window.shifty){bar.style.width="100%";setStatus("Print ready — Approve dabate hi print shuru.");return;}
 var tween=new window.shifty.Tweenable();
 tween.tween({from:{p:0},to:{p:100},duration:1800,easing:"easeInOutQuad",step:function(s){bar.style.width=s.p+"%";setStatus(s.p<45?"File queue mein hai… pages count ho rahe hain.":s.p<90?"Payment confirm — Approve = Print dabao.":"Print ready — Approve dabate hi print shuru.");}});
}
try{
 var holder=document.getElementById("konvaDemo");
 if(holder&&window.Konva){
  var W=holder.clientWidth||640,H=holder.clientHeight||320;
  var stage=new Konva.Stage({container:"konvaDemo",width:W,height:H});
  var layer=new Konva.Layer();stage.add(layer);
  var INK="#171310",PAPER="#FFF8EE",AMBER="#FF8A00",AMBER2="#F97316",DEEP="#B84A00",GREEN="#128C4B";
  /* Narrow holder (<460px, phones): stations stack vertically full-width so words never
     squeeze/break (Shiv phone screenshots 17 Dec). Desktop: 3 across. */
  var vertical=W<460;
  var pad=vertical?14:16,gap=vertical?44:54,bw,bh,top,pos;
  if(vertical){
   bw=W-pad*2;bh=150;top=58;
   pos=[0,1,2].map(function(i){return{x:pad,y:top+i*(bh+gap)};});
  }else{
   bw=Math.min(190,(W-pad*2-gap*2)/3);bh=Math.min(196,H-84);
   top=Math.max(38,(H-bh)/2-14);
   pos=[pad,W/2-bw/2,W-pad-bw].map(function(x){return{x:x,y:top};});
  }
  function station(i,fill,stroke,label,sub,labelFill,subFill){
   var g=new Konva.Group({x:pos[i].x,y:pos[i].y});
   g.add(new Konva.Rect({width:bw,height:bh,cornerRadius:18,fill:fill,stroke:stroke,strokeWidth:1.5,
     shadowColor:"#000000",shadowBlur:18,shadowOpacity:.28,shadowOffsetY:8}));
   g.add(new Konva.Text({text:label,x:6,y:14,width:bw-12,align:"center",
     fontSize:17,fontStyle:"bold",fontFamily:"Space Grotesk, sans-serif",fill:labelFill,wrap:"none"}));
   g.add(new Konva.Text({text:sub,x:6,y:40,width:bw-12,align:"center",
     fontSize:12.5,lineHeight:1.3,fill:subFill,wrap:"word"}));
   layer.add(g);return g;
  }
  var a=station(0,"#FFFDF8","#E8DFD0","Customer","QR scan · file bhejo",INK,"rgba(23,19,16,.62)");
  var b=station(1,INK,AMBER,"Shop Queue","Token · pages · rate",PAPER,"rgba(246,241,231,.7)");
  var c=station(2,"#241B12","rgba(255,165,61,.5)","Printer","Approve = Print",PAPER,"rgba(246,241,231,.7)");
  /* Customer QR mini */
  var qrSize=vertical?68:Math.min(64,bw-56);
  var qr=new Konva.Group(vertical?{x:bw-qrSize-18,y:58}:{x:bw/2-qrSize/2,y:bh-qrSize-18});
  qr.add(new Konva.Rect({width:qrSize,height:qrSize,cornerRadius:8,fill:"#ffffff",stroke:"#E8DFD0"}));
  [[7,7],[qrSize-21,7],[7,qrSize-21]].forEach(function(p){
   qr.add(new Konva.Rect({x:p[0],y:p[1],width:14,height:14,cornerRadius:3,fill:INK}));
   qr.add(new Konva.Rect({x:p[0]+4,y:p[1]+4,width:6,height:6,fill:"#ffffff"}));
  });
  [[30,12],[14,32],[34,34],[46,46],[28,48]].forEach(function(p){
   if(p[0]<qrSize-8&&p[1]<qrSize-8)qr.add(new Konva.Rect({x:p[0],y:p[1],width:6,height:6,fill:INK}));
  });
  a.add(qr);
  /* Queue token rows */
  var rowH=vertical?30:34;
  function queueRow(y,txt,state,active){
   var g=new Konva.Group({x:12,y:y,opacity:active?0:.55});
   g.add(new Konva.Rect({width:bw-24,height:rowH,cornerRadius:9,
     fill:active?"rgba(255,138,0,.22)":"rgba(255,246,230,.08)"}));
   if(vertical){
    g.add(new Konva.Text({text:txt,x:12,y:8,width:bw-130,fontSize:12.5,fontStyle:"bold",fill:PAPER,wrap:"none",ellipsis:true}));
    g.add(new Konva.Text({text:state,x:bw-106,y:8,width:82,align:"right",fontSize:12,fontStyle:"bold",
      fill:active?"#FFA53D":"rgba(246,241,231,.6)",wrap:"none"}));
   }else{
    g.add(new Konva.Text({text:txt,x:10,y:6,width:bw-44,fontSize:11,fontStyle:"bold",fill:PAPER,wrap:"none",ellipsis:true}));
    g.add(new Konva.Text({text:state,x:10,y:20,fontSize:10,fontStyle:"bold",
      fill:active?"#FFA53D":"rgba(246,241,231,.6)"}));
   }
   b.add(g);return g;
  }
  var rowY=vertical?72:bh-92;
  var tokenRow=queueRow(rowY,"#014 · Notes.pdf","Ready",true);
  queueRow(rowY+rowH+8,"#015 · Aadhaar","In queue",false);
  /* Approve pill + printer paper */
  var pillW=vertical?170:Math.min(bw-28,150);
  var approve=new Konva.Group(vertical?{x:16,y:86}:{x:bw/2-pillW/2,y:74});
  var approveBg=new Konva.Rect({width:pillW,height:42,cornerRadius:13,fill:AMBER,
    shadowColor:AMBER,shadowBlur:16,shadowOpacity:.55});
  approve.add(approveBg);
  approve.add(new Konva.Text({text:"✓ Approve",x:0,y:12,width:pillW,align:"center",
    fontSize:15,fontStyle:"bold",fontFamily:"Space Grotesk, sans-serif",fill:"#1A0E00"}));
  c.add(approve);
  var slot=new Konva.Rect(vertical?{x:bw-104,y:bh-26,width:84,height:9,cornerRadius:5,fill:"#0D0A07"}
    :{x:bw/2-42,y:bh-30,width:84,height:9,cornerRadius:5,fill:"#0D0A07"});
  c.add(slot);
  var sheetHomeY=bh-26,sheetUpY=vertical?bh-94:bh-96;
  var sheet=new Konva.Group({x:vertical?bw-96:bw/2-34,y:sheetHomeY,opacity:0});
  sheet.add(new Konva.Rect({width:68,height:64,cornerRadius:5,fill:"#FFFDF8",
    shadowColor:"#000000",shadowBlur:10,shadowOpacity:.3}));
  [10,20,30].forEach(function(y,i){
   sheet.add(new Konva.Rect({x:10,y:y,width:i===2?28:48,height:5,cornerRadius:3,fill:"#E8DFD0"}));
  });
  sheet.add(new Konva.Text({text:"✓ Printed",x:0,y:42,width:68,align:"center",
    fontSize:11,fontStyle:"bold",fill:GREEN}));
  c.add(sheet);
  /* Arrows */
  [[0,1],[1,2]].forEach(function(pair){
   var pts=vertical?[W/2,pos[pair[0]].y+bh+7,W/2,pos[pair[1]].y-9]
     :[pos[pair[0]].x+bw+7,top+bh/2,pos[pair[1]].x-9,top+bh/2];
   var arrow=new Konva.Arrow({points:pts,
     stroke:AMBER,fill:AMBER,strokeWidth:3,pointerLength:10,pointerWidth:10,opacity:.9});
   layer.add(arrow);arrow.moveToBottom();
  });
  /* Draggable PDF file */
  var home=vertical?{x:pad+8,y:4}:{x:pos[0].x+8,y:Math.max(4,top-36)};
  var file=new Konva.Group({x:home.x,y:home.y,draggable:true});
  file.add(new Konva.Rect({width:54,height:68,cornerRadius:8,fill:"#ffffff",stroke:AMBER,strokeWidth:2.5,
    shadowColor:"#000000",shadowBlur:14,shadowOpacity:.35,shadowOffsetY:5}));
  file.add(new Konva.Rect({x:10,y:12,width:34,height:5,cornerRadius:3,fill:"#E8DFD0"}));
  file.add(new Konva.Rect({x:10,y:22,width:26,height:5,cornerRadius:3,fill:"#E8DFD0"}));
  file.add(new Konva.Text({text:"PDF",x:0,y:38,width:54,align:"center",fontSize:15,
    fontStyle:"bold",fontFamily:"Space Grotesk, sans-serif",fill:DEEP}));
  layer.add(file);
  var busy=false,printed=false;
  function resetDemo(){
   printed=false;
   tokenRow.opacity(0);tokenRow.scale({x:.85,y:.85});
   sheet.opacity(0);sheet.y(sheetHomeY);
   approve.scale({x:1,y:1});
   file.opacity(1);file.position(home);
   layer.batchDraw();
  }
  function journey(){
   if(busy)return;busy=true;
   if(printed)resetDemo();
   runQueue();
   var dur=reduced?0.01:0.65;
   file.to({x:pos[1].x+bw/2-27,y:pos[1].y+rowY-14,scaleX:.82,scaleY:.82,opacity:.25,duration:dur,
     easing:Konva.Easings.EaseInOut,onFinish:function(){
      file.opacity(0);file.scale({x:1,y:1});
      tokenRow.to({opacity:1,scaleX:1,scaleY:1,duration:reduced?0.01:.35,
        easing:Konva.Easings.BackEaseOut});
      setStatus("Token #014 queue mein aa gaya — Approve dabao.");
      /* Approve pulses, then paper prints */
      var pulses=reduced?0:3,pi=0;
      (function pulse(){
       if(pi>=pulses){printPaper();return;}
       pi++;
       approve.to({scaleX:1.09,scaleY:1.09,duration:.22,onFinish:function(){
         approve.to({scaleX:1,scaleY:1,duration:.22,onFinish:pulse});}});
      })();
     }});
   function printPaper(){
    approve.to({scaleX:.94,scaleY:.94,duration:reduced?0.01:.12,onFinish:function(){
      approve.to({scaleX:1,scaleY:1,duration:reduced?0.01:.16});}});
    setStatus("Printing… Token #014");
    sheet.opacity(1);
    sheet.to({y:sheetUpY,duration:reduced?0.01:.9,easing:Konva.Easings.EaseOut,onFinish:function(){
     printed=true;busy=false;
     setStatus("Print ready — Approve dabate hi print shuru.");
     /* file returns home for the next try */
     setTimeout(function(){if(!busy){file.position(home);file.to({opacity:1,duration:.4});}},1600);
    }});
   }
  }
  window.__psJourney=journey;
  file.on("dragstart",function(){file.moveToTop();if(printed&&!busy)resetDemo();});
  file.on("dragend",function(){
   var nearQueue=Math.abs(file.x()-(pos[1].x+bw/2-27))<Math.max(80,bw*.62)&&
                 Math.abs(file.y()-(pos[1].y+bh/2-34))<bh*.72;
   if(nearQueue)journey();
   else{file.to({x:home.x,y:home.y,duration:.45,easing:Konva.Easings.EaseOut});
        setStatus("PDF ko drag karke Shop Queue par chhodo.");}
  });
  file.on("click tap",function(){if(!busy)journey();});
  layer.draw();
  var origW=W,origH=H,rzT;
  window.addEventListener("resize",function(){
   clearTimeout(rzT);rzT=setTimeout(function(){
    var nW=holder.clientWidth||origW,nH=holder.clientHeight||origH;
    var sc=Math.min(nW/origW,nH/origH);
    stage.width(nW);stage.height(nH);
    layer.scale({x:sc,y:sc});
    layer.position({x:(nW-origW*sc)/2,y:(nH-origH*sc)/2});
    layer.batchDraw();
   },160);
  });
 }
}catch(e){setStatus("Demo load nahi hua — page refresh karke dekho.");}
var btn=document.getElementById("runDemo");
if(btn)btn.addEventListener("click",function(){
 /* trigger the same journey as tapping the PDF */
 if(window.__psJourney)window.__psJourney();else runQueue();
});
})();

