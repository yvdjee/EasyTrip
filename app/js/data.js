/* Trip data — edit this file to change the itinerary.
   Prices are per person in yen (approx.). c:[min,max] = budget range.
   k (kind): flight | train | bus | taxi | walk | place | food | hotel | shop
   w: Wikipedia article titles tried in order for the photo.
   ll: [lat, lng]. Times are Japan time (JST). */
window.TRIP = {
  title: "Our Kansai Trip",
  start: "2027-01-06",
  end: "2027-01-12",
  travellers: ["You", "Donna"],
  phpPerYen: 0.38,
  checked: "Fares, hours and prices checked Nov 2026. Confirm anything critical on the day.",

  /* Flights (Cebu Pacific). Times from your plan — confirm against the booking. Departure times are local. */
  flights: {
    out: { no: "5J828", airline: "Cebu Pacific", date: "2027-01-06", from: "MNL", fromCity: "Manila", fromT: "NAIA Terminal 3",
           to: "KIX", toCity: "Osaka Kansai", toT: "Terminal 1", dep: "12:30", arr: "18:20", arrNote: "Japan time (1 h ahead)",
           be: "09:30 at NAIA T3", checkin: "Counters usually close 1 h before departure (international)",
           check: "Cebu Pacific's published schedule for this flight has shown 13:15–13:30 departures on some dates — use the time on your booking." },
    ret: { no: "5J827", airline: "Cebu Pacific", date: "2027-01-12", from: "KIX", fromCity: "Osaka Kansai", fromT: "Terminal 1",
           to: "MNL", toCity: "Manila", toT: "NAIA Terminal 3", dep: "19:00", arr: "≈ 22:50", arrNote: "Manila time",
           be: "16:45 at KIX Terminal 1", checkin: "Counters usually close 1 h before departure (international)",
           check: "Cebu Pacific's published schedule for this flight has shown 19:35–19:55 departures on some dates — use the time on your booking." }
  },

  hotels: {
    kyoto: { n: "Hotel Resol Kyoto Kawaramachi Sanjo", jpAddr: "〒604-8031 京都府京都市中京区河原町通三条下ル大黒町59-1", q: "Hotel Resol Kyoto Kawaramachi Sanjo, 59-1 Daikokucho, Nakagyo Ward, Kyoto 604-8031", jp: "ホテルリソル京都 河原町三条", ll: [35.0081, 135.7694],
      addr: "59-1 Daikoku-cho, Kawaramachi-dori Sanjo-sagaru, Nakagyo-ku, Kyoto", tel: "+81 75-255-9269",
      note: "Check-in 15:00 · check-out 11:00 · 3–5 min walk from Keihan Sanjo Station (Exit 6)" },
    osaka: { n: "Osaka hotel (to confirm)", q: "Namba Station, Osaka", jp: "", ll: [34.6659, 135.5006],
      addr: "Assumed: Namba area — update in data.js", tel: "",
      note: "Placeholder location at Namba Station. Tell me the hotel and I'll update directions." }
  },

  days: [
  /* ───────────── DAY 0 ───────────── */
  { id: "day-0", date: "2027-01-06", tag: "Arrive", city: "Kyoto", title: "Fly in · KIX → Kyoto", sum: "Haruka to Kyoto · hotel check-in · late dinner",
    wx: { hi: 9, lo: 1, txt: "Cold, usually dry", lat: 35.01, lng: 135.77 },
    sun: "Sunset 17:03", walk: "≈ 2 km",
    wear: "Wear your warm layers on the plane — it's about 5°C when you land. Keep a jacket in your hand-carry.",
    stops: [
      { t: "12:30", noDir: true, k: "flight", flight: "out", n: "5J828 · Manila → Osaka Kansai", ll: [34.4347, 135.2440], w: ["Kansai_International_Airport"],
        d: "Depart NAIA Terminal 3. Land at KIX Terminal 1 around 18:20 Japan time (1 h ahead of Manila).",
        tip: "Fill in Visit Japan Web before you fly and screenshot both QR codes (immigration + customs)." },
      { t: "18:20", q: "Kansai International Airport Terminal 1", k: "place", n: "Land · immigration & customs", ll: [34.4347, 135.2440],
        d: "Show the Visit Japan Web QR codes. Allow about an hour in the evening rush.",
        tip: "Withdraw yen at the 7-Bank ATM in arrivals. Add your ICOCA/Suica card to Apple Wallet or buy one at the JR office.",
        leg: "Walk 7 min · up to 2F, across the bridge to Aeroplaza" },
      { t: "19:30", q: "Kansai Airport Station", mode: "walking", k: "walk", n: "Walk to JR Kansai-Airport Station", ll: [34.4325, 135.2430],
        d: "From arrivals (1F) go up to 2F and cross the bridge to the station. Follow the BLUE JR signs, not the red Nankai ones.",
        tip: "Buy a HARUKA one-way ticket at the JR ticket office (passport needed). The price changed for tickets bought from 1 Nov 2026, so check the board." },
      { t: "19:46", k: "train", n: "Limited Express HARUKA → Kyoto", ll: [34.4325, 135.2430],
        tr: { line: "JR Limited Express Haruka", fromQ: "Kansai Airport Station", toQ: "Kyoto Station", toJp: "京都駅", from: "Kansai-Airport", to: "Kyoto", plat: "4", dep: "19:46", arr: "≈ 21:05",
          arrPlat: "30", fare: 2200, exit: "Karasuma Central Exit (north side)",
          steps: ["Board at platform 4. Haruka runs about every 30 min (:16 and :46 in the evening).",
                  "Sit in a non-reserved car if your ticket is non-reserved — floor signs show car numbers.",
                  "Ride ≈ 80 min. Stops: Tennoji, Shin-Osaka, then Kyoto.",
                  "Get off at Kyoto, platform 30 (far west end of the station).",
                  "Backup: 20:16 departure, arriving ≈ 21:35."] } },
      { t: "21:05", go: {"from": "Kyoto Station", "to": "Hotel Resol Kyoto Kawaramachi Sanjo, 59-1 Daikokucho, Nakagyo Ward, Kyoto 604-8031", "mode": "driving"}, k: "taxi", n: "Kyoto Station → hotel", ll: [34.9858, 135.7588], w: ["Kyoto_Station"],
        d: "From platform 30 follow 'Karasuma Central Exit'. The taxi rank is right outside, with Kyoto Tower in front of you.",
        tip: "Taxi ≈ 15 min, about ¥2,000. Budget option: city bus 4, 17 or 205 to 'Kawaramachi Sanjo', ¥230, ≈ 25 min.",
        cost: 1000 },
      { t: "21:30", k: "hotel", n: "Check in · Hotel Resol Kyoto Kawaramachi Sanjo", hotel: "kyoto", ll: [35.0081, 135.7694] },
      { t: "22:00", at: "Kawaramachi Sanjo, Kyoto", k: "food", n: "Late dinner near the hotel", ll: [35.0072, 135.7700],
        d: "Everything here is within a 5-minute walk.",
        eat: [
          { n: "Muni Kyoto Sanjo", what: "Izakaya plates & drinks (from your list)", c: [3000, 5000], note: "Check last order — many izakaya close the kitchen at ~22:30." },
          { n: "Kyoraku Yakiniku Yabu", what: "Yakiniku — grill-your-own wagyu cuts (from your list)", c: [4000, 7000] },
          { n: "Ichiran Kyoto Kawaramachi", what: "Tonkotsu ramen in solo booths", c: [1200, 1600], note: "Open late, no reservation needed." },
          { n: "7-Eleven / Lawson", what: "Onigiri, egg sando, karaage, hot oden", c: [500, 900], note: "Zero-effort backup if you're tired." }
        ] }
    ] },

  /* ───────────── DAY 1 ───────────── */
  { id: "day-1", date: "2027-01-07", tag: "Day 1", city: "Kyoto", title: "Fushimi Inari & Higashiyama",
    wx: { hi: 9, lo: 1, txt: "Clear, cold mornings", lat: 34.98, lng: 135.77 },
    sun: "Sunrise 7:05 · sunset 17:04", walk: "≈ 12 km · 17k steps",
    wear: "Thermal top + leggings, knit sweater, down jacket, scarf, gloves. Sneakers you can slip off at temples — the Inari hike is 1,000+ steps.",
    stops: [
      { t: "06:30", q: "Keihan Sanjo Station, Kyoto", mode: "walking", k: "walk", n: "Walk to Keihan Sanjo Station", ll: [35.0089, 135.7720],
        d: "Exit 6 is 3–5 min from the hotel, across Kawaramachi and over the Sanjo bridge.", leg: "Walk 5 min · 350 m" },
      { t: "06:45", k: "train", n: "Keihan Main Line → Fushimi-Inari", ll: [35.0089, 135.7720],
        tr: { line: "Keihan Main Line (local / semi-express)", fromQ: "Keihan Sanjo Station, Kyoto", toQ: "Fushimi-Inari Station, Kyoto", toJp: "伏見稲荷駅（京阪）", from: "Sanjo", to: "Fushimi-Inari", plat: "Southbound", dep: "every ~10 min", arr: "+10 min",
          fare: 220, exit: "Station exit → turn left, cross the road and walk east up the shrine street",
          steps: ["Tap your IC card at the gate.", "Take any southbound train for Yodoyabashi / Osaka.",
                  "Express trains SKIP Fushimi-Inari — take a local or semi-express.",
                  "Walk 5 min east to the big torii."] } },
      { t: "07:00", mode: "walking", q: "Fushimi Inari Taisha", k: "place", n: "Fushimi Inari Taisha", jp: "伏見稲荷大社", w: ["Fushimi_Inari-taisha"], ll: [34.9671, 135.7727],
        h: "Open 24 h", f: 0, dur: "2–2.5 h",
        d: "Thousands of vermilion torii gates up Mt Inari. Hike to the Yotsutsuji crossroads viewpoint for the city view, then come back down.",
        climb: "Walk ≈ 4 km · ↑ 233 m climb · lots of stairs",
        tip: "Before 8 AM the lower gates are almost empty — best photos. Toilets near the main hall and at Yotsutsuji.",
        eat: [
          { n: "Nezameya", what: "Inari sushi (rice in sweet fried-tofu pouches), unagi-don (grilled eel bowl)", c: [1000, 2500], note: "Shrine street, opens ~10:00." },
          { n: "Vermillion Espresso Bar", what: "Flat white, banana bread", c: [600, 1100], note: "5 min south of the main gate." },
          { n: "Shrine street stalls", what: "Kitsune udon (fried tofu on udon), inari sushi, taiyaki", c: [500, 1200] }
        ] },
      { t: "09:30", q: "Good Good Not Bad, Kyoto", k: "food", n: "Breakfast · Good Good Not Bad café", ll: [34.9690, 135.7710],
        d: "From your list. Confirm the exact location and opening time before the trip — update the pin in data.js." },
      { t: "10:45", k: "train", n: "Keihan → Kiyomizu-Gojo, walk up", ll: [34.9670, 135.7700],
        tr: { line: "Keihan Main Line", fromQ: "Fushimi-Inari Station, Kyoto", toQ: "Kiyomizu-Gojo Station, Kyoto", toJp: "清水五条駅（京阪）", from: "Fushimi-Inari", to: "Kiyomizu-Gojo", plat: "Northbound", dep: "every ~10 min", arr: "+5 min",
          fare: 220, exit: "Exit 4 → walk east up Gojo-zaka",
          steps: ["Northbound train, 3 stops.", "Exit and cross the Kamo river bridge going east.",
                  "Walk ≈ 20 min uphill via Gojo-zaka / Chawan-zaka (or taxi ≈ ¥1,000)."] } },
      { t: "11:15", mode: "walking", q: "Kiyomizu-dera", k: "place", n: "Kiyomizu-dera", jp: "清水寺", w: ["Kiyomizu-dera"], ll: [34.9949, 135.7850],
        h: "6:00–18:00", f: 500, dur: "1 h",
        d: "The famous wooden stage over the hillside. Walk the loop past the Otowa waterfall.",
        climb: "↑ 60 m uphill from Gojo · walk 1.6 km",
        tip: "Drink from just ONE of the three Otowa streams — choosing all three is considered greedy." },
      { t: "12:30", q: "Sannenzaka, Kyoto", mode: "walking", k: "place", n: "Sannenzaka & Ninenzaka", jp: "三年坂・二年坂", w: ["Sannenzaka", "Ninenzaka", "Higashiyama-ku,_Kyoto"], ll: [34.9965, 135.7813],
        h: "Shops ≈ 9:00–17:30", dur: "1.5 h", leg: "Walk 10 min · 650 m · downhill",
        d: "Stone-paved slopes lined with old wooden shops. Your list: Fujinami, Donguri Kyowakoku (Ghibli), Honke Nishio Yatsuhashi.",
        tip: "Don't trip on Sannenzaka — legend says it brings 3 years of bad luck. Stalls hand out free yatsuhashi samples.",
        eat: [
          { n: "Okutan Kiyomizu", what: "Yudofu set — simmered tofu, sesame tofu, tempura", c: [4000, 5000], note: "Kyoto's classic winter lunch; old garden setting." },
          { n: "Fujinami", what: "Mochi, matcha soft-serve (from your list)", c: [400, 900] },
          { n: "% Arabica Higashiyama", what: "Kyoto latte", c: [550, 750], note: "Expect a short queue." },
          { n: "Shichimiya Honpo", what: "Buy: shichimi spice blends — great gift", c: [700, 1500] }
        ] },
      { t: "14:15", q: "Yasaka Pagoda (Hokan-ji), Kyoto", mode: "walking", k: "place", n: "Hōkan-ji · Yasaka Pagoda", jp: "法観寺", w: ["Hōkan-ji", "Hokan-ji"], ll: [34.9986, 135.7794],
        dur: "20 min", leg: "Walk 3 min · 200 m",
        d: "The five-storey pagoda that ends every Kyoto photo. Best shot is from the top of Yasaka-dori looking down." },
      { t: "15:00", q: "Kodai-ji Temple, Kyoto", mode: "walking", k: "place", n: "Kōdai-ji Temple", jp: "高台寺", w: ["Kōdai-ji", "Kodai-ji"], ll: [35.0006, 135.7810],
        h: "9:00–17:30 (last entry 17:00)", f: 600, dur: "1 h", leg: "Walk 8 min · 500 m · gentle climb",
        d: "Zen gardens and a small bamboo grove — a calm finish after the crowded slopes." },
      { t: "17:00", q: "Hanamikoji Street, Gion, Kyoto", mode: "walking", k: "place", n: "Gion & Hanamikoji at dusk", jp: "祇園・花見小路", w: ["Gion", "Hanamikoji_Street"], ll: [35.0030, 135.7752],
        dur: "1.5 h", leg: "Walk 10 min · 800 m",
        d: "Lanterns come on as the sun sets. Walk Hanamikoji, then Shirakawa canal.",
        tip: "Photographing geiko/maiko on private alleys is banned (¥10,000 fine). Stay on public streets.",
        eat: [
          { n: "Izuju", what: "Saba-zushi (mackerel sushi), inari sushi", c: [2000, 3500], note: "Opposite Yasaka Shrine." },
          { n: "Gion Tsujiri", what: "Matcha parfait", c: [1500, 2200], note: "Uji tea house; queue in the evening." },
          { n: "Kagizen Yoshifusa", what: "Kuzukiri (arrowroot noodles in black sugar syrup)", c: [1200, 1800] },
          { n: "Gyukatsu Motomura (Kawaramachi)", what: "Wagyu katsu you finish on a hot stone", c: [1600, 2800], note: "Near the hotel — easy dinner." }
        ] },
      { t: "19:30", mode: "walking", k: "hotel", n: "Back to the hotel", hotel: "kyoto", ll: [35.0081, 135.7694], leg: "Walk 20 min · 1.4 km" }
    ] },

  /* ───────────── DAY 2 ───────────── */
  { id: "day-2", date: "2027-01-08", tag: "Day 2", city: "Kyoto", title: "Arashiyama at dawn",
    wx: { hi: 8, lo: 0, txt: "Coldest early — frost likely", lat: 35.01, lng: 135.67 },
    sun: "Sunrise 7:05 · sunset 17:05", walk: "≈ 10 km · 14k steps",
    wear: "Extra layer for the 6 AM start: thermal + fleece + down, gloves and a beanie. It's often 0°C in the bamboo.",
    stops: [
      { t: "06:00", k: "train", n: "Hankyu → Arashiyama", ll: [35.0036, 135.7690],
        tr: { line: "Hankyu Kyoto Line + Arashiyama Line", fromQ: "Kyoto-kawaramachi Station", toQ: "Arashiyama Station (Hankyu), Kyoto", toJp: "嵐山駅（阪急）", from: "Kyoto-Kawaramachi", to: "Arashiyama (Hankyu)", plat: "Underground", dep: "≈ 06:05", arr: "≈ 06:40",
          fare: 240, exit: "Walk north across Togetsukyo Bridge",
          steps: ["Walk 8 min to Hankyu Kyoto-Kawaramachi (entrances on Shijo-dori).",
                  "Any train toward Osaka-Umeda → get off at Katsura (≈ 12 min).",
                  "Change to the Arashiyama Line (same station, signs in English) → Arashiyama (≈ 8 min).",
                  "Walk ≈ 15–20 min north over the bridge to the bamboo grove.",
                  "Faster: taxi from the hotel ≈ 30 min, ≈ ¥4,500 — split between two it's worth it at this hour."] } },
      { t: "07:00", q: "Arashiyama Bamboo Grove", mode: "walking", k: "place", n: "Arashiyama Bamboo Grove", jp: "竹林の小径", w: ["Sagano_Bamboo_Forest", "Arashiyama"], ll: [35.0170, 135.6713],
        h: "Open 24 h", f: 0, dur: "45 min",
        d: "The bamboo path at sunrise, before tour groups (they arrive from ~9 AM).",
        climb: "Walk 1 km · gentle" },
      { t: "07:45", q: "Saga-Toriimoto Preserved Street, Kyoto", mode: "walking", k: "walk", n: "Walk to Otagi Nenbutsu-ji via Saga-Toriimoto", ll: [35.0240, 135.6660],
        leg: "Walk 35 min · 2.3 km · ↑ 70 m gentle climb",
        d: "Quiet road past thatched-roof houses in the Saga-Toriimoto preserved street. Coffee from vending machines on the way." },
      { t: "08:30", q: "Otagi Nenbutsu-ji", mode: "walking", k: "place", n: "Otagi Nenbutsu-ji", jp: "愛宕念仏寺", w: ["Otagi_Nenbutsu-ji"], ll: [35.0298, 135.6623],
        h: "8:00–16:30", f: 500, dur: "45 min",
        d: "1,200 moss-covered stone rakan statues, each with a different face. Find the one holding a tennis racket.",
        tip: "Back down: walk 30 min or taxi ≈ ¥1,200 (hard to hail — ask the temple to call one)." },
      { t: "10:00", q: "Tenryu-ji, Kyoto", mode: "walking", k: "place", n: "Tenryū-ji garden", jp: "天龍寺", w: ["Tenryū-ji", "Tenryu-ji"], ll: [35.0156, 135.6737],
        h: "8:30–17:00", f: 500, dur: "1 h",
        d: "UNESCO Zen temple with a 700-year-old pond garden. Its north gate opens straight into the bamboo grove." },
      { t: "11:15", q: "Togetsukyo Bridge, Kyoto", mode: "walking", k: "food", n: "Lunch in Arashiyama", ll: [35.0129, 135.6778], w: ["Togetsukyō_Bridge", "Togetsukyo"],
        d: "Togetsukyo Bridge area.",
        eat: [
          { n: "Arashiyama Yoshimura", what: "Handmade soba with river views", c: [1500, 2500], note: "Ask for a window seat upstairs." },
          { n: "Unagi Hirokawa", what: "Charcoal-grilled eel over rice (unaju)", c: [4500, 7000], note: "Famous queue — book ahead online." },
          { n: "Shoraian", what: "Tofu kaiseki in a riverside hut", c: [4000, 6000], note: "Reservation needed." },
          { n: "% Arabica Arashiyama", what: "Latte facing the river", c: [550, 750] }
        ] },
      { t: "13:00", k: "train", n: "Hankyu back to Kawaramachi", ll: [35.0090, 135.6820],
        tr: { line: "Hankyu Arashiyama Line + Kyoto Line", fromQ: "Arashiyama Station (Hankyu), Kyoto", toQ: "Kyoto-kawaramachi Station", toJp: "京都河原町駅（阪急）", from: "Arashiyama", to: "Kyoto-Kawaramachi", plat: "1", dep: "every ~10 min", arr: "+30 min",
          fare: 240, exit: "Exit onto Shijo-dori", steps: ["Change at Katsura to a train for Kyoto-Kawaramachi.", "Rest at the hotel for an hour — big walking day."] } },
      { t: "15:00", q: "Nishiki Market, Kyoto", mode: "walking", k: "place", n: "Nishiki Market", jp: "錦市場", w: ["Nishiki_Market"], ll: [35.0050, 135.7649],
        h: "≈ 10:00–17:00 (stalls vary)", dur: "1 h", leg: "Walk 8 min from the hotel",
        d: "\"Kyoto's kitchen\" — 400 m covered market of food stalls.",
        tip: "Eating while walking is discouraged — eat at the stall.",
        eat: [
          { n: "Menya Inoichi Hanare", what: "Tsukemen — dashi-forward dipping noodles from the famous Inoichi team", c: [1100, 1700], note: "Tsukemen specialist, 6 min walk from Shijo Station." },
          { n: "Miki Keiran", what: "Dashi-maki tamagoyaki (rolled omelette)", c: [300, 700] },
          { n: "Tako tamago stalls", what: "Candied baby octopus with a quail egg inside", c: [400, 500] },
          { n: "Konnamonja", what: "Soy-milk mini donuts", c: [300, 500] }
        ] },
      { t: "17:00", q: "Pontocho Alley, Kyoto", mode: "walking", k: "place", n: "Pontocho & the Kamo River", jp: "先斗町", w: ["Pontochō", "Pontocho"], ll: [35.0060, 135.7710],
        dur: "evening", leg: "Walk 5 min",
        d: "Narrow lantern-lit alley of restaurants beside the river.",
        eat: [
          { n: "Menshō Takamatsu (Shijo main shop)", what: "Tsukemen — extra-thick whole-grain noodles, rich dipping soup", c: [1000, 1600], note: "Open 11:00–23:00, 10 min walk from Pontocho." },
          { n: "Katsukura Sanjo", what: "Tonkatsu set with unlimited cabbage & rice", c: [1800, 2600] },
          { n: "Kyoto Gogyo", what: "Burnt-miso ramen", c: [1200, 1700] },
          { n: "Pontocho yakitori / kushiage spots", what: "Skewers & highballs", c: [3000, 6000], note: "Many have cover charges — check the menu outside." }
        ] }
    ] },

  /* ───────────── DAY 3 ───────────── */
  { id: "day-3", date: "2027-01-09", tag: "Day 3", city: "Nara", title: "teamLab Kyoto · hands-free to Nara",
    wx: { hi: 9, lo: 0, txt: "Frosty morning, sunny", lat: 34.69, lng: 135.84 },
    sun: "Sunset 17:10", walk: "≈ 11 km · 15k steps",
    wear: "Same winter layers. Comfortable shoes for teamLab (you walk a lot, some floors are dark). Backpack-friendly clothes — deer will nibble paper bags and maps!",
    stops: [
      { t: "07:30", q: "Inoda Coffee Honten, Kyoto", mode: "walking", k: "food", n: "Early Kyoto breakfast", ll: [35.0080, 135.7620],
        d: "Early start so the bags are at the front desk before the 9:00 pickup cut-off.",
        eat: [
          { n: "Inoda Coffee Honten", what: "\"Kyoto breakfast\" set — egg sandwich, ham, coffee", c: [1500, 2500], note: "Classic 1940 café, opens early, 10 min walk." },
          { n: "Hotel breakfast", what: "Buffet at the hotel", c: [2000, 2500] }
        ] },
      { t: "08:45", k: "luggage", lug: "kyoto-osaka", n: "Check out · hand bags to the front desk", hotel: "kyoto", ll: [35.0081, 135.7694],
        d: "Leave the suitcases at the Hotel Resol front desk for same-day delivery to your Osaka hotel. Keep a day bag with passport, chargers, medicines and valuables." },
      { t: "09:15", k: "train", n: "Subway to Kyoto Station", ll: [35.0105, 135.7681],
        tr: { line: "Kyoto Subway Tozai Line + Karasuma Line", fromQ: "Kyoto Shiyakusho-mae Station", toQ: "Kyoto Station", toJp: "京都駅", from: "Kyoto Shiyakusho-mae", to: "Kyoto", plat: "Tozai westbound", dep: "every ~7 min", arr: "+15 min",
          fare: 260, exit: "Hachijo (south) Exit → walk east to teamLab",
          steps: ["Walk 4 min from the hotel to Kyoto Shiyakusho-mae Station.",
                  "Tozai Line westbound 1 stop to Karasuma Oike.",
                  "Change to the Karasuma Line southbound, 3 stops to Kyoto.",
                  "Follow signs to the Hachijo (south) Exit. Walk east along Hachijo-dori, turn right (south) at Kawaramachi-dori, then take the first left — about 7–10 min."] } },
      { t: "09:45", q: "teamLab Biovortex Kyoto", mode: "walking", k: "place", n: "teamLab Biovortex Kyoto", jp: "チームラボ バイオヴォルテックス 京都", w: ["TeamLab_Biovortex_Kyoto", "TeamLab"], ll: [34.9833, 135.7668],
        h: "9:00–21:00 (last entry 19:30)", f: 4600, dur: "2–2.5 h", leg: "Walk 10 min · 750 m from the Hachijo Exit",
        d: "teamLab's largest museum in Japan: 50+ immersive digital-art rooms over five floors. Opened October 2025, just south of Kyoto Station.",
        tip: "Jan 9 is a Saturday — book a timed ticket online for the 9:30–10:00 slot. Prices change by date (≈ ¥4,600 for adults); buying at the door costs ¥200 more. Show the ticket on your phone at the entrance.",
        warn: "Ticket price varies by day — check the official site (teamlab.art/e/kyoto) when you book." },
      { t: "12:15", q: "Kyoto Station", mode: "walking", k: "food", n: "Lunch at Kyoto Station", ll: [34.9858, 135.7588], w: ["Kyoto_Station"], leg: "Walk 10 min back to the station",
        d: "Eat in the station, or grab a bento and eat on the Kintetsu Limited Express.",
        eat: [
          { n: "Menshō Takamatsu (Ramen Koji, Kyoto Station 10F)", what: "Tsukemen — Kyoto-style thick dipping noodles", c: [1000, 1500], note: "Right in the station before the Kintetsu train." },
          { n: "Ginjo Ramen Kubota", what: "Tsukemen — rich miso dipping noodles", c: [900, 1400], note: "Gojo, near Kyoto Station; expect a queue." },
          { n: "Kyoto Ramen Koji (Kyoto Station 10F)", what: "Ramen alley — several famous shops in one place", c: [1000, 1600] },
          { n: "Ekiben (station bento) shops", what: "Kyoto-style bento to eat on the train", c: [1200, 2200], note: "Fastest option — buy before the Kintetsu gates." },
          { n: "Katsukura (Kyoto Station)", what: "Tonkatsu set", c: [1800, 2600] }
        ] },
      { t: "12:45", k: "train", n: "Kintetsu Kyoto → Kintetsu-Nara", ll: [34.9846, 135.7571],
        tr: { line: "Kintetsu Kyoto Line", fromQ: "Kintetsu Kyoto Station", toQ: "Kintetsu-Nara Station", toJp: "近鉄奈良駅", from: "Kyoto (Kintetsu)", to: "Kintetsu-Nara", plat: "Kintetsu · south side", dep: "every ~15 min", arr: "+35–45 min",
          fare: 1280, exit: "Exit toward Nara Park (Higashi-muki shopping street) → bus stops outside",
          steps: ["Kintetsu has its own gates on the south side of Kyoto Station — follow the Kintetsu Line signs.",
                  "Limited Express: ≈ 35 min, ¥1,280 (¥760 fare + ¥520 reserved seat). Buy the seat ticket at the counter or machine.",
                  "Cheaper: Express, ≈ 45 min, ¥760, no seat ticket. Check it goes to Kintetsu-Nara — some need a change at Yamato-Saidaiji.",
                  "Kintetsu-Nara is the last stop."] } },
      { t: "13:30", go: {"from": "Kintetsu-Nara Station", "to": "Kasuga Taisha", "mode": "transit"}, k: "bus", n: "Bus to Kasuga Taisha Honden", cost: 250, ll: [34.6836, 135.8290],
        d: "From the Kintetsu-Nara bus stops take the bus bound for Kasuga Taisha Honden (last stop) ≈ 10 min, ≈ ¥250, IC card OK.",
        tip: "Or walk 25 min through Nara Park — you'll meet deer all the way." },
      { t: "13:45", q: "Kasuga Taisha", mode: "walking", k: "place", n: "Kasuga Taisha", jp: "春日大社", w: ["Kasuga-taisha"], ll: [34.6814, 135.8484],
        h: "6:30–17:00 (inner area 9:00–16:00)", f: 700, dur: "45 min",
        d: "Shrine of 3,000 stone and bronze lanterns along forest paths." },
      { t: "14:40", q: "Mount Wakakusa, Nara", mode: "walking", k: "place", n: "Mt Wakakusa (base)", jp: "若草山", w: ["Mount_Wakakusa"], ll: [34.6880, 135.8510],
        dur: "15 min", leg: "Walk 15 min · 1 km",
        warn: "The hill path is normally closed in winter. Enjoy the view and deer from the base. The Yamayaki grass-burning festival is on the 4th Saturday of January — after your trip." },
      { t: "15:05", q: "Todai-ji, Nara", mode: "walking", k: "place", n: "Tōdai-ji · Great Buddha", jp: "東大寺", w: ["Tōdai-ji", "Todai-ji"], ll: [34.6890, 135.8398],
        h: "8:00–17:00 (Nov–Mar)", f: 800, dur: "1 h", leg: "Walk 15 min · 1.1 km · downhill",
        d: "World's largest bronze Buddha inside a giant wooden hall.",
        tip: "Crawl through the hole in the pillar behind the Buddha — said to bring enlightenment. Deer crackers (shika senbei) ≈ ¥200." },
      { t: "16:20", q: "Kofuku-ji, Nara", mode: "walking", k: "place", n: "Nara Park deer & Kōfuku-ji at dusk", jp: "奈良公園・興福寺", w: ["Kōfuku-ji", "Kofuku-ji", "Nara_Park"], ll: [34.6830, 135.8320],
        f: 0, dur: "40 min", leg: "Walk 10 min to Kintetsu-Nara",
        d: "On the walk back to the station. Sunset ≈ 17:10.",
        tip: "The five-storey pagoda is under long-term restoration, so expect scaffolding.",
        eat: [
          { n: "Nakatanidou", what: "Yomogi mochi — watch the high-speed pounding show", c: [200, 400], note: "Right by the station; eat it warm." },
          { n: "Izasa Nakatani Honpo", what: "Kakinoha-zushi to take away for the train", c: [1000, 2000] }
        ] },
      { t: "17:30", k: "train", n: "Kintetsu Nara → Osaka-Namba", ll: [34.6840, 135.8280],
        tr: { line: "Kintetsu Nara Line", fromQ: "Kintetsu-Nara Station", toQ: "Osaka Namba Station (Kintetsu)", toJp: "大阪難波駅（近鉄）", from: "Kintetsu-Nara", to: "Osaka-Namba", plat: "Any", dep: "every ~10 min", arr: "+40 min",
          fare: 680, exit: "Osaka-Namba → follow signs to your hotel",
          steps: ["Rapid Express / Express: ≈ 40 min, ¥680, no seat ticket.", "Limited Express (reserved): faster, ¥1,460 total.", "Osaka-Namba is the last stop."] } },
{ t: "18:15", mode: "walking", k: "hotel", lugEnd: "kyoto-osaka", n: "Check in · Osaka hotel", hotel: "osaka", ll: [34.6659, 135.5006],
        d: "Your suitcases should be waiting at the front desk — tick them off in the luggage tracker." },
      { t: "19:00", q: "Dotonbori, Osaka", mode: "walking", k: "place", n: "Dōtonbori night", jp: "道頓堀", w: ["Dōtonbori", "Dotonbori"], ll: [34.6687, 135.5013],
        leg: "Walk 5–10 min",
        d: "Neon, the Glico running man and the giant crab. Osaka is all about eating — \"kuidaore\", eat till you drop.",
        eat: [
          { n: "Mizuno", what: "Okonomiyaki (Michelin Bib Gourmand) — get the yamaimo-yaki", c: [1500, 2500], note: "Queue ~30 min." },
          { n: "Kukuru / Wanaka", what: "Takoyaki — octopus balls", c: [600, 1000] },
          { n: "Kinryu Ramen", what: "Pork bone ramen, free kimchi & garlic", c: [800, 1100], note: "Open 24 h — giant dragon sign." },
          { n: "Kani Doraku Dotonbori", what: "Crab course / crab hotpot", c: [5000, 9000], note: "Splurge night; reserve." }
        ] }
    ] },

  /* ───────────── DAY 4 ───────────── */
  { id: "day-4", date: "2027-01-10", tag: "Day 4", city: "Osaka", title: "Osaka eats & views (suggested)",
    wx: { hi: 10, lo: 3, txt: "Dry, can be windy", lat: 34.69, lng: 135.50 },
    sun: "Sunset 17:11", walk: "≈ 8 km · 11k steps",
    wear: "City layers. A windproof jacket helps up on the Sky Building.",
    note: "Your sheet had this day open — here's a suggestion. Swap for Universal Studios Japan if you'd rather (full day, book tickets ahead).",
    stops: [
      { t: "09:00", mode: "walking", q: "Kuromon Market, Osaka", k: "place", n: "Kuromon Market breakfast", jp: "黒門市場", w: ["Kuromon_Market", "Kuromon_Ichiba_Market"], ll: [34.6652, 135.5065],
        h: "≈ 9:00–18:00", dur: "1.5 h",
        d: "Seafood and wagyu stalls. Touristy and pricier than it used to be — pick a few bites.",
        eat: [
          { n: "Grilled scallop / sea urchin stalls", what: "Butter-grilled scallops, uni", c: [800, 3000] },
          { n: "Wagyu skewer stalls", what: "A5 wagyu skewers", c: [1500, 3000] },
          { n: "Fruit stalls", what: "Strawberry daifuku, Japanese strawberries (in season in January)", c: [500, 1000] }
        ] },
      { t: "10:45", k: "train", n: "Sakaisuji Line → Ebisucho", ll: [34.6630, 135.5060],
        tr: { line: "Osaka Metro Sakaisuji Line", fromQ: "Nippombashi Station, Osaka", toQ: "Ebisucho Station, Osaka", toJp: "恵美須町駅", from: "Nippombashi", to: "Ebisucho", plat: "Southbound", dep: "every ~5 min", arr: "+2 min",
          fare: 190, exit: "Exit 3 → Shinsekai", steps: ["1 stop south.", "Exit 3 puts you at the Shinsekai gate."] } },
      { t: "11:00", q: "Tsutenkaku, Osaka", mode: "walking", k: "place", n: "Shinsekai & Tsūtenkaku", jp: "新世界・通天閣", w: ["Tsūtenkaku", "Shinsekai"], ll: [34.6525, 135.5063],
        dur: "2 h",
        d: "Retro 1950s-style district under Tsutenkaku tower. Rub Billiken's feet for luck.",
        eat: [
          { n: "Kushikatsu Daruma (Shinsekai)", what: "Kushikatsu — fried skewers", c: [2000, 3000], note: "NO double-dipping in the shared sauce!" },
          { n: "Yaekatsu", what: "Kushikatsu, local favourite", c: [1500, 2500] }
        ] },
      { t: "13:30", k: "train", n: "Midosuji Line → Umeda", ll: [34.6466, 135.5133],
        tr: { line: "Osaka Metro Midosuji Line", fromQ: "Dobutsuen-mae Station, Osaka", toQ: "Umeda Station (Osaka Metro)", toJp: "梅田駅（御堂筋線）", from: "Dobutsuen-mae", to: "Umeda", plat: "Northbound", dep: "every ~3 min", arr: "+15 min",
          fare: 240, exit: "Exit 5 → walk 10 min through the underpass to Umeda Sky Building",
          steps: ["Walk 5 min from Shinsekai to Dobutsuen-mae.", "Midosuji Line north, 6 stops to Umeda."] } },
      { t: "14:00", q: "Grand Front Osaka", mode: "walking", k: "place", n: "Grand Front & Umeda shopping", jp: "梅田", w: ["Umeda"], ll: [34.7046, 135.4950],
        dur: "2 h", d: "Department stores, Pokémon Center Osaka (Daimaru Umeda), Hep Five Ferris wheel." },
      { t: "16:30", q: "Umeda Sky Building", mode: "walking", k: "place", n: "Umeda Sky Building · Floating Garden", jp: "梅田スカイビル", w: ["Umeda_Sky_Building"], ll: [34.7053, 135.4903],
        h: "9:30–22:30", f: 2000, dur: "1 h",
        d: "Open-air rooftop ring 173 m up. Time it for sunset (≈ 17:10).",
        eat: [
          { n: "Tsukemen Dokoro Tsuboya (Umeda)", what: "Tsukemen — classic, red chili, or black miso (Umeda only)", c: [900, 1400], note: "They add soup to your leftover dip at the end." },
          { n: "Kiji (Takimi Koji, B1)", what: "Okonomiyaki & modan-yaki", c: [1200, 1800], note: "Tiny, much-loved — queue early." },
          { n: "Takimi Koji retro alley", what: "Showa-era food street, many choices", c: [1000, 3000] }
        ] },
      { t: "19:00", k: "train", n: "Midosuji Line → Namba", ll: [34.7025, 135.4980],
        tr: { line: "Osaka Metro Midosuji Line", fromQ: "Umeda Station (Osaka Metro)", toQ: "Namba Station (Osaka Metro)", toJp: "なんば駅（御堂筋線）", from: "Umeda", to: "Namba", plat: "Southbound", dep: "every ~3 min", arr: "+10 min", fare: 240, exit: "Exit 14 → Dotonbori", steps: ["4 stops south."] } }
    ] },

  /* ───────────── DAY 5 ───────────── */
  { id: "day-5", date: "2027-01-11", tag: "Day 5", city: "Osaka", title: "Osaka Castle & Shinsaibashi",
    options: [{ id: "katsuoji", title: "Katsuō-ji daruma temple (photo stop)", jp: "勝尾寺",
      desc: "Early start for a quick photo stop at the daruma temple in the Minoh hills, then the castle from 11:15. Adds ≈ 2 h of train and bus, 30–45 min at the temple.",
      extra: "≈ ¥2,600 per person (train, bus, entry)" }],
    wx: { hi: 10, lo: 3, txt: "Mostly dry", lat: 34.69, lng: 135.53 },
    sun: "Sunrise 7:06 · sunset 17:12", walk: "≈ 10 km · 14k steps",
    wear: "Comfortable shoes — the castle grounds are big. Extra layer if you add Katsuō-ji (the Minoh hills are colder early). Passport for tax-free shopping.",
    note: "Jan 11, 2027 is Coming of Age Day, a national holiday: expect crowds, and you may see people in furisode kimono.",
    stops: [
      /* ---- Plan without Katsuō-ji (default) ---- */
      { t: "08:45", noOpt: "katsuoji", k: "train", n: "Metro → Tanimachi 4-chome", ll: [34.6659, 135.5006],
        tr: { line: "Osaka Metro Midosuji + Chuo Line", fromQ: "Namba Station (Osaka Metro)", toQ: "Tanimachi 4-chome Station, Osaka", toJp: "谷町四丁目駅", from: "Namba", to: "Tanimachi 4-chome", plat: "Midosuji northbound", dep: "every ~3 min", arr: "+20 min",
          fare: 240, exit: "Exit 9 → Otemon Gate (main gate)",
          steps: ["Midosuji Line north 2 stops to Hommachi.", "Change to the Chuo Line (green) east, 1 stop to Tanimachi 4-chome.", "Exit 9, walk 10 min to Otemon Gate."] } },
      { t: "09:15", noOpt: "katsuoji", mode: "walking", q: "Osaka Castle Main Tower", k: "place", n: "Osaka Castle", jp: "大阪城", w: ["Osaka_Castle"], ll: [34.6873, 135.5262],
        h: "Main Tower 9:00–18:00 (last entry 17:30)", f: 1200, dur: "2 h",
        climb: "Walk ≈ 2.5 km in the park · ↑ 8 floors of stairs inside (lift to 5F)",
        d: "The park is free. Main Tower museum + 8th-floor observation deck.",
        tip: "Nishinomaru Garden is closed on Mondays. Go at 9:00 to beat the queue." },
      { t: "11:30", noOpt: "katsuoji", q: "JO-TERRACE OSAKA", mode: "walking", k: "food", n: "Lunch at JO-TERRACE OSAKA", ll: [34.6865, 135.5330],
        d: "Food hall by Osakajokoen Station, on the castle's east side.",
        eat: [
          { n: "JO-TERRACE restaurants", what: "Ramen, udon, Osaka-style curry, cafés", c: [1000, 2000] }
        ] },
      { t: "13:00", noOpt: "katsuoji", k: "train", n: "Morinomiya → Shinsaibashi", ll: [34.6806, 135.5339],
        tr: { line: "Osaka Metro Chuo + Midosuji Line", fromQ: "Morinomiya Station, Osaka", toQ: "Shinsaibashi Station, Osaka", toJp: "心斎橋駅", from: "Morinomiya", to: "Shinsaibashi", plat: "Chuo westbound", dep: "every ~5 min", arr: "+15 min",
          fare: 240, exit: "Exit 5/6 → Shinsaibashi-suji arcade", steps: ["Walk 8 min from JO-TERRACE to Morinomiya Station.", "Chuo Line west to Hommachi.", "Midosuji Line south 1 stop to Shinsaibashi."] } },

      /* ---- Option: Katsuō-ji first (1 h at the temple) ---- */
      { t: "07:40", opt: "katsuoji", k: "train", n: "Midosuji Line → Minoh-Kayano", ll: [34.6659, 135.5006],
        tr: { line: "Osaka Metro Midosuji Line → Kita-Osaka Kyuko (through train)", fromQ: "Namba Station (Osaka Metro)", toQ: "Minoh-Kayano Station", toJp: "箕面萱野駅", from: "Namba", to: "Minoh-Kayano", plat: "Northbound (for Minoh-Kayano)", dep: "every ~5–10 min", arr: "+38 min",
          fare: 530, exit: "North ticket gate → bus stop 8 (ground floor)",
          steps: ["Board a Midosuji Line train showing 箕面萱野 / Minoh-Kayano — it runs straight onto the Kita-Osaka Kyuko line, no change.",
                  "Some trains stop at Senri-Chuo or Esaka: if yours does, change to the next Minoh-Kayano train on the same platform.",
                  "Ride to the last stop, Minoh-Kayano (≈ 35–40 min from Namba).",
                  "Exit by the north ticket gate and go down to bus stop 8."] } },
      { t: "08:25", opt: "katsuoji", go: {"from": "Minoh-Kayano Station", "to": "Katsuo-ji Temple, Minoh", "mode": "transit"}, k: "bus", n: "Bus No. 30 → Katsuō-ji", cost: 800, ll: [34.8378, 135.4999],
        d: "Hankyu Bus No. 30 from stop 8, bound for Katsuō-ji (勝尾寺). About 20–25 min, ¥800. Get off at Katsuoji-mae, right at the gate.",
        warn: "This bus is cashless: tap your ICOCA/Suica (no cash). Jan 11 is a public holiday, so expect a queue; English-speaking staff help at the stop.",
        tip: "Short on time? A taxi from the station is ≈ 15 min and ≈ ¥3,000–4,000." },
      { t: "08:50", opt: "katsuoji", q: "Katsuo-ji Temple, Minoh", mode: "walking", k: "place", n: "Katsuō-ji · the daruma temple", jp: "勝尾寺", w: ["Katsuō-ji", "Katsuo-ji"], ll: [34.8660, 135.4870],
        h: "8:00–17:00 on holidays (last entry 16:30)", f: 500, dur: "30–45 min · photo stop",
        climb: "Short walk from the bus stop · some stone steps",
        d: "1,300-year-old \"temple of winning luck\" in the Minoh hills, with thousands of little red daruma dolls on every wall, lantern and step.",
        tip: "Quick photo stop: the gate, the bridge over the pond and the daruma-covered steps right inside. Grab a daruma and head back for the 09:35 or 09:50 bus (1 hour max). Eat breakfast before you go (konbini by Namba Station)." },
      { t: "09:50", opt: "katsuoji", go: {"from": "Katsuo-ji Temple, Minoh", "to": "Minoh-Kayano Station", "mode": "transit"}, k: "bus", n: "Bus No. 30 back to Minoh-Kayano", cost: 800, ll: [34.8660, 135.4870],
        d: "Same bus back from the Katsuoji-mae stop, ≈ 25 min, ¥800 (IC card only). Buses run about every 20–30 min, so check the next departure as you arrive." },
      { t: "10:20", opt: "katsuoji", k: "train", n: "Metro → Osaka Castle (Tanimachi 4-chome)", ll: [34.8378, 135.4999],
        tr: { line: "Midosuji Line + Tanimachi Line", fromQ: "Minoh-Kayano Station", toQ: "Tanimachi 4-chome Station, Osaka", toJp: "谷町四丁目駅", from: "Minoh-Kayano", to: "Tanimachi 4-chome", plat: "Southbound (any train)", dep: "every ~5–10 min", arr: "+45 min",
          fare: 530, exit: "Exit 9 → Otemon Gate (main gate)",
          steps: ["Midosuji Line south to Umeda (≈ 25 min).", "Walk the underground passage to Higashi-Umeda (≈ 5 min, follow the purple Tanimachi Line signs).",
                  "Tanimachi Line south, 4 stops to Tanimachi 4-chome.", "Exit 9, walk 10 min to Otemon Gate."] } },
      { t: "11:15", opt: "katsuoji", mode: "walking", q: "Osaka Castle Main Tower", k: "place", n: "Osaka Castle", jp: "大阪城", w: ["Osaka_Castle"], ll: [34.6873, 135.5262],
        h: "Main Tower 9:00–18:00 (last entry 17:30)", f: 1200, dur: "1.5 h",
        climb: "Walk ≈ 2.5 km in the park · ↑ 8 floors of stairs inside (lift to 5F)",
        d: "The park is free. Main Tower museum + 8th-floor observation deck.",
        tip: "Nishinomaru Garden is closed on Mondays. Midday on a holiday is busy — the queue for the tower usually moves quickly." },
      { t: "12:45", opt: "katsuoji", q: "JO-TERRACE OSAKA", mode: "walking", k: "food", n: "Lunch at JO-TERRACE OSAKA", ll: [34.6865, 135.5330],
        d: "Food hall by Osakajokoen Station, on the castle's east side.",
        eat: [
          { n: "JO-TERRACE restaurants", what: "Ramen, udon, Osaka-style curry, cafés", c: [1000, 2000] }
        ] },
      { t: "13:45", opt: "katsuoji", k: "train", n: "Morinomiya → Shinsaibashi", ll: [34.6806, 135.5339],
        tr: { line: "Osaka Metro Chuo + Midosuji Line", fromQ: "Morinomiya Station, Osaka", toQ: "Shinsaibashi Station, Osaka", toJp: "心斎橋駅", from: "Morinomiya", to: "Shinsaibashi", plat: "Chuo westbound", dep: "every ~5 min", arr: "+15 min",
          fare: 240, exit: "Exit 5/6 → Shinsaibashi-suji arcade", steps: ["Walk 8 min from JO-TERRACE to Morinomiya Station.", "Chuo Line west to Hommachi.", "Midosuji Line south 1 stop to Shinsaibashi."] } },

      /* ---- Both plans ---- */
{ t: "13:30", noOpt: "katsuoji", q: "Shinsaibashi-suji Shopping Street, Osaka", mode: "walking", k: "shop", n: "Shinsaibashi-suji & Amerikamura", jp: "心斎橋筋", w: ["Shinsaibashi-suji", "Shinsaibashi"], ll: [34.6730, 135.5014],
        dur: "3 h",
        d: "600 m covered shopping street running into Dotonbori. Don Quijote, Daimaru, drugstores, Uniqlo.",
        tip: "Tax-free on purchases over ¥5,000 per store — show your passport at the till.",
        eat: [
          { n: "Rikuro Ojisan", what: "Jiggly Japanese cheesecake, fresh from the oven", c: [1000, 1200], note: "A whole cake — share it." },
          { n: "Pablo", what: "Melty cheese tart", c: [300, 1500] }
        ] },
      { t: "14:15", opt: "katsuoji", q: "Shinsaibashi-suji Shopping Street, Osaka", mode: "walking", k: "shop", n: "Shinsaibashi-suji & Amerikamura", jp: "心斎橋筋", w: ["Shinsaibashi-suji", "Shinsaibashi"], ll: [34.6730, 135.5014],
        dur: "2 h",
        d: "600 m covered shopping street running into Dotonbori. Don Quijote, Daimaru, drugstores, Uniqlo.",
        tip: "Tax-free on purchases over ¥5,000 per store — show your passport at the till.",
        eat: [
          { n: "Rikuro Ojisan", what: "Jiggly Japanese cheesecake, fresh from the oven", c: [1000, 1200], note: "A whole cake — share it." },
          { n: "Pablo", what: "Melty cheese tart", c: [300, 1500] }
        ] },

      /* ---- Both plans ---- */
      { t: "16:30", q: "Hozenji Yokocho, Osaka", mode: "walking", k: "place", n: "Hōzen-ji & Hozenji Yokocho", jp: "法善寺横丁", w: ["Hōzen-ji", "Hozenji"], ll: [34.6681, 135.5030],
        dur: "1 h",
        d: "Tiny stone alley with a moss-covered Fudo-myoo statue — splash water on it and make a wish.",
        eat: [
          { n: "Meotozenzai", what: "Zenzai — sweet red-bean soup with mochi (two bowls for couples!)", c: [800, 1000] },
          { n: "Hozenji Yokocho izakaya", what: "Oden, sake, Osaka small plates", c: [3000, 5000] }
        ] },
      { t: "18:30", at: "Dotonbori, Osaka", k: "food", n: "Dinner in Namba", ll: [34.6680, 135.5010],
        eat: [
          { n: "Naniwa Menjiro (Namba)", what: "Ramen & tsukemen", c: [900, 1400] },
          { n: "Menya Takei at Namba Ramen Ichiza (Edion 9F)", what: "Tsukemen — thick chicken & pork dipping soup, Kyoto style", c: [1000, 1500] },
          { n: "Ichiran Dotonbori", what: "Tonkotsu ramen", c: [1200, 1600] },
          { n: "Matsuzakagyu Yakiniku M", what: "Matsusaka-beef yakiniku", c: [6000, 12000], note: "Last-night splurge option; reserve." },
          { n: "Daruma (Dotonbori)", what: "Kushikatsu", c: [2000, 3000] }
        ] }
    ] },

  /* ───────────── DAY 6 ───────────── */
  { id: "day-6", date: "2027-01-12", tag: "Fly home", city: "Osaka", title: "Namba Yasaka · fly home 19:00",
    wx: { hi: 10, lo: 3, txt: "Mostly dry", lat: 34.66, lng: 135.50 },
    sun: "Sunset 17:13", walk: "≈ 5 km",
    wear: "Travel outfit with a warm layer — the plane is cold. Pack souvenirs in the checked bag.",
    stops: [
      { t: "08:30", at: "Namba Station, Osaka", k: "food", n: "Breakfast", ll: [34.6659, 135.5006],
        eat: [
          { n: "Konbini breakfast", what: "Egg sando, onigiri, hot coffee", c: [500, 900] },
          { n: "Kuromon Market", what: "Last tamagoyaki / fruit", c: [500, 1500] }
        ] },
      { t: "08:45", k: "luggage", lug: "osaka-kix", n: "Optional: send bags to the airport", hotel: "osaka", ll: [34.6659, 135.5006],
        d: "If you book this, the bags go straight to Kansai Airport and you skip the 15:30 trip back to the hotel." },
      { t: "09:30", mode: "walking", q: "Namba Yasaka Shrine, Osaka", k: "place", n: "Namba Yasaka Shrine", jp: "難波八阪神社", w: ["Namba_Yasaka_Shrine", "Namba_Yasaka_Jinja"], ll: [34.6614, 135.4968],
        h: "≈ 6:00–17:00", f: 0, dur: "30 min", leg: "Walk 10 min · 800 m from Namba",
        d: "A 12-metre lion head whose mouth 'swallows' bad luck. Good for luck on studies and business." },
      { t: "10:30", mode: "walking", k: "hotel", n: "Check out · leave bags at the front desk", hotel: "osaka", ll: [34.6659, 135.5006] },
      { t: "11:00", q: "Namba Parks, Osaka", mode: "walking", k: "shop", n: "Last shopping & lunch in Namba", ll: [34.6627, 135.5013], w: ["Namba_Parks"],
        d: "Namba Parks, Takashimaya, Don Quijote for snacks and KitKats.",
        eat: [
          { n: "Namba Ramen Ichiza (Edion Namba 9F)", what: "Tsukemen & ramen from shops all over Japan (incl. Menya Takei)", c: [1000, 1500], note: "Good last-lunch stop near Nankai Namba." },
          { n: "551 Hōrai (Namba main shop)", what: "Butaman — steamed pork buns", c: [500, 1000], note: "Eat them here — don't pack them (see must-buy note)." },
          { n: "Wanaka Sennichimae", what: "Takoyaki", c: [600, 900] },
          { n: "Mizuno / Kiji", what: "One more okonomiyaki", c: [1500, 2500] }
        ] },
      { t: "15:30", mode: "walking", k: "hotel", n: "Collect bags (skip if sent to the airport)", hotel: "osaka", ll: [34.6659, 135.5006] },
      { t: "16:00", k: "train", n: "Nankai Rapi:t → Kansai Airport", ll: [34.6627, 135.5013], w: ["Rapi:t", "Nankai_50000_series"],
        tr: { line: "Nankai Limited Express Rapi:t", fromQ: "Nankai Namba Station", toQ: "Kansai Airport Station", toJp: "関西空港駅", from: "Nankai Namba (3F)", to: "Kansai-Airport", plat: "See board", dep: "16:00 (every ~30 min)", arr: "≈ 16:38",
          fare: 1490, exit: "Follow 'Terminal 1' — walk 5 min",
          steps: ["Nankai Namba ticket gates are on 3F above Namba City.", "Rapi:t: all seats reserved, ≈ 38 min, ¥1,490.",
                  "Cheaper: Airport Express, ≈ 45 min, ≈ ¥970, no reservation.",
                  "Get off at Kansai-Airport (last stop) → Terminal 1."] } },
      { t: "16:45", q: "Kansai International Airport Terminal 1", mode: "walking", k: "flight", flight: "ret", jp: "関西国際空港 第1ターミナル", n: "KIX Terminal 1 · check in for 5J827", ll: [34.4347, 135.2440], w: ["Kansai_International_Airport"],
        d: "Arrive ≈ 2 h 15 min before departure. Check-in counters are on 4F.",
        tip: "Use up coins at the airport shops; keep ¥ notes for next trip." },
      { t: "19:00", noDir: true, k: "flight", n: "5J827 departs · KIX → Manila", ll: [34.4347, 135.2440] }
    ] }
  ],

  /* Budget estimate (excludes airfare and hotels). Food is per person: [low, likely, high] yen.
     Low = konbini breakfasts & cheap eats; likely = a mix of the places in this app; high = splurge dinners. */
  budget: {
    pax: 2,
    meals: { breakfast: [600, 1500, 2500], lunch: [1000, 2000, 3500], dinner: [1500, 3500, 7000], snacks: [500, 1200, 2000] },
    dayMeals: { "day-0": ["dinner", "snacks"], "day-6": ["breakfast", "lunch", "snacks"] },
    luggage: { "kyoto-osaka": [1700, 1900, 2500], "osaka-kix": [2000, 2200, 2500] },
    bufferPct: 10,
    notIncluded: ["Airfare and hotels", "Shopping and souvenirs", "eSIM / pocket Wi-Fi", "Optional extras: Universal Studios, Tsutenkaku observation deck, the optional Osaka → KIX luggage delivery"]
  },

  /* Luggage delivery between hotels. Prices and cut-offs from the providers' listings (checked Nov 2026). */
  luggage: [
    { id: "kyoto-osaka", day: "day-3", date: "2027-01-09", title: "Kyoto hotel → Osaka hotel", from: "kyoto", to: "osaka",
      need: ["Book at least 1 day ahead (by Jan 8).", "Your Osaka hotel's name, address and the booking name.",
             "Tell the Hotel Resol front desk at check-in on Jan 6 that a courier will collect bags on Jan 9.",
             "Keep passport, chargers, medicines and valuables in your day bag."],
      options: [
        { n: "Airporter — hotel to hotel", rec: true, how: "Leave bags at the Hotel Resol front desk and tell staff \"Airporter\" will collect them.",
          cutoff: "Front desk by 9:00 AM", arrives: "Same day, at your Osaka hotel", price: "≈ US$12 per bag", url: "https://www.veltra.com/en/asia/japan/osaka/a/186371" },
        { n: "Suitcase Express Japan", how: "Leave bags at the front desk and say you booked \"Suitcase Express Japan\" delivery. Status updates by email.",
          cutoff: "Front desk by 10:00 AM", arrives: "Same day, at your Osaka hotel", price: "See listing", url: "https://www.kkday.com/en/product/570982" },
        { n: "Hands Free Kyoto counter (Kyoto Station)", how: "Carry bags to the city's luggage counter at Kyoto Station and send them to Osaka.",
          cutoff: "Counter by 2:00 PM", arrives: "Same day, Osaka City hotels", price: "¥2,400 booked ahead / ¥2,500 walk-in, per bag", url: "https://hands-free.kyoto.travel/service?lang=en",
          warn: "This counter has run on set dates only — check it is open on Jan 9." },
        { n: "Yamato TA-Q-BIN from the front desk", how: "The front desk fills in a waybill for you. Cheapest and very reliable.",
          cutoff: "Ask the front desk", arrives: "Usually the NEXT day", price: "≈ ¥2,000–2,600 per suitcase",
          warn: "You'd be without your bags on the night of Jan 9." }
      ] },
    { id: "osaka-kix", day: "day-6", date: "2027-01-12", optional: true, title: "Osaka hotel → Kansai Airport", from: "osaka", to: "kix",
      need: ["Book at least 1 day ahead (by Jan 11).", "Your flight number and departure time (19:00).", "Keep anything you need for the day in your day bag."],
      options: [
        { n: "Airporter — hotel to KIX", rec: true, how: "Leave bags at the Osaka hotel front desk; collect them at the JAL ABC counter in KIX before check-in.",
          cutoff: "Front desk by 9:00 AM", arrives: "Same day, JAL ABC counter at KIX", price: "≈ US$14 per bag", url: "https://www.veltra.com/en/asia/japan/osaka/a/186371" }
      ] }
  ],

  /* "Show the driver / staff" cards: big Japanese text to hold up. */
  jpCards: [
    { cat: "Taxi", en: "Please take me to this address.", jp: "この住所までお願いします。", ro: "Kono jūsho made onegaishimasu." },
    { cat: "Taxi", en: "Could you call a taxi for us?", jp: "タクシーを呼んでいただけますか？", ro: "Takushī o yonde itadakemasu ka?" },
    { cat: "Hotel", en: "A courier (Airporter) will collect our luggage today.", jp: "本日、宅配業者（Airporter）が荷物を受け取りに来ます。よろしくお願いします。", ro: "Honjitsu, takuhai gyōsha (Airporter) ga nimotsu o uketori ni kimasu. Yoroshiku onegaishimasu." },
    { cat: "Hotel", en: "We sent our luggage by delivery. Has it arrived?", jp: "荷物を宅配で送りました。届いていますか？", ro: "Nimotsu o takuhai de okurimashita. Todoite imasu ka?" },
    { cat: "Hotel", en: "Could you keep our luggage until this afternoon?", jp: "午後まで荷物を預かっていただけますか？", ro: "Gogo made nimotsu o azukatte itadakemasu ka?" },
    { cat: "Hotel", en: "We have a reservation.", jp: "予約しています。", ro: "Yoyaku shite imasu." },
    { cat: "Food", en: "Two people, please.", jp: "二人です。", ro: "Futari desu." },
    { cat: "Food", en: "Do you have an English menu?", jp: "英語のメニューはありますか？", ro: "Eigo no menyū wa arimasu ka?" },
    { cat: "Food", en: "Two tsukemen, please.", jp: "つけ麺を二つお願いします。", ro: "Tsukemen o futatsu onegaishimasu." },
    { cat: "Food", en: "The check, please.", jp: "お会計をお願いします。", ro: "Okaikei o onegaishimasu." },
    { cat: "Food", en: "Can I pay by card?", jp: "カードで払えますか？", ro: "Kādo de haraemasu ka?" },
    { cat: "Getting around", en: "Where is the toilet?", jp: "トイレはどこですか？", ro: "Toire wa doko desu ka?" },
    { cat: "Getting around", en: "Could you take our photo?", jp: "写真を撮っていただけますか？", ro: "Shashin o totte itadakemasu ka?" },
    { cat: "Help", en: "I'm lost. Could you help me?", jp: "道に迷いました。助けていただけますか？", ro: "Michi ni mayoimashita. Tasukete itadakemasu ka?" },
    { cat: "Help", en: "Please call an ambulance.", jp: "救急車を呼んでください。", ro: "Kyūkyūsha o yonde kudasai." }
  ],

  mustBuy: [
    { n: "Yatsuhashi", where: "Honke Nishio — Sannenzaka (Day 1)", c: [700, 1500], note: "Kyoto's cinnamon mochi sweet. Unbaked (nama) keeps ~1 week." },
    { n: "Shichimi spice", where: "Shichimiya Honpo — Sannenzaka (Day 1)", c: [700, 1500] },
    { n: "Uji matcha & matcha sweets", where: "Kyoto — Gion Tsujiri, Nishiki Market", c: [1000, 3000] },
    { n: "Ghibli goods", where: "Donguri Kyowakoku — Sannenzaka (Day 1)", c: [1000, 5000] },
    { n: "Daruma doll (winning-luck charm)", where: "Katsuō-ji, Minoh (Day 5)", c: [500, 3000], note: "Make a wish and paint in one eye; paint the other when it comes true." },
    { n: "Japan-only KitKats & snacks", where: "Don Quijote Dotonbori", c: [500, 2000] },
    { n: "Drugstore skincare", where: "Shinsaibashi drugstores (tax-free)", c: [1000, 5000] },
    { n: "Rikuro's cheesecake", where: "Namba / Shinsaibashi", c: [1000, 1200], note: "Eat it in Osaka — best warm." },
    { n: "551 Hōrai butaman", where: "Namba", c: [500, 1000], note: "Eat in Japan. The Philippines restricts bringing pork products home — don't pack them." }
  ],

  packing: [
    "Passport + Visit Japan Web QR codes",
    "Book luggage delivery for Jan 9 (Kyoto → Osaka) at least a day ahead",
    "Book teamLab Biovortex Kyoto tickets for Sat Jan 9, 9:30–10:00 slot (teamlab.art/e/kyoto)",
    "Yen cash (many small shops are cash-only) + coin purse",
    "ICOCA / Suica in phone wallet",
    "eSIM or pocket Wi-Fi",
    "Thermal top & leggings (Heattech)",
    "Down / puffer jacket",
    "Scarf, gloves, beanie",
    "Slip-on walking shoes",
    "Small towel / handkerchief (many restrooms have no towels)",
    "Small bag for trash (few public bins)",
    "Power bank",
    "Plug adapter check: Japan uses type A, 100 V",
    "Medicines & lip balm (it's dry)"
  ],

  phrases: [
    ["Thank you", "Arigatou gozaimasu"],
    ["Excuse me / sorry", "Sumimasen"],
    ["Check, please", "Okaikei onegaishimasu"],
    ["Two people", "Futari desu"],
    ["Where is …?", "… wa doko desu ka?"],
    ["Can I pay by card?", "Kaado de ii desu ka?"]
  ],

  emergency: [
    ["Police", "110"], ["Ambulance / fire", "119"],
    ["Japan Visitor Hotline (24 h, English)", "+81 50-3816-2787"],
    ["Philippine Embassy Tokyo", "+81 3-5562-1600"],
    ["Philippine Consulate Osaka", "+81 6-6910-7881"]
  ]
};
