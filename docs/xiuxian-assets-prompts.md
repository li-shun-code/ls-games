# 《青冥仙途 · 问情问道》AI 绘图素材与提示词完整清单

> **说明**：所有图片均无需生成视频。将生成并抠图后的 PNG 文件按下方**精确文件夹路径与文件名**放入项目 `public/` 目录后，游戏前端会自动加载并实时启用 **2×2 多表情切图**、**剧情/洞府换装**、**场景背景** 与 **道侣/双修 CG**。

---

## 一、目录结构规范

```text
public/assets/xiuxian/
├── characters/                          # 24 张人物透明无背景立绘 PNG
│   ├── su_qingxue_default_sheet.png     # [2×2 四表情精灵图] 苏清雪 · 青冥白衣剑服
│   ├── su_qingxue_ceremony_sheet.png    # [2×2 四表情精灵图] 苏清雪 · 霜雪凤冠霞帔
│   ├── su_qingxue_casual_sheet.png      # [2×2 四表情精灵图] 苏清雪 · 月下素纱寝衣
│   ├── lin_waner_default_sheet.png      # [2×2 四表情精灵图] 林婉儿 · 鹅黄药仙襦裙
│   ├── lin_waner_ceremony_sheet.png     # [2×2 四表情精灵图] 林婉儿 · 丹霞花嫁仙裳
│   ├── lin_waner_casual_sheet.png       # [2×2 四表情精灵图] 林婉儿 · 青莲轻纱居家裙
│   ├── liu_ruyan_default_sheet.png      # [2×2 四表情精灵图] 柳如烟 · 绯红玄纱妖裙
│   ├── liu_ruyan_ceremony_sheet.png     # [2×2 四表情精灵图] 柳如烟 · 紫金魔后华服
│   ├── liu_ruyan_casual_sheet.png       # [2×2 四表情精灵图] 柳如烟 · 红尘夜宴轻纱
│   ├── xiao_hongling_default_sheet.png  # [2×2 四表情精灵图] 萧红绫 · 赤金软甲战袍
│   ├── xiao_hongling_ceremony_sheet.png # [2×2 四表情精灵图] 萧红绫 · 火凤赤霞盛装
│   ├── xiao_hongling_casual_sheet.png   # [2×2 四表情精灵图] 萧红绫 · 练功束身劲装
│   ├── bai_li_default_sheet.png         # [2×2 四表情精灵图] 白璃 · 月白流苏狐仙裳
│   ├── bai_li_ceremony_sheet.png        # [2×2 四表情精灵图] 白璃 · 青丘圣女华服
│   ├── bai_li_casual_sheet.png          # [2×2 四表情精灵图] 白璃 · 绒雪轻纱冬裘
│   ├── yun_miao_default_sheet.png       # [2×2 四表情精灵图] 云渺仙子 · 太虚紫白仙袍
│   ├── yun_miao_ceremony_sheet.png      # [2×2 四表情精灵图] 云渺仙子 · 九天玄女霓裳
│   ├── yun_miao_casual_sheet.png        # [2×2 四表情精灵图] 云渺仙子 · 洞府素雅道袍
│   ├── npc_xuanzhen.png                 # [单人透明立绘] 玄真道人（青冥宗掌门）
│   ├── npc_mo_chen.png                  # [单人透明立绘] 墨尘长老（剑冢守阁人）
│   ├── npc_gu_changfeng.png             # [单人透明立绘] 顾长风（内门宿敌天骄）
│   ├── npc_lu_chenzhou.png              # [单人透明立绘] 陆沉舟（散修挚友）
│   ├── npc_xuesha.png                   # [单人透明立绘] 血煞尊者（血魔殿殿主）
│   └── npc_shen_qianjin.png             # [单人透明立绘] 沈千金（万宝阁大掌柜）
├── scenes/                              # 8 张 16:9 古风仙侠场景背景图
│   ├── scene_sect_gate.png              # 青冥山门
│   ├── scene_sword_peak.png             # 剑冢寒潭
│   ├── scene_alchemy_peak.png           # 丹霞药园
│   ├── scene_market.png                 # 红尘坊市
│   ├── scene_moon_valley.png            # 月影花谷
│   ├── scene_secret_realm.png           # 太虚秘境
│   ├── scene_demon_tower.png            # 镇魔古塔
│   └── scene_cave_abode.png             # 清虚洞府
└── cg/                                  # 6 张 16:9 剧情与双修大典 CG 插画
    ├── cg_sword_peak_meet.png           # 第一章：雪落剑冢初遇苏清雪
    ├── cg_moon_valley_fox.png           # 第二章：月影花谷重逢九尾白璃
    ├── cg_final_battle.png              # 第五章：血月镇魔渊群仙破魔
    ├── cg_dao_ceremony.png              # 道侣大典：凤冠霞帔执手定情
    ├── cg_dual_lotus.png                # 双修 CG：青莲净心共修
    ├── cg_dual_yin_yang.png             # 双修 CG：太阴太阳和合诀
    ├── cg_dual_moon_spring.png          # 双修/隐世结局 CG：月影灵泉红尘问情
    └── cg_ascension_ending.png          # 终局 CG：携美飞升九天仙门
```

