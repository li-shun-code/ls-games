import { StoryNode } from '../types';

export const STORY_NODES: Record<string, StoryNode> = {
  // ==================== 第一章：青冥初入 · 仙缘启程 ====================
  ch1_start: {
    id: 'ch1_start',
    chapter: 1,
    chapterTitle: '第一章 · 青冥初入',
    location: 'sect_gate',
    text: '九天云海翻涌，青冥古钟九响。你历经千山万水，终于踏上青冥宗千丈白玉仙阶。测灵碑前，一道前所未见的混沌紫光冲霄而起，震动整座仙山！',
    nextNodeId: 'ch1_xuanzhen',
  },
  ch1_xuanzhen: {
    id: 'ch1_xuanzhen',
    chapter: 1,
    chapterTitle: '第一章 · 青冥初入',
    location: 'sect_gate',
    speakerId: 'xuanzhen',
    expression: 'happy',
    text: '「竟是万载难逢的混沌道体！」玄真掌门抚须大笑，目光深沉，「小友，魔道血煞暗流涌动，你既入我青冥宗，老夫便赐你清虚洞府一座。宗内剑峰、丹霞峰皆可自由往来。」',
    nextNodeId: 'ch1_waner_greet',
  },
  ch1_waner_greet: {
    id: 'ch1_waner_greet',
    chapter: 1,
    chapterTitle: '第一章 · 青冥初入',
    location: 'alchemy_peak',
    speakerId: 'lin_waner',
    expression: 'happy',
    text: '刚下玉阶，一抹鹅黄身影便欢快地扑了过来。林婉儿提着灵药竹篮，眼眸弯成月牙：「师兄！我就知道你一定能通过入门大典！我特意给你留了两枚聚灵丹和悟道茶，快收下吧！」',
    choices: [
      {
        text: '温柔揉揉她的发顶：「辛苦婉儿了，日后定护你周全。」',
        nextNodeId: 'ch1_sword_meet',
        affectionChanges: { lin_waner: 12 },
        expGain: 25,
        giveItem: { id: 'juli_pill', count: 1 },
      },
      {
        text: '郑重抱拳：「多谢师妹厚爱，改日我带你去红尘坊市逛逛。」',
        nextNodeId: 'ch1_sword_meet',
        affectionChanges: { lin_waner: 8 },
        stonesGain: 40,
      },
    ],
  },
  ch1_sword_meet: {
    id: 'ch1_sword_meet',
    chapter: 1,
    chapterTitle: '第一章 · 青冥初入',
    location: 'sword_peak',
    speakerId: 'su_qingxue',
    expression: 'neutral',
    cgPath: './assets/xiuxian/cg/cg_sword_peak_meet.png',
    cgCaption: '雪落剑冢 · 初遇霜华剑仙',
    text: '午后你前往剑冢领剑，漫天飞雪中，一名白衣胜雪的绝色女子立于寒潭之上，霜华剑轻鸣，一剑斩落漫天飞雪。苏清雪回眸望你，目光清冷：「你便是那个混沌道体？顾长风方才在山门放话，三日后要在外门演武场试你的成色。」',
    choices: [
      {
        text: '拱手请教：「正缺名师指点，不知苏师姐可愿赐教几招？」',
        nextNodeId: 'ch1_yunmiao',
        affectionChanges: { su_qingxue: 12 },
        expGain: 35,
      },
      {
        text: '微笑回应：「区区顾长风何足挂齿，倒是师姐剑意惊鸿，令人心折。」',
        nextNodeId: 'ch1_yunmiao',
        affectionChanges: { su_qingxue: 8 },
        expGain: 20,
        stonesGain: 30,
      },
    ],
  },
  ch1_yunmiao: {
    id: 'ch1_yunmiao',
    chapter: 1,
    chapterTitle: '第一章 · 青冥初入',
    location: 'cave_abode',
    speakerId: 'yun_miao',
    expression: 'neutral',
    text: '夜幕降临，一道紫白仙影无声落在你的清虚洞府。青冥太上长老云渺仙子凤眸淡漠，却亲自为你点化经脉：「混沌道体需以情入道，亦需铁血砺剑。本座破例收你为亲传，切莫堕了我青冥威名。」',
    nextNodeId: 'ch2_market',
  },

  // ==================== 第二章：红尘奇遇 · 群芳初绽 ====================
  ch2_market: {
    id: 'ch2_market',
    chapter: 2,
    chapterTitle: '第二章 · 红尘奇遇',
    location: 'market',
    speakerId: 'lu_chenzhou',
    expression: 'happy',
    text: '数日后你下山历练，来到灯火璀璨的红尘坊市。散修挚友陆沉舟摇着酒葫芦迎上来：「兄弟，大消息！万宝阁今晚拍卖上古秘境残图，焚天谷那位火辣女战神萧红绫也来了，正跟顾长风抢一颗赤焰灵珠呢！」',
    nextNodeId: 'ch2_hongling',
  },
  ch2_hongling: {
    id: 'ch2_hongling',
    chapter: 2,
    chapterTitle: '第二章 · 红尘奇遇',
    location: 'market',
    speakerId: 'xiao_hongling',
    expression: 'angry',
    text: '万宝阁二楼，红衣软甲的萧红绫长枪一顿，火星四溅：「顾长风，你拿家族灵石压人算什么本事？有种出城单挑！」顾长风冷笑之际，萧红绫眼波一转落到你身上：「喂，青冥宗的新人，你来评评理！」',
    choices: [
      {
        text: '挺身而出替萧红绫解围，并出资拍下赤焰灵珠相赠',
        nextNodeId: 'ch2_moon_valley',
        affectionChanges: { xiao_hongling: 16, gu_changfeng: -5 },
        expGain: 40,
        setFlag: 'helped_hongling',
      },
      {
        text: '巧妙周旋，请沈千金出面以武论价，双方各得其所',
        nextNodeId: 'ch2_moon_valley',
        affectionChanges: { xiao_hongling: 10, shen_qianjin: 10 },
        stonesGain: 80,
      },
    ],
  },
  ch2_moon_valley: {
    id: 'ch2_moon_valley',
    chapter: 2,
    chapterTitle: '第二章 · 红尘奇遇',
    location: 'moon_valley',
    speakerId: 'bai_li',
    expression: 'shy',
    cgPath: './assets/xiuxian/cg/cg_moon_valley_fox.png',
    cgCaption: '月影花谷 · 千年狐缘再续',
    text: '夜归途中，你误入落樱纷飞的月影花谷。灵泉边，一名银发紫眸、身后晃动着蓬松白尾的少女正捧着萤火轻叹。见到你的一瞬，白璃瞳孔微颤，泪光盈盈：「这股神魂气息……千年了，恩公，白璃终于找到你了！」',
    choices: [
      {
        text: '轻声安抚，将她揽入怀中：「既是有缘，今后我护你一世安稳。」',
        nextNodeId: 'ch2_ruyan_ambush',
        affectionChanges: { bai_li: 18 },
        expGain: 45,
        giveItem: { id: 'fox_bell', count: 1 },
      },
      {
        text: '微笑伸出手：「前世因果虽已模糊，但今生我们可以重新相识。」',
        nextNodeId: 'ch2_ruyan_ambush',
        affectionChanges: { bai_li: 12 },
        expGain: 35,
      },
    ],
  },
  ch2_ruyan_ambush: {
    id: 'ch2_ruyan_ambush',
    chapter: 2,
    chapterTitle: '第二章 · 红尘奇遇',
    location: 'moon_valley',
    speakerId: 'liu_ruyan',
    expression: 'shy',
    text: '话音未落，一道绯红身影踉跄跌落花丛——竟是身受魔宗叛徒暗算的魅影阁圣女柳如烟！她唇角溢血，却仍挑眉娇笑：「小郎君，正道弟子见了魔道妖女，是打算落井下石，还是……救美入怀呢？」',
    choices: [
      {
        text: '运起混沌灵力替她逼出魔毒，藏匿于清虚洞府疗伤',
        nextNodeId: 'ch3_secret_open',
        affectionChanges: { liu_ruyan: 18 },
        expGain: 50,
        setFlag: 'saved_ruyan',
        unlockOutfit: { charId: 'liu_ruyan', outfit: 'casual' },
      },
      {
        text: '留下一枚丹霞峰疗伤圣丹，约定秘境之中再会',
        nextNodeId: 'ch3_secret_open',
        affectionChanges: { liu_ruyan: 10, su_qingxue: 5 },
        stonesGain: 60,
      },
    ],
  },

  // ==================== 第三章：太虚秘境 · 夺宝定情 ====================
  ch3_secret_open: {
    id: 'ch3_secret_open',
    chapter: 3,
    chapterTitle: '第三章 · 太虚秘境',
    location: 'secret_realm',
    speakerId: 'mo_chen',
    expression: 'neutral',
    text: '百年一开的太虚秘境终于裂空现世！墨尘长老在星门前沉声叮嘱：「秘境中机缘无数，但血魔殿余孽也已潜入。记住，活下来，把上古青莲道果带回来！」',
    nextNodeId: 'ch3_gu_duel',
  },
  ch3_gu_duel: {
    id: 'ch3_gu_duel',
    chapter: 3,
    chapterTitle: '第三章 · 太虚秘境',
    location: 'secret_realm',
    speakerId: 'gu_changfeng',
    expression: 'angry',
    text: '秘境深处星辰古殿前，顾长风横剑拦路，身旁却骤然亮起血色阵纹——他竟中了血魔殿的陷阱！眼看血煞傀儡扑杀而来，苏清雪与萧红绫同时拔剑掠至。',
    choices: [
      {
        text: '与苏清雪合剑破阵，顺手救下顾长风（化解宿怨）',
        nextNodeId: 'ch3_lotus_chamber',
        affectionChanges: { su_qingxue: 15, gu_changfeng: 20 },
        expGain: 80,
        setFlag: 'reconciled_gu',
      },
      {
        text: '与萧红绫火雷齐发，正面轰碎血煞傀儡夺得先机',
        nextNodeId: 'ch3_lotus_chamber',
        affectionChanges: { xiao_hongling: 15, lin_waner: 6 },
        expGain: 90,
        stonesGain: 80,
      },
    ],
  },
  ch3_lotus_chamber: {
    id: 'ch3_lotus_chamber',
    chapter: 3,
    chapterTitle: '第三章 · 太虚秘境',
    location: 'secret_realm',
    speakerId: 'su_qingxue',
    expression: 'shy',
    cgPath: './assets/xiuxian/cg/cg_dual_lotus.png',
    cgCaption: '太虚玉台 · 阴阳灵气共鸣',
    text: '古殿坍塌之际，你们跌入一处上古双修玉台。青莲道果灵气狂暴，若不及时疏导便会爆体而亡！苏清雪轻咬红唇，首次主动褪下外袍与你掌心相贴：「别多想……只是为了压制灵气反噬！」',
    choices: [
      {
        text: '倾力引导温和灵力护住她心脉，柔声道：「师姐，信我。」',
        nextNodeId: 'ch4_demon_crisis',
        affectionChanges: { su_qingxue: 18 },
        expGain: 120,
        giveItem: { id: 'zhuji_pill', count: 1 },
        unlockOutfit: { charId: 'su_qingxue', outfit: 'casual' },
      },
      {
        text: '分出半数青莲灵韵凝成灵丹，出秘境后赠与林婉儿与众人',
        nextNodeId: 'ch4_demon_crisis',
        affectionChanges: { lin_waner: 14, su_qingxue: 10, bai_li: 8 },
        expGain: 100,
        giveItem: { id: 'jiuzhuan_pill', count: 1 },
      },
    ],
  },

  // ==================== 第四章：血月魔劫 · 师尊破戒 ====================
  ch4_demon_crisis: {
    id: 'ch4_demon_crisis',
    chapter: 4,
    chapterTitle: '第四章 · 血月魔劫',
    location: 'demon_tower',
    speakerId: 'xuesha',
    expression: 'angry',
    text: '血月当空，镇魔古塔轰然龟裂！血煞尊者踏血云而出，化神威压笼罩整座青冥山脉：「三百年了！玄真老儿、云渺贱婢，今日便叫青冥宗化作炼狱！」',
    nextNodeId: 'ch4_yunmiao_hurt',
  },
  ch4_yunmiao_hurt: {
    id: 'ch4_yunmiao_hurt',
    chapter: 4,
    chapterTitle: '第四章 · 血月魔劫',
    location: 'cave_abode',
    speakerId: 'yun_miao',
    expression: 'shy',
    text: '云渺仙子孤身迎战血煞尊者，虽重创魔尊逼其暂退，自己却也身中噬魂魔毒，退回清虚洞府。平日高不可攀的化神师尊此刻气息凌乱，发丝散落，紧攥你的手腕：「唯有你的混沌道体……能以神魂共修涤荡此毒。徒儿，你可愿帮为师？」',
    choices: [
      {
        text: '毫不犹豫与师尊神魂交融，彻夜驱毒并倾诉心意',
        nextNodeId: 'ch4_ruyan_intel',
        affectionChanges: { yun_miao: 24 },
        expGain: 160,
        unlockOutfit: { charId: 'yun_miao', outfit: 'casual' },
        setFlag: 'saved_yunmiao',
      },
      {
        text: '请来林婉儿联手以九转丹火配混沌灵气稳妥拔毒',
        nextNodeId: 'ch4_ruyan_intel',
        affectionChanges: { yun_miao: 14, lin_waner: 14 },
        expGain: 140,
        unlockOutfit: { charId: 'lin_waner', outfit: 'casual' },
      },
    ],
  },
  ch4_ruyan_intel: {
    id: 'ch4_ruyan_intel',
    chapter: 4,
    chapterTitle: '第四章 · 血月魔劫',
    location: 'moon_valley',
    speakerId: 'liu_ruyan',
    expression: 'neutral',
    text: '深夜，柳如烟冒死潜入月影花谷，交给你一枚血魔阵眼玉简：「血煞三日后将在镇魔塔底开启血祭大阵，这是他唯一的死穴。小郎君……此战过后，你若还活着，记得来娶我。」',
    nextNodeId: 'ch5_final_battle',
  },

  // ==================== 第五章：决战镇魔渊 · 道侣同心 ====================
  ch5_final_battle: {
    id: 'ch5_final_battle',
    chapter: 5,
    chapterTitle: '第五章 · 决战镇魔渊',
    location: 'demon_tower',
    speakerId: 'xuesha',
    expression: 'angry',
    cgPath: './assets/xiuxian/cg/cg_final_battle.png',
    cgCaption: '血月决战 · 群仙破魔',
    text: '决战之夜，青冥宗全员出击！苏清雪霜华剑开天，萧红绫朱雀焚云，白璃九尾幻阵困敌，柳如烟倒戈破阵，云渺仙子压阵护法。你手握混沌灵剑，直面狂笑的血煞尊者！',
    choices: [
      {
        text: '引动体内混沌道体与诸位红颜羁绊之力，斩出「问情破魔剑」！',
        nextNodeId: 'ch5_victory',
        affectionChanges: {
          su_qingxue: 12,
          lin_waner: 12,
          liu_ruyan: 12,
          xiao_hongling: 12,
          bai_li: 12,
          yun_miao: 12,
        },
        expGain: 260,
        stonesGain: 250,
        giveItem: { id: 'tongxin_jade', count: 1 },
      },
      {
        text: '孤身化剑直捣血祭阵眼，以无上剑意独斩魔尊！',
        nextNodeId: 'ch5_victory',
        expGain: 320,
        stonesGain: 200,
        giveItem: { id: 'tongxin_jade', count: 1 },
      },
    ],
  },
  ch5_victory: {
    id: 'ch5_victory',
    chapter: 5,
    chapterTitle: '第五章 · 决战镇魔渊',
    location: 'sect_gate',
    speakerId: 'xuanzhen',
    expression: 'happy',
    text: '随着一声惊天剑鸣，血煞尊者彻底灰飞烟灭，血月散去，朝阳重洒青冥山！玄真掌门高举仙令：「经此一役，你乃九洲第一天骄！如今仙门大开，天劫将至，你可以继续在世间修炼、迎娶道侣，亦可随时踏上最终飞升之路！」',
    nextNodeId: 'ch6_ascension_gate',
  },

  // ==================== 第六章：九天飞升 · 终局抉择 ====================
  ch6_ascension_gate: {
    id: 'ch6_ascension_gate',
    chapter: 6,
    chapterTitle: '第六章 · 问情问道',
    location: 'cave_abode',
    text: '九霄之上，接引仙光已在云端浮现。你立于清虚洞府之前，回首一路走来的红颜知己与仙途岁月。在踏入仙门之前，你随时可以先去坊市、洞府与心爱的女修结为道侣、双修悟道，或在此做出你的终局抉择。',
    choices: [
      {
        text: '【结局一 · 携美飞升】与道侣红颜携手渡劫，共赴九天仙界！',
        nextNodeId: 'ending_companions',
        expGain: 300,
      },
      {
        text: '【结局二 · 红尘逍遥】不恋虚名仙位，携红颜隐居月影花谷逍遥万载！',
        nextNodeId: 'ending_mortal',
        expGain: 200,
      },
      {
        text: '【暂缓飞升】继续留在青冥界自由探索、对话、结缘与双修',
        nextNodeId: 'ch6_free_roam',
      },
    ],
  },
  ch6_free_roam: {
    id: 'ch6_free_roam',
    chapter: 6,
    chapterTitle: '自由漫游 · 仙途无尽',
    location: 'cave_abode',
    text: '你轻轻挥袖散去眼前的接引仙光，决定先在青冥修真界多留些时日——无论是与六位红颜畅谈心事、赠礼换装、举行道侣大典、洞府双修，还是冲击化神飞升，一切皆由你心意而定！',
    choices: [
      {
        text: '重新召来九天仙光（前往终局抉择）',
        nextNodeId: 'ch6_ascension_gate',
      },
    ],
  },
  ending_companions: {
    id: 'ending_companions',
    chapter: 6,
    chapterTitle: '终局 · 携美飞升',
    location: 'sect_gate',
    cgPath: './assets/xiuxian/cg/cg_ascension_ending.png',
    cgCaption: '九天仙门开 · 携美共长生',
    text: '九霄神雷在混沌道韵与道侣同心剑阵前寸寸瓦解！霞光万丈之中，你牵起心爱之人的手，在青冥宗万千弟子的仰望下步步登天，踏入无上仙界。从此仙途不再孤寂，情深不寿的诅咒被彻底打破，唯留一段「青冥仙尊携美飞升」的千古佳话！',
    isEnding: true,
    endingTitle: '真结局 · 携美共登九天',
    choices: [
      {
        text: '留在青冥界继续自由探索与双修',
        nextNodeId: 'ch6_free_roam',
      },
    ],
  },
  ending_mortal: {
    id: 'ending_mortal',
    chapter: 6,
    chapterTitle: '终局 · 红尘逍遥',
    location: 'moon_valley',
    cgPath: './assets/xiuxian/cg/cg_dual_moon_spring.png',
    cgCaption: '月影花谷 · 只羡鸳鸯不羡仙',
    text: '你淡然一笑，亲手斩断九天接引光柱：「长生若无伊人伴，成仙不过百年孤。」从此你与道侣隐居月影花谷与清虚洞府，煮茶赏雪、论剑双修，偶游红尘坊市，做一对令九洲修士艳羡不已的逍遥神仙眷侣。',
    isEnding: true,
    endingTitle: '隐世结局 · 只羡鸳鸯不羡仙',
    choices: [
      {
        text: '继续在青冥界自由游玩',
        nextNodeId: 'ch6_free_roam',
      },
    ],
  },
};

