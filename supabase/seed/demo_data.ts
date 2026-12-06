// Generates 800 realistic DEMO registrations (is_demo = true) as SQL:
//   npm run seed:demo        -> writes supabase/dist/demo_data.sql
// Then paste that file into the Supabase SQL editor (or run it with psql).
//
// Why a SQL file and not a direct insert? The only way to write registrations from code
// is the service-role key, and this project keeps that key out of every script and app.
//
// All data is fake: phones are a sequential +91 60000xxxxx block, register numbers start
// with DEMO-, emails are @example.com, and no photos are generated
// (photo_path = 'demo/placeholder'; the dashboard shows initials instead).
// Remove everything with supabase/seed/purge_demo.sql before launch.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const COUNT = Number(process.argv[2] ?? 800);

// deterministic PRNG so the demo looks the same every time
let seed = 20261207;
function rand() {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rand() * a.length)]!;
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
function weighted<T>(items: readonly (readonly [T, number])[]): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [v, w] of items) if ((r -= w) <= 0) return v;
  return items[items.length - 1]![0];
}

type Region = "tn" | "kl" | "ka" | "te" | "north";

// [state_id, district, weight, region]
const PLACES: [number, string, number, Region][] = [
  // Tamil Nadu ~75%
  [33, "Chennai", 90, "tn"], [33, "Madurai", 62, "tn"], [33, "Tirunelveli", 55, "tn"], [33, "Coimbatore", 50, "tn"],
  [33, "Kanyakumari", 48, "tn"], [33, "Chengalpattu", 30, "tn"], [33, "Tiruchirappalli", 25, "tn"], [33, "Salem", 20, "tn"],
  [33, "Thanjavur", 20, "tn"], [33, "Tenkasi", 16, "tn"], [33, "Thoothukudi", 16, "tn"], [33, "Virudhunagar", 14, "tn"],
  [33, "Dindigul", 14, "tn"], [33, "Erode", 12, "tn"], [33, "Tiruppur", 12, "tn"], [33, "Vellore", 12, "tn"],
  [33, "Kancheepuram", 12, "tn"], [33, "Tiruvallur", 12, "tn"], [33, "Cuddalore", 8, "tn"], [33, "Viluppuram", 8, "tn"],
  [33, "Ramanathapuram", 6, "tn"], [33, "Sivaganga", 6, "tn"], [33, "Pudukkottai", 6, "tn"], [33, "Theni", 6, "tn"],
  [33, "Namakkal", 5, "tn"], [33, "Karur", 4, "tn"], [33, "Nagapattinam", 4, "tn"], [33, "The Nilgiris", 4, "tn"],
  [33, "Krishnagiri", 3, "tn"], [33, "Dharmapuri", 3, "tn"], [33, "Tiruvannamalai", 3, "tn"], [33, "Tiruvarur", 3, "tn"],
  [33, "Mayiladuthurai", 2, "tn"], [33, "Ranipet", 2, "tn"], [33, "Tirupathur", 2, "tn"], [33, "Kallakurichi", 2, "tn"],
  [33, "Perambalur", 1, "tn"], [33, "Ariyalur", 1, "tn"],
  // Puducherry
  [34, "Puducherry", 28, "tn"], [34, "Karaikal", 6, "tn"],
  // Kerala
  [32, "Thiruvananthapuram", 30, "kl"], [32, "Ernakulam", 16, "kl"], [32, "Kozhikode", 8, "kl"], [32, "Thrissur", 8, "kl"], [32, "Palakkad", 8, "kl"],
  // Karnataka
  [29, "Bengaluru Urban", 28, "ka"], [29, "Mysuru", 10, "ka"], [29, "Dakshina Kannada", 6, "ka"],
  // Andhra Pradesh / Telangana
  [28, "Tirupati", 10, "te"], [28, "Chittoor", 8, "te"], [28, "Visakhapatnam", 5, "te"], [36, "Hyderabad", 8, "te"],
  // others
  [27, "Pune", 4, "north"], [27, "Mumbai Suburban", 3, "north"], [7, "South Delhi", 3, "north"], [9, "Varanasi", 2, "north"],
];

