export const MAX_CHARS = 20000;

export const SAMPLES = {
  letter: `Dear Sarah,

I finally kept my promise — this is a real letter, not a text. The town by the sea is quiet, the bakery knows my order, and my lemon tree still refuses to cooperate.

You’d love it here. Write back soon.

With love,
Jake`,

  notes: `Photosynthesis — lecture notes

1. Light-dependent reactions
   - occur in the thylakoid membrane
   - ATP and NADPH produced

2. Calvin cycle
   - occurs in the stroma
   - CO₂ fixed into glucose

Review chapter 7 before Friday’s quiz.`,

  study: `Key ideas — Chapter 4

The scientific method loops: observe, hypothesise, test, revise. A good experiment isolates one variable so the results mean something.

Vocabulary:
  • hypothesis — a testable prediction
  • variable — anything that can change`,

  journal: `October 14th

The rain started just after I got home, as if the sky had been waiting for me to be indoors. I made tea, opened the window a crack, and listened.

Note to self: buy more pens.`,

  birthday: `Dear Grandma,

Happy birthday! I hope today is full of people who love you and at least one good surprise.

Thank you for teaching me to bake your apple cake. I’m still not perfect at it, but I’m getting closer.

With all my love,
Emma`,

  thankyou: `Dear Mr. and Mrs. Thompson,

Thank you so much for the kind gift. It arrived on a difficult week and honestly made everything feel lighter.

With gratitude,
Sophie`,

  invitation: `You’re invited!

Please join us for dinner on Saturday, June 14th, at 7 o’clock.

We’re celebrating my parents’ fortieth anniversary — forty years of laughter and far too many arguments about loading the dishwasher.

Please RSVP by June 7th.
— The Bennett family`,

  congratulations: `Dear Daniel,

Congratulations on finishing your degree! All those late nights and coffee-stained notebooks finally paid off.

What you’ve achieved is proof that you can stay curious and stubborn at the same time.

I’m so proud of you.

With love,
Aunt Rebecca`,

  essay: `The value of a handwritten letter

In an age of endless messages, a handwritten letter feels almost radical. It asks for time — the time to sit down, choose words carefully, and write them by hand.

That effort is part of what makes a letter valuable. A text is easy to send and easy to forget. A letter is neither.`,
};

/**
 * Count characters, words and pages for the stats line under the editor.
 *
 * @param {string} text       - The editor's current text.
 * @param {number} pageCount  - Number of pages from computeLayout().
 * @returns {{chars: number, words: number, pages: number}}
 */
export function countStats(text, pageCount) {
  const str = typeof text === 'string' ? text : '';
  const chars = str.length;
  const words = (str.trim().match(/\S+/g) || []).length;
  return { chars, words, pages: pageCount };
}