export type Lang = 'en' | 'hi';

const en = {
  tagline: 'How close was that?',
  intro: 'Film a school gate for a few minutes. HalfSecond spots every near-miss between a person and a vehicle, then tells you what to fix.',
  film: 'Film the gate', upload: 'Use a video', example: 'See an example',
  how: 'How to film',
  how1: 'Rest the phone on a wall, window or balcony so it stays still.',
  how2: 'Aim from the side so you can see feet and wheels. Do not film straight down.',
  how3: 'Film for 5 minutes or more when school starts or ends.',
  private: 'The video never leaves your phone. Nothing is uploaded. Pictures in the results blur the faces of people the app detects.',
  permission: 'Filming near a school? Ask the school first.',
  past: 'Your past checks', noPlace: 'Unnamed place', remove: 'Delete', removeAsk: 'Delete this check?',
  exampleTag: 'Example',
  loading: 'Getting ready', loadingNote: 'First time only. After this it works without internet.',
  analysing: 'Checking the video', filming: 'Filming', exampleRun: 'Simulated school gate',
  stop: 'Stop and see results', cancel: 'Cancel',
  people: 'people', vehicles: 'vehicles', nearMisses: 'near-misses',
  keepStill: 'Keep the phone still',
  tooClose: 'Too close', secondsApart: '{gap} s apart',
  light: 'Light version', lightNote: 'Smaller download and faster on older phones, but it misses more people and cyclists.',
  score: 'Gate score', outOf: 'out of 100',
  vDanger: 'Dangerous', vWork: 'Needs work', vOk: 'Fairly calm', vCalm: 'Calm', vEarly: 'Too early to say',
  sumNone: 'No near-misses in {min}. {people} people and {vehicles} moving vehicles passed.',
  sumOne: '1 near-miss in {min}. {people} people and {vehicles} moving vehicles passed.',
  sumMany: '{n} near-misses in {min}. {people} people and {vehicles} moving vehicles passed.',
  early: 'Early reading. For a score you can rely on, film at least 3 minutes with 30 people.',
  noScore: 'Not enough was seen to give a score. Film for at least 3 minutes, when 30 or more people pass.',
  noFixYet: 'Film for longer and the fixes for this road will appear here.',
  minutes: '{n} minutes', minute1: '1 minute', secondsN: '{n} seconds',
  ruler: 'How close they came', rulerEnds: 'same moment|3 seconds apart',
  rulerNote: 'Each mark is one near-miss: the time between a person and a vehicle using the same spot.',
  event: 'A {vehicle} at about {speed} km/h came within {gap} of {who}.',
  eventZero: 'A {vehicle} at about {speed} km/h brushed past {who}.',
  onePerson: 'a person', nPeople: '{n} people', sec: '{n} seconds',
  car: 'car', bus: 'bus', truck: 'truck', motorcycle: 'two-wheeler', bicycle: 'bicycle', person: 'person',
  replay: 'Play again', map: 'The road from above', mapNote: 'Pale lines show where vehicles drove. Circles mark near-misses.',
  fixes: 'What to fix first',
  fix_slow: 'Slow vehicles down before the gate', fixw_slow: 'Most vehicles here stay under about {speed} km/h, so some are faster. Experts recommend 30 km/h or less where children walk. Ask for a speed breaker or rumble strips.',
  fix_zebra: 'Paint a zebra crossing where people cross', fixw_zebra: '{n} of {total} near-misses happened within a few steps of each other. In a study of 30 Canadian school crossings, those with zebra stripes had 56% fewer near-misses with turning vehicles.',
  fix_warden: 'Put a trained adult at the gate', fixw_warden: 'This can start tomorrow. One person with a stop sign can hold traffic while children cross.',
  fix_heavy: 'Keep trucks and buses away at school times', fixw_heavy: 'Heavy vehicles were involved in {n} of the near-misses. Ask the traffic police for a no-entry window when school starts and ends.',
  fix_bikes: 'Give two-wheelers their own side', fixw_bikes: '{n} of {total} near-misses involved two-wheelers. A line of cones or barricades keeps them away from walkers.',
  fix_stagger: 'Let classes out a few minutes apart', fixw_stagger: 'Up to {n} people were on the road at once. Smaller groups mean fewer children pushed into traffic.',
  fix_signs: 'Put up school zone signs', fixw_signs: 'In the same Canadian study, crossings without school or speed signs had a 67% higher near-miss rate.',
  free: 'Free', low: 'Low cost', medium: 'Medium cost',
  noFix: 'Nothing urgent showed up. Check again at a busier time to be sure.',
  compare: 'Before and after', before: 'Before', now: 'Now', per100: 'near-misses per 100 people',
  better: 'Better since {date}.', worse: 'Worse since {date}.', sameAs: 'About the same as {date}.',
  compareNote: 'Name this place to compare it with later checks.',
  place: 'Name of this place', placeHint: 'For example: Main gate, afternoon',
  share: 'Share the result', letter: 'Copy a letter to the authorities', copied: 'Letter copied', again: 'Check again', home: 'Home',
  trust: 'How sure is this?',
  trust1: 'Distances and speeds are estimates, worked out from how tall people look in the picture. Expect them to be roughly right, not exact.',
  trust2: 'It can miss people hidden behind others, and it may mislabel an auto-rickshaw as a car or truck.',
  trust3: 'It counts near-misses. It does not predict how many crashes will happen.',
  roughDist: 'Few people were seen at different distances, so speeds here are rougher than usual.',
  simulated: 'This example is a simulation, not a real school.',
  errCamera: 'The camera could not be opened. Allow camera access in your browser settings, or use a video instead.',
  errVideo: 'This video could not be opened. Try one recorded by your phone camera (MP4 or MOV).',
  errModel: 'The detector could not start. Check your internet connection for the first use, then try again.',
  errEmpty: 'No people or moving vehicles were found. Film closer to the road, in daylight, with feet and wheels in view.',
  retry: 'Try again', lang: 'हिन्दी',
  letterText: `Subject: Dangerous traffic at {place}

Respected Sir or Madam,

On {date} we checked road safety at {place} for {min}. In that time {people} people and {vehicles} moving vehicles passed, and we recorded {n} near-misses. In {danger} of them, a vehicle and a person came dangerously close to the same spot at the same time.

We request these steps:
{fixes}

These figures are estimates from video analysed with HalfSecond. We would be glad to show you the spot and check it again after changes are made.

Yours faithfully,`,
};

