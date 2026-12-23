# Chrome Web Store par publish karne ka guide (one-click install ke liye)

Chrome ka asli "Add to Chrome -> Add extension?" prompt sirf Chrome Web Store ki extensions par aata hai. Yeh kaam sirf aapka Google account kar sakta hai (main aapki taraf se publish nahi kar sakta).

Time: taqreeban 20 minute + review ka intezar (kuch din lag sakte hain). Kharcha: **$5 ek baar** developer registration fee.

## Steps
1. https://chrome.google.com/webstore/devconsole kholein, Google account se login, developer registration ($5) poori karein.
2. **New item** -> `store/ai-web-agent-store.zip` upload karein.
3. **Store listing** tab: `store/LISTING.md` se name, summary, description copy karein. Category: Productivity.
4. Images: `store/screenshots/*.png` (1280x800) aur `store/screenshots/promo-small.png` (440x280) upload karein. Icon zip ke andar hai.
5. **Privacy practices** tab: LISTING.md ke mutabiq permissions ke justification, "remote code: No", data disclosures aur certifications bharein. Privacy policy URL: `https://musman550.github.io/ai-web-agent/privacy.html`
6. **Distribution**: Public, sab regions. **Submit for review**.
7. Approval ki email aayegi. Store page ka URL aisa hoga: `https://chromewebstore.google.com/detail/<name>/<extension-id>`

## Approval ke baad (website ko one-click bana dein)
```
bash scripts/set_store_url.sh "https://chromewebstore.google.com/detail/<name>/<extension-id>"
bash publish_github.sh ai-web-agent        # ya git commit + push
```
Uske baad website ka **Install** button -> "Install AI Web Agent? Yes / No" -> Yes -> Chrome Web Store page khulta hai -> **Add to Chrome** -> Chrome ka apna "Add extension?" prompt -> install. Website khud "Installed" detect kar leti hai.

## Edge (free) - sabse aasan shuruaat
Edge Add-ons mein publish karne ki **fee nahi** aur review aksar jaldi hota hai; yeh Chrome store ka $5 diye bina one-click install ka asli tareeqa de deta hai (sirf Edge users ke liye).
https://partner.microsoft.com/dashboard/microsoftedge -> wahi zip upload. Edge Add-ons ki fee nahi hai (sirf Edge users ke liye).

## Agar reject ho jaye
Email mein wajah likhi hoti hai. Aam wajah: permissions ka justification, privacy policy, ya single purpose wazeh nahi. Mujhe email ka text bhej dein, main listing/permissions theek kar dunga aur dobara build kar dunga (`bash scripts/build_store.sh`).

## Naya version upload karna
`manifest.json` ka version badhayein -> `bash scripts/build_release.sh && bash scripts/build_store.sh` -> dashboard mein "Package -> Upload new package".
