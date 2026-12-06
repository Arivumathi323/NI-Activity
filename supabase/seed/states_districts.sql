-- TODO: verify against LGD (lgdirectory.gov.in)
-- States/UTs use their LGD state code as id. Tamil Nadu (33) is complete and checked:
-- all 38 districts with Tamil names. Other states' district lists are best-effort English
-- names (as of 2025) and should be verified against LGD before launch.
-- Safe to re-run.

insert into public.states (id, name, name_ta, lgd_code) values
  (1,  'Jammu and Kashmir', 'ஜம்மு காஷ்மீர்', 1),
  (2,  'Himachal Pradesh', 'இமாச்சலப் பிரதேசம்', 2),
  (3,  'Punjab', 'பஞ்சாப்', 3),
  (4,  'Chandigarh', 'சண்டிகர்', 4),
  (5,  'Uttarakhand', 'உத்தராகண்ட்', 5),
  (6,  'Haryana', 'அரியானா', 6),
  (7,  'Delhi', 'டெல்லி', 7),
  (8,  'Rajasthan', 'ராஜஸ்தான்', 8),
  (9,  'Uttar Pradesh', 'உத்தரப் பிரதேசம்', 9),
  (10, 'Bihar', 'பீகார்', 10),
  (11, 'Sikkim', 'சிக்கிம்', 11),
  (12, 'Arunachal Pradesh', 'அருணாசலப் பிரதேசம்', 12),
  (13, 'Nagaland', 'நாகாலாந்து', 13),
  (14, 'Manipur', 'மணிப்பூர்', 14),
  (15, 'Mizoram', 'மிசோரம்', 15),
  (16, 'Tripura', 'திரிபுரா', 16),
  (17, 'Meghalaya', 'மேகாலயா', 17),
  (18, 'Assam', 'அசாம்', 18),
  (19, 'West Bengal', 'மேற்கு வங்காளம்', 19),
  (20, 'Jharkhand', 'ஜார்க்கண்ட்', 20),
  (21, 'Odisha', 'ஒடிசா', 21),
  (22, 'Chhattisgarh', 'சத்தீசுகர்', 22),
  (23, 'Madhya Pradesh', 'மத்தியப் பிரதேசம்', 23),
  (24, 'Gujarat', 'குஜராத்', 24),
  (27, 'Maharashtra', 'மகாராஷ்டிரா', 27),
  (28, 'Andhra Pradesh', 'ஆந்திரப் பிரதேசம்', 28),
  (29, 'Karnataka', 'கர்நாடகா', 29),
  (30, 'Goa', 'கோவா', 30),
  (31, 'Lakshadweep', 'இலட்சத்தீவுகள்', 31),
  (32, 'Kerala', 'கேரளா', 32),
  (33, 'Tamil Nadu', 'தமிழ்நாடு', 33),
  (34, 'Puducherry', 'புதுச்சேரி', 34),
  (35, 'Andaman and Nicobar Islands', 'அந்தமான் நிக்கோபார் தீவுகள்', 35),
  (36, 'Telangana', 'தெலங்கானா', 36),
  (37, 'Ladakh', 'லடாக்', 37),
  (38, 'Dadra and Nagar Haveli and Daman and Diu', 'தாத்ரா நகர் ஹவேலி மற்றும் தமன் தியூ', 38)
on conflict (id) do update set name = excluded.name, name_ta = excluded.name_ta, lgd_code = excluded.lgd_code;

