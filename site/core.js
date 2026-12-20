/* Responsive nav + sticky mobile CTA */
(function(){
"use strict";
var nav=document.querySelector(".nav"),links=document.querySelector(".nav-links");
if(nav&&links&&!document.querySelector(".nav-toggle")){
 var btn=document.createElement("button");
 btn.type="button";btn.className="nav-toggle";btn.setAttribute("aria-label","Menu kholo");
 btn.setAttribute("aria-expanded","false");btn.innerHTML="&#9776;";
 links.id=links.id||"navLinks";btn.setAttribute("aria-controls",links.id);
 nav.appendChild(btn);
 function close(){links.classList.remove("open");btn.setAttribute("aria-expanded","false");btn.setAttribute("aria-label","Menu kholo");}
 btn.addEventListener("click",function(){
   var open=links.classList.toggle("open");
   btn.setAttribute("aria-expanded",open?"true":"false");
   btn.setAttribute("aria-label",open?"Menu band karo":"Menu kholo");
 });
 links.addEventListener("click",function(e){if(e.target.closest("a"))close();});
 document.addEventListener("click",function(e){if(!nav.contains(e.target))close();});
 document.addEventListener("keydown",function(e){if(e.key==="Escape")close();});
 window.addEventListener("resize",function(){if(window.innerWidth>900)close();});
}
var cta=document.querySelector(".sticky-cta");
if(cta){
 var ticking=false;
 function update(){
   ticking=false;
   var nearBottom=(window.innerHeight+window.scrollY)>document.documentElement.scrollHeight-260;
   cta.classList.toggle("show",window.scrollY>420&&!nearBottom);
 }
 window.addEventListener("scroll",function(){if(!ticking){ticking=true;requestAnimationFrame(update);}},{passive:true});
 window.addEventListener("resize",update);update();
}
})();

