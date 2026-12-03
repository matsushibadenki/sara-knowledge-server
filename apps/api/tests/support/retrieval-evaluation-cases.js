// Fixed inputs and independently specified expectations for the API comparison.
export const validityCases = [
  { id: 'current', from: '2000-01-01T00:00:00Z', until: null, visible: true, signs: [true] },
  { id: 'expired', from: '2000-01-01T00:00:00Z', until: '2001-01-01T00:00:00Z', visible: false, signs: [true] },
  { id: 'future', from: '2099-01-01T00:00:00Z', until: null, visible: false, signs: [true] },
  { id: 'contradicted', from: null, until: null, visible: true, signs: [true, false] },
];