---

## 二、2×2 多表情精灵图制作与切割规范（非常重要）

代码中的 `CharacterSprite.tsx` 使用精确的 **2 列 × 2 行** 切割方式：
- **推荐分辨率**：`1536 × 1536` 或 `2048 × 2048`（1:1 正方形透明背景 PNG）
- **生成技巧**：如果所用绘图工具不支持直接输出透明通道，请先用 `pure solid green background (#00FF00)` 或 `pure solid white background` 生成 2×2 四宫格，再批量一键抠图导出透明 PNG。
- **四宫格固定顺序（严禁画边框线或文字标签）**：
  - **左上 (0, 0)**：`neutral` 平静 / 常态
  - **右上 (1, 0)**：`happy` 微笑 / 欣喜
  - **左下 (0, 1)**：`shy` 脸红 / 害羞 / 心动
  - **右下 (1, 1)**：`angry` 严肃 / 嗔怒 / 战斗

> **通用画风后缀（建议附在所有人物提示词末尾以保持全游画风统一）**：
> `Chinese xianxia visual novel character sprite, high-detail semi-realistic anime painting style, crisp lineart, cel-shaded luminous silk texture, upper-thigh portrait, centered in each quadrant, strictly 2x2 grid sprite sheet with NO grid lines, NO borders, NO text, isolated on solid transparent background`

---

## 三、核心红颜 2×2 表情精灵图清单（6 人 × 3 套服装 = 18 张）

### 1. 苏清雪（清冷剑峰大师姐）
- **文件夹**：`public/assets/xiuxian/characters/`
1. **`su_qingxue_default_sheet.png`**（青冥白衣剑服）
   - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠厚涂二次元立绘。绝美清冷古风女剑仙，如瀑黑长发配银色冰莲发簪，冰蓝色冷冽美眸，身穿月白与浅蓝渐变绣银云纹仙门剑袍，腰佩寒冰玉佩与霜华长剑。四格同一人物同一服装半身立绘：左上清冷平静，右上浅笑温柔，左下脸颊绯红害羞移开视线，右下剑眉微蹙冷艳嗔怒。
   - **English Prompt**: `2x2 expression sprite sheet of a cold ethereal Chinese xianxia swordswoman, long silky black hair with silver ice-lotus hairpin, icy blue eyes, wearing moon-white and pale-blue embroidered immortal sword robes with jade pendant, thigh-up portrait. Top-left: calm stoic expression; top-right: gentle soft smile; bottom-left: blushing shy expression looking slightly away; bottom-right: fierce angry battle expression. Consistent character and outfit across all 4 quadrants, NO grid lines, NO text, transparent background.`