/* Language switcher: EN / Hindi / Telugu, remembered (psa_site_lang) */
(function(){
"use strict";
var T={
en:{priceInc:"<li>QR queue + one big Approve</li><li>Khata & daily income report</li><li>Analytics + CSV export</li><li>More counters, same queue + owner phone</li><li>ID Card Duplex layout (coming soon)</li><li>Passport photo layouts (coming soon)</li><li>B/W + Colour routing · splitter (coming soon)</li><li>English · Hindi · Telugu</li><li>Auto-delete privacy</li><li>Personal setup & support</li>",customPer:"Custom Plan",customAmt:"Custom",customNote:"Shaped around your shop, worked out with you",customCta:"Custom Plan on WhatsApp",trustUpi:"<b>₹0 UPI charges</b> — payments go direct to your UPI, no third-party commission",trustTrial:"<b>Free trial first</b> — try it on your real counter",trustSetup:"<b>Personal setup included</b> — we set it up with you",heroBadge:"Made for xerox & print shops",heroH1:"Customers scan. You approve. <span class=\"amber\">The printer does the rest.</span>",heroSub:"PrintSmart turns your xerox counter into a QR print queue. Files land on your shop PC, you tap one big Approve, and printing starts — no WhatsApp downloads, no pen drives, no crowd at the counter.",howH2:"Scan. Queue. Approve. <span class=\"amber\">Print.</span>",featH2:"Everything your counter does daily, <span class=\"amber\">in one screen.</span>",devH2:"One shop. Every counter. <span class=\"amber\">One queue.</span>",priceH2:"Free trial first — it costs you nothing. <span class=\"amber\">Not even a cup of tea.</span>",priceLead:"Then ₹149 a month — about ₹5 a day. Fully trustworthy: try it on your real counter before you pay a rupee. Pick the plan that suits your shop — simple monthly pricing, nothing hidden.",faqH2:"Questions every shop owner asks.",navHow:"How it works",navHowEn:"How it works",navFeatures:"Features",navPricing:"Pricing",navDevices:"Multi-device",navFaq:"FAQ",navDownload:"Download",navSetup:"Setup Guide",navInstall:"Join Waiting List",
kicker:"● Made in India · English / हिंदी / తెలుగు · v1.5.0",
h1:"Customer scans the QR. <em>You press Approve.</em> It prints.",
heroCta1:"Join Waiting List on WhatsApp",heroCta2:"See how it works",heroTrial:"Free 30-day trial — full app, no card",heroCustom:"Custom Plan on WhatsApp",
trust1:"30-day free trial",trust2:"Counter payment first",trust3:"Files auto-delete",trust4:"0% UPI commission",maniEyebrow:"Our philosophy",maniBig:"No crowd at the counter — a <em>queue</em>. Every order tokenised, every page counted, on one screen.",
howEyebrow:"3 steps",howTitle:"Shop setup in 2 minutes.",
demoEyebrow:"Live demo",demoTitle:"Try it yourself: drop the file in the queue.",
priceEyebrow:"Pricing · 30-Day Free Trial",priceTitle:"First 30 days free. Then a simple, affordable shop plan.",
faqTitle:"Common questions.",activate:"Activate on WhatsApp",
finalEyebrow:"30-day free trial",finalTitle:"Try it for your shop today.",
finalSub:"Windows 10/11 · 64-bit · English / हिंदी / తెలుగు · No card needed",
finalBtn:"Download / setup guide",finalWa:"Setup help on WhatsApp",
buyerCta1:"Join Waiting List on WhatsApp",buyerCta2:"See pricing",buyerHow:"How it works",
stickyTrial:"30-day free trial",stickyPricing:"Pricing from ₹149"},
hi:{priceInc:"<li>QR क्यू + एक बड़ा Approve</li><li>Khata और रोज़ की income report</li><li>Analytics + CSV export</li><li>ज़्यादा काउंटर, एक ही क्यू + owner phone</li><li>ID Card Duplex layout (जल्द आ रहा है)</li><li>Passport photo layouts (जल्द आ रहा है)</li><li>B/W + Colour routing · splitter (जल्द आ रहा है)</li><li>English · Hindi · Telugu</li><li>Auto-delete privacy</li><li>Personal setup और support</li>",customPer:"Custom Plan",customAmt:"Custom",customNote:"आपकी दुकान के हिसाब से, आपके साथ तय करके",customCta:"Custom Plan on WhatsApp",trustUpi:"<b>₹0 UPI charges</b> — payment सीधे आपके UPI पर, कोई third-party commission नहीं",trustTrial:"<b>पहले free trial</b> — अपने असली काउंटर पर ट्राई करो",trustSetup:"<b>Personal setup शामिल</b> — हम आपके साथ setup करते हैं",heroBadge:"Xerox और print दुकानों के लिए बनाया गया",heroH1:"कस्टमर स्कैन करे। आप Approve दबाओ। <span class=\"amber\">प्रिंटर बाकी काम करे।</span>",heroSub:"PrintSmart आपके ज़ेरॉक्स काउंटर को QR प्रिंट क्यू बना देता है। फाइल दुकान के PC पर आती है, आप एक बड़ा Approve दबाते हैं और प्रिंट शुरू — न WhatsApp डाउनलोड, न पेन ड्राइव, न क्यू की भीड़।",howH2:"स्कैन। क्यू। Approve। <span class=\"amber\">प्रिंट।</span>",featH2:"काउंटर का रोज़ का सारा काम, एक ही स्क्रीन पर।",devH2:"एक दुकान। हर काउंटर। एक ही क्यू।",priceH2:"पहले फ्री ट्रायल — इसका कोई खर्च नहीं। <span class=\"amber\">एक चाय जितना भी नहीं।</span>",priceLead:"फिर ₹149 महीना — रोज़ करीब ₹5। पूरा भरोसा: एक रुपया देने से पहले अपने असली काउंटर पर आज़मा कर देखो। जो plan आपकी दुकान को सही लगे वही चुनो — सीधी monthly pricing, कुछ छिपा नहीं।",faqH2:"हर दुकानदार के आम सवाल।",navHow:"कैसे चलता है",navHowEn:"कैसे चलता है",navFeatures:"फीचर्स",navPricing:"प्राइसिंग",navDevices:"मल्टी-डिवाइस",navFaq:"सवाल-जवाब",navDownload:"डाउनलोड",navSetup:"सेटअप गाइड",navInstall:"वेटिंग लिस्ट जॉइन करो",
kicker:"● भारत में बना · English / हिंदी / తెలుగు · v1.5.0",
h1:"कस्टमर QR स्कैन करे। <em>Approve दबाओ।</em> प्रिंट हो जाए।",
heroCta1:"Join Waiting List on WhatsApp",heroCta2:"पहले देखो कैसे चलता है",heroTrial:"30 din free trial — full app, koi card nahi",heroCustom:"Custom Plan WhatsApp पर",
trust1:"30 दिन फ्री ट्रायल",trust2:"पहले काउंटर पेमेंट",trust3:"फाइल ऑटो-डिलीट",trust4:"0% UPI कमीशन",maniEyebrow:"हमारी सोच",maniBig:"काउंटर पर भीड़ नहीं, <em>क्यू</em> होनी चाहिए। हर ऑर्डर का टोकन, हर पेज का हिसाब, एक ही स्क्रीन पर।",
howEyebrow:"3 स्टेप्स",howTitle:"दुकान का सेटअप 2 मिनट में।",
demoEyebrow:"लाइव डेमो",demoTitle:"खुद ट्राई करो: फाइल क्यू में डालो।",
priceEyebrow:"प्राइसिंग · 30 दिन फ्री ट्रायल",priceTitle:"पहले 30 दिन फ्री। फिर सीधा और सस्ता दुकान प्लान।",
faqTitle:"आम सवाल।",activate:"WhatsApp पर एक्टिवेट करो",
finalEyebrow:"30 दिन फ्री ट्रायल",finalTitle:"अपनी दुकान के लिए आज ही ट्राई करो।",
finalSub:"Windows 10/11 · 64-bit · English / हिंदी / తెలుగు · कार्ड नहीं चाहिए",
finalBtn:"डाउनलोड / सेटअप गाइड",finalWa:"WhatsApp पर सेटअप मदद",
buyerCta1:"Join Waiting List on WhatsApp",buyerCta2:"प्राइसिंग देखो",buyerHow:"कैसे चलता है",
stickyTrial:"30 दिन फ्री ट्रायल",stickyPricing:"प्राइसिंग ₹149 से"},
te:{priceInc:"<li>QR క్యూ + ఒక పెద్ద Approve</li><li>Khata & రోజువారీ income report</li><li>Analytics + CSV export</li><li>ఎక్కువ కౌంటర్లు, ఒకే క్యూ + owner phone</li><li>ID Card Duplex layout (త్వరలో వస్తుంది)</li><li>Passport photo layouts (త్వరలో వస్తుంది)</li><li>B/W + Colour routing · splitter (త్వరలో వస్తుంది)</li><li>English · Hindi · Telugu</li><li>Auto-delete privacy</li><li>Personal setup & support</li>",customPer:"Custom Plan",customAmt:"Custom",customNote:"మీ షాప్‌కు తగ్గట్టు, మీతో కలిసి నిర్ణయించి",customCta:"Custom Plan on WhatsApp",trustUpi:"<b>₹0 UPI charges</b> — payments నేరుగా మీ UPI కి, third-party commission లేదు",trustTrial:"<b>ముందు free trial</b> — మీ నిజమైన కౌంటర్‌పై try చేయండి",trustSetup:"<b>Personal setup included</b> — మేము మీతో కలిసి setup చేస్తాం",heroBadge:"Xerox & print షాపుల కోసం తయారు చేసింది",heroH1:"కస్టమర్ స్కాన్ చేస్తారు. మీరు Approve నొక్కండి. <span class=\"amber\">ప్రింటర్ మిగతా పని చేస్తుంది.</span>",heroSub:"PrintSmart మీ జిరాక్స్ కౌంటర్‌ను QR ప్రింట్ క్యూగా మారుస్తుంది. ఫైల్ షాప్ PC కి వస్తుంది, మీరు ఒక పెద్ద Approve నొక్కితే ప్రింట్ మొదలవుతుంది — WhatsApp డౌన్‌లోడ్‌లు లేవు, పెన్ డ్రైవ్‌లు లేవు, క్యూ గందరగోళం లేదు.",howH2:"స్కాన్. క్యూ. Approve. <span class=\"amber\">ప్రింట్.</span>",featH2:"కౌంటర్ రోజువారీ పని అంతా, ఒకే స్క్రీన్‌పై.",devH2:"ఒక షాప్. ప్రతి కౌంటర్. ఒకే క్యూ.",priceH2:"ముందు ఉచిత ట్రయల్ — దీనికి ఖర్చే లేదు. <span class=\"amber\">ఒక చాయ్ అంత కూడా కాదు.</span>",priceLead:"తర్వాత నెలకు ₹149 — రోజుకు దాదాపు ₹5. పూర్తి నమ్మకం: ఒక్క రూపాయి చెల్లించే ముందు మీ అసలు కౌంటర్‌లోనే ప్రయత్నించి చూడండి. మీ దుకాణానికి సరిపోయే plan ఎంచుకోండి — సరళమైన monthly pricing, దాచినది ఏదీ లేదు.",faqH2:"ప్రతి షాప్ యజమాని అడిగే ప్రశ్నలు.",navHow:"ఎలా పని చేస్తుంది",navHowEn:"ఎలా పని చేస్తుంది",navFeatures:"ఫీచర్లు",navPricing:"ధరలు",navDevices:"మల్టీ-డివైస్",navFaq:"ప్రశ్నలు",navDownload:"డౌన్‌లోడ్",navSetup:"సెటప్ గైడ్",navInstall:"వెయిటింగ్ లిస్ట్‌లో చేరండి",
kicker:"● భారతదేశంలో తయారైంది · English / हिंदी / తెలుగు · v1.5.0",
h1:"కస్టమర్ QR స్కాన్ చేస్తారు. <em>Approve నొక్కండి.</em> ప్రింట్ అవుతుంది.",
heroCta1:"Join Waiting List on WhatsApp",heroCta2:"ముందు ఎలా పని చేస్తుందో చూడండి",heroTrial:"30 రోజుల ఉచిత ట్రయల్ — పూర్తి యాప్, కార్డు అవసరం లేదు",heroCustom:"Custom Plan WhatsApp లో",
trust1:"30 రోజుల ఉచిత ట్రయల్",trust2:"ముందు కౌంటర్ చెల్లింపు",trust3:"ఫైల్ ఆటో-డిలీట్",trust4:"0% UPI కమీషన్",maniEyebrow:"మా ఆలోచన",maniBig:"కౌంటర్ వద్ద గుంపు కాదు, <em>క్యూ</em> ఉండాలి. ప్రతి ఆర్డర్‌కు టోకెన్, ప్రతి పేజీకి లెక్క, ఒకే స్క్రీన్‌పై.",
howEyebrow:"3 స్టెప్స్",howTitle:"షాప్ సెటప్ 2 నిమిషాల్లో.",
demoEyebrow:"లైవ్ డెమో",demoTitle:"మీరే ప్రయత్నించండి: ఫైల్‌ను క్యూలో వేయండి.",
priceEyebrow:"ధరలు · 30 రోజుల ఉచిత ట్రయల్",priceTitle:"మొదటి 30 రోజులు ఉచితం. తర్వాత సరళమైన, చవకైన షాప్ ప్లాన్.",
faqTitle:"సాధారణ ప్రశ్నలు.",activate:"WhatsApp లో యాక్టివేట్ చేయండి",
finalEyebrow:"30 రోజుల ఉచిత ట్రయల్",finalTitle:"మీ షాప్ కోసం ఈరోజే ప్రయత్నించండి.",
finalSub:"Windows 10/11 · 64-bit · English / हिंदी / తెలుగు · కార్డ్ అవసరం లేదు",
finalBtn:"డౌన్‌లోడ్ / సెటప్ గైడ్",finalWa:"WhatsApp లో సెటప్ సహాయం",
buyerCta1:"Join Waiting List on WhatsApp",buyerCta2:"ధరలు చూడండి",buyerHow:"ఎలా పని చేస్తుంది",
stickyTrial:"30 రోజుల ఉచిత ట్రయల్",stickyPricing:"ధరలు ₹149 నుండి"}
};
function apply(lang){
 if(!T[lang])lang="hi";
 document.documentElement.lang=lang;
 document.querySelectorAll("[data-t]").forEach(function(el){
   var v=T[lang][el.getAttribute("data-t")];if(v!=null)el.innerHTML=v;
 });
 var cta=document.querySelectorAll(".sticky-cta .btn");
 if(cta[0]&&document.querySelector("[data-t]"))cta[0].textContent=T[lang].stickyTrial;
 if(cta[1]&&/pricing/i.test(cta[1].getAttribute("href")||""))cta[1].textContent=T[lang].stickyPricing;
 document.querySelectorAll("[data-setlang]").forEach(function(b){
   var on=b.getAttribute("data-setlang")===lang;
   b.classList.toggle("on",on);b.setAttribute("aria-pressed",on?"true":"false");
 });
 try{localStorage.setItem("psa_site_lang",lang);}catch(e){}
}
var saved="hi";try{saved=localStorage.getItem("psa_site_lang")||"hi";}catch(e){}
if(document.querySelector("[data-setlang]"))apply(saved);
document.querySelectorAll("[data-setlang]").forEach(function(b){
 b.addEventListener("click",function(){apply(b.getAttribute("data-setlang"));});
});
/* Move a copy of the language switcher into the mobile menu */
var nav=document.querySelector(".nav"),links=document.querySelector(".nav-links"),sw=nav?nav.querySelector(":scope > .lang-switch"):null;
if(nav&&links&&sw&&!links.querySelector(".lang-in-menu")){
 var clone=sw.cloneNode(true);clone.classList.add("lang-in-menu");clone.removeAttribute("id");
 clone.querySelectorAll("button").forEach(function(cb){
   cb.addEventListener("click",function(){
     var key=cb.getAttribute("data-setlang")||cb.getAttribute("data-lang");
     var orig=sw.querySelector('[data-setlang="'+key+'"],[data-lang="'+key+'"]');
     if(orig)orig.click();
     clone.querySelectorAll("button").forEach(function(x){
       var on=(x.getAttribute("data-setlang")||x.getAttribute("data-lang"))===key;
       x.classList.toggle("on",on);x.setAttribute("aria-pressed",on?"true":"false");
     });
   });
 });
 links.insertBefore(clone,links.firstChild);
}
})();

