/* 길드마스터: 에이전시 - 정적 데이터 (직업, 특성, 스킬 트리, 시설, 지역, 적, 업적). MIT */
(function (root) {
  'use strict';

  // 직업: 기본 능력치와 역할. 역할은 편성과 전투 규칙에 쓰인다.
  // role: front(전열) / back(후열) / heal(치유) / support(보조) / scout(정찰)
  const JOBS = {
    warrior:  { name: '검사',     tier: 1, role: 'front',   hp: 60, atk: 9,  mag: 2,  def: 7,  spd: 5,  luk: 4, blurb: '균형 잡힌 전열' },
    archer:   { name: '궁수',     tier: 1, role: 'back',    hp: 42, atk: 8,  mag: 2,  def: 3,  spd: 8,  luk: 6, blurb: '먼 거리 사냥꾼' },
    mage:     { name: '마법사',   tier: 1, role: 'back',    hp: 34, atk: 2,  mag: 11, def: 2,  spd: 5,  luk: 5, blurb: '강한 한 방' },
    cleric:   { name: '사제',     tier: 1, role: 'heal',    hp: 44, atk: 3,  mag: 8,  def: 5,  spd: 4,  luk: 5, blurb: '부상을 줄인다' },
    rogue:    { name: '도적',     tier: 1, role: 'scout',   hp: 40, atk: 7,  mag: 2,  def: 3,  spd: 10, luk: 8, blurb: '함정과 잠입' },
    knight:   { name: '기사',     tier: 2, role: 'front',   hp: 70, atk: 7,  mag: 1,  def: 10, spd: 3,  luk: 3, blurb: '든든한 방패' },
    monk:     { name: '무투가',   tier: 2, role: 'front',   hp: 54, atk: 9,  mag: 3,  def: 5,  spd: 8,  luk: 4, blurb: '맨주먹 연타' },
    alchemist:{ name: '연금술사', tier: 2, role: 'support', hp: 38, atk: 3,  mag: 9,  def: 3,  spd: 5,  luk: 7, blurb: '재료를 더 얻는다' },
    bard:     { name: '음유시인', tier: 2, role: 'support', hp: 40, atk: 3,  mag: 6,  def: 3,  spd: 6,  luk: 9, blurb: '파티 사기 상승' },
    samurai:  { name: '무사',     tier: 3, role: 'front',   hp: 52, atk: 11, mag: 2,  def: 5,  spd: 8,  luk: 4, blurb: '일격필살' },
    gunner:   { name: '총잡이',   tier: 3, role: 'back',    hp: 40, atk: 10, mag: 1,  def: 3,  spd: 6,  luk: 6, blurb: '빠른 사격' },
    summoner: { name: '소환사',   tier: 3, role: 'back',    hp: 36, atk: 2,  mag: 10, def: 2,  spd: 4,  luk: 6, blurb: '소환수가 대신 싸움' },
    necro:    { name: '네크로맨서', tier: 3, role: 'back',  hp: 36, atk: 3,  mag: 10, def: 3,  spd: 4,  luk: 5, blurb: '쓰러진 적을 부림' },
  };
  const JOB_IDS = Object.keys(JOBS);

  // 특성: 모두 장단점이 있다. 결과 보고서 문구에도 영향을 준다.
  const TRAITS = {
    brave:       { name: '용맹',     desc: '토벌/구출 +4%, 받는 피해 +10%',   hunt: .04, rescue: .04, dmg: 1.10,
                   line: '{n}이(가) 가장 먼저 뛰어들었다.' },
    careful:     { name: '신중',     desc: '받는 피해 -15%, 속도 판정 -2%',   dmg: .85, spdMod: -.02,
                   line: '{n}은(는) 발소리까지 확인하며 움직였다.' },
    greedy:      { name: '탐욕',     desc: '골드 +10%, 임금 체불에 민감',     gold: .10, wageSens: 2,
                   line: '{n}이(가) 전리품 목록부터 챙겼다.' },
    loyal:       { name: '의리',     desc: '임금 -15%, 충성이 잘 안 떨어짐',  wage: .85, wageSens: .3,
                   line: '{n}이(가) 동료 앞을 막아섰다.' },
    coward:      { name: '겁쟁이',   desc: '토벌 -5%, 실패 시 피해 -25%',     hunt: -.05, failDmg: .75, fearful: true,
                   line: '{n}은(는) 떨면서도 대열을 지켰다.' },
    fierce:      { name: '호전적',   desc: '공격력 +8%, 호위 -4%',            atkPct: .08, escort: -.04,
                   line: '{n}이(가) 이를 드러내며 웃었다.' },
    cheerful:    { name: '낙천',     desc: '파티 전원 판정 +2%',              party: .02,
                   line: '{n}의 농담에 파티 분위기가 풀렸다.' },
    meticulous:  { name: '꼼꼼',     desc: '재료 +20%, 함정 대응 +6%',        mats: .20, explore: .06,
                   line: '{n}이(가) 지도를 다시 그렸다.' },
    drunk:       { name: '술꾼',     desc: '임금 +20%, 수면 중 회복 +',       wage: 1.2, rest: 1.25,
                   line: '{n}의 몸에서 술 냄새가 났지만 손은 정확했다.' },
    ambitious:   { name: '야심가',   desc: '경험치 +20%',                     xp: .20,
                   line: '{n}이(가) 다음 의뢰 등급을 물어봤다.' },
    cold:        { name: '냉정',     desc: '전원 판정 +3%, 사기 영향 적음',   party: .03, wageSens: .5,
                   line: '{n}은(는) 표정 하나 바꾸지 않았다.' },
    lucky:       { name: '행운아',   desc: '행운 +20%',                       lukPct: .20,
                   line: '{n}이(가) 우연히 밟은 바닥이 열쇠였다.' },
    trickster:   { name: '장난꾸러기', desc: '결과 편차가 커짐',              variance: .08,
                   line: '{n}이(가) 적의 모자를 훔쳐 달아났다.' },
    // 개인 의뢰 보상 특성 (b66) - 무작위 배정 풀에서는 제외된다
    pt_blade:  { name: '시련의 검',   desc: '공격 +8%, 주는 피해 +5% (개인 의뢰 보상)', atkPct: .08, dmg: 1.05,
                 line: '{n}의 검이 시련을 증명했다.' },
    pt_wind:   { name: '바람의 눈',   desc: '행운 +10%, 토벌 +5% (개인 의뢰 보상)',     lukPct: .10, hunt: .05,
                 line: '{n}의 화살이 바람을 갈랐다.' },
    pt_mana:   { name: '해방된 마력', desc: '마력 +10% (개인 의뢰 보상)',               magPct: .10,
                 line: '{n}의 마력이 봉인을 깨고 흘러나왔다.' },
    pt_bless:  { name: '고대의 축복', desc: '체력 +8%, 마력 +6% (개인 의뢰 보상)',       hpPct: .08, magPct: .06,
                 line: '{n}에게 고대의 빛이 내렸다.' },
    pt_shadow: { name: '그림자 발걸음', desc: '행운 +8%, 주는 피해 +3% (개인 의뢰 보상)', lukPct: .08, dmg: 1.03,
                 line: '{n}은(는) 그림자처럼 스쳐 지나갔다.' },
    pt_veteran:{ name: '베테랑의 자부', desc: '공격 +4%, 체력 +6% (개인 의뢰 보상)',     atkPct: .04, hpPct: .06,
                 line: '{n}은(는) 흉터 하나하나가 훈장이라 했다.' },
  };
  const TRAIT_IDS = Object.keys(TRAITS).filter((t) => t.indexOf('pt_') !== 0);

  // 스킬 트리: 직업별 6칸. [이름, 효과]. 1단 둘, 2단 둘, 3단 둘 (c는 a 선행, d는 b 선행, e는 c, f는 d)
  // 효과 키: hp atk mag def spd luk (퍼센트), vs.hunt 등 (종류별 판정 보너스), heal(피해 감소), morale(파티 판정)
  const T = (n, e) => ({ name: n, fx: e });
  const TREE = {
    warrior:  [T('강타', { atk: .08 }), T('단단한 몸', { hp: .10 }), T('연속 베기', { atk: .08, vs: { hunt: .04 } }), T('방패 막기', { def: .12 }), T('전열 지휘', { morale: .03 }), T('불굴', { hp: .15, def: .06 })],
    archer:   [T('조준', { atk: .08 }), T('가벼운 발', { spd: .10 }), T('관통 사격', { atk: .10, vs: { hunt: .04 } }), T('매의 눈', { luk: .12, vs: { scout: .04 } }), T('연사', { atk: .12 }), T('사냥 감각', { vs: { gather: .06, hunt: .04 } })],
    mage:     [T('마력 집중', { mag: .10 }), T('마나 순환', { hp: .08, mag: .04 }), T('화염 구', { mag: .10, vs: { hunt: .05 } }), T('장벽', { def: .12 }), T('폭발', { mag: .14 }), T('원소 공명', { mag: .08, morale: .02 })],
    cleric:   [T('축복', { mag: .08 }), T('신앙심', { hp: .10 }), T('치유의 빛', { heal: .08 }), T('성역', { def: .10, heal: .04 }), T('대치유', { heal: .12 }), T('수호의 기도', { morale: .03, heal: .06 })],
    rogue:    [T('은신', { spd: .10 }), T('손재주', { luk: .10 }), T('함정 해제', { vs: { explore: .06, rescue: .04 } }), T('급소 찌르기', { atk: .12 }), T('그림자 걸음', { spd: .12, vs: { scout: .05 } }), T('도둑의 눈', { luk: .12, gold: .06 })],
    knight:   [T('중갑 숙련', { def: .12 }), T('돌격', { atk: .08 }), T('호위 자세', { vs: { escort: .06 } }), T('맹세', { hp: .12 }), T('철벽', { def: .16 }), T('기사도', { morale: .03, vs: { escort: .04 } })],
    monk:     [T('호흡', { hp: .10 }), T('연타', { atk: .08 }), T('기 모으기', { atk: .06, mag: .06 }), T('회피 보법', { spd: .10 }), T('폭풍 연타', { atk: .12 }), T('명상', { heal: .05, luk: .08 })],
    alchemist:[T('폭탄 제조', { mag: .08 }), T('약초학', { heal: .05 }), T('재료 감별', { mats: .15 }), T('독 바르기', { atk: .08, mag: .06 }), T('대폭발', { mag: .12 }), T('만능약', { heal: .08, mats: .10 })],
    bard:     [T('용기의 노래', { morale: .02 }), T('빠른 템포', { spd: .08 }), T('치유의 선율', { heal: .05 }), T('조롱', { def: .08 }), T('서사시', { morale: .03 }), T('앙코르', { xp: .10, morale: .02 })],
    samurai:  [T('발도', { atk: .10 }), T('정신 통일', { spd: .06, luk: .06 }), T('일섬', { atk: .10, vs: { hunt: .05 } }), T('명경지수', { def: .10 }), T('무아', { atk: .14 }), T('무사도', { hp: .12, morale: .02 })],
    gunner:   [T('사격 자세', { atk: .08 }), T('장전 숙련', { spd: .10 }), T('치명 사격', { atk: .10, luk: .06 }), T('엄폐', { def: .10 }), T('난사', { atk: .12 }), T('현상금 사냥', { gold: .08, vs: { hunt: .04 } })],
    summoner: [T('소환 계약', { mag: .08 }), T('정령 친화', { hp: .08 }), T('소환수 강화', { mag: .10 }), T('결계', { def: .10 }), T('대소환', { mag: .14 }), T('유대', { morale: .03, hp: .08 })],
    necro:    [T('죽음의 속삭임', { mag: .08 }), T('뼈 방패', { def: .10 }), T('영혼 흡수', { heal: .05, mag: .06 }), T('저주', { atk: .08, mag: .06 }), T('해골 군단', { mag: .14 }), T('불사의 계약', { hp: .15, def: .05 })],
  };
  const NODE_REQ = [null, null, 0, 1, 2, 3]; // 각 칸의 선행 칸
  const NODE_COST = [1, 1, 2, 2, 3, 3];

  const TYPES = {
    hunt:    { name: '토벌',  icon: '검', weights: [['조우', { spd: .4, luk: .3, atk: .3 }, .8], ['교전', { atk: .45, mag: .35, def: .2 }, 1.2], ['마무리', { atk: .4, mag: .3, spd: .3 }, 1.0]], hazard: 1.0,
              desc: '적을 쓰러뜨린다. 치유와 전열이 피해를 줄인다.' },
    escort:  { name: '호위',  icon: '방', weights: [['출발', { luk: .4, spd: .3, def: .3 }, .7], ['매복', { def: .5, atk: .25, spd: .25 }, 1.1], ['돌파', { def: .45, atk: .3, mag: .25 }, 1.15]], hazard: .9,
              desc: '의뢰인을 지킨다. 의뢰인 체력이 0이 되면 실패. 전열 필수.' },
    explore: { name: '탐사',  icon: '탐', weights: [['탐색', { luk: .4, spd: .3, mag: .3 }, .8], ['함정', { luk: .45, spd: .35, mag: .2 }, 1.0], ['심층', { mag: .3, atk: .2, def: .2, luk: .3 }, 1.05]], hazard: .7,
              desc: '미지의 장소를 조사한다. 함정에 강한 도적, 숨은 보물 기회.' },
    gather:  { name: '수집',  icon: '재', weights: [['채집', { spd: .35, luk: .35, atk: .15, mag: .15 }, .7], ['운반', { spd: .4, def: .3, luk: .3 }, .8]], hazard: .35,
              desc: '재료를 모은다. 위험은 낮고 재료가 많다.' },
    scout:   { name: '정찰',  icon: '정', weights: [['잠입', { spd: .55, luk: .45 }, .9], ['관찰', { luk: .5, mag: .3, spd: .2 }, 1.0]], hazard: .5,
              desc: '짧고 가볍다. 성공하면 정보를 얻어 다음 의뢰가 쉬워진다.' },
    rescue:  { name: '구출',  icon: '구', weights: [['침투', { spd: .45, luk: .3, atk: .25 }, 1.0], ['교전', { atk: .35, def: .3, mag: .35 }, 1.2], ['탈출', { spd: .45, def: .3, luk: .25 }, 1.1]], hazard: 1.1,
              desc: '붙잡힌 사람을 구한다. 성공하면 새 용병이 합류할 수 있다.' },
  };
  const TYPE_IDS = Object.keys(TYPES);

  // 지역. tier = 열리는 평판 단계. theme은 pixmerc-world 테마.
  const REGIONS = {
    meadow: { name: '푸른 초원',     theme: 'meadow', kind: 'field',   tier: 0, mult: 1.0, enemies: ['들늑대', '고블린 정찰병', '산적', '들개 무리'] },
    cave:   { name: '검은 동굴',     theme: 'cave',   kind: 'dungeon', tier: 1, mult: 1.1, enemies: ['박쥐 떼', '해골 병사', '동굴 트롤', '슬라임'] },
    autumn: { name: '붉은 숲',       theme: 'autumn', kind: 'field',   tier: 1, mult: 1.1, enemies: ['멧돼지', '숲도적', '독거미', '늑대 인간'] },
    desert: { name: '모래 폐허',     theme: 'desert', kind: 'field',   tier: 2, mult: 1.25, enemies: ['전갈', '사막 도적', '모래 정령', '미라'] },
    snow:   { name: '서리 고원',     theme: 'snow',   kind: 'field',   tier: 3, mult: 1.4, enemies: ['설원 늑대', '얼음 거인', '서리 마녀', '눈보라 정령'] },
  };
  const REGION_IDS = Object.keys(REGIONS);

  const RANKS = ['E', 'D', 'C', 'B', 'A', 'S'];
  const RANK_POWER = [34, 62, 108, 180, 300, 480]; // 단계별 기준 전투력(파티 합산 판정 값)
  const RANK_DUR = [190, 260, 340, 430, 540, 660]; // 분(게임 시간)
  const RANK_GOLD = [38, 72, 130, 230, 400, 700];
  const RANK_REP = [4, 7, 12, 20, 33, 55];

  const TIERS = [
    { name: '신생', rep: 0 }, { name: '이름난', rep: 60 }, { name: '유명', rep: 200 },
    { name: '명문', rep: 500 }, { name: '전설', rep: 1200 },
  ];

  const FACILITIES = {
    dorm:    { name: '숙소',   base: 120, mats: 0,  max: 10, start: 1, desc: '용병 정원과 휴식 회복' },
    yard:    { name: '훈련장', base: 100, mats: 4,  max: 10, start: 1, desc: '훈련 자리와 경험치' },
    smithy:  { name: '대장간', base: 150, mats: 10, max: 10, start: 0, desc: '장비 등급 해금' },
    clinic:  { name: '의무실', base: 120, mats: 6,  max: 10, start: 0, desc: '부상 회복 속도, 중상 완화' },
    tavern:  { name: '주점',   base: 100, mats: 0,  max: 10, start: 1, desc: '의뢰 수, 후보 수, 정보 정확도' },
    store:   { name: '창고',   base: 80,  mats: 0,  max: 10, start: 1, desc: '재료 보관 한도' },
  };
  const FAC_IDS = Object.keys(FACILITIES);

  const ACHIEVEMENTS = [
    ['first', '첫 의뢰', '의뢰를 처음 성공했다', s => s.stats.wins >= 1],
    ['wins10', '단골 길드', '의뢰 10회 성공', s => s.stats.wins >= 10],
    ['wins50', '이름이 퍼진다', '의뢰 50회 성공', s => s.stats.wins >= 50],
    ['wins150', '살아있는 장부', '의뢰 150회 성공', s => s.stats.wins >= 150],
    ['hurt', '첫 중상', '용병이 중상을 입었다', s => s.stats.injuries >= 1],
    ['retire', '떠나는 뒷모습', '용병이 은퇴했다', s => s.hall.length >= 1],
    ['jobs5', '다양한 얼굴', '직업 5종 고용', s => Object.keys(s.codex.jobs).length >= 5],
    ['jobs13', '모든 길드', '직업 13종 고용', s => Object.keys(s.codex.jobs).length >= 13],
    ['tier1', '이름난 길드', '평판 단계 이름난', s => s.tier >= 1],
    ['tier2', '유명 길드', '평판 단계 유명', s => s.tier >= 2],
    ['tier3', '명문 길드', '평판 단계 명문', s => s.tier >= 3],
    ['tier4', '전설의 길드', '평판 단계 전설', s => s.tier >= 4],
    ['fac3', '번듯한 건물', '시설 하나 3레벨', s => FAC_IDS.some(f => s.fac[f] >= 3)],
    ['gold1000', '두둑한 금고', '금 1000 보유', s => s.gold >= 1000],
    ['lv15', '노련한 용병', '용병 15레벨', s => s.mercs.concat(s.hall).some(m => m.level >= 15)],
    ['clean20', '무사귀환', '부상 없이 20회 연속 성공', s => s.stats.cleanStreak >= 20],
    ['legacy', '유산', '은퇴 용병의 특성을 후배가 이었다', s => s.stats.inherited >= 1],
    ['deleg', '믿고 맡긴다', '완전 위임으로 3일 보냈다', s => s.stats.delegDays >= 3],
  ];

  const NAMES_A = ['한', '서', '윤', '강', '유', '도', '차', '민', '진', '백', '설', '모', '곽', '배', '연', '표'];
  const NAMES_B = ['아라', '도윤', '세인', '하준', '리온', '카이', '노아', '비안', '로아', '태오', '이든', '미르', '솔', '다온', '라엘', '겨울', '바람', '재이', '무진', '아린', '시온', '해든', '유나', '준호'];
  const EPITHETS = ['붉은', '조용한', '떠돌이', '철벽', '느린', '웃는', '외눈', '그림자', '밤샘', '재투성이', '맹약의', '낡은 칼'];

  const exp = { JOBS, JOB_IDS, TRAITS, TRAIT_IDS, TREE, NODE_REQ, NODE_COST, TYPES, TYPE_IDS, REGIONS, REGION_IDS, RANKS, RANK_POWER, RANK_DUR, RANK_GOLD, RANK_REP, TIERS, FACILITIES, FAC_IDS, ACHIEVEMENTS, NAMES_A, NAMES_B, EPITHETS };
  if (typeof module !== 'undefined' && module.exports) module.exports = exp; else root.GMData = exp;
})(typeof window !== 'undefined' ? window : globalThis);
