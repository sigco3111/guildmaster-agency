/* 길드마스터: 에이전시 - 길드 사건 데이터. 화면 없음. MIT
 * who: none | one | pair   req: day, tier, job[], trait[], bond, mercs, gold
 * fx: ['gold',n] ['rep',n] ['mats',n] ['xp',w,n] ['loy',w,n] ['hp',w,비율] ['expr',w,표정] ['bond',종류] ['injure',w] ['trait',w,새특성] ['leave',w] ['chance',확률,[성공fx],[실패fx]]
 * w: a | b | all    금액은 길드 규모에 따라 배율이 붙는다.
 * text 안의 {a|이/가} 는 받침에 맞는 조사가 붙는다. {a}는 이름만.
 * tale: 개인 사연 이름. chain: {to, days} 다음 장이 며칠 뒤에 찾아온다.
 * tag: safe(신중) risk(모험) kind(인정)  위임 상태에서 길드장이 고르는 기준이다. */
(function (root) {
  'use strict';
  const E = [];
  const ev = (o) => { E.push(o); };

  // ---- 가벼운 일상 ----
  ev({ id: 'pouch', who: 'one', text: '{a|이/가} 길에서 주운 주머니를 길드에 내놓았다.', fx: [['gold', 40], ['expr', 'a', 'sly']] });
  ev({ id: 'solo', who: 'one', text: '{a|이/가} 새벽부터 홀로 무기를 휘둘렀다. 경험이 쌓였다.', fx: [['xp', 'a', 14]] });
  ev({ id: 'sleep', who: 'one', text: '{a|이/가} 푹 자고 일어났다. 몸이 가볍다.', fx: [['hp', 'a', .35]] });
  ev({ id: 'cook', who: 'one', req: { trait: ['cheerful'] }, text: '{a|이/가} 솜씨를 부려 저녁을 차렸다. 모두의 얼굴이 풀렸다.', fx: [['loy', 'all', 2], ['expr', 'all', 'happy']] });
  ev({ id: 'cat', who: 'none', text: '길고양이 한 마리가 홀에 눌러앉았다. 다들 모른 척하며 밥을 챙겨준다.', fx: [['loy', 'all', 1]] });
  ev({ id: 'rain', who: 'none', text: '밤새 비가 샜다. 지붕을 때우느라 모두 한바탕 소동을 치렀다.', fx: [['gold', -18], ['loy', 'all', 1]] });
  ev({ id: 'tavern', who: 'pair', text: '{a|와/과} {b|이/가} 주점에서 의기투합했다. 함께 나가면 호흡이 잘 맞는다.', fx: [['bond', 'friend'], ['loy', 'all', 2], ['expr', 'all', 'happy']] });
  ev({ id: 'quarrel', who: 'pair', text: '{a|와/과} {b|이/가} 몫을 두고 말다툼을 벌였다. 같은 파티는 피하는 편이 낫다.', fx: [['bond', 'rival'], ['loy', 'all', -3], ['expr', 'all', 'angry']] });
  ev({ id: 'duel', who: 'pair', req: { trait: ['fierce', 'brave'] }, text: '{a|와/과} {b|이/가} 마당에서 목검으로 겨뤘다. 승부는 났지만 앙금은 없다.', fx: [['xp', 'all', 10], ['bond', 'friend']] });
  ev({ id: 'carry', who: 'pair', req: { bond: 'friend' }, text: '{a|이/가} 다친 {b|을/를} 업고 길드까지 걸어왔다. 둘의 사이가 한결 두터워졌다.', fx: [['loy', 'all', 4], ['hp', 'b', .2]] });
  ev({ id: 'prank', who: 'pair', req: { trait: ['cheerful'] }, text: '{a|이/가} {b|의/의} 장화에 밀가루를 채워뒀다. 홀이 웃음바다가 됐다.', fx: [['loy', 'all', 1], ['expr', 'all', 'happy']] });
  ev({ id: 'rumor', who: 'none', req: { day: 3 }, text: '주점에서 이 길드 이야기가 돌고 있다. 의뢰인 몇이 문을 두드렸다.', fx: [['rep', 4]] });
  ev({ id: 'tax', who: 'none', req: { day: 6 }, text: '마을 서기관이 길드 등록세를 걷어갔다.', fx: [['gold', -40]] });

  // ---- 길드장이 고르는 일 ----
  ev({ id: 'peddler', who: 'none', req: { day: 2 }, title: '떠돌이 상인', text: '떠돌이 상인이 수상한 재료 꾸러미를 내밀었다. "싸게 드리리다."',
    choices: [
      { t: '제값에 산다', tag: 'safe', fx: [['gold', -35], ['mats', 8]], res: '꾸러미는 쓸 만했다.' },
      { t: '값을 깎는다', tag: 'risk', fx: [['chance', .5, [['mats', 14]], [['gold', -25]]]], res: '흥정이 끝났다.' },
      { t: '돌려보낸다', tag: 'safe', fx: [], res: '상인은 투덜대며 떠났다.' }] });
  ev({ id: 'lostkid', who: 'one', req: { day: 2 }, title: '길 잃은 아이', text: '{a|이/가} 길 잃은 아이를 데려왔다. 부모를 찾아줄 사람이 필요하다.',
    choices: [
      { t: '직접 찾아준다', tag: 'kind', fx: [['rep', 5], ['loy', 'a', 3], ['gold', -8]], res: '아이는 집에 돌아갔고, 마을에 소문이 퍼졌다.' },
      { t: '자경단에 맡긴다', tag: 'safe', fx: [['rep', 1]], res: '자경단이 아이를 넘겨받았다.' }] });
  ev({ id: 'debtor', who: 'one', req: { day: 4, trait: ['greedy'] }, title: '빚쟁이', text: '{a|의/의} 빚쟁이가 길드 문 앞에서 소란을 피운다.',
    choices: [
      { t: '대신 갚아준다', tag: 'kind', fx: [['gold', -70], ['loy', 'a', 8]], res: '{a|은/는} 고개를 푹 숙였다.' },
      { t: '쫓아낸다', tag: 'risk', fx: [['chance', .6, [['rep', 2]], [['rep', -4], ['loy', 'a', -4]]]], res: '문 앞이 조용해졌다.' },
      { t: '본인이 해결하게 둔다', tag: 'safe', fx: [['loy', 'a', -2]], res: '{a|은/는} 말없이 나갔다.' }] });
  ev({ id: 'noble', who: 'none', req: { day: 5, tier: 1 }, title: '귀족의 은밀한 부탁', text: '두건을 쓴 귀족이 소문 나지 않게 처리할 일이 있다며 금을 내보였다.',
    choices: [
      { t: '맡는다', tag: 'risk', fx: [['gold', 90], ['chance', .35, [['rep', -8]], [['rep', 3]]]], res: '일은 조용히 끝났다.' },
      { t: '정중히 거절한다', tag: 'safe', fx: [['rep', 1]], res: '귀족은 말없이 돌아갔다.' }] });
  ev({ id: 'drunk', who: 'one', req: { day: 3 }, title: '술 취한 난동', text: '{a|이/가} 술에 취해 주점 의자를 부쉈다. 주인이 찾아왔다.',
    choices: [
      { t: '변상시키고 꾸짖는다', tag: 'safe', fx: [['gold', -15], ['loy', 'a', -3]], res: '{a|은/는} 풀이 죽었다.' },
      { t: '길드가 변상하고 넘어간다', tag: 'kind', fx: [['gold', -30], ['loy', 'a', 5]], res: '{a|은/는} 다음부터 조심하겠다고 했다.' }] });
  ev({ id: 'scout', who: 'one', req: { day: 6 }, title: '다른 길드의 스카우트', text: '라이벌 길드 사람이 {a|에게} 더 높은 임금을 제안했다는 소문이 돈다.',
    choices: [
      { t: '임금을 올려 붙잡는다', tag: 'kind', fx: [['gold', -60], ['loy', 'a', 10]], res: '{a|은/는} 남기로 했다.' },
      { t: '본인에게 맡긴다', tag: 'risk', fx: [['chance', .25, [['leave', 'a']], [['loy', 'a', 4]]]], res: '{a|의/의} 결정을 기다렸다.' }] });
  ev({ id: 'map', who: 'one', req: { day: 4 }, title: '폐허에서 나온 지도', text: '{a|이/가} 폐허에서 낡은 지도 조각을 주워왔다.',
    choices: [
      { t: '직접 파본다', tag: 'risk', fx: [['chance', .5, [['mats', 18], ['gold', 50]], [['gold', -20]]]], res: '지도를 따라 나섰다.' },
      { t: '수집가에게 판다', tag: 'safe', fx: [['gold', 45]], res: '수집가가 값을 쳐줬다.' }] });
  ev({ id: 'festival', who: 'none', req: { day: 5 }, title: '마을 축제', text: '마을 축제에 길드를 초대한다는 전갈이 왔다.',
    choices: [
      { t: '다 같이 간다', tag: 'kind', fx: [['gold', -30], ['loy', 'all', 4], ['rep', 3]], res: '밤늦도록 웃음이 이어졌다.' },
      { t: '일이 우선이다', tag: 'safe', fx: [['rep', -1]], res: '전갈에 정중히 답했다.' }] });
  ev({ id: 'pilgrim', who: 'one', req: { day: 3, job: ['cleric', 'monk'] }, title: '병든 순례자', text: '병든 순례자가 쓰러졌다. {a|이/가} 돌보자고 했다.',
    choices: [
      { t: '길드 침대를 내어준다', tag: 'kind', fx: [['gold', -20], ['rep', 5], ['xp', 'a', 12]], res: '순례자는 사흘 뒤 일어나 감사를 전했다.' },
      { t: '의원에 보낸다', tag: 'safe', fx: [['gold', -8], ['rep', 1]], res: '순례자를 의원에 데려다줬다.' }] });
  ev({ id: 'theft', who: 'none', req: { day: 7 }, title: '창고 도난', text: '밤사이 창고에서 재료가 사라졌다. 발자국이 골목으로 이어진다.',
    choices: [
      { t: '쫓아간다', tag: 'risk', fx: [['chance', .5, [['mats', 10], ['rep', 3]], [['mats', -6]]]], res: '골목으로 뛰어들었다.' },
      { t: '자경단에 신고한다', tag: 'safe', fx: [['mats', -4], ['rep', 1]], res: '자경단이 조서를 받아갔다.' },
      { t: '덮어둔다', tag: 'safe', fx: [['mats', -8]], res: '문단속만 새로 했다.' }] });

  // ---- 개인 사연: 한 용병이 겪는 세 장짜리 이야기 ----
  ev({ id: 'debt1', who: 'one', tale: '빚진 검', req: { day: 5, trait: ['greedy'] }, title: '사연: 빚진 검 (1)', text: '{a|의} 짐에서 빚 문서가 떨어졌다. 액수가 작지 않다.',
    choices: [
      { t: '모른 척한다', tag: 'safe', fx: [], res: '{a|은/는} 문서를 급히 주워 넣었다.' },
      { t: '말을 걸어본다', tag: 'kind', fx: [['loy', 'a', 3]], res: '{a|은/는} 길게 한숨을 쉬었다.' }], chain: { to: 'debt2', days: 3 } });
  ev({ id: 'debt2', who: 'one', tale: '빚진 검', title: '사연: 빚진 검 (2)', text: '채권자가 길드에 직접 왔다. {a|이/가} 창백한 얼굴로 서 있다.',
    choices: [
      { t: '길드가 보증을 선다', tag: 'kind', fx: [['gold', -80], ['loy', 'a', 10]], res: '채권자는 기한을 늘려주고 돌아갔다.' },
      { t: '본인 몫으로 갚게 한다', tag: 'safe', fx: [['loy', 'a', -4], ['xp', 'a', 10]], res: '{a|은/는} 이를 악물었다.' }], chain: { to: 'debt3', days: 4 } });
  ev({ id: 'debt3', who: 'one', tale: '빚진 검', title: '사연: 빚진 검 (3)', text: '{a|이/가} 마지막 상환을 마쳤다. 오랜만에 홀가분한 얼굴이다.',
    fx: [['loy', 'a', 8], ['xp', 'a', 30], ['expr', 'a', 'happy'], ['rep', 2]], end: true });

  ev({ id: 'master1', who: 'one', tale: '옛 스승의 소문', req: { day: 6, job: ['warrior', 'knight', 'monk'] }, title: '사연: 옛 스승의 소문 (1)', text: '{a|의} 옛 스승이 근처 마을에 머문다는 소문이 들렸다.',
    choices: [
      { t: '다녀오게 한다', tag: 'kind', fx: [['gold', -20], ['loy', 'a', 4]], res: '{a|은/는} 이른 새벽에 길을 나섰다.' },
      { t: '지금은 바쁘다', tag: 'safe', fx: [['loy', 'a', -2]], res: '{a|은/는} 말없이 칼을 닦았다.' }], chain: { to: 'master2', days: 3 } });
  ev({ id: 'master2', who: 'one', tale: '옛 스승의 소문', title: '사연: 옛 스승의 소문 (2)', text: '{a|이/가} 돌아왔다. 스승은 몸이 쇠했지만 눈빛은 그대로였다고 한다.',
    fx: [['xp', 'a', 25], ['expr', 'a', 'dominant']], chain: { to: 'master3', days: 4 } });
  ev({ id: 'master3', who: 'one', tale: '옛 스승의 소문', title: '사연: 옛 스승의 소문 (3)', text: '스승이 제자의 이름으로 길드에 후원금을 보내왔다.',
    fx: [['gold', 120], ['rep', 6], ['loy', 'a', 8], ['xp', 'a', 40]], end: true });

  ev({ id: 'fear1', who: 'one', tale: '첫 사냥의 악몽', req: { day: 4, trait: ['coward'] }, title: '사연: 첫 사냥의 악몽 (1)', text: '{a|이/가} 밤마다 식은땀을 흘린다. 첫 사냥의 악몽이라고 한다.',
    fx: [['expr', 'a', 'fear'], ['loy', 'a', -1]], chain: { to: 'fear2', days: 3 } });
  ev({ id: 'fear2', who: 'one', tale: '첫 사냥의 악몽', title: '사연: 첫 사냥의 악몽 (2)', text: '{a|이/가} 훈련장에서 혼자 서성인다. 어떻게 도울까.',
    choices: [
      { t: '곁에서 함께 훈련한다', tag: 'kind', fx: [['xp', 'a', 20], ['loy', 'a', 5]], res: '{a|의} 손떨림이 조금 잦아들었다.' },
      { t: '실전으로 부딪히게 한다', tag: 'risk', fx: [['chance', .5, [['xp', 'a', 40]], [['injure', 'a']]]], res: '{a|은/는} 눈을 질끈 감았다.' }], chain: { to: 'fear3', days: 4 } });
  ev({ id: 'fear3', who: 'one', tale: '첫 사냥의 악몽', title: '사연: 첫 사냥의 악몽 (3)', text: '{a|이/가} 새벽 훈련을 한 번도 빠지지 않았다. 눈빛이 달라졌다.',
    fx: [['trait', 'a', 'careful'], ['xp', 'a', 25], ['expr', 'a', 'dominant']], end: true });

  ev({ id: 'letter1', who: 'one', tale: '고향의 편지', req: { day: 5, job: ['cleric', 'mage', 'alchemist'] }, title: '사연: 고향의 편지 (1)', text: '{a|에게} 고향에서 편지가 왔다. 읽고 나서 말수가 줄었다.',
    fx: [['expr', 'a', 'sad']], chain: { to: 'letter2', days: 3 } });
  ev({ id: 'letter2', who: 'one', tale: '고향의 편지', title: '사연: 고향의 편지 (2)', text: '{a|이/가} 며칠 고향에 다녀오고 싶다고 조심스레 말했다.',
    choices: [
      { t: '보내준다', tag: 'kind', fx: [['loy', 'a', 8], ['gold', -15]], res: '{a|은/는} 허리를 깊이 숙였다.' },
      { t: '일이 끝나면 가라고 한다', tag: 'safe', fx: [['loy', 'a', -3]], res: '{a|은/는} 고개를 끄덕였다.' }], chain: { to: 'letter3', days: 4 } });
  ev({ id: 'letter3', who: 'one', tale: '고향의 편지', title: '사연: 고향의 편지 (3)', text: '{a|이/가} 고향 특산물을 한 아름 안고 돌아왔다. 얼굴이 밝다.',
    fx: [['mats', 12], ['loy', 'a', 6], ['xp', 'a', 20], ['expr', 'a', 'happy']], end: true });

  ev({ id: 'shadow1', who: 'one', tale: '그림자의 의뢰', req: { day: 7, job: ['rogue', 'archer'] }, title: '사연: 그림자의 의뢰 (1)', text: '낯선 사내가 {a|을/를} 찾아왔다. 예전 동료라 했다.',
    choices: [
      { t: '만나게 한다', tag: 'risk', fx: [['loy', 'a', 2]], res: '둘은 골목으로 사라졌다.' },
      { t: '돌려보낸다', tag: 'safe', fx: [['loy', 'a', -2]], res: '사내는 말없이 물러났다.' }], chain: { to: 'shadow2', days: 3 } });
  ev({ id: 'shadow2', who: 'one', tale: '그림자의 의뢰', title: '사연: 그림자의 의뢰 (2)', text: '{a|이/가} 사내가 위험한 일에 엮였다고 털어놨다. 도와달라 한다.',
    choices: [
      { t: '길드가 돕는다', tag: 'kind', fx: [['gold', -50], ['chance', .7, [['rep', 4], ['loy', 'a', 8]], [['rep', -3]]]], res: '밤새 골목을 뛰었다.' },
      { t: '선을 긋는다', tag: 'safe', fx: [['loy', 'a', -5]], res: '{a|은/는} 아무 말도 하지 않았다.' }], chain: { to: 'shadow3', days: 4 } });
  ev({ id: 'shadow3', who: 'one', tale: '그림자의 의뢰', title: '사연: 그림자의 의뢰 (3)', text: '사내가 은화 주머니를 두고 갔다. "빚은 갚았소."',
    fx: [['gold', 110], ['xp', 'a', 30], ['loy', 'a', 4]], end: true });


  // ---- 금고가 넘칠 때 나오는 사건: 쌓인 금을 쓸 곳 ----
  ev({ id: 'banquet', who: 'none', req: { day: 8, gold: 2500 }, title: '길드 연회', text: '금고가 두둑하다. 길드원들이 슬쩍 눈치를 주며 연회 이야기를 꺼낸다.',
    choices: [
      { t: '성대한 연회를 연다', tag: 'kind', fx: [['gold', -150], ['loy', 'all', 6], ['rep', 8], ['expr', 'all', 'happy']], res: '홀이 밤새 떠들썩했다. 소문이 마을로 퍼졌다.' },
      { t: '조촐하게 한 상 차린다', tag: 'safe', fx: [['gold', -40], ['loy', 'all', 2]], res: '다들 배불리 먹고 잠들었다.' },
      { t: '금고를 지킨다', tag: 'risk', fx: [['loy', 'all', -1]], res: '금고는 두둑하지만 홀이 조용하다.' }] });
  ev({ id: 'rumorgood', who: 'one', req: { day: 8, tier: 1 }, title: '술집에 도는 소문', text: '장터 술집에서 {a|이/가} 마을 아이를 구했다는 이야기가 돈다. 이야기는 돌 때마다 조금씩 커진다.',
    choices: [
      { t: '소문을 거든다', tag: 'kind', fx: [['rep', 12], ['loy', 'a', 3]], res: '의뢰를 맡기러 오는 발길이 늘었다.' },
      { t: '그냥 둔다', tag: 'safe', fx: [['rep', 4]], res: '소문은 저 혼자 자라 났다.' },
      { t: '과장이라고 바로잡는다', tag: 'risk', fx: [['rep', -2], ['loy', 'a', 2]], res: '정직하다는 평이 조금 붙었다.' }] });
  ev({ id: 'rumorbad', who: 'none', req: { day: 14, tier: 2 }, title: '퍼지는 험담', text: '경쟁 길드 쪽에서 우리 길드가 보수를 떼어먹는다는 말이 흘러나왔다. 사실이 아니다.',
    choices: [
      { t: '잔치를 열어 보여 준다', tag: 'kind', fx: [['gold', -180], ['rep', 10]], res: '장부를 펴 보이고 한 상 차리자 말이 잦아들었다.' },
      { t: '의뢰인에게 직접 해명한다', tag: 'safe', fx: [['gold', -50], ['rep', 3]], res: '단골들은 고개를 끄덕였다.' },
      { t: '무시한다', tag: 'risk', fx: [['rep', -8]], res: '새 의뢰가 한동안 뜸했다.' }] });
  ev({ id: 'rumorfear', who: 'none', req: { day: 18, tier: 2 }, title: '무서운 길드라는 말', text: '부상자가 많은 달이 이어지자 위험한 길드라는 말이 돈다. 신병 지원이 줄 눈치다.',
    choices: [
      { t: '치료비를 공개한다', tag: 'kind', fx: [['gold', -140], ['rep', 7], ['loy', 'all', 2]], res: '길드가 용병을 아낀다는 이야기로 바뀌었다.' },
      { t: '말없이 넘어간다', tag: 'safe', fx: [], res: '시간이 지나자 잠잠해졌다.' },
      { t: '더 센 의뢰로 입을 막는다', tag: 'risk', fx: [['rep', 10], ['loy', 'all', -2]], res: '성과는 났지만 용병들 얼굴이 굳었다.' }] });
  ev({ id: 'shrine', who: 'none', req: { day: 10, gold: 3000 }, title: '마을 사당 보수', text: '마을 사당의 지붕이 무너져 간다. 촌장이 길드의 후원을 기다리는 눈치다.',
    choices: [
      { t: '보수 비용을 댄다', tag: 'kind', fx: [['gold', -220], ['rep', 18]], res: '촌장이 이름을 새긴 현판을 내걸었다.' },
      { t: '반만 댄다', tag: 'safe', fx: [['gold', -90], ['rep', 6]], res: '촌장은 고개를 숙여 고마워했다.' },
      { t: '모른 척한다', tag: 'risk', fx: [['rep', -4]], res: '마을의 시선이 조금 차가워졌다.' }] });
  ev({ id: 'tourney', who: 'pair', req: { day: 12, gold: 3500 }, title: '길드 비무 대회', text: '{a|와/과} {b|이/가} 상금이 걸린 비무를 하자고 한다. 구경꾼이 벌써 모여든다.',
    choices: [
      { t: '큰 상금을 건다', tag: 'risk', fx: [['gold', -260], ['xp', 'all', 36], ['rep', 8], ['chance', .25, [['bond', 'friend']], [['bond', 'rival']]]], res: '둘 다 땀투성이가 되었고 구경꾼이 환호했다.' },
      { t: '작은 상금으로 한다', tag: 'safe', fx: [['gold', -60], ['xp', 'all', 14]], res: '무난한 승부였다.' },
      { t: '말린다', tag: 'safe', fx: [], res: '둘은 입을 삐죽였다.' }] });
  ev({ id: 'oldbook', who: 'one', req: { day: 10, gold: 3000 }, title: '고서 경매', text: '{a|이/가} 마을 경매에 나온 병법서를 눈여겨보고 있다. 값이 만만치 않다.',
    choices: [
      { t: '사 준다', tag: 'kind', fx: [['gold', -240], ['xp', 'a', 60], ['loy', 'a', 6]], res: '{a|은/는} 책을 끌어안고 밤새 읽었다.' },
      { t: '빌려 읽게 한다', tag: 'safe', fx: [['gold', -50], ['xp', 'a', 18]], res: '조금이나마 도움이 되었다.' },
      { t: '사지 않는다', tag: 'risk', fx: [['loy', 'a', -2]], res: '{a|은/는} 아쉬운 표정으로 돌아섰다.' }] });

  const api = { EVENTS: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GMEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