/* Savings calculator (estimate, formula shown on page) */
(function(){var c=document.getElementById("calcCust"),m=document.getElementById("calcMin");if(!c||!m)return;
function upd(){var cust=+c.value,min=+m.value;document.getElementById("calcCustVal").textContent=cust;document.getElementById("calcMinVal").textContent=min;
document.getElementById("calcHours").textContent=(cust*min*26/60).toFixed(1);document.getElementById("calcOrders").textContent=(cust*26).toLocaleString("en-IN");}
c.addEventListener("input",upd);m.addEventListener("input",upd);document.querySelectorAll("[data-cust]").forEach(function(b){b.addEventListener("click",function(){c.value=b.getAttribute("data-cust");upd();});});upd();})();
/* Theme toggle black/white, remembered */
(function(){var b=document.querySelector(".theme-toggle");if(!b)return;
function paint(){b.textContent=document.documentElement.dataset.theme==="light"?"☾":"☀";b.setAttribute("aria-pressed",document.documentElement.dataset.theme==="light"?"true":"false");}
paint();b.addEventListener("click",function(){var t=document.documentElement.dataset.theme==="light"?"dark":"light";document.documentElement.dataset.theme=t;try{localStorage.setItem("psa_theme",t)}catch(e){}paint();});})();

/* Approve = Print hero click animation (independent of lazy libs) */
(function(){
"use strict";
var btn=document.getElementById("approveBtn");if(!btn)return;
var sheet=document.querySelector(".mock .print-sheet");
var row=document.querySelector(".mock .row-card");
var bar=document.getElementById("queueBar");
var status=document.getElementById("demoStatus");
var reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var busy=false,orig=btn.textContent;
function print(){
 if(busy)return;busy=true;
 btn.classList.add("pressing","printing");btn.setAttribute("aria-busy","true");
 btn.textContent=reduced?"Print ready ✓":"Printing…";
 if(sheet){sheet.classList.remove("printing");void sheet.offsetWidth;sheet.classList.add("printing");}
 if(bar){bar.style.transition=reduced?"none":"width 1.5s ease";bar.style.width="0";requestAnimationFrame(function(){bar.style.width="100%";});}
 if(status)status.textContent="Approve dabate hi print shuru — token #014 print ho raha hai.";
 setTimeout(function(){
   btn.classList.remove("pressing");btn.textContent="Print ready ✓";
   if(row)row.classList.add("done");
   if(status)status.textContent="Print ready — token #014 · ₹24.";
 },reduced?60:1550);
 setTimeout(function(){
   btn.classList.remove("printing");btn.removeAttribute("aria-busy");btn.textContent=orig;busy=false;
 },reduced?900:3400);
}
btn.addEventListener("click",print);
btn.addEventListener("keydown",function(e){if(e.key==="Enter"||e.key===" "){e.preventDefault();print();}});
})();