export interface RandomEvent {
  id: string;
  title: string;
  text: string;
  location?: string;
  expGain?: number;
  stonesGain?: number;
  itemReward?: { id: string; count: number };
  charId?: string;
  affectionGain?: number;
}

export const RANDOM_EVENTS: RandomEvent[] = [
  {
    id: 'ev_ancient_sword',
    title: '残剑共鸣',
    text: '你在寒潭边拾得一缕上古剑意残片，神魂顿悟，修为大涨！',
    location: 'sword_peak',
    expGain: 45,
    charId: 'su_qingxue',
    affectionGain: 4,
  },
  {
    id: 'ev_spirit_herb',
    title: '百年灵芝现世',
    text: '你在丹霞药园深处采得一株百年赤灵芝，交给林婉儿炼成了上等聚灵丹。',
    location: 'alchemy_peak',
    itemReward: { id: 'juli_pill', count: 1 },
    charId: 'lin_waner',
    affectionGain: 5,
  },
  {
    id: 'ev_market_bargain',
    title: '坊市捡漏',
    text: '在红尘坊市地摊上，你凭借混沌神识一眼认出蒙尘灵玉，转手大赚一笔灵石！',
    location: 'market',
    stonesGain: 75,
  },
  {
    id: 'ev_fox_dance',
    title: '月下狐舞',
    text: '你在月影花谷偶遇白璃在灵泉边起舞，漫天星辉落入经脉，心境澄明。',
    location: 'moon_valley',
    expGain: 55,
    charId: 'bai_li',
    affectionGain: 6,
  },
  {
    id: 'ev_secret_chest',
    title: '太虚古匣',
    text: '你破解了一座悬浮碎岛上的上古禁制，获得灵石与一枚珍贵的破境灵丹！',
    location: 'secret_realm',
    stonesGain: 60,
    itemReward: { id: 'zhuji_pill', count: 1 },
  },
  {
    id: 'ev_demon_scout',
    title: '斩杀魔探',
    text: '你在镇魔古塔外围拦截了两名血魔殿探子，一番激战后斩获颇丰。',
    location: 'demon_tower',
    expGain: 65,
    stonesGain: 50,
  },
];