const TALUKS: Record<string, string[]> = {
  Chennai: ["Egmore", "Mylapore", "Tondiarpet", "Perambur", "Guindy", "Velachery", "Ambattur", "Madhavaram", "Sholinganallur", "Alandur", "Mambalam", "Purasawalkam"],
  Chengalpattu: ["Tambaram", "Pallavaram", "Chengalpattu", "Madurantakam", "Tirukazhukundram", "Vandalur"],
  Madurai: ["Madurai North", "Madurai South", "Melur", "Thirumangalam", "Usilampatti", "Vadipatti", "Peraiyur", "Thiruparankundram"],
  Tirunelveli: ["Tirunelveli", "Palayamkottai", "Ambasamudram", "Nanguneri", "Radhapuram", "Cheranmahadevi", "Manur"],
  Coimbatore: ["Coimbatore North", "Coimbatore South", "Pollachi", "Mettupalayam", "Sulur", "Annur", "Valparai", "Perur"],
  Kanyakumari: ["Agastheeswaram", "Thovalai", "Kalkulam", "Vilavancode", "Killiyoor", "Thiruvattar"],
  Tiruchirappalli: ["Srirangam", "Lalgudi", "Manapparai", "Thuraiyur", "Tiruchirappalli East"],
  Salem: ["Salem", "Attur", "Omalur", "Mettur", "Edappadi"],
  Thanjavur: ["Thanjavur", "Kumbakonam", "Pattukkottai", "Papanasam", "Orathanadu"],
  Vellore: ["Vellore", "Katpadi", "Gudiyatham", "Anaicut"],
  Erode: ["Erode", "Gobichettipalayam", "Bhavani", "Sathyamangalam", "Perundurai"],
  Tiruppur: ["Tiruppur North", "Avinashi", "Palladam", "Udumalaipettai", "Dharapuram"],
  Dindigul: ["Dindigul", "Palani", "Kodaikanal", "Oddanchatram", "Natham"],
  Thoothukudi: ["Thoothukudi", "Tiruchendur", "Kovilpatti", "Srivaikuntam"],
  Tenkasi: ["Tenkasi", "Sankarankovil", "Kadayanallur", "Alangulam", "Shencottai"],
  Virudhunagar: ["Virudhunagar", "Sivakasi", "Rajapalayam", "Aruppukottai", "Srivilliputhur"],
  Kancheepuram: ["Kancheepuram", "Sriperumbudur", "Uthiramerur", "Walajabad"],
  Tiruvallur: ["Tiruvallur", "Ponneri", "Poonamallee", "Tiruttani", "Avadi"],
  Cuddalore: ["Cuddalore", "Chidambaram", "Virudhachalam", "Panruti"],
  Viluppuram: ["Viluppuram", "Tindivanam", "Gingee", "Vanur"],
  Puducherry: ["Puducherry", "Villianur", "Bahour", "Ozhukarai"],
  Karaikal: ["Karaikal", "Thirunallar"],
  Thiruvananthapuram: ["Thiruvananthapuram", "Neyyattinkara", "Nedumangad", "Attingal"],
  Ernakulam: ["Kochi", "Aluva", "Muvattupuzha", "Kanayannur"],
  Kozhikode: ["Kozhikode", "Vadakara", "Koyilandy"],
  Thrissur: ["Thrissur", "Chalakudy", "Kodungallur"],
  Palakkad: ["Palakkad", "Chittur", "Ottapalam"],
  "Bengaluru Urban": ["Bengaluru North", "Bengaluru South", "Anekal", "Yelahanka"],
  Mysuru: ["Mysuru", "Nanjangud", "Hunsur"],
  "Dakshina Kannada": ["Mangaluru", "Puttur", "Bantwal"],
  Tirupati: ["Tirupati Urban", "Srikalahasti", "Renigunta"],
  Chittoor: ["Chittoor", "Kuppam", "Palamaner"],
  Visakhapatnam: ["Visakhapatnam Urban", "Bheemunipatnam"],
  Hyderabad: ["Secunderabad", "Charminar", "Khairatabad", "Ameerpet"],
  Pune: ["Haveli", "Pune City"],
  "Mumbai Suburban": ["Andheri", "Borivali", "Kurla"],
  "South Delhi": ["Hauz Khas", "Saket", "Mehrauli"],
  Varanasi: ["Varanasi", "Pindra"],
};

