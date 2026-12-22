// Paraphrases of the localized MDN CSS property reference pages.
const locales = [['en', 'en-US'], ['ja', 'ja'], ['zh-CN', 'zh-CN']];
const families = [
  {
    id: 'grid', node: 'named-grid-area', startRelation: 'defines', terminalRelation: 'places-item',
    question: [
      'After declaring a named grid area in a template, which property places an item into it?',
      'グリッドテンプレートに名前付き領域を定義した後、項目をその領域に配置するプロパティは何ですか？',
      '在网格模板中声明命名区域后，用哪个属性把项目放进该区域？',
    ],
    start: ['grid-template-areas', [
      'The property uses a template of cells to name grid areas.',
      'セルのテンプレートを使い、グリッド領域に名前を付ける。',
      '通过网格单元格的模板给网格区域命名。',
    ]],
    terminal: ['grid-area', [
      'A grid item can name its placement area using this shorthand property.',
      'この一括指定プロパティで、グリッド項目の配置先となる領域を名前で指定できる。',
      '网格项目可通过此简写属性用名称指定放置区域。',
    ]],
    other: ['grid-column', 'sets-column-span', [
      'This shorthand sets the column-axis start and end of an item’s placement.',
      'グリッド項目の列方向の配置の開始と終了を一括指定する。',
      '此简写指定项目在列轴上放置的起点和终点。',
    ]],
  },
  {
    id: 'flex', node: 'flex-main-axis', startRelation: 'orients', terminalRelation: 'distributes-space',
    question: [
      'Which CSS property distributes spare space along the flex main axis after its direction is set?',
      'フレックスの主軸の向きを決めた後、主軸に沿って余白を配分するCSSプロパティは何ですか？',
      '设置弹性容器主轴方向之后，用哪个 CSS 属性沿主轴分配剩余空间？',
    ],
    start: ['flex-direction', [
      'This property selects the direction of the main axis of the flex container.',
      'フレックスコンテナーの主軸の方向を決める。',
      '该属性确定弹性容器的主轴方向。',
    ]],
    terminal: ['justify-content', [
      'For flex layout it distributes space around items along the main axis.',
      'フレックスレイアウトでは、主軸方向で項目の周囲に空間を配分する。',
      '在弹性布局中，此属性沿主轴分配项目周围的空间。',
    ]],
    other: ['align-items', 'aligns-cross-axis', [
      'For flex items it supplies the container’s default alignment on the cross axis.',
      'フレックス項目の交差軸方向の既定の配置を指定する。',
      '为弹性项目指定在交叉轴上的默认对齐方式。',
    ]],
  },
  {
    id: 'snap', node: 'snap-container', startRelation: 'enables', terminalRelation: 'aligns-item',
    question: [
      'After enabling scroll snapping on a container, which property sets the child box’s snap alignment?',
      'コンテナーでスクロールスナップを有効化した後、子ボックスのスナップ位置の整列を指定するプロパティは何ですか？',
      '在容器上启用滚动吸附后，哪个属性设置子盒子的吸附对齐位置？',
    ],
    start: ['scroll-snap-type', [
      'Set this property on a scroll container to specify the snap axis and strictness.',
      'スクロールコンテナーに設定し、スナップする軸と強制の程度を指定する。',
      '在滚动容器上设置该属性以指定吸附轴和强制程度。',
    ]],
    terminal: ['scroll-snap-align', [
      'The child’s snap area aligns with the container snapport according to this property.',
      '子ボックスのスナップ領域をコンテナーのスナップポートにどのように揃えるかを指定する。',
      '此属性决定子盒子的吸附区域相对于容器吸附口如何对齐。',
    ]],
    other: ['scroll-snap-stop', 'controls-pass-over', [
      'The property controls whether scrolling may pass over a snap position.',
      'スクロールでスナップ位置を通り過ぎてよいかどうかを指定する。',
      '这个属性控制滚动时是否可以越过一个吸附位置。',
    ]],
  },
];

export const cssPathCases = families.flatMap((family) => locales.map(([language, locale], index) => {
  const passage = (symbol, descriptions, from, relation, to) => ({
    url: `https://developer.mozilla.org/${locale}/docs/Web/CSS/Reference/Properties/${symbol}`,
    path_edge: { symbol, from, relation, to }, description: descriptions[index],
  });
  const [startSymbol, startDescriptions] = family.start;
  const [endSymbol, endDescriptions] = family.terminal;
  const [otherSymbol, otherRelation, otherDescriptions] = family.other;
  return {
    id: `${family.id}:${language}`, language, question: family.question[index],
    path: { start: startSymbol, relations: [family.startRelation, family.terminalRelation] },
    start: passage(startSymbol, startDescriptions, startSymbol, family.startRelation, family.node),
    terminal: passage(endSymbol, endDescriptions, family.node, family.terminalRelation, endSymbol),
    distractor: passage(otherSymbol, otherDescriptions, family.node, otherRelation, otherSymbol),
  };
}));