2. **`su_qingxue_ceremony_sheet.png`**（霜雪凤冠霞帔）
   - **提示词**：同苏清雪人物设定与 2×2 四表情布局，服装更换为「赤金与雪白交织的仙家凤冠霞帔道侣礼服，头戴金凤冰晶步摇，华贵端庄又带冷艳柔情」。
3. **`su_qingxue_casual_sheet.png`**（月下素纱寝衣）
   - **提示词**：同苏清雪人物设定与 2×2 四表情布局，服装更换为「长发半散垂肩，身穿轻盈飘逸的月白色冰蚕素纱洞府寝袍，温润素雅」。

### 2. 林婉儿（温柔丹霞小师妹）
- **文件夹**：`public/assets/xiuxian/characters/`
4. **`lin_waner_default_sheet.png`**（鹅黄药仙襦裙）
   - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠二次元立绘。温柔甜美古风小师妹，栗棕色双环发髻点缀碧玉花钿，清澈杏眼，身穿鹅黄与嫩绿渐变仙家药师襦裙，腰挂精致紫玉小药葫芦。左上温和安静，右上明媚灿烂微笑，左下双颊通红害羞低眉，右下鼓腮气呼呼。
   - **English Prompt**: `2x2 expression sprite sheet of a gentle sweet Chinese xianxia alchemy junior sister, chestnut brown hair in twin buns with jade floral hairpins, warm amber eyes, wearing soft yellow and jade-green silk hanfu dress with a tiny purple jade gourd at waist. Top-left: calm gentle; top-right: bright happy smile; bottom-left: shy blushing; bottom-right: pouting angry. NO grid lines, NO text, transparent background.`
5. **`lin_waner_ceremony_sheet.png`**（丹霞花嫁仙裳）
   - **提示词**：同林婉儿人物设定与 2×2 四表情布局，服装更换为「绣满金莲与并蒂红梅的绯红仙侣花嫁礼服，金步摇珠帘」。
6. **`lin_waner_casual_sheet.png`**（青莲轻纱居家裙）
   - **提示词**：同林婉儿人物设定与 2×2 四表情布局，服装更换为「淡粉素雅的柔软轻纱居家襦裙，散发披肩，温柔恬静」。

### 3. 柳如烟（妖娆魔道圣女）
- **文件夹**：`public/assets/xiuxian/characters/`
7. **`liu_ruyan_default_sheet.png`**（绯红玄纱妖裙）
   - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠立绘。风情万种的魔道圣女，乌黑大波浪长发配金钗曼珠沙华发饰，狭长魅惑绯红凤眸，眉间一点朱砂，身穿绯红与墨黑交织的丝绸薄纱长裙，手持刺绣团扇。左上慵懒审视，右上妩媚娇笑，左下难得脸红羞赧，右下杀气凛冽冷笑。
   - **English Prompt**: `2x2 expression sprite sheet of an alluring demonic-sect saintess in Chinese xianxia style, long wavy black hair with crimson spider-lily gold hairpins, seductive crimson phoenix eyes, cinnabar mark between brows, wearing dark crimson and black layered silk robes holding a silk fan. Top-left: composed teasing; top-right: charming smile; bottom-left: rare flustered blush; bottom-right: cold fierce glare. NO grid lines, NO text, transparent background.`
8. **`liu_ruyan_ceremony_sheet.png`**（紫金魔后华服）
   - **提示词**：同柳如烟人物设定与 2×2 四表情布局，服装更换为「尊贵华丽的紫金刺绣鸾凤礼服与九凤紫金冠，端庄魅惑」。
9. **`liu_ruyan_casual_sheet.png`**（红尘夜宴轻纱）
   - **提示词**：同柳如烟人物设定与 2×2 四表情布局，服装更换为「绯色轻纱披帛配精致刺绣丝绸寝裙，微醺慵懒风韵」。

