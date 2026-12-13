# PrintSmart Arena — Shop Setup Guide (Hinglish)

> Yeh guide shop owner ke liye hai. Technical dost ke liye `app/README.md` dekho.

## 1. Install
1. `PrintSmart-Arena-Setup-x.y.z.exe` download karo (printsmart.arenaai.in).
2. Double-click → install.
3. Windows SmartScreen “Windows protected your PC” dikhaye to **More info → Run anyway**.
4. Antivirus block kare to **Allow / Restore** karo, phir dobara run karo.

## 2. First setup (2 minute wizard)
1. **Shop details** — shop ka naam, B/W rate, Colour rate (₹ per page). Look/theme optional.
2. **Printer** — list me se printer chuno (ya Windows default chhodo), **Test Print** dabao. Test page print hona chahiye.
3. **QR poster** — counter par lagane wala QR poster print karo.

## 3. Customer link
- App ke header me customer link dikhega (jaise `http://192.168.1.5:4180`).
- Phone aur shop PC **same Wi-Fi** par hone chahiye.
- Pehli baar Windows Firewall “Allow access” poochhe to **Allow** dabao (private network).
- QR poster par yahi link hota hai. Router ka IP badle to poster dobara print karo.

## 4. Daily use
1. Customer QR scan → file upload (PDF / photo) → token number.
2. PC par order aata hai (sound + notification).
3. Paisa lo → **Approve = Print** dabao.
4. Print fail ho jaye to order **PrintFailed** me dikhega → **Retry print**. File tab tak safe rehti hai.

## 5. Paisa
- Counter payment default hai.
- UPI optional: Settings me apni UPI ID dalo → customer ke phone par “UPI se paisa bhejo” button aayega (amount pre-filled). Paisa aaya ya nahi soundbox par confirm karo.

## 6. Common problems
| Problem | Fix |
|---|---|
| Phone par page nahi khulta | Same Wi-Fi? Firewall Allow? App me dikha link phone me kholo |
| Printer nahi dikh raha | Windows Settings → Printers me install/online karo, app restart |
| Print nahi hota | Settings → Test Print; printer default set karo |
| Order aaya par print nahi | Retry print dabao; fail ho to file khul jati hai — Ctrl+P |
| App band ho gaya | Orders saved rehte hain; app kholo, queue wapas aata hai |

## 7. Support
- App me “Call support” / WhatsApp support (Hindi/English).
- Remote setup help available.
