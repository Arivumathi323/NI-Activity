// Fuzzy matching of typed place names (English or Tamil, common variants) to DB ids.
// Pure functions: no I/O, unit-tested in test/locations.test.ts.

export type Place = { id: number; name: string; name_ta: string | null };
export type DistrictPlace = Place & { state_id: number };
export type Resolution<T> = { kind: "ok"; match: T } | { kind: "ambiguous"; candidates: T[] } | { kind: "none" };

/** canonical English name -> extra spellings (English and Tamil) */
const DISTRICT_ALIASES: Record<string, string[]> = {
  Chennai: ["madras", "மெட்ராஸ்", "சென்னப்பட்டணம்"],
  Tiruchirappalli: ["trichy", "tiruchi", "trichi", "tiruchy", "trichinopoly", "thiruchirappalli", "tiruchirapalli", "திருச்சி"],
  Tirunelveli: ["nellai", "tinnevelly", "thirunelveli", "நெல்லை"],
  Coimbatore: ["kovai", "cbe", "கோவை"],
  Thoothukudi: ["tuticorin", "thoothukkudi", "tutucorin"],
  Kancheepuram: ["kanchipuram", "kanchi", "conjeevaram", "காஞ்சி"],
  Kanyakumari: ["kanniyakumari", "kanyakumari", "nagercoil", "kumari", "cape comorin", "குமரி", "நாகர்கோவில்"],
  "The Nilgiris": ["nilgiris", "nilgiri", "ooty", "udhagamandalam", "ootacamund", "ஊட்டி"],
  Thanjavur: ["tanjore", "thanjai", "தஞ்சை"],
  Viluppuram: ["villupuram", "vilupuram"],
  Tiruppur: ["tirupur", "thiruppur"],
  Tiruvallur: ["thiruvallur", "tiruvalur"],
  Ramanathapuram: ["ramnad", "ramanathapuram", "ராமநாதபுரம்"],
  Sivaganga: ["sivagangai", "சிவகங்கை"],
  Tiruvarur: ["thiruvarur", "tiruvaroor"],
  Tiruvannamalai: ["thiruvannamalai", "tvmalai"],
  Tirupathur: ["tirupattur", "thirupathur", "thiruppathur"],
  Chengalpattu: ["chengalpet", "chingleput", "செங்கை"],
  Pudukkottai: ["pudukottai", "pudukkotai"],
  Nagapattinam: ["nagai", "negapatam"],
  Ranipet: ["ranipettai", "இராணிப்பேட்டை", "ராணிப்பேட்டை"],
  Ariyalur: ["ariyaloor"],
  Dharmapuri: ["dharumapuri", "தர்மபுரி"],
  Puducherry: ["pondicherry", "pondy", "puduchery", "புதுவை"],
  "Bengaluru Urban": ["bangalore", "bengaluru", "blr"],
  Mysuru: ["mysore"],
  Thiruvananthapuram: ["trivandrum", "tvm"],
  Ernakulam: ["kochi", "cochin"],
  Kozhikode: ["calicut"],
  Thrissur: ["trichur"],
  "Dakshina Kannada": ["mangalore", "mangaluru"],
  Visakhapatnam: ["vizag", "vishakapatnam"],
};

const STATE_ALIASES: Record<string, string[]> = {
  "Tamil Nadu": ["tn", "tamilnadu", "tamil nad", "தமிழகம்", "தமிழ்நாடு"],
  Kerala: ["kl", "keralam", "கேரளம்"],
  Karnataka: ["ka", "karnatak", "கர்நாடகம்"],
  "Andhra Pradesh": ["ap", "andhra", "ஆந்திரா", "ஆந்திரம்"],
  Telangana: ["ts", "telengana", "tg"],
  Puducherry: ["pondicherry", "pondy", "py", "புதுவை"],
  Delhi: ["new delhi", "ncr", "டில்லி"],
  Maharashtra: ["mh", "maharastra"],
  "Uttar Pradesh": ["up"],
};

// Tamil case endings to drop: "மதுரையில்" -> "மதுரை", "சென்னையிலிருந்து" -> "சென்னை"
const TAMIL_SUFFIXES = ["யிலிருந்து", "இலிருந்து", "ிலிருந்து", "லிருந்து", "யிலுள்ள", "ிலுள்ள", "யில", "இல", "ில", "க்கு", "வில", "மாவட்டத்தில", "மாவட்டம"];
const EN_SUFFIXES = [" district", " dist", " city", " town"];

/** lowercase, strip spaces/punctuation and the Tamil virama so spellings line up */
export function norm(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/்/g, "") // Tamil pulli
    .replace(/^the\s+/, "")
    .replace(/[^\p{L}\p{M}\p{N}]/gu, "");
}

function variants(text: string): string[] {
  let t = text.normalize("NFC").trim().toLowerCase();
  for (const s of EN_SUFFIXES) if (t.endsWith(s)) t = t.slice(0, -s.length);
  const base = norm(t);
  const out = new Set([base]);
  for (const s of TAMIL_SUFFIXES) {
    const n = norm(s);
    if (base.endsWith(n) && base.length - n.length >= 2) out.add(base.slice(0, -n.length));
  }
  return Array.from(out).filter(Boolean);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

function resolve<T extends Place>(text: string, places: T[], aliases: Record<string, string[]>): Resolution<T> {
  const vs = variants(text);
  if (!vs.length) return { kind: "none" };
  const keyed = places.map((p) => ({
    p,
    keys: [norm(p.name), p.name_ta ? norm(p.name_ta) : "", ...(aliases[p.name] ?? []).map(norm)].filter(Boolean),
  }));
  const uniq = (list: T[]) => Array.from(new Map(list.map((x) => [x.id, x])).values());
  const done = (list: T[]): Resolution<T> | null => {
    const u = uniq(list);
    if (u.length === 1) return { kind: "ok", match: u[0]! };
    if (u.length > 1) return { kind: "ambiguous", candidates: u.slice(0, 8) };
    return null;
  };

  // 1. exact
  const exact = done(keyed.filter((k) => k.keys.some((key) => vs.includes(key))).map((k) => k.p));
  if (exact) return exact;
  // 2. prefix (either way), at least 4 chars
  const prefix = done(
    keyed.filter((k) => k.keys.some((key) => vs.some((v) => v.length >= 4 && (key.startsWith(v) || (v.startsWith(key) && key.length >= 4))))).map((k) => k.p),
  );
  if (prefix) return prefix;
  // 3. small typos
  let best = Infinity;
  let hits: T[] = [];
  for (const k of keyed) {
    for (const key of k.keys) {
      for (const v of vs) {
        if (v.length < 5) continue;
        const d = levenshtein(v, key);
        const limit = v.length >= 9 ? 2 : 1;
        if (d <= limit) {
          if (d < best) {
            best = d;
            hits = [k.p];
          } else if (d === best) hits.push(k.p);
        }
      }
    }
  }
  return done(hits) ?? { kind: "none" };
}

export function resolveState(text: string, states: Place[]): Resolution<Place> {
  return resolve(text, states, STATE_ALIASES);
}

export function resolveDistrict(text: string, districts: DistrictPlace[], stateId?: number): Resolution<DistrictPlace> {
  return resolve(text, stateId ? districts.filter((d) => d.state_id === stateId) : districts, DISTRICT_ALIASES);
}