### 4. 萧红绫（飒爽赤焰女战神）
- **文件夹**：`public/assets/xiuxian/characters/`
10. **`xiao_hongling_default_sheet.png`**（赤金软甲战袍）
    - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠立绘。英姿飒爽的赤焰女战神，火红高马尾配赤金束发冠，琥珀色锐利双眸，身穿烈焰红战裙配精致赤金护肩软甲，周身隐有火星流光。左上自信抱臂，右上爽朗大笑，左下傲娇脸红别过头，右下战意沸腾怒视。
    - **English Prompt**: `2x2 expression sprite sheet of a heroic fiery Chinese xianxia female warrior, high crimson-red ponytail with gold hairpin, sharp amber eyes, wearing scarlet battle hanfu with ornate gold light armor pauldrons. Top-left: confident neutral; top-right: bold cheerful grin; bottom-left: tsundere blushing looking aside; bottom-right: fierce battle anger. NO grid lines, NO text, transparent background.`
11. **`xiao_hongling_ceremony_sheet.png`**（火凤赤霞盛装）
    - **提示词**：同萧红绫人物设定与 2×2 四表情布局，服装更换为「炽艳夺目的火凤金冠大红云锦盛装礼服，明艳冠绝群芳」。
12. **`xiao_hongling_casual_sheet.png`**（练功束身劲装）
    - **提示词**：同萧红绫人物设定与 2×2 四表情布局，服装更换为「利落清爽的赤白修身练功劲装，展现矫健身姿」。

### 5. 白璃（青丘九尾灵狐公主）
- **文件夹**：`public/assets/xiuxian/characters/`
13. **`bai_li_default_sheet.png`**（月白流苏狐仙裳）
    - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠立绘。空灵绝美的九尾白狐仙女，如雪银白长发，头顶毛茸茸的雪白狐耳，清澈紫罗兰星眸，身后隐约可见蓬松雪白狐尾，身穿月白与淡紫渐变流苏狐仙裙，腕系青丘银铃。左上灵动好奇，右上甜美雀跃笑，左下耳朵微垂脸颊粉红害羞，右下眼泛紫光妖力戒备。
    - **English Prompt**: `2x2 expression sprite sheet of an ethereal nine-tailed silver fox princess in Chinese xianxia style, long snow-white hair, fluffy white fox ears, violet starry eyes, soft white fox tails peeking behind, wearing moon-white and lavender tassel fairy hanfu with silver bell bracelet. Top-left: curious neutral; top-right: joyful sweet smile; bottom-left: shy blushing with ears slightly lowered; bottom-right: protective angry fox-magic glare. NO grid lines, NO text, transparent background.`
14. **`bai_li_ceremony_sheet.png`**（青丘圣女华服）
    - **提示词**：同白璃人物设定与 2×2 四表情布局，服装更换为「星辉银莲刺绣青丘王族大婚礼服与银月冠，圣洁空灵」。
15. **`bai_li_casual_sheet.png`**（绒雪轻纱冬裘）
    - **提示词**：同白璃人物设定与 2×2 四表情布局，服装更换为「毛茸茸白狐绒短披肩配淡紫轻纱仙裙，软萌惹人怜爱」。

### 6. 云渺仙子（高冷化神师尊）
- **文件夹**：`public/assets/xiuxian/characters/`
16. **`yun_miao_default_sheet.png`**（太虚紫白仙袍）
    - **中文提示词**：2×2四宫格角色表情立绘表，无边框无文字，纯透明背景，国风仙侠立绘。超然绝尘的化神期女师尊，墨黑长发束玉莲高冠，清冷深邃琉璃眸，眉宇威严端庄，身穿太虚紫白金边广袖仙袍，周身环绕淡紫灵气飘带。左上威严淡漠，右上欣慰浅笑，左下罕见动容耳尖绯红微垂眼眸，右下化神威压冷怒。
    - **English Prompt**: `2x2 expression sprite sheet of a noble aloof immortal master woman in Chinese xianxia style, long black hair crowned with jade lotus hairpin, serene deep violet eyes, wearing regal purple-and-white gold-trimmed wide-sleeve daoist fairy robes with floating silk ribbons. Top-left: dignified serene; top-right: subtle proud smile; bottom-left: rare tender blush eyes lowered; bottom-right: majestic cold wrath. NO grid lines, NO text, transparent background.`
