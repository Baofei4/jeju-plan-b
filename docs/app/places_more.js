// 제주 플랜B 추가 장소 (휴대폰 버전 mobile.html 에서만 씀, 첫 버전 index.html 은 그대로)
// - 2026-12-17 추가: 첫 화면의 원래 일정(출발점) o21~o55 (권역마다 5곳, 35곳). 날씨에 영향을 받는 야외 명소 위주.
// - 2026-12-17 추가: p81~p109 (29곳). 널리 알려진 관광지·숲길·식당 위주로 AI가 정리했습니다.
// - 확인 필요: 지금도 운영하는지, 좌표(거리 계산용 대략 값), 영어 표기는 확인하지 않았습니다.
//   운영 시간·요금·휴관일·예약 여부는 넣지 않았습니다. 방문 전에 공식 안내를 확인해야 합니다.
// - weather 기준은 places.js 와 같습니다: 실내는 6가지 날씨 모두, 숲길·계곡은 안개·폭염, 야외 마을·정원은 안개만.
(() => {
  const ALL = ["비", "강풍", "안개", "폭염", "폭설", "황사"];
  const FOREST = ["안개", "폭염"];
  const FOG = ["안개"];
  const MORE = [
    // 제주시 서부
    { id: "p81", name: "앤트러사이트 제주 한림", region: "제주시 서부", lat: 33.411, lng: 126.265, tags: ["카페", "건축", "감성"], weather: ALL, intro: "옛 전분 공장을 고친 카페",
      en: ["Anthracite Coffee Hallim", "Café in a converted old starch factory"] },
    { id: "p82", name: "환상숲 곶자왈공원", region: "제주시 서부", lat: 33.323, lng: 126.244, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "용암 위에 자란 곶자왈 숲길",
      en: ["Hwansangsup Gotjawal Park", "Forest trail of gotjawal grown over lava"] },
    { id: "p83", name: "제주 유리의 성", region: "제주시 서부", lat: 33.316, lng: 126.272, tags: ["예술", "사진", "정원"], weather: FOG, intro: "유리 조형물이 놓인 정원과 전시관",
      en: ["Glass Castle Jeju", "Garden and gallery of glass sculptures"] },
    { id: "p84", name: "항파두리 항몽유적지", region: "제주시 서부", lat: 33.453, lng: 126.408, tags: ["역사", "산책", "풍경"], weather: FOG, intro: "고려 삼별초가 쌓은 토성이 남은 유적지",
      en: ["Hangpaduri Fortress Site", "Earthen walls built by the Sambyeolcho in the Goryeo era"] },
    // 제주시내
    { id: "p85", name: "우진해장국", region: "제주시내", lat: 33.512, lng: 126.519, tags: ["맛집"], weather: ALL, intro: "고사리를 넣고 끓인 제주식 육개장 집",
      en: ["Woojin Haejangguk", "Jeju-style spicy beef soup made with bracken"] },
    { id: "p86", name: "제주 흑돼지거리", region: "제주시내", lat: 33.516, lng: 126.528, tags: ["맛집"], weather: ALL, intro: "흑돼지 구이집이 모인 거리",
      en: ["Black Pork Street", "A street lined with Jeju black pork grills"] },
    { id: "p87", name: "제주 중앙지하상가", region: "제주시내", lat: 33.513, lng: 126.527, tags: ["시장"], weather: ALL, intro: "제주 시내 중앙로 아래로 이어진 지하 상가",
      en: ["Jungang Underground Shopping Center", "Underground shopping arcade beneath central Jeju City"] },
    { id: "p88", name: "산지천갤러리", region: "제주시내", lat: 33.516, lng: 126.526, tags: ["예술", "사진", "조용함"], weather: ALL, intro: "옛 여관과 목욕탕 건물을 고친 사진 갤러리",
      en: ["Sanjicheon Gallery", "Photo gallery in a former inn and bathhouse"] },
    { id: "p89", name: "제주목 관아", region: "제주시내", lat: 33.513, lng: 126.521, tags: ["역사", "산책"], weather: FOG, intro: "조선 시대 제주 관청 건물을 복원한 곳",
      en: ["Jejumok Gwana", "Restored Joseon-era government offices of Jeju"] },
    { id: "p90", name: "한라수목원", region: "제주시내", lat: 33.470, lng: 126.493, tags: ["식물", "산책", "자연"], weather: FOG, intro: "제주 자생 식물을 모아 둔 도심 수목원",
      en: ["Halla Arboretum", "City arboretum of Jeju's native plants"] },
    { id: "p91", name: "돈사돈", region: "제주시내", lat: 33.483, lng: 126.480, tags: ["맛집"], weather: ALL, intro: "두툼한 제주 흑돼지 구이집",
      en: ["Donsadon", "Thick-cut Jeju black pork grill"] },
    // 제주시 동부
    { id: "p92", name: "만춘서점", region: "제주시 동부", lat: 33.541, lng: 126.668, tags: ["책", "조용함"], weather: ALL, intro: "함덕 해변 가까이 있는 작은 책방",
      en: ["Manchun Bookstore", "Small bookshop near Hamdeok Beach"] },
    { id: "p93", name: "김녕미로공원", region: "제주시 동부", lat: 33.538, lng: 126.773, tags: ["체험", "아이", "정원"], weather: FOG, intro: "나무 울타리로 만든 미로 공원",
      en: ["Gimnyeong Maze Park", "Maze park made of tree hedges"] },
    // 중산간
    { id: "p94", name: "교래자연휴양림", region: "중산간", lat: 33.444, lng: 126.665, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "곶자왈 숲속을 걷는 휴양림",
      en: ["Gyorae Recreational Forest", "Recreational forest with gotjawal trails"] },
    { id: "p95", name: "붉은오름 자연휴양림", region: "중산간", lat: 33.393, lng: 126.672, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "삼나무 숲 사이로 산책로가 난 휴양림",
      en: ["Bulgeunoreum Recreational Forest", "Recreational forest with walks among cedars"] },
    { id: "p96", name: "삼다수숲길", region: "중산간", lat: 33.434, lng: 126.700, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "삼나무가 곧게 선 교래리 숲길",
      en: ["Samdasoo Forest Trail", "Forest trail of tall cedars in Gyorae"] },
    { id: "p97", name: "서귀포자연휴양림", region: "중산간", lat: 33.310, lng: 126.460, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "1100도로 옆 한라산 남쪽 숲",
      en: ["Seogwipo Recreational Forest", "Forest on Hallasan's south side by the 1100 Road"] },
    { id: "p98", name: "노루생태관찰원", region: "중산간", lat: 33.452, lng: 126.618, tags: ["자연", "아이", "산책"], weather: FOG, intro: "노루를 가까이에서 볼 수 있는 생태 공원",
      en: ["Roe Deer Observation Center", "Eco park where you can see roe deer up close"] },
    // 서귀포 서부
    { id: "p99", name: "포도뮤지엄", region: "서귀포 서부", lat: 33.307, lng: 126.388, tags: ["예술", "조용함", "감성"], weather: ALL, intro: "주제를 바꿔 가며 현대미술을 여는 미술관",
      en: ["Podo Museum", "Art museum with changing contemporary exhibitions"] },
    { id: "p100", name: "피규어뮤지엄 제주", region: "서귀포 서부", lat: 33.300, lng: 126.319, tags: ["체험", "아이", "예술"], weather: ALL, intro: "영화·만화 속 인물 피규어를 모은 전시관",
      en: ["Figure Museum Jeju", "Gallery of figures from movies and comics"] },
    { id: "p101", name: "믿거나말거나박물관", region: "서귀포 서부", lat: 33.252, lng: 126.415, tags: ["체험", "아이"], weather: ALL, intro: "세계의 신기한 물건과 이야기를 모은 전시관",
      en: ["Ripley's Believe It or Not! Jeju", "Gallery of odd objects and stories from around the world"] },
    { id: "p102", name: "제주곶자왈도립공원", region: "서귀포 서부", lat: 33.288, lng: 126.284, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "곶자왈 숲 사이로 탐방로가 난 공원",
      en: ["Jeju Gotjawal Provincial Park", "Park with trails through gotjawal forest"] },
    { id: "p103", name: "화순곶자왈 생태탐방숲길", region: "서귀포 서부", lat: 33.273, lng: 126.339, tags: ["숲", "산책", "자연"], weather: FOREST, intro: "화순리 곶자왈 숲을 걷는 탐방로",
      en: ["Hwasun Gotjawal Trail", "Trail through the gotjawal forest of Hwasun"] },
    { id: "p104", name: "안덕계곡", region: "서귀포 서부", lat: 33.252, lng: 126.355, tags: ["자연", "산책", "풍경"], weather: FOREST, intro: "상록수 숲 사이로 흐르는 계곡",
      en: ["Andeok Valley", "Stream valley among evergreen trees"] },
    // 서귀포 시내
    { id: "p105", name: "이중섭거리", region: "서귀포 시내", lat: 33.247, lng: 126.564, tags: ["예술", "산책", "카페"], weather: FOG, intro: "이중섭미술관 앞, 공방과 카페가 늘어선 거리",
      en: ["Lee Jung-seob Street", "Street of workshops and cafés by the Lee Jung-seob museum"] },
    // 서귀포 동부
    { id: "p106", name: "글라스하우스", region: "서귀포 동부", lat: 33.425, lng: 126.930, tags: ["건축", "바다", "풍경"], weather: ALL, intro: "섭지코지 언덕 위, 안도 다다오가 설계한 유리 건물",
      en: ["Glass House", "Glass building by Tadao Ando on a Seopjikoji hill"] },
    { id: "p107", name: "성읍민속마을", region: "서귀포 동부", lat: 33.387, lng: 126.800, tags: ["역사", "문화", "산책"], weather: FOG, intro: "초가와 돌담이 남은 옛 정의현 마을",
      en: ["Seongeup Folk Village", "Old Jeonguihyeon village of thatched houses and stone walls"] },
    { id: "p108", name: "휴애리 자연생활공원", region: "서귀포 동부", lat: 33.303, lng: 126.632, tags: ["정원", "아이", "체험"], weather: FOG, intro: "계절 꽃과 동물 체험이 있는 공원",
      en: ["Hueree Natural Park", "Park with seasonal flowers and animal activities"] },
    { id: "p109", name: "제주허브동산", region: "서귀포 동부", lat: 33.340, lng: 126.810, tags: ["정원", "식물", "사진"], weather: FOG, intro: "허브 정원과 밤 조명이 있는 동산",
      en: ["Jeju Herb Garden", "Herb gardens with evening lights"] }
  ];
  // 원래 일정(출발점): 권역마다 5곳씩 추가 (확인 필요: 좌표는 대략 값)
  const ORIGINS = [
    // 제주시 서부
    { id: "o21", name: "금능 해변", region: "제주시 서부", lat: 33.390, lng: 126.235, tags: ["바다", "풍경", "아이"], intro: "비양도가 가깝게 보이는 얕은 해변", en: ["Geumneung Beach", "Shallow beach with Biyangdo close by"] },
    { id: "o22", name: "곽지 해변", region: "제주시 서부", lat: 33.450, lng: 126.305, tags: ["바다", "풍경", "사진"], intro: "용천수 노천탕이 있는 애월의 해변", en: ["Gwakji Beach", "Aewol beach with an open-air spring-water bath"] },
    { id: "o23", name: "비양도", region: "제주시 서부", lat: 33.407, lng: 126.228, tags: ["바다", "산책", "체험"], intro: "한림항에서 배로 들어가는 작은 섬", en: ["Biyangdo Island", "Small island reached by ferry from Hallim Port"] },
    { id: "o24", name: "금오름", region: "제주시 서부", lat: 33.354, lng: 126.306, tags: ["오름", "풍경", "사진"], intro: "분화구 습지가 있는 서쪽 오름", en: ["Geum Oreum", "Western volcanic hill with a crater pond"] },
    { id: "o25", name: "신창 풍차해안도로", region: "제주시 서부", lat: 33.345, lng: 126.175, tags: ["바다", "풍경", "사진"], intro: "바다 위 풍차를 따라가는 해안도로", en: ["Sinchang Windmill Coastal Road", "Coastal road along wind turbines in the sea"] },
    // 제주시내
    { id: "o26", name: "이호테우 해변", region: "제주시내", lat: 33.498, lng: 126.452, tags: ["바다", "풍경", "사진"], intro: "말 모양 등대가 서 있는 시내 가까운 해변", en: ["Iho Tewoo Beach", "Beach near the city with horse-shaped lighthouses"] },
    { id: "o27", name: "도두봉", region: "제주시내", lat: 33.507, lng: 126.467, tags: ["오름", "풍경", "산책"], intro: "공항 활주로가 내려다보이는 작은 오름", en: ["Dodubong", "Small hill overlooking the airport runway"] },
    { id: "o28", name: "사라봉", region: "제주시내", lat: 33.517, lng: 126.545, tags: ["오름", "산책", "풍경"], intro: "제주항과 노을이 보이는 시내 오름", en: ["Sarabong", "City hill with views of Jeju Port and sunsets"] },
    { id: "o29", name: "삼양 검은모래해변", region: "제주시내", lat: 33.526, lng: 126.586, tags: ["바다", "자연", "산책"], intro: "검은 모래가 깔린 시내 동쪽 해변", en: ["Samyang Black Sand Beach", "Black-sand beach east of the city"] },
    { id: "o30", name: "용연 구름다리", region: "제주시내", lat: 33.516, lng: 126.511, tags: ["자연", "풍경", "산책"], intro: "계곡 위에 놓인 출렁다리", en: ["Yongyeon Suspension Bridge", "Suspension bridge over a stream gorge"] },
    // 제주시 동부
    { id: "o31", name: "김녕 해변", region: "제주시 동부", lat: 33.558, lng: 126.759, tags: ["바다", "풍경", "아이"], intro: "흰 모래와 맑은 물빛의 구좌 해변", en: ["Gimnyeong Beach", "Gujwa beach of white sand and clear water"] },
    { id: "o32", name: "세화 해변", region: "제주시 동부", lat: 33.525, lng: 126.861, tags: ["바다", "카페", "감성"], intro: "에메랄드빛 바다 앞에 작은 카페가 있는 해변", en: ["Sehwa Beach", "Emerald beach with small cafés"] },
    { id: "o33", name: "용눈이오름", region: "제주시 동부", lat: 33.460, lng: 126.832, tags: ["오름", "풍경", "자연"], intro: "부드러운 능선이 이어지는 동쪽 오름", en: ["Yongnuni Oreum", "Eastern volcanic hill with soft ridgelines"] },
    { id: "o34", name: "아부오름", region: "제주시 동부", lat: 33.441, lng: 126.773, tags: ["오름", "풍경", "자연"], intro: "둥근 분화구가 한눈에 보이는 낮은 오름", en: ["Abu Oreum", "Low hill with a round crater in full view"] },
    { id: "o35", name: "동백동산", region: "제주시 동부", lat: 33.514, lng: 126.715, tags: ["숲", "산책", "자연"], intro: "선흘 곶자왈의 동백나무 숲길", en: ["Dongbaek Dongsan", "Camellia forest trail in the Seonheul gotjawal"] },
    // 중산간
    { id: "o36", name: "산굼부리", region: "중산간", lat: 33.434, lng: 126.692, tags: ["오름", "자연", "풍경"], intro: "넓은 분화구와 억새밭이 있는 곳", en: ["Sangumburi Crater", "Wide crater with silver grass fields"] },
    { id: "o37", name: "절물자연휴양림", region: "중산간", lat: 33.440, lng: 126.628, tags: ["숲", "산책", "자연"], intro: "삼나무 숲 사이로 산책로가 난 휴양림", en: ["Jeolmul Recreational Forest", "Recreational forest with walks among cedars"] },
    { id: "o38", name: "1100고지 습지", region: "중산간", lat: 33.357, lng: 126.462, tags: ["자연", "산책", "풍경"], intro: "1100도로 옆 고산 습지 탐방로", en: ["1100 Altitude Wetland", "High-altitude wetland trail by the 1100 Road"] },
    { id: "o39", name: "한라산 영실 코스", region: "중산간", lat: 33.360, lng: 126.497, tags: ["산", "자연", "풍경"], intro: "병풍바위를 지나 오르는 한라산 코스", en: ["Hallasan Yeongsil Trail", "Hallasan trail past the folding-screen cliffs"] },
    { id: "o40", name: "따라비오름", region: "중산간", lat: 33.390, lng: 126.762, tags: ["오름", "풍경", "사진"], intro: "세 개의 분화구와 억새로 알려진 오름", en: ["Ttarabi Oreum", "Volcanic hill known for three craters and silver grass"] },
    // 서귀포 서부
    { id: "o41", name: "용머리해안", region: "서귀포 서부", lat: 33.232, lng: 126.314, tags: ["바다", "자연", "풍경"], intro: "용암 층이 겹겹이 쌓인 해안 절벽 길", en: ["Yongmeori Coast", "Cliff path of layered volcanic rock"] },
    { id: "o42", name: "중문 색달 해변", region: "서귀포 서부", lat: 33.245, lng: 126.411, tags: ["바다", "풍경", "체험"], intro: "파도타기를 즐기는 중문 관광단지 해변", en: ["Jungmun Saekdal Beach", "Surfing beach in the Jungmun resort area"] },
    { id: "o43", name: "군산오름", region: "서귀포 서부", lat: 33.261, lng: 126.381, tags: ["오름", "풍경", "사진"], intro: "남쪽 바다와 산방산이 보이는 오름", en: ["Gunsan Oreum", "Hill with views of the south sea and Sanbangsan"] },
    { id: "o44", name: "사계 해안", region: "서귀포 서부", lat: 33.225, lng: 126.303, tags: ["바다", "풍경", "사진"], intro: "형제섬과 산방산이 보이는 해안길", en: ["Sagye Coast", "Coastal road facing Hyeongje Islets and Sanbangsan"] },
    { id: "o45", name: "가파도", region: "서귀포 서부", lat: 33.170, lng: 126.272, tags: ["바다", "산책", "체험"], intro: "청보리밭이 있는 평평한 섬, 배로 들어감", en: ["Gapado Island", "Flat island of green barley fields, reached by ferry"] },
    // 서귀포 시내
    { id: "o46", name: "외돌개", region: "서귀포 시내", lat: 33.240, lng: 126.545, tags: ["바다", "풍경", "산책"], intro: "바다 위에 홀로 선 바위와 해안 산책로", en: ["Oedolgae Rock", "Lone sea stack with a coastal walk"] },
    { id: "o47", name: "새연교·새섬", region: "서귀포 시내", lat: 33.239, lng: 126.560, tags: ["바다", "산책", "풍경"], intro: "서귀포항 다리를 건너 걷는 섬 산책로", en: ["Saeyeongyo Bridge & Saeseom", "Island walk across a bridge at Seogwipo Port"] },
    { id: "o48", name: "황우지 해안", region: "서귀포 시내", lat: 33.240, lng: 126.550, tags: ["바다", "자연", "체험"], intro: "바위로 둘러싸인 천연 수영장 해안", en: ["Hwangwooji Coast", "Natural rock pools by the sea"] },
    { id: "o49", name: "칠십리 시공원", region: "서귀포 시내", lat: 33.250, lng: 126.556, tags: ["정원", "산책", "풍경"], intro: "천지연폭포가 내려다보이는 시내 공원", en: ["Chilsimni Poetry Park", "City park overlooking Cheonjiyeon Falls"] },
    { id: "o50", name: "소정방폭포", region: "서귀포 시내", lat: 33.243, lng: 126.575, tags: ["자연", "바다", "풍경"], intro: "정방폭포 옆 바다로 떨어지는 작은 폭포", en: ["Sojeongbang Falls", "Small waterfall dropping into the sea near Jeongbang"] },
    // 서귀포 동부
    { id: "o51", name: "광치기 해변", region: "서귀포 동부", lat: 33.451, lng: 126.927, tags: ["바다", "풍경", "사진"], intro: "성산일출봉 앞 이끼 낀 바위 해변", en: ["Gwangchigi Beach", "Mossy rock beach facing Seongsan Ilchulbong"] },
    { id: "o52", name: "표선 해변", region: "서귀포 동부", lat: 33.326, lng: 126.837, tags: ["바다", "아이", "산책"], intro: "썰물 때 넓은 모래밭이 드러나는 해변", en: ["Pyoseon Beach", "Beach with wide sand flats at low tide"] },
    { id: "o53", name: "큰엉 해안경승지", region: "서귀포 동부", lat: 33.283, lng: 126.716, tags: ["바다", "산책", "풍경"], intro: "해안 절벽 위를 걷는 산책로", en: ["Keuneong Coast", "Walking path along coastal cliffs"] },
    { id: "o54", name: "신풍 신천 바다목장", region: "서귀포 동부", lat: 33.330, lng: 126.866, tags: ["바다", "풍경", "산책"], intro: "바다와 목장이 맞닿은 해안길", en: ["Sinpung-Sincheon Seaside Ranch", "Coastal path where ranch meets the sea"] },
    { id: "o55", name: "위미 동백나무 군락", region: "서귀포 동부", lat: 33.274, lng: 126.664, tags: ["정원", "식물", "사진"], intro: "돌담 따라 동백나무가 늘어선 마을", en: ["Wimi Camellia Grove", "Village of camellia trees along stone walls"] }
  ];
  const haveO = new Set(window.PLACES.origins.map(o => o.id));
  for (const { en, ...o } of ORIGINS) {
    if (haveO.has(o.id)) continue;
    window.PLACES.origins.push(o);
    if (window.PLACES_EN) window.PLACES_EN.names[o.id] = en;
  }

  const have = new Set(window.PLACES.places.map(p => p.id));
  for (const { en, ...p } of MORE) {
    if (have.has(p.id)) continue;
    window.PLACES.places.push(p);
    if (window.PLACES_EN) window.PLACES_EN.names[p.id] = en;
  }
})();
