// Localized paraphrases of Python 3.13 manual passages. Each path carries
// a constructor-to-instance edge and a documented method on that instance.
const locales = [['en', ''], ['ja', 'ja/'], ['zh-CN', 'zh-cn/']];
const families = [
  {
    module: 'array', query: 'array', instance: 'array.array.instance',
    relation: 'converts_to_list', otherRelation: 'converts_to_bytes',
    question: [
      'After creating a typed array with array.array, which method returns the same items as a regular list?',
      'array.array で型付き配列を作った後、同じ要素を通常のリストとして返すメソッドは何ですか？',
      '用 array.array 创建指定类型的数组后，哪个方法将相同的元素作为普通列表返回？',
    ],
    passages: [
      ['array.array', 'array.array', [
        'The array constructor creates an array whose type code restricts which values it can store.',
        'array コンストラクタは、型コードで要素の型を制限した配列を作る。',
        'array 构造器创建由类型码限定元素类型的数组。',
      ]],
      ['array.array.tolist', 'array.tolist', [
        'The method converts an array to a plain list preserving its items.',
        '配列の要素を保ったまま通常のリストに変換する。',
        '将数组转成普通列表并保留原有元素。',
      ]],
      ['array.array.tobytes', 'array.tobytes', [
        'The method returns the byte representation of the array.',
        '配列の内部表現をバイト列として返す。',
        '返回数组的字节表示。',
      ]],
    ],
  },
  {
    module: 'textwrap', query: 'TextWrapper', instance: 'textwrap.TextWrapper.instance',
    relation: 'wraps_to_string', otherRelation: 'wraps_to_lines',
    question: [
      'After configuring a reusable TextWrapper, which instance method wraps a paragraph into one string?',
      '再利用可能な TextWrapper を設定した後、段落を折り返して一つの文字列にするメソッドは何ですか？',
      '配置可复用的 TextWrapper 后，哪个实例方法会将段落换行并返回一个字符串？',
    ],
    passages: [
      ['textwrap.TextWrapper', 'textwrap.TextWrapper', [
        'The TextWrapper constructor takes wrapping options and the resulting instance can be reused.',
        'TextWrapper は折り返しの設定を受け取り、作成したインスタンスは再利用できる。',
        'TextWrapper 构造器接受自动换行选项，创建的实例可以复用。',
      ]],
      ['textwrap.TextWrapper.fill', 'TextWrapper.fill', [
        'This instance method wraps one paragraph and returns it as one string.',
        '一段落を折り返し、結果を一つの文字列で返す。',
        '对一个段落换行，将结果作为一个字符串返回。',
      ]],
      ['textwrap.TextWrapper.wrap', 'TextWrapper.wrap', [
        'This instance method wraps one paragraph and returns a list of lines.',
        '一段落を折り返し、結果を行のリストで返す。',
        '对一个段落换行，将结果作为行列表返回。',
      ]],
    ],
  },
  {
    module: 'fractions', query: 'Fraction', instance: 'fractions.Fraction.instance',
    relation: 'approximates_with_denominator_cap', otherRelation: 'returns_integer_pair',
    question: [
      'After creating a Fraction with Fraction.from_float, which method finds the closest fraction under a denominator cap?',
      'Fraction.from_float で作った分数から、分母の上限を守る最も近い分数を求めるメソッドは何ですか？',
      '通过 Fraction.from_float 构建分数后，哪个方法在分母上限内寻找最接近的分数？',
    ],
    passages: [
      ['fractions.Fraction.from_float', 'Fraction.from_float', [
        'The alternate constructor accepts a float or an integral number and produces a Fraction.',
        'float または整数値を取り、Fraction を作成する別コンストラクタ。',
        '接受浮点数或整数并构造 Fraction 的替代构造器。',
      ]],
      ['fractions.Fraction.limit_denominator', 'Fraction.limit_denominator', [
        'The method finds the nearest equivalent or approximate Fraction with a denominator at or below the supplied limit.',
        '指定された分母の上限以内で最も近い Fraction を返す。',
        '返回分母不超过给定上限且与原值最接近的 Fraction。',
      ]],
      ['fractions.Fraction.as_integer_ratio', 'Fraction.as_integer_ratio', [
        'The method represents the same value as a pair of integers.',
        '同じ値を二つの整数のタプルで表す。',
        '以两个整数构成的元组表示同一个值。',
      ]],
    ],
  },
];

export const livePathCases = families.flatMap((family) => locales.map(([language, locale], index) => {
  const [start, terminal, distractor] = family.passages.map(([anchor, symbol, descriptions], position) => ({
    url: `https://docs.python.org/${locale}3.13/library/${family.module}.html#${anchor}`,
    symbol, description: descriptions[index],
    link: position === 0
      ? { from: symbol, relation: 'constructs', to: family.instance }
      : { from: family.instance, relation: position === 1 ? family.relation : family.otherRelation, to: symbol },
  }));
  return { id: `${family.module}:${language}`, language, query: family.query, question: family.question[index],
    path: { start: start.symbol, relations: ['constructs', family.relation] }, start, terminal, distractor };
}));