17. **`yun_miao_ceremony_sheet.png`**（九天玄女霓裳）
    - **提示词**：同云渺仙子人物设定与 2×2 四表情布局，服装更换为「金凤云霞织就的九天玄女绝世霓裳仙礼服，高贵倾世」。
18. **`yun_miao_casual_sheet.png`**（洞府素雅道袍）
    - **提示词**：同云渺仙子人物设定与 2×2 四表情布局，服装更换为「卸下发冠青丝垂腰，身穿月白丝质素雅洞府寝袍，温婉绝色」。

---

## 四、剧情关键 NPC 独立透明立绘清单（6 张，单人半身透明 PNG，推荐 `1024 × 1536`）

- **文件夹**：`public/assets/xiuxian/characters/`

19. **`npc_xuanzhen.png`**（玄真道人 · 青冥宗掌门）
    - **提示词**：国风仙侠立绘，纯透明无背景。慈祥威严的白须仙门掌门，银白长须束玉冠，身穿青金八卦道袍，手持拂尘，仙风道骨，温和微笑。
20. **`npc_mo_chen.png`**（墨尘长老 · 剑冢守阁长老）
    - **提示词**：国风仙侠立绘，纯透明无背景。冷峻铁血的中年剑修长老，黑灰斑白束发，眼角一道旧剑疤，身穿玄黑麻布剑袍，双臂抱古剑，神情刚毅。
21. **`npc_gu_changfeng.png`**（顾长风 · 内门天骄宿敌）
    - **提示词**：国风仙侠立绘，纯透明无背景。俊朗高傲的修真世家青年公子，青玉发冠，身穿锦绣青白宗门华服，手按玉柄长剑，眉宇桀骜不驯。
22. **`npc_lu_chenzhou.png`**（陆沉舟 · 散修挚友）
    - **提示词**：国风仙侠立绘，纯透明无背景。洒脱不羁的浪子酒剑仙青年，乱发微扎红绳，身穿潇洒青衫披风，肩扛朱红酒葫芦，笑容爽朗。
23. **`npc_xuesha.png`**（血煞尊者 · 血魔殿殿主）
    - **提示词**：国风仙侠反派立绘，纯透明无背景。邪魅恐怖的化神魔尊，猩红长发飞扬，血红瞳孔，身穿黑红骨纹魔甲披风，周身缠绕暗红血煞魔气，冷酷狂傲。
24. **`npc_shen_qianjin.png`**（沈千金 · 万宝阁大掌柜）
    - **提示词**：国风仙侠立绘，纯透明无背景。精明干练的绝色古风女商贾，雍容金步摇发髻，身穿鎏金翡翠锦绣长裙，手持纯金玉算盘，巧笑嫣然。

---

## 五、仙侠场景背景图清单（8 张，16:9 宽屏，推荐 `1920 × 1080`）

- **文件夹**：`public/assets/xiuxian/scenes/`

