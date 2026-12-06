"use client";

import { useLang } from "@/lib/lang";
import { CONSENT_VERSION } from "@nis-activity/shared";

// Plain-language notice written in the spirit of India's Digital Personal Data Protection Act, 2023.
// CONTACT placeholder: replace with the institute's grievance/data contact before launch.
const CONTACT = "[NIS data contact: email / phone to be added]";

type Section = { h: string; p: string[] };

const EN: { title: string; intro: string; sections: Section[] } = {
  title: "Privacy notice",
  intro:
    "This notice explains what the National Institute of Siddha (NIS) collects through this registration form, why, and what your rights are.",
  sections: [
    {
      h: "What we collect",
      p: [
        "Your qualification, register or ID number, title, gender, full name, age, mobile number, working email ID, type of service, and your state, district and taluk/village name.",
        "A recent photo of your face.",
        "We do not collect Aadhaar, date of birth, your house address or any health information.",
      ],
    },
    {
      h: "Why we collect it",
      p: [
        "To invite you to Siddha events, camps and programmes near you.",
        "To create your account in the future Siddha events app. You will log in with the mobile number you give here.",
      ],
    },
    {
      h: "Your photo",
      p: [
        "Your photo is used only to show your profile in the future events app and for identity checks at events.",
        "It is stored privately in India and is never made public. Location data (GPS) inside the photo file is removed before it is stored.",
        "Your photo is deleted when you ask us to delete your data.",
      ],
    },
    {
      h: "Who controls your data",
      p: [
        "The National Institute of Siddha, Tambaram Sanatorium, Chennai, is responsible for your data (the Data Fiduciary).",
        "Aarvan Labs builds and maintains this system for NIS and works only on NIS's instructions.",
      ],
    },
    {
      h: "Where it is stored and who sees it",
      p: [
        "Your data is stored on servers in India (Mumbai region).",
        "Only authorised NIS staff can see it, using two-step login. Every access to the data is logged.",
        "Your data will never be sold, and will not be shared with anyone for marketing.",
      ],
    },
    {
      h: "Your rights",
      p: [
        "You can ask to see, correct or delete your data, or withdraw your consent, at any time. Withdrawing consent means we will stop inviting you and delete your record.",
        `To make a request, contact: ${CONTACT}. Please mention your confirmation ID (for example NIS-26-XXXXX).`,
      ],
    },
    { h: "Age", p: ["Registration is open only to people aged 18 and above."] },
  ],
};