-- ---------------------------------------------------------------- Tamil Nadu (38, verified)
insert into public.districts (state_id, name, name_ta) values
  (33, 'Ariyalur', 'அரியலூர்'),
  (33, 'Chengalpattu', 'செங்கல்பட்டு'),
  (33, 'Chennai', 'சென்னை'),
  (33, 'Coimbatore', 'கோயம்புத்தூர்'),
  (33, 'Cuddalore', 'கடலூர்'),
  (33, 'Dharmapuri', 'தருமபுரி'),
  (33, 'Dindigul', 'திண்டுக்கல்'),
  (33, 'Erode', 'ஈரோடு'),
  (33, 'Kallakurichi', 'கள்ளக்குறிச்சி'),
  (33, 'Kancheepuram', 'காஞ்சிபுரம்'),
  (33, 'Kanyakumari', 'கன்னியாகுமரி'),
  (33, 'Karur', 'கரூர்'),
  (33, 'Krishnagiri', 'கிருஷ்ணகிரி'),
  (33, 'Madurai', 'மதுரை'),
  (33, 'Mayiladuthurai', 'மயிலாடுதுறை'),
  (33, 'Nagapattinam', 'நாகப்பட்டினம்'),
  (33, 'Namakkal', 'நாமக்கல்'),
  (33, 'Perambalur', 'பெரம்பலூர்'),
  (33, 'Pudukkottai', 'புதுக்கோட்டை'),
  (33, 'Ramanathapuram', 'இராமநாதபுரம்'),
  (33, 'Ranipet', 'இராணிப்பேட்டை'),
  (33, 'Salem', 'சேலம்'),
  (33, 'Sivaganga', 'சிவகங்கை'),
  (33, 'Tenkasi', 'தென்காசி'),
  (33, 'Thanjavur', 'தஞ்சாவூர்'),
  (33, 'The Nilgiris', 'நீலகிரி'),
  (33, 'Theni', 'தேனி'),
  (33, 'Thoothukudi', 'தூத்துக்குடி'),
  (33, 'Tiruchirappalli', 'திருச்சிராப்பள்ளி'),
  (33, 'Tirunelveli', 'திருநெல்வேலி'),
  (33, 'Tirupathur', 'திருப்பத்தூர்'),
  (33, 'Tiruppur', 'திருப்பூர்'),
  (33, 'Tiruvallur', 'திருவள்ளூர்'),
  (33, 'Tiruvannamalai', 'திருவண்ணாமலை'),
  (33, 'Tiruvarur', 'திருவாரூர்'),
  (33, 'Vellore', 'வேலூர்'),
  (33, 'Viluppuram', 'விழுப்புரம்'),
  (33, 'Virudhunagar', 'விருதுநகர்')
on conflict (state_id, name) do update set name_ta = excluded.name_ta;

-- ---------------------------------------------------------------- Puducherry
insert into public.districts (state_id, name, name_ta) values
  (34, 'Puducherry', 'புதுச்சேரி'),
  (34, 'Karaikal', 'காரைக்கால்'),
  (34, 'Mahe', 'மாஹே'),
  (34, 'Yanam', 'ஏனாம்')
on conflict (state_id, name) do update set name_ta = excluded.name_ta;

