// Built-in naughty-mode content. Suggestive, never explicit. Loaded by `naughty:seed` (idempotent).
export const CHALLENGES: { title: string; description: string; category: string; context: 'together' | 'apart' | 'either' }[] = [
  { title: 'Blindfold, one song', description: 'Blindfold, one song, no talking.', category: 'senses', context: 'together' },
  { title: 'Slow dance', description: 'Dance in the kitchen. Lights low. Phones away.', category: 'closeness', context: 'together' },
  { title: 'Ten minutes, hands only', description: 'Ten minutes of massage each. No rushing, no destination.', category: 'touch', context: 'together' },
  { title: 'Ice and feathers', description: 'Pick one: something cold or something soft. Trace it slowly.', category: 'senses', context: 'together' },
  { title: 'Say it out loud', description: 'Tell each other one thing you love about the other’s body.', category: 'talk', context: 'together' },
  { title: 'Dress-up dinner', description: 'Dress like it is a first date. Behave like it too.', category: 'play', context: 'together' },
  { title: 'The long goodnight', description: 'No screens after 9. Spend the time on each other.', category: 'closeness', context: 'together' },
  { title: 'Voice note', description: 'Send a 30-second voice note describing what you want tonight.', category: 'talk', context: 'apart' },
  { title: 'Photo, no face', description: 'Send a flirty photo that does not show your face.', category: 'tease', context: 'apart' },
  { title: 'Three-word hints', description: 'Text a three-word hint all day. Let the other guess where it leads.', category: 'tease', context: 'apart' },
  { title: 'Postcard from the future', description: 'Write a few lines about the first five minutes after you are next alone.', category: 'talk', context: 'apart' },
  { title: 'Favourite memory', description: 'Describe your favourite night together in detail. Swap when you are both done.', category: 'talk', context: 'either' },
  { title: 'Dare of the day', description: 'Each of you secretly picks a small dare for the other. Reveal at the same time.', category: 'play', context: 'either' },
  { title: 'Compliment contest', description: 'Trade compliments. First one to blush loses.', category: 'play', context: 'either' },
];

export const POSITIONS: { title: string; description: string; difficulty: number; tags: string[] }[] = [
  { title: 'Spooning', description: 'Slow, close, wrapped up together.', difficulty: 1, tags: ['slow', 'close'] },
  { title: 'Lotus', description: 'Face to face, sitting close. Great for eye contact and kissing.', difficulty: 2, tags: ['close', 'face-to-face'] },
  { title: 'The bridge', description: 'Lift and lean. A little strength, a lot of control.', difficulty: 3, tags: ['active'] },
  { title: 'Standing', description: 'Against a wall, or just standing close. Needs balance and trust.', difficulty: 2, tags: ['active'] },
  { title: 'Cowgirl', description: 'The one on top sets the pace.', difficulty: 1, tags: ['pace', 'face-to-face'] },
  { title: 'Missionary, slowed down', description: 'The classic. Try it slower than you think you need to.', difficulty: 1, tags: ['classic', 'close'] },
  { title: 'Edge of the bed', description: 'One at the edge, one standing. Easy on the knees.', difficulty: 1, tags: ['easy'] },
  { title: 'Chair', description: 'Sitting, facing each other. Slow and intimate.', difficulty: 2, tags: ['close', 'face-to-face'] },
  { title: 'Side by side', description: 'Lying facing each other. Low effort, high closeness.', difficulty: 1, tags: ['slow', 'easy'] },
  { title: 'Reverse, seated', description: 'Sitting, facing away. Hands free to explore.', difficulty: 2, tags: ['pace'] },
];

export const TIPS: string[] = [
  'Write each other a postcard of exactly what tonight could be, and swap at dinner.',
  'Take ten extra minutes on the first kiss. Nothing else is allowed to start until it is over.',
  'Ask: “What is one thing I do that you wish I did more?” Then do it.',
  'Light a candle. Turn off every screen. See how long you can go without mentioning work.',
  'Swap sides of the bed tonight and see what changes.',
  'Hide a note somewhere only they will look today.',
  'Pick a playlist together for the night. Each of you adds five songs in secret.',
  'Take turns: one person is in charge of the evening, the other just says yes.',
  'Compliments hit differently out loud. Give three before bed.',
  'Slow is a decision. Make it early in the evening.',
];
