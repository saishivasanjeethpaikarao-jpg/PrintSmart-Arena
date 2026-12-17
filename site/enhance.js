(function(){
"use strict";
var reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if(reduced)document.documentElement.classList.add("reduced");
function onVisible(el,cb){if(!el)return;if(reduced||!("IntersectionObserver"in window)){cb();return;}var io=new IntersectionObserver(function(e){if(e[0].isIntersecting){cb();io.disconnect();}},{threshold:.05,rootMargin:"0px 0px 12% 0px"});io.observe(el);}
/* Two.js generative print-flow background */
try{
 var bg=document.getElementById("flowBg");
 if(bg&&window.Two&&!reduced){
  var two=new Two({width:bg.clientWidth||900,height:520,type:Two.Types.svg}).appendTo(bg);
  var lines=[];
  for(var i=0;i<14;i++){var pts=[];for(var x=0;x<=10;x++)pts.push(new Two.Anchor(x*(two.width/10),120+i*24+Math.sin(x+i)*18));var p=two.makePath(pts,true);p.noFill();p.stroke=i%3?"#7E03FC":"#BD62FD";p.linewidth=1.4;p.opacity=.35;lines.push(p);}
  window.addEventListener("resize",function(){try{two.width=bg.clientWidth;two.height=bg.clientHeight;two.renderer.setSize(bg.clientWidth,bg.clientHeight);}catch(e){}});two.bind("update",function(f){lines.forEach(function(p,i){p.translation.y=Math.sin(f/40+i)*10;});}).play();if("IntersectionObserver"in window){new IntersectionObserver(function(e){if(e[0].isIntersecting)two.play();else two.pause();}).observe(bg);}document.addEventListener("visibilitychange",function(){if(document.hidden)two.pause();else two.play();});
 }
}catch(e){}
/* Anime.js hero panels + kinetic headline + staggered cards */
try{
 if(window.anime&&!reduced){
  var A=window.anime;
  if(A.animate){
   A.animate(".flow-panels i",{scaleY:[.35,1],delay:A.stagger?A.stagger(70):0,duration:1100,ease:"inOutSine",alternate:true,loop:true});
   A.animate(".hero h1",{translateY:[16,0],opacity:[0,1],duration:800,ease:"outCubic"});
   onVisible(document.querySelector(".features"),function(){A.animate(".feat",{translateY:[22,0],opacity:[0,1],delay:A.stagger?A.stagger(55):0,duration:650,ease:"outCubic"});});
  }
 }
}catch(e){}
/* Motion vanilla scroll reveals + button press micro-interaction */
try{
 if(window.Motion&&window.Motion.animate&&!reduced){
  document.querySelectorAll(".reveal").forEach(function(el){onVisible(el,function(){window.Motion.animate(el,{opacity:[0,1],transform:["translateY(18px)","translateY(0px)"]},{duration:.65,easing:"ease-out"});});});
  document.querySelectorAll(".btn").forEach(function(b){b.addEventListener("pointerdown",function(){window.Motion.animate(b,{scale:.97},{duration:.12});});b.addEventListener("pointerup",function(){window.Motion.animate(b,{scale:1},{duration:.18});});});
 }else{document.querySelectorAll(".reveal").forEach(function(el){el.style.opacity=1;el.style.transform="none";});}
}catch(e){document.querySelectorAll(".reveal").forEach(function(el){el.style.opacity=1;el.style.transform="none";});}
/* Ola smooth counters (real product facts only: trial days, steps, languages) */
try{
 document.querySelectorAll("[data-count]").forEach(function(el){
  var target=parseFloat(el.getAttribute("data-count"));
  onVisible(el,function(){
   if(reduced||!window.Ola){el.textContent=target;return;}
   var v=window.Ola(0);v.set(target,900);
   (function tick(){el.textContent=Math.round(v.value);if(Math.abs(v.value-target)>.4)requestAnimationFrame(tick);else el.textContent=target;})();
  });
 });
}catch(e){}
})();
