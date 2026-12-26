// Where the viewer is, as far north as their time zone tells: no permission asked and nothing sent.
// The latitude, in whole degrees, of the main city of each time zone (the tz database's zone.tab,
// 2025b; public domain), and of the older names some browsers still give.
const ZONES = `
-78 Antarctica/McMurdo Antarctica/Vostok
-72 Antarctica/Troll
-69 Antarctica/Davis Antarctica/Syowa
-68 Antarctica/Mawson Antarctica/Rothera
-67 Antarctica/DumontDUrville
-66 Antarctica/Casey
-65 Antarctica/Palmer
-55 America/Argentina/Ushuaia Antarctica/Macquarie
-54 Atlantic/South_Georgia
-53 America/Punta_Arenas
-52 America/Argentina/Rio_Gallegos Atlantic/Stanley
-49 Indian/Kerguelen
-46 America/Coyhaique
-44 Pacific/Chatham
-43 Australia/Hobart
-38 Australia/Melbourne
-37 Pacific/Auckland
-35 America/Argentina/Buenos_Aires America/Buenos_Aires America/Montevideo Australia/Adelaide
-34 Australia/Sydney
-33 America/Argentina/Mendoza America/Argentina/San_Luis America/Mendoza America/Santiago
-32 America/Argentina/San_Juan Australia/Broken_Hill Australia/Eucla Australia/Lord_Howe Australia/Perth
-31 America/Argentina/Cordoba America/Cordoba
-29 Africa/Maseru America/Argentina/La_Rioja Pacific/Norfolk
-28 America/Argentina/Catamarca America/Catamarca
-27 America/Argentina/Tucuman Australia/Brisbane Pacific/Easter
-26 Africa/Johannesburg Africa/Maputo Africa/Mbabane
-25 Africa/Gaborone America/Argentina/Salta America/Asuncion Pacific/Pitcairn
-24 America/Argentina/Jujuy America/Jujuy America/Sao_Paulo
-23 Africa/Windhoek Pacific/Gambier
-22 Pacific/Noumea
-21 Indian/Reunion Pacific/Rarotonga Pacific/Tongatapu
-20 America/Campo_Grande Australia/Lindeman Indian/Mauritius
-19 Indian/Antananarivo Pacific/Niue
-18 Africa/Harare Pacific/Efate Pacific/Fiji Pacific/Tahiti
-17 America/La_Paz
-16 Africa/Blantyre America/Cuiaba Atlantic/St_Helena
-15 Africa/Lusaka
-14 Pacific/Apia Pacific/Pago_Pago
-13 America/Bahia Indian/Mayotte Pacific/Wallis
-12 Africa/Lubumbashi America/Lima Australia/Darwin Indian/Cocos Indian/Comoro
-10 America/Maceio America/Rio_Branco Indian/Christmas Pacific/Guadalcanal Pacific/Port_Moresby
-9 Africa/Luanda America/Porto_Velho Asia/Dili Pacific/Fakaofo Pacific/Funafuti Pacific/Marquesas
-8 America/Recife
-7 Africa/Dar_es_Salaam America/Araguaina America/Eirunepe Indian/Chagos
-6 Asia/Jakarta Pacific/Bougainville
-5 Asia/Makassar Indian/Mahe
-4 Africa/Brazzaville Africa/Kinshasa America/Fortaleza America/Noronha
-3 Africa/Bujumbura America/Manaus Asia/Jayapura Pacific/Enderbury Pacific/Kanton
-2 Africa/Kigali America/Guayaquil America/Santarem
-1 Africa/Nairobi America/Belem Pacific/Galapagos Pacific/Nauru
0 Africa/Kampala Africa/Libreville Africa/Sao_Tome Asia/Pontianak
1 Asia/Singapore Pacific/Tarawa
2 Africa/Mogadishu Asia/Kuching Pacific/Kiritimati
3 America/Boa_Vista Asia/Kuala_Lumpur
4 Africa/Bangui Africa/Douala Africa/Malabo Indian/Maldives
5 Africa/Abidjan Africa/Juba America/Bogota America/Cayenne Asia/Brunei Pacific/Kosrae
6 Africa/Accra Africa/Lagos Africa/Lome Africa/Monrovia Africa/Porto-Novo America/Paramaribo
7 America/Guyana Asia/Colombo Pacific/Chuuk Pacific/Majuro Pacific/Palau Pacific/Pohnpei Pacific/Ponape Pacific/Truk
9 Africa/Addis_Ababa Africa/Freetown America/Panama Pacific/Kwajalein
10 Africa/Conakry America/Costa_Rica
11 America/Caracas America/Port_of_Spain Asia/Ho_Chi_Minh Asia/Saigon
12 Africa/Bissau Africa/Djibouti Africa/Ndjamena Africa/Ouagadougou America/Curacao America/Grenada
12 America/Kralendijk America/Managua Asia/Phnom_Penh
13 Africa/Bamako Africa/Banjul America/Aruba America/Barbados America/St_Vincent Asia/Aden Pacific/Guam
14 Africa/Niamey America/El_Salvador America/St_Lucia America/Tegucigalpa Asia/Bangkok
15 Africa/Asmara Africa/Asmera Africa/Dakar America/Dominica America/Guatemala America/Martinique Asia/Manila
15 Atlantic/Cape_Verde Pacific/Saipan
16 Africa/Khartoum America/Guadeloupe
17 America/Antigua America/Montserrat America/St_Kitts Asia/Rangoon Asia/Yangon
18 Africa/Nouakchott America/Anguilla America/Belize America/Jamaica America/Lower_Princes America/Marigot
18 America/Puerto_Rico America/Santo_Domingo America/St_Barthelemy America/St_Thomas America/Tortola Asia/Vientiane
19 America/Cayman America/Mexico_City America/Port-au-Prince Pacific/Wake
21 America/Bahia_Banderas America/Cancun America/Grand_Turk America/Merida Pacific/Honolulu
22 Asia/Hong_Kong Asia/Macau
23 America/Havana America/Mazatlan Asia/Calcutta Asia/Kolkata
24 Asia/Dhaka Asia/Muscat
25 America/Nassau Asia/Dubai Asia/Karachi Asia/Qatar Asia/Riyadh Asia/Taipei
26 America/Matamoros America/Monterrey Asia/Bahrain
27 Africa/El_Aaiun Asia/Thimphu
28 Asia/Kathmandu Asia/Katmandu Atlantic/Canary Pacific/Midway
29 America/Chihuahua America/Hermosillo Asia/Kuwait
30 Africa/Cairo America/Ojinaga
31 Asia/Shanghai
32 America/Ciudad_Juarez Asia/Amman Asia/Gaza Asia/Hebron Asia/Jerusalem Atlantic/Bermuda
33 Africa/Tripoli America/Phoenix America/Tijuana Asia/Baghdad Atlantic/Madeira
34 Africa/Casablanca America/Los_Angeles Asia/Beirut Asia/Damascus
35 Asia/Famagusta Asia/Kabul Asia/Nicosia
36 Africa/Ceuta Asia/Tehran Asia/Tokyo Europe/Gibraltar Europe/Malta
37 Africa/Algiers Africa/Tunis America/Kentucky/Monticello
38 America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Tell_City America/Kentucky/Louisville
38 America/Louisville Asia/Ashgabat Asia/Seoul Atlantic/Azores Europe/Athens
39 America/Indiana/Vevay America/Indiana/Vincennes Asia/Dushanbe Asia/Pyongyang Europe/Lisbon
40 America/Denver America/Indiana/Indianapolis America/Indianapolis Asia/Baku Asia/Samarkand Asia/Yerevan
40 Europe/Madrid
41 America/Indiana/Knox America/Indiana/Winamac America/New_York Asia/Tashkent Europe/Istanbul Europe/Tirane
42 America/Chicago America/Detroit Asia/Tbilisi Europe/Podgorica Europe/Rome Europe/Skopje Europe/Vatican
43 Asia/Almaty Asia/Bishkek Asia/Vladivostok Europe/Andorra Europe/Sofia
44 America/Boise America/Toronto Asia/Urumqi Europe/Bucharest Europe/Monaco Europe/San_Marino Europe/Sarajevo
45 America/Halifax America/Menominee Asia/Aqtau Asia/Qyzylorda Europe/Belgrade Europe/Simferopol
46 America/Glace_Bay America/Moncton Europe/Astrakhan Europe/Ljubljana Europe/Zagreb
47 America/Miquelon America/North_Dakota/Beulah America/North_Dakota/Center America/North_Dakota/New_Salem
47 Asia/Atyrau Asia/Sakhalin Europe/Chisinau Europe/Vaduz Europe/Zurich
48 America/St_Johns Asia/Hovd Asia/Ulaanbaatar Europe/Bratislava Europe/Budapest Europe/Busingen Europe/Vienna
49 America/Atikokan America/Coral_Harbour America/Creston America/Vancouver Europe/Guernsey Europe/Jersey
49 Europe/Paris Europe/Volgograd
50 America/Regina America/Swift_Current America/Winnipeg Asia/Aqtobe Europe/Kiev Europe/Kyiv Europe/Luxembourg
50 Europe/Prague
51 America/Blanc-Sablon Asia/Oral Europe/Brussels
52 America/Adak Asia/Chita Asia/Irkutsk Europe/Amsterdam Europe/London Europe/Saratov Europe/Warsaw
53 America/Goose_Bay Asia/Barnaul Asia/Kamchatka Asia/Qostanay Europe/Berlin Europe/Dublin Europe/Samara
54 America/Edmonton Asia/Novokuznetsk Europe/Isle_of_Man Europe/Minsk Europe/Ulyanovsk
55 America/Metlakatla Asia/Novosibirsk Asia/Omsk Europe/Kaliningrad Europe/Vilnius
56 America/Dawson_Creek Asia/Krasnoyarsk Europe/Copenhagen Europe/Moscow
57 America/Sitka Asia/Tomsk Asia/Yekaterinburg Europe/Riga
58 America/Juneau
59 America/Fort_Nelson Europe/Kirov Europe/Stockholm Europe/Tallinn
60 America/Yakutat Asia/Magadan Europe/Helsinki Europe/Mariehamn Europe/Oslo
61 America/Anchorage America/Whitehorse
62 Asia/Yakutsk Atlantic/Faeroe Atlantic/Faroe
63 America/Rankin_Inlet Asia/Khandyga
64 America/Dawson America/Godthab America/Iqaluit America/Nuuk Atlantic/Reykjavik
65 America/Nome Asia/Anadyr Asia/Ust-Nera
67 Asia/Srednekolymsk
68 America/Inuvik
69 America/Cambridge_Bay
70 America/Scoresbysund
75 America/Resolute
77 America/Danmarkshavn America/Thule
78 Arctic/Longyearbyen
`;
/** the latitude of a time zone's main city, degrees, north over 0; null for a zone that has none here ("UTC") */
export function latitudeOfZone(zone: string): number | null {
  const line = ZONES.split('\n').find((l) => l.split(' ').includes(zone));
  return line === undefined ? null : Number.parseInt(line, 10);
}