-- ---------------------------------------------------------------- other states (best effort)
insert into public.districts (state_id, name)
select v.state_id, unnest(v.names) from (values
  (32, array['Alappuzha','Ernakulam','Idukki','Kannur','Kasaragod','Kollam','Kottayam','Kozhikode','Malappuram','Palakkad','Pathanamthitta','Thiruvananthapuram','Thrissur','Wayanad']),
  (29, array['Bagalkote','Ballari','Belagavi','Bengaluru Rural','Bengaluru Urban','Bidar','Chamarajanagar','Chikkaballapura','Chikkamagaluru','Chitradurga','Dakshina Kannada','Davanagere','Dharwad','Gadag','Hassan','Haveri','Kalaburagi','Kodagu','Kolar','Koppal','Mandya','Mysuru','Raichur','Ramanagara','Shivamogga','Tumakuru','Udupi','Uttara Kannada','Vijayanagara','Vijayapura','Yadgir']),
  (28, array['Alluri Sitharama Raju','Anakapalli','Ananthapuramu','Annamayya','Bapatla','Chittoor','Dr. B.R. Ambedkar Konaseema','East Godavari','Eluru','Guntur','Kakinada','Krishna','Kurnool','Nandyal','NTR','Palnadu','Parvathipuram Manyam','Prakasam','Sri Potti Sriramulu Nellore','Sri Sathya Sai','Srikakulam','Tirupati','Visakhapatnam','Vizianagaram','West Godavari','YSR Kadapa']),
  (36, array['Adilabad','Bhadradri Kothagudem','Hanumakonda','Hyderabad','Jagtial','Jangaon','Jayashankar Bhupalpally','Jogulamba Gadwal','Kamareddy','Karimnagar','Khammam','Kumuram Bheem Asifabad','Mahabubabad','Mahabubnagar','Mancherial','Medak','Medchal-Malkajgiri','Mulugu','Nagarkurnool','Nalgonda','Narayanpet','Nirmal','Nizamabad','Peddapalli','Rajanna Sircilla','Ranga Reddy','Sangareddy','Siddipet','Suryapet','Vikarabad','Wanaparthy','Warangal','Yadadri Bhuvanagiri']),
  (30, array['North Goa','South Goa']),
  (27, array['Ahilyanagar','Akola','Amravati','Beed','Bhandara','Buldhana','Chandrapur','Chhatrapati Sambhajinagar','Dharashiv','Dhule','Gadchiroli','Gondia','Hingoli','Jalgaon','Jalna','Kolhapur','Latur','Mumbai City','Mumbai Suburban','Nagpur','Nanded','Nandurbar','Nashik','Palghar','Parbhani','Pune','Raigad','Ratnagiri','Sangli','Satara','Sindhudurg','Solapur','Thane','Wardha','Washim','Yavatmal']),
  (24, array['Ahmedabad','Amreli','Anand','Aravalli','Banaskantha','Bharuch','Bhavnagar','Botad','Chhota Udaipur','Dahod','Dang','Devbhoomi Dwarka','Gandhinagar','Gir Somnath','Jamnagar','Junagadh','Kheda','Kutch','Mahisagar','Mehsana','Morbi','Narmada','Navsari','Panchmahal','Patan','Porbandar','Rajkot','Sabarkantha','Surat','Surendranagar','Tapi','Vadodara','Valsad','Vav-Tharad']),
  (8, array['Ajmer','Alwar','Balotra','Banswara','Baran','Barmer','Beawar','Bharatpur','Bhilwara','Bikaner','Bundi','Chittorgarh','Churu','Dausa','Deeg','Dholpur','Didwana-Kuchaman','Dungarpur','Hanumangarh','Jaipur','Jaisalmer','Jalore','Jhalawar','Jhunjhunu','Jodhpur','Karauli','Khairthal-Tijara','Kota','Kotputli-Behror','Nagaur','Pali','Phalodi','Pratapgarh','Rajsamand','Salumbar','Sawai Madhopur','Sikar','Sirohi','Sri Ganganagar','Tonk','Udaipur']),
  (23, array['Agar Malwa','Alirajpur','Anuppur','Ashoknagar','Balaghat','Barwani','Betul','Bhind','Bhopal','Burhanpur','Chhatarpur','Chhindwara','Damoh','Datia','Dewas','Dhar','Dindori','Guna','Gwalior','Harda','Indore','Jabalpur','Jhabua','Katni','Khandwa','Khargone','Maihar','Mandla','Mandsaur','Mauganj','Morena','Narmadapuram','Narsinghpur','Neemuch','Niwari','Pandhurna','Panna','Raisen','Rajgarh','Ratlam','Rewa','Sagar','Satna','Sehore','Seoni','Shahdol','Shajapur','Sheopur','Shivpuri','Sidhi','Singrauli','Tikamgarh','Ujjain','Umaria','Vidisha']),
  (22, array['Balod','Baloda Bazar','Balrampur','Bastar','Bemetara','Bijapur','Bilaspur','Dantewada','Dhamtari','Durg','Gariaband','Gaurela-Pendra-Marwahi','Janjgir-Champa','Jashpur','Kabirdham','Kanker','Khairagarh-Chhuikhadan-Gandai','Kondagaon','Korba','Korea','Mahasamund','Manendragarh-Chirmiri-Bharatpur','Mohla-Manpur-Ambagarh Chowki','Mungeli','Narayanpur','Raigarh','Raipur','Rajnandgaon','Sakti','Sarangarh-Bilaigarh','Sukma','Surajpur','Surguja']),
  (21, array['Angul','Balangir','Balasore','Bargarh','Bhadrak','Boudh','Cuttack','Deogarh','Dhenkanal','Gajapati','Ganjam','Jagatsinghpur','Jajpur','Jharsuguda','Kalahandi','Kandhamal','Kendrapara','Kendujhar','Khordha','Koraput','Malkangiri','Mayurbhanj','Nabarangpur','Nayagarh','Nuapada','Puri','Rayagada','Sambalpur','Subarnapur','Sundargarh']),
  (20, array['Bokaro','Chatra','Deoghar','Dhanbad','Dumka','East Singhbhum','Garhwa','Giridih','Godda','Gumla','Hazaribagh','Jamtara','Khunti','Koderma','Latehar','Lohardaga','Pakur','Palamu','Ramgarh','Ranchi','Sahebganj','Seraikela Kharsawan','Simdega','West Singhbhum']),
  (19, array['Alipurduar','Bankura','Birbhum','Cooch Behar','Dakshin Dinajpur','Darjeeling','Hooghly','Howrah','Jalpaiguri','Jhargram','Kalimpong','Kolkata','Malda','Murshidabad','Nadia','North 24 Parganas','Paschim Bardhaman','Paschim Medinipur','Purba Bardhaman','Purba Medinipur','Purulia','South 24 Parganas','Uttar Dinajpur']),
  (10, array['Araria','Arwal','Aurangabad','Banka','Begusarai','Bhagalpur','Bhojpur','Buxar','Darbhanga','East Champaran','Gaya','Gopalganj','Jamui','Jehanabad','Kaimur','Katihar','Khagaria','Kishanganj','Lakhisarai','Madhepura','Madhubani','Munger','Muzaffarpur','Nalanda','Nawada','Patna','Purnia','Rohtas','Saharsa','Samastipur','Saran','Sheikhpura','Sheohar','Sitamarhi','Siwan','Supaul','Vaishali','West Champaran']),
  (9, array['Agra','Aligarh','Ambedkar Nagar','Amethi','Amroha','Auraiya','Ayodhya','Azamgarh','Baghpat','Bahraich','Ballia','Balrampur','Banda','Barabanki','Bareilly','Basti','Bhadohi','Bijnor','Budaun','Bulandshahr','Chandauli','Chitrakoot','Deoria','Etah','Etawah','Farrukhabad','Fatehpur','Firozabad','Gautam Buddha Nagar','Ghaziabad','Ghazipur','Gonda','Gorakhpur','Hamirpur','Hapur','Hardoi','Hathras','Jalaun','Jaunpur','Jhansi','Kannauj','Kanpur Dehat','Kanpur Nagar','Kasganj','Kaushambi','Kushinagar','Lakhimpur Kheri','Lalitpur','Lucknow','Maharajganj','Mahoba','Mainpuri','Mathura','Mau','Meerut','Mirzapur','Moradabad','Muzaffarnagar','Pilibhit','Pratapgarh','Prayagraj','Raebareli','Rampur','Saharanpur','Sambhal','Sant Kabir Nagar','Shahjahanpur','Shamli','Shravasti','Siddharthnagar','Sitapur','Sonbhadra','Sultanpur','Unnao','Varanasi']),
  (5, array['Almora','Bageshwar','Chamoli','Champawat','Dehradun','Haridwar','Nainital','Pauri Garhwal','Pithoragarh','Rudraprayag','Tehri Garhwal','Udham Singh Nagar','Uttarkashi']),
  (6, array['Ambala','Bhiwani','Charkhi Dadri','Faridabad','Fatehabad','Gurugram','Hisar','Jhajjar','Jind','Kaithal','Karnal','Kurukshetra','Mahendragarh','Nuh','Palwal','Panchkula','Panipat','Rewari','Rohtak','Sirsa','Sonipat','Yamunanagar']),
  (2, array['Bilaspur','Chamba','Hamirpur','Kangra','Kinnaur','Kullu','Lahaul and Spiti','Mandi','Shimla','Sirmaur','Solan','Una']),
  (3, array['Amritsar','Barnala','Bathinda','Faridkot','Fatehgarh Sahib','Fazilka','Ferozepur','Gurdaspur','Hoshiarpur','Jalandhar','Kapurthala','Ludhiana','Malerkotla','Mansa','Moga','Pathankot','Patiala','Rupnagar','Sahibzada Ajit Singh Nagar','Sangrur','Shahid Bhagat Singh Nagar','Sri Muktsar Sahib','Tarn Taran']),
  (1, array['Anantnag','Bandipora','Baramulla','Budgam','Doda','Ganderbal','Jammu','Kathua','Kishtwar','Kulgam','Kupwara','Poonch','Pulwama','Rajouri','Ramban','Reasi','Samba','Shopian','Srinagar','Udhampur']),
  (37, array['Kargil','Leh']),
  (4, array['Chandigarh']),
  (7, array['Central Delhi','East Delhi','New Delhi','North Delhi','North East Delhi','North West Delhi','Shahdara','South Delhi','South East Delhi','South West Delhi','West Delhi']),
  (11, array['Gangtok','Gyalshing','Mangan','Namchi','Pakyong','Soreng']),
  (12, array['Anjaw','Bichom','Changlang','Dibang Valley','East Kameng','East Siang','Kamle','Keyi Panyor','Kra Daadi','Kurung Kumey','Leparada','Lohit','Longding','Lower Dibang Valley','Lower Siang','Lower Subansiri','Namsai','Pakke Kessang','Papum Pare','Shi Yomi','Siang','Tawang','Tirap','Upper Siang','Upper Subansiri','West Kameng','West Siang']),
  (13, array['Chumoukedima','Dimapur','Kiphire','Kohima','Longleng','Meluri','Mokokchung','Mon','Niuland','Noklak','Peren','Phek','Shamator','Tseminyu','Tuensang','Wokha','Zunheboto']),
  (14, array['Bishnupur','Chandel','Churachandpur','Imphal East','Imphal West','Jiribam','Kakching','Kamjong','Kangpokpi','Noney','Pherzawl','Senapati','Tamenglong','Tengnoupal','Thoubal','Ukhrul']),
  (15, array['Aizawl','Champhai','Hnahthial','Khawzawl','Kolasib','Lawngtlai','Lunglei','Mamit','Saitual','Serchhip','Siaha']),
  (16, array['Dhalai','Gomati','Khowai','North Tripura','Sepahijala','South Tripura','Unakoti','West Tripura']),
  (17, array['East Garo Hills','East Jaintia Hills','East Khasi Hills','Eastern West Khasi Hills','North Garo Hills','Ri Bhoi','South Garo Hills','South West Garo Hills','South West Khasi Hills','West Garo Hills','West Jaintia Hills','West Khasi Hills']),
  (18, array['Bajali','Baksa','Barpeta','Biswanath','Bongaigaon','Cachar','Charaideo','Chirang','Darrang','Dhemaji','Dhubri','Dibrugarh','Dima Hasao','Goalpara','Golaghat','Hailakandi','Hojai','Jorhat','Kamrup','Kamrup Metropolitan','Karbi Anglong','Kokrajhar','Lakhimpur','Majuli','Morigaon','Nagaon','Nalbari','Sivasagar','Sonitpur','South Salmara-Mankachar','Sribhumi','Tamulpur','Tinsukia','Udalguri','West Karbi Anglong']),
  (31, array['Lakshadweep']),
  (35, array['Nicobar','North and Middle Andaman','South Andaman']),
  (38, array['Dadra and Nagar Haveli','Daman','Diu'])
) as v(state_id, names)
on conflict (state_id, name) do nothing;