const hi: typeof en = {
  tagline: 'कितने पास से निकला?',
  intro: 'स्कूल गेट का कुछ मिनट वीडियो बनाइए। HalfSecond हर वह पल ढूँढता है जब कोई गाड़ी किसी के बहुत पास से निकली, और बताता है कि क्या ठीक करना है।',
  film: 'गेट का वीडियो बनाएँ', upload: 'वीडियो चुनें', example: 'उदाहरण देखें',
  how: 'वीडियो कैसे बनाएँ',
  how1: 'फ़ोन को दीवार, खिड़की या बालकनी पर टिकाएँ ताकि वह हिले नहीं।',
  how2: 'बगल से वीडियो बनाएँ ताकि पैर और पहिए दिखें। सीधे ऊपर से नीचे की ओर न बनाएँ।',
  how3: 'स्कूल खुलने या छूटने के समय कम से कम 5 मिनट बनाएँ।',
  private: 'वीडियो आपके फ़ोन से बाहर नहीं जाता। कुछ भी अपलोड नहीं होता। नतीजों की तस्वीरों में पहचाने गए लोगों के चेहरे धुंधले कर दिए जाते हैं।',
  permission: 'स्कूल के पास वीडियो बनाने से पहले स्कूल से अनुमति लें।',
  past: 'पिछली जाँचें', noPlace: 'बिना नाम की जगह', remove: 'हटाएँ', removeAsk: 'यह जाँच हटाएँ?',
  exampleTag: 'उदाहरण',
  loading: 'तैयारी हो रही है', loadingNote: 'सिर्फ़ पहली बार। इसके बाद बिना इंटरनेट के चलेगा।',
  analysing: 'वीडियो की जाँच', filming: 'वीडियो बन रहा है', exampleRun: 'नकली स्कूल गेट (सिमुलेशन)',
  stop: 'रोकें और नतीजा देखें', cancel: 'रद्द करें',
  people: 'लोग', vehicles: 'गाड़ियाँ', nearMisses: 'बाल-बाल बचे',
  keepStill: 'फ़ोन को स्थिर रखें',
  tooClose: 'बहुत पास', secondsApart: '{gap} सेकंड का फ़ासला',
  light: 'हल्का संस्करण', lightNote: 'छोटा डाउनलोड और पुराने फ़ोन पर तेज़, लेकिन यह ज़्यादा लोगों और साइकिल सवारों को छोड़ देता है।',
  score: 'गेट स्कोर', outOf: '100 में से',
  vDanger: 'ख़तरनाक', vWork: 'सुधार चाहिए', vOk: 'काफ़ी ठीक', vCalm: 'शांत', vEarly: 'अभी कहना जल्दबाज़ी है',
  sumNone: '{min} में कोई बाल-बाल बचने की घटना नहीं। {people} लोग और {vehicles} चलती गाड़ियाँ गुज़रीं।',
  sumOne: '{min} में 1 बार कोई बाल-बाल बचा। {people} लोग और {vehicles} चलती गाड़ियाँ गुज़रीं।',
  sumMany: '{min} में {n} बार लोग बाल-बाल बचे। {people} लोग और {vehicles} चलती गाड़ियाँ गुज़रीं।',
  noScore: 'स्कोर देने के लिए बहुत कम दिखा। कम से कम 3 मिनट का वीडियो बनाएँ, जब 30 या ज़्यादा लोग गुज़रें।',
  noFixYet: 'ज़्यादा देर वीडियो बनाएँ, तब इस सड़क के सुधार यहाँ दिखेंगे।',
  early: 'यह शुरुआती नतीजा है। भरोसेमंद स्कोर के लिए कम से कम 3 मिनट और 30 लोगों का वीडियो बनाएँ।',
  minutes: '{n} मिनट', minute1: '1 मिनट', secondsN: '{n} सेकंड',
  ruler: 'कितने पास आए', rulerEnds: 'एक ही पल|3 सेकंड का फ़ासला',
  rulerNote: 'हर निशान एक घटना है: एक ही जगह से व्यक्ति और गाड़ी के गुज़रने के बीच का समय।',
  event: 'लगभग {speed} km/h की रफ़्तार से {vehicle} और {who} के बीच सिर्फ़ {gap} का फ़ासला था।',
  eventZero: 'लगभग {speed} km/h की रफ़्तार से {vehicle} और {who} के बीच लगभग कोई फ़ासला नहीं था।',
  onePerson: 'एक व्यक्ति', nPeople: '{n} लोगों', sec: '{n} सेकंड',
  car: 'कार', bus: 'बस', truck: 'ट्रक', motorcycle: 'दोपहिया', bicycle: 'साइकिल', person: 'व्यक्ति',
  replay: 'फिर चलाएँ', map: 'ऊपर से सड़क', mapNote: 'हल्की लकीरें गाड़ियों का रास्ता हैं। गोले बाल-बाल बचने की जगह दिखाते हैं।',
  fixes: 'पहले क्या ठीक करें',
  fix_slow: 'गेट से पहले गाड़ियाँ धीमी कराएँ', fixw_slow: 'यहाँ ज़्यादातर गाड़ियाँ लगभग {speed} km/h तक चलती हैं और कुछ इससे तेज़। जहाँ बच्चे चलते हैं वहाँ विशेषज्ञ 30 km/h या कम की सलाह देते हैं। स्पीड ब्रेकर या रंबल स्ट्रिप की माँग करें।',
  fix_zebra: 'जहाँ लोग पार करते हैं वहाँ ज़ेबरा क्रॉसिंग बनवाएँ', fixw_zebra: '{total} में से {n} घटनाएँ लगभग एक ही जगह हुईं। कनाडा के 30 स्कूल क्रॉसिंग के अध्ययन में ज़ेबरा पट्टी वाली जगहों पर मुड़ती गाड़ियों से ऐसी घटनाएँ 56% कम थीं।',
  fix_warden: 'गेट पर एक प्रशिक्षित व्यक्ति खड़ा करें', fixw_warden: 'यह कल से ही शुरू हो सकता है। "रुकें" का बोर्ड लिए एक व्यक्ति बच्चों के पार करते समय गाड़ियाँ रोक सकता है।',
  fix_heavy: 'स्कूल के समय ट्रक और बस दूर रखें', fixw_heavy: 'भारी गाड़ियों वाली घटनाएँ: {n}। स्कूल खुलने और छूटने के समय नो-एंट्री के लिए ट्रैफ़िक पुलिस से कहें।',
  fix_bikes: 'दोपहिया के लिए अलग किनारा रखें', fixw_bikes: '{total} में से {n} घटनाओं में दोपहिया थे। कोन या बैरिकेड उन्हें पैदल लोगों से दूर रखते हैं।',
  fix_stagger: 'कक्षाओं को कुछ मिनट के अंतर से छोड़ें', fixw_stagger: 'एक समय में सड़क पर {n} तक लोग थे। छोटे समूह होंगे तो कम बच्चे गाड़ियों के बीच आएँगे।',
  fix_signs: 'स्कूल ज़ोन के बोर्ड लगवाएँ', fixw_signs: 'उसी अध्ययन में जिन क्रॉसिंग पर स्कूल या गति के बोर्ड नहीं थे, वहाँ ऐसी घटनाओं की दर 67% ज़्यादा थी।',
  free: 'मुफ़्त', low: 'कम ख़र्च', medium: 'मध्यम ख़र्च',
  noFix: 'कोई ज़रूरी ख़तरा नहीं दिखा। पक्का करने के लिए ज़्यादा भीड़ के समय फिर जाँचें।',
  compare: 'पहले और अब', before: 'पहले', now: 'अब', per100: 'घटनाएँ, हर 100 लोगों पर',
  better: '{date} से बेहतर।', worse: '{date} से ख़राब।', sameAs: 'लगभग {date} जैसा ही।',
  compareNote: 'आगे तुलना करने के लिए इस जगह का नाम लिखें।',
  place: 'जगह का नाम', placeHint: 'जैसे: मुख्य गेट, दोपहर',
  share: 'नतीजा शेयर करें', letter: 'अधिकारियों के लिए पत्र कॉपी करें', copied: 'पत्र कॉपी हो गया', again: 'फिर जाँचें', home: 'होम',
  trust: 'यह कितना सही है?',
  trust1: 'दूरी और रफ़्तार अनुमान हैं, जो तस्वीर में लोगों की ऊँचाई से निकाले गए हैं। ये लगभग सही होंगे, बिल्कुल सटीक नहीं।',
  trust2: 'दूसरों के पीछे छिपे लोग छूट सकते हैं और ऑटो-रिक्शा को कार या ट्रक समझा जा सकता है।',
  trust3: 'यह बाल-बाल बचने की घटनाएँ गिनता है। यह नहीं बताता कि कितनी दुर्घटनाएँ होंगी।',
  roughDist: 'अलग-अलग दूरी पर कम लोग दिखे, इसलिए यहाँ रफ़्तार का अनुमान कम सटीक है।',
  simulated: 'यह उदाहरण एक सिमुलेशन है, असली स्कूल नहीं।',
  errCamera: 'कैमरा नहीं खुल सका। ब्राउज़र की सेटिंग में कैमरे की अनुमति दें या वीडियो चुनें।',
  errVideo: 'यह वीडियो नहीं खुल सका। फ़ोन के कैमरे से बना MP4 या MOV वीडियो आज़माएँ।',
  errModel: 'पहचान शुरू नहीं हो सकी। पहली बार के लिए इंटरनेट जाँचें और फिर कोशिश करें।',
  errEmpty: 'कोई व्यक्ति या चलती गाड़ी नहीं मिली। दिन की रोशनी में, सड़क के पास से, पैर और पहिए दिखाते हुए वीडियो बनाएँ।',
  retry: 'फिर कोशिश करें', lang: 'English',
  letterText: `विषय: {place} पर ख़तरनाक यातायात

महोदय/महोदया,

{date} को हमने {place} पर {min} तक सड़क सुरक्षा की जाँच की। इस दौरान {people} लोग और {vehicles} चलती गाड़ियाँ गुज़रीं और {n} बार लोग बाल-बाल बचे। इनमें से {danger} बार गाड़ी और व्यक्ति लगभग एक ही समय पर एक ही जगह के ख़तरनाक रूप से पास थे।

हमारा अनुरोध है कि ये क़दम उठाए जाएँ:
{fixes}

ये आँकड़े HalfSecond से जाँचे गए वीडियो पर आधारित अनुमान हैं। हम आपको वह जगह दिखाने और बदलाव के बाद फिर जाँच करने के लिए तैयार हैं।

भवदीय,`,
};

const all = { en, hi };
export type Key = keyof typeof en;
let lang: Lang = (() => { try { const s = localStorage.getItem('halfsecond.lang'); if (s === 'en' || s === 'hi') return s; } catch { /* private mode */ } return navigator.language?.startsWith('hi') ? 'hi' : 'en'; })();
document.documentElement.lang = lang;

export const getLang = () => lang;
export function setLang(l: Lang) { lang = l; document.documentElement.lang = l; try { localStorage.setItem('halfsecond.lang', l); } catch { /* private mode */ } }
export function t(key: Key, vars: Record<string, string | number> = {}): string {
  return all[lang][key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
}
export const date = (ms: number) => new Date(ms).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const duration = (min: number) => min * 60 < 55 ? t('secondsN', { n: Math.round(min * 60) }) : Math.round(min) <= 1 ? t('minute1') : t('minutes', { n: Math.round(min) });