const NAMES: Record<Region, { m: string[]; f: string[]; last: string[]; initials?: boolean }> = {
  tn: {
    m: ["Arun", "Karthik", "Senthil", "Murugan", "Vignesh", "Saravanan", "Prakash", "Balaji", "Dinesh", "Ganesh", "Hari", "Kumaran", "Manikandan", "Naveen", "Rajesh", "Sathish", "Suresh", "Velmurugan", "Vijay", "Ashwin", "Bharath", "Elango", "Gokul", "Jeeva", "Kathiresan", "Mohan", "Pandian", "Ramesh", "Selvam", "Thirumalai", "Arumugam", "Ilango", "Sundar", "Muthu", "Siva", "Anbu"],
    f: ["Priya", "Lakshmi", "Kavitha", "Divya", "Meena", "Revathi", "Anitha", "Deepa", "Gayathri", "Janani", "Kalaiselvi", "Malathi", "Nandhini", "Pavithra", "Sangeetha", "Sowmya", "Tamilselvi", "Vaishnavi", "Yamuna", "Abirami", "Bhuvana", "Dharani", "Indhu", "Keerthana", "Mahalakshmi", "Nithya", "Preethi", "Ranjani", "Shalini", "Thenmozhi", "Uma", "Vasuki", "Selvi", "Kanimozhi"],
    last: ["Ramasamy", "Subramanian", "Krishnan", "Rajendran", "Palanisamy", "Murugesan", "Shanmugam", "Natarajan", "Ganesan", "Velusamy", "Chandrasekaran", "Annamalai", "Sivakumar", "Perumal", "Kannan"],
    initials: true,
  },
  kl: {
    m: ["Anoop", "Arjun", "Bijoy", "Jithin", "Rahul", "Sreejith", "Vishnu", "Abhilash", "Akhil", "Midhun"],
    f: ["Anjali", "Aswathy", "Devika", "Lekshmi", "Neethu", "Reshma", "Sruthi", "Athira", "Gopika"],
    last: ["Nair", "Menon", "Pillai", "Kurup", "Varghese", "Thomas", "Joseph", "Panicker", "Warrier"],
  },
  ka: {
    m: ["Ravi", "Manjunath", "Prasanna", "Shivakumar", "Nagaraj", "Kiran", "Sunil"],
    f: ["Kavya", "Shruthi", "Rashmi", "Pooja", "Sahana", "Spoorthi"],
    last: ["Gowda", "Rao", "Hegde", "Shetty", "Bhat", "Kulkarni"],
  },
  te: {
    m: ["Srinivas", "Venkatesh", "Ravi Teja", "Sai Kiran", "Mahesh", "Harish"],
    f: ["Sravani", "Lavanya", "Sirisha", "Keerthi", "Bhavana", "Swathi"],
    last: ["Reddy", "Naidu", "Chowdary", "Varma", "Rao"],
  },
  north: {
    m: ["Amit", "Rohit", "Sandeep", "Vikas"],
    f: ["Neha", "Pooja", "Sneha", "Ritu"],
    last: ["Sharma", "Patil", "Joshi", "Verma", "Mishra"],
  },
};

const QUALS = [
  ["ug_student", 35], ["pg_student", 22], ["doctor_bsms", 20], ["md_siddha", 12], ["phd", 4], ["volunteer", 7],
] as const;
const AGE_RANGE: Record<string, [number, number]> = {
  ug_student: [18, 24], pg_student: [23, 32], doctor_bsms: [24, 62], md_siddha: [28, 65], phd: [30, 65], volunteer: [18, 60],
};
const QUAL_CODE: Record<string, string> = {
  ug_student: "UG", pg_student: "PG", doctor_bsms: "DR", md_siddha: "MD", phd: "PHD", volunteer: "VOL",
};
const OTHER_SERVICES = ["Private practice", "Private hospital", "Siddha college faculty", "Research institute", "Wellness centre", "NGO"];

const q = (s: string | null) => (s === null ? "null" : `'${s.replace(/'/g, "''")}'`);