25. **`scene_sect_gate.png`**（青冥山门）：云海翻涌的东方仙侠宗门山门，千丈白玉石阶通往悬浮仙山与青瓦飞檐主殿，仙鹤翱翔，晨曦金光，高清国风唯美场景，无人物。
26. **`scene_sword_peak.png`**（剑冢寒潭）：大雪纷飞的孤绝仙侠雪峰，碧蓝寒潭四周插满千百柄上古残剑，霜雾缭绕，冷清壮美，无人物。
27. **`scene_alchemy_peak.png`**（丹霞药园）：暖阳与彩霞笼罩的仙山梯田药园，盛开发光的青莲与灵草，中央矗立雕龙紫金炼丹炉，仙雾氤氲，无人物。
28. **`scene_market.png`**（红尘坊市）：夜晚灯火通明的繁华修真界古风坊市，万宝阁七层飞檐宝塔高耸，悬空灯笼与法宝摊位鳞次栉比，热闹梦幻，无人物。
29. **`scene_moon_valley.png`**（月影花谷）：满月高悬的秘境花谷，漫天粉色落樱与红枫飘落，清澈冒泡的月光灵泉与萤火虫星海，极度唯美浪漫，无人物。
30. **`scene_secret_realm.png`**（太虚秘境）：浩瀚星河下的上古修仙遗迹，无数悬浮碎岛由锁链与灵光相连，中央耸立神秘青铜星辰古殿，宏伟奇幻，无人物。
31. **`scene_demon_tower.png`**（镇魔古塔）：猩红血月下的幽暗荒原，一座缠绕金色封印铁链的百丈黑石古塔裂开红光，血色雷霆翻涌，史诗压迫感，无人物。
32. **`scene_cave_abode.png`**（清虚洞府）：静谧雅致的私人修仙洞府静室，聚灵白玉床、流光灵泉、古风屏风、袅袅檀香与窗外竹林月色，温馨仙气，无人物。

---

## 六、核心剧情 / 道侣大典 / 双修 CG 清单（8 张，16:9 宽屏，推荐 `1920 × 1080`）

- **文件夹**：`public/assets/xiuxian/cg/`

33. **`cg_sword_peak_meet.png`**（初遇苏清雪）：漫天飞雪的剑冢寒潭上，白衣黑发清冷女剑仙持霜华剑回眸，漫天雪花被剑气定格，唯美电影感古风插画。
34. **`cg_moon_valley_fox.png`**（月影重逢白璃）：月下樱花灵泉旁，银发紫眸九尾白狐少女眼含星光与泪花伸出手，漫天萤火环绕，浪漫唯美插画。
35. **`cg_final_battle.png`**（血月镇魔决战）：血月苍穹下，年轻青衣剑修与数位仙姿各异的女修并肩御剑，冰剑、朱雀火枪、九尾星辉交织破开漫天血煞魔云，史诗战斗 CG。
36. **`cg_dao_ceremony.png`**（道侣大典）：红绸漫天、仙鹤齐飞的青冥大殿，身穿大红凤冠霞帔的绝美仙子与青衣剑修执手相望，同心玉佩绽放金色仙光，唯美大婚 CG。
37. **`cg_dual_lotus.png`**（双修 · 青莲净心）：清虚洞府玉台之上，青衣男修与绝色女修盘膝相对双掌相抵，一朵璀璨金色与翠绿交织的巨大透明青莲在二人周身盛开，灵气如星河交融，唯美克制仙侠双修 CG。
38. **`cg_dual_yin_yang.png`**（双修 · 太阴太阳和合诀）：月色洞府之中，阴阳金银两色灵气化作流光太极光环笼罩相拥共修的仙侣，衣袂飘飞、星辉璀璨，极致唯美浪漫 CG。
39. **`cg_dual_moon_spring.png`**（双修/隐世 · 月影灵泉）：月影花谷雾气氤氲的温泉旁，红枫落樱飘洒，仙侣在漫天萤火与明月下相依品茗共修，只羡鸳鸯不羡仙的唯美意境 CG。
40. **`cg_ascension_ending.png`**（终局 · 携美飞升）：九天之上金色仙门洞开，霞光万丈、祥云翻涌，青衣仙尊牵着心爱道侣的手步步踏云登天，脚下是壮丽青冥仙山，史诗大团圆结局 CG。