const TA: typeof EN = {
  title: "தனியுரிமை அறிவிப்பு",
  intro:
    "இந்தப் பதிவுப் படிவத்தின் மூலம் தேசிய சித்த மருத்துவ நிறுவனம் (NIS) எந்தத் தகவல்களைச் சேகரிக்கிறது, ஏன் சேகரிக்கிறது, உங்கள் உரிமைகள் என்ன என்பதை இந்த அறிவிப்பு விளக்குகிறது.",
  sections: [
    {
      h: "நாங்கள் சேகரிப்பவை",
      p: [
        "உங்கள் தகுதி, பதிவு அல்லது அடையாள எண், முன்னொட்டு, பாலினம், முழுப் பெயர், வயது, கைப்பேசி எண், பணி மின்னஞ்சல், பணி வகை, மற்றும் உங்கள் மாநிலம், மாவட்டம், வட்டம்/கிராமத்தின் பெயர்.",
        "உங்கள் முகம் தெரியும் சமீபத்திய புகைப்படம்.",
        "ஆதார், பிறந்த தேதி, வீட்டு முகவரி அல்லது உடல்நலத் தகவல் எதையும் நாங்கள் சேகரிப்பதில்லை.",
      ],
    },
    {
      h: "ஏன் சேகரிக்கிறோம்",
      p: [
        "உங்கள் அருகில் நடைபெறும் சித்த நிகழ்வுகள், முகாம்கள், நிகழ்ச்சிகளுக்கு உங்களை அழைப்பதற்காக.",
        "எதிர்கால சித்த நிகழ்வுகள் செயலியில் உங்கள் கணக்கை உருவாக்குவதற்காக. இங்கு நீங்கள் தரும் கைப்பேசி எண்ணைக் கொண்டு உள்நுழைவீர்கள்.",
      ],
    },
    {
      h: "உங்கள் புகைப்படம்",
      p: [
        "உங்கள் புகைப்படம், எதிர்கால நிகழ்வுகள் செயலியில் உங்கள் சுயவிவரத்தைக் காட்டவும், நிகழ்வுகளில் அடையாளச் சரிபார்ப்புக்கும் மட்டுமே பயன்படுத்தப்படும்.",
        "அது இந்தியாவில் தனிப்பட்ட முறையில் சேமிக்கப்படும்; ஒருபோதும் பொதுவில் வெளியிடப்படாது. புகைப்படக் கோப்பில் உள்ள இருப்பிடத் தகவல் (GPS) சேமிக்கும் முன் நீக்கப்படும்.",
        "உங்கள் தரவை நீக்குமாறு நீங்கள் கேட்கும்போது, உங்கள் புகைப்படமும் நீக்கப்படும்.",
      ],
    },
    {
      h: "உங்கள் தரவுக்குப் பொறுப்பானவர்",
      p: [
        "தேசிய சித்த மருத்துவ நிறுவனம், தாம்பரம் சானடோரியம், சென்னை, உங்கள் தரவுக்குப் பொறுப்பாகும் (தரவு நம்பிக்கையாளர்).",
        "Aarvan Labs இந்த அமைப்பை NIS-க்காக உருவாக்கிப் பராமரிக்கிறது; NIS-இன் அறிவுறுத்தல்களின்படி மட்டுமே செயல்படுகிறது.",
      ],
    },
    {
      h: "எங்கே சேமிக்கப்படுகிறது, யார் பார்க்கலாம்",
      p: [
        "உங்கள் தரவு இந்தியாவில் உள்ள சேவையகங்களில் (மும்பை பகுதி) சேமிக்கப்படுகிறது.",
        "இரண்டு-படி உள்நுழைவுடன், அங்கீகரிக்கப்பட்ட NIS பணியாளர்கள் மட்டுமே அதைப் பார்க்க முடியும். தரவை அணுகும் ஒவ்வொரு முறையும் பதிவு செய்யப்படுகிறது.",
        "உங்கள் தரவு ஒருபோதும் விற்கப்படாது; விளம்பர நோக்கத்திற்காக யாருடனும் பகிரப்படாது.",
      ],
    },
    {
      h: "உங்கள் உரிமைகள்",
      p: [
        "உங்கள் தரவைப் பார்க்க, திருத்த, நீக்க அல்லது உங்கள் ஒப்புதலைத் திரும்பப் பெற எப்போது வேண்டுமானாலும் கேட்கலாம். ஒப்புதலைத் திரும்பப் பெற்றால், உங்களை அழைப்பதை நிறுத்தி, உங்கள் பதிவை நீக்குவோம்.",
        `கோரிக்கை வைக்க, தொடர்பு கொள்ளவும்: ${CONTACT}. உங்கள் உறுதிப்படுத்தல் எண்ணைக் (எ.கா. NIS-26-XXXXX) குறிப்பிடவும்.`,
      ],
    },
    { h: "வயது", p: ["18 வயது மற்றும் அதற்கு மேற்பட்டவர்கள் மட்டுமே பதிவு செய்ய முடியும்."] },
  ],
};

export function PrivacyNotice() {
  const { lang } = useLang();
  const c = lang === "ta" ? TA : EN;
  return (
    <article className="rounded-3xl border border-ivory-dark bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-herb-900">{c.title}</h1>
      <p className="mt-3 text-herb-800">{c.intro}</p>
      {c.sections.map((s) => (
        <section key={s.h} className="mt-6">
          <h2 className="text-lg font-semibold text-herb-800">{s.h}</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-herb-900">
            {s.p.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 border-t border-ivory-dark pt-4 text-sm text-herb-800/70">
        {lang === "ta" ? "ஒப்புதல் பதிப்பு" : "Consent version"}: {CONSENT_VERSION} ·{" "}
        {lang === "ta" ? "இந்திய டிஜிட்டல் தனிநபர் தரவுப் பாதுகாப்புச் சட்டம், 2023-இன் அடிப்படையில்" : "Written in the spirit of India's Digital Personal Data Protection Act, 2023"}
      </p>
      <a href="/" className="mt-6 inline-block font-semibold text-herb-700 underline">
        ← {lang === "ta" ? "பதிவுக்குத் திரும்பு" : "Back to registration"}
      </a>
    </article>
  );
}
