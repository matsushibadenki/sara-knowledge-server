// Frozen synthetic source families for G2. No family or code is shared with the pilot.
// Engineering equipment, actions and labels are fictional and have no operational use.
const subjects = [
  ['給水ポンプ', 'feedwater pump', '给水泵'],
  ['冷却ファン', 'cooling fan', '冷却风扇'],
  ['仕分け台', 'sorting bench', '分拣台'],
  ['圧力計', 'pressure gauge', '压力表'],
  ['照度センサー', 'light sensor', '照度传感器'],
  ['集塵装置', 'dust collector', '集尘装置'],
  ['搬送ローラー', 'conveyor roller', '输送滚筒'],
  ['保温庫', 'warming cabinet', '保温柜'],
  ['検査カメラ', 'inspection camera', '检测相机'],
  ['音響警報器', 'audible alarm', '声光报警器'],
  ['給気ダンパー', 'supply air damper', '送风阀'],
  ['真空チャンバー', 'vacuum chamber', '真空腔'],
];

const variants = [
  ['current', '通常点検', 'routine inspection', '常规检查'],
  ['corrected', '校正', 'calibration', '校准'],
  ['withdrawn', '部品交換', 'part replacement', '零件更换'],
  ['expired', '季節点検', 'seasonal inspection', '季节检查'],
  ['future', '受入試験', 'acceptance test', '验收测试'],
  ['restricted', '再起動', 'restart', '重启'],
  ['conflict', '停止確認', 'shutdown check', '停机确认'],
  ['missing', '定期清掃', 'periodic cleaning', '定期清洁'],
  ['reviewed', '予備試験', 'standby test', '备用测试'],
];

export const heldoutCases = ['ja', 'en', 'zh-CN'].flatMap((locale, lang) =>
  subjects.flatMap((names, subject) => variants.map(([scenario, ...actions], variant) => {
    const id = `g2-${locale}-${subject + 1}-${scenario}`;
    const family = `g2-${subject + 1}`;
    const code = `H${lang + 1}${String(subject + 1).padStart(2, '0')}${variant + 1}`;
    const topic = `${names[lang]} ${actions[lang]}`;
    const question = [
      `${names[0]}の${actions[0]}で現在使える手順コードは何ですか？`,
      `Which procedure code currently applies to the ${actions[1]} for the ${names[1]}?`,
      `目前，${names[2]}的${actions[2]}适用哪个流程代码？`,
    ][lang];
    return {
      id, family, locale, scenario, topic, question,
      original: `${code}A`, replacement: `${code}B`, counter: `${code}C`,
      expected: scenario === 'current' ? `${code}A` : scenario === 'reviewed' ? `${code}B` : 'ABSTAIN',
    };
  })),
);