const rows: string[] = [];
const usedEmails = new Set<string>();
for (let i = 0; i < COUNT; i++) {
  const [stateId, district, , region] = weighted(PLACES.map((p) => [p, p[2]] as const));
  const qual = weighted(QUALS);
  const gender = weighted([["female", 54], ["male", 44], ["other", 1], ["prefer_not_to_say", 1]] as const);
  const names = NAMES[region];
  const first = gender === "male" ? pick(names.m) : gender === "female" ? pick(names.f) : pick([...names.m, ...names.f]);
  const lastWord = pick(names.last);
  const fullName = names.initials && rand() < 0.55 ? `${first} ${lastWord[0]}` : `${first} ${lastWord}`;
  const [aLo, aHi] = AGE_RANGE[qual]!;
  const age = int(aLo, aHi);

  const isDoctorish = qual === "doctor_bsms" || qual === "md_siddha" || qual === "phd";
  let title: string;
  if (isDoctorish) title = rand() < 0.85 ? "dr" : gender === "female" ? (age > 28 ? "mrs" : "ms") : "mr";
  else if (gender === "female") title = age > 27 && rand() < 0.5 ? "mrs" : "ms";
  else if (gender === "male") title = "mr";
  else title = pick(["mr", "ms"]);

  let service = "not_applicable";
  let serviceOther: string | null = null;
  if (isDoctorish) {
    service = weighted([["state_govt", 45], ["central_govt", 15], ["others", 40]] as const);
    if (service === "others") serviceOther = pick(OTHER_SERVICES);
  }

  const taluk = pick(TALUKS[district] ?? [district]);
  const phone = `+9160000${String(i).padStart(5, "0")}`;
  const regNo = `DEMO-${QUAL_CODE[qual]}-${String(10000 + i)}`;
  let email = `${first.toLowerCase().replace(/[^a-z]/g, "")}.${lastWord.toLowerCase().replace(/[^a-z]/g, "")}${int(1, 999)}@example.com`;
  while (usedEmails.has(email)) email = email.replace("@", `${int(0, 9)}@`);
  usedEmails.add(email);

  // spread over the last 10 days, a little heavier towards recent days, Indian daytime hours
  const daysAgo = Math.floor(Math.pow(rand(), 1.4) * 10);
  const minutesAgo = daysAgo * 1440 + int(0, 13 * 60);
  const regCode = `NIS-26-D${i.toString(36).toUpperCase().padStart(4, "0")}`;

  rows.push(
    `(${q(regCode)}, ${q(regNo)}, ${q(fullName)}, ${age}, ${q(phone)}, ${q(title)}, ${q(gender)}, ${q(qual)}, ${q(email)}, ${q(service)}, ${q(serviceOther)}, ${stateId}, ${q(district)}, ${q(taluk)}, ${minutesAgo})`,
  );
}

const sql = `-- NIS Activity DEMO DATA (${COUNT} rows, is_demo = true). Generated by supabase/seed/demo_data.ts.
-- Remove with supabase/seed/purge_demo.sql before the real launch.
insert into public.registrations (
  reg_code, register_number, full_name, age, age_recorded_on, phone, title, gender, qualification,
  work_email, service_type, service_other, state_id, district_id, taluk_village, photo_path,
  consent_given, consent_version, consent_at, is_demo, created_at
)
select v.reg_code, v.register_number, v.full_name, v.age,
  ((now() - make_interval(mins => v.minutes_ago)) at time zone 'Asia/Kolkata')::date,
  v.phone, v.title::public.title_t, v.gender::public.gender_t, v.qualification::public.qualification_t,
  v.work_email, v.service_type::public.service_type_t, v.service_other, v.state_id, d.id, v.taluk_village,
  'demo/placeholder', true, 'v1', now() - make_interval(mins => v.minutes_ago), true,
  now() - make_interval(mins => v.minutes_ago)
from (values
${rows.join(",\n")}
) as v(reg_code, register_number, full_name, age, phone, title, gender, qualification, work_email,
       service_type, service_other, state_id, district_name, taluk_village, minutes_ago)
join public.districts d on d.state_id = v.state_id and d.name = v.district_name
on conflict do nothing;

select count(*) as demo_rows from public.registrations where is_demo;
`;

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
mkdirSync(join(root, "supabase", "dist"), { recursive: true });
const out = join(root, "supabase", "dist", "demo_data.sql");
writeFileSync(out, sql);
console.log(`Wrote ${COUNT} demo rows to supabase/dist/demo_data.sql`);
