/* Lenis smooth scroll (desktop fine-pointer only) + GSAP ScrollTrigger reveals.
   Lenis 1.3.30 MIT; GSAP 3.15.1 standard no-charge licence. Vanta skipped:
   needs Three.js (~600KB+) for a background, against performance budget.
   21st.dev used as inspiration only (glass nav/spotlight), own code. */
(function(){
"use strict";
var reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var fine=window.matchMedia("(hover:hover) and (pointer:fine)").matches;
try{
 if(!reduced&&fine&&window.Lenis){
  var lenis=new window.Lenis({duration:1.05,smoothWheel:true});
  function raf(t){lenis.raf(t);requestAnimationFrame(raf);}
  requestAnimationFrame(raf);
  document.querySelectorAll('a[href^="#"]').forEach(function(a){
   a.addEventListener("click",function(e){
    var id=a.getAttribute("href");if(id.length<2)return;
    var el=document.querySelector(id);if(!el)return;
    e.preventDefault();lenis.scrollTo(el,{offset:-84});
   });
  });
 }
}catch(e){}
try{
 if(!reduced&&window.gsap&&window.ScrollTrigger){
  window.gsap.registerPlugin(window.ScrollTrigger);
  window.gsap.utils.toArray(".step,.feat,.price-card,.final-cta").forEach(function(el,i){
   window.gsap.from(el,{y:26,opacity:0,duration:.7,ease:"power3.out",delay:(i%4)*0.06,
    scrollTrigger:{trigger:el,start:"top 88%",once:true}});
  });
  window.addEventListener("load",function(){window.ScrollTrigger.refresh();});setTimeout(function(){window.ScrollTrigger.refresh();},800);
  /* mock parallax removed: moving Approve under cursor broke clicks + scroll lag */
 }
}catch(e){}
})();

